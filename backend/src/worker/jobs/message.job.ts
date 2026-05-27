import { Worker, Job, ConnectionOptions } from 'bullmq'
import prisma from '../../prisma'
import { baileysManager } from '../wa/baileys-manager'
import { antiBanEngine, AntiBanSettings } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'
import { messageQueue } from '../../services/queue.service'

const connection: ConnectionOptions = { url: process.env.REDIS_URL ?? 'redis://localhost:6379', maxRetriesPerRequest: null }

function applyVariables(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`)
}

export function startMessageWorker() {
  const worker = new Worker(
    'wa-messages',
    async (job: Job) => {
      const { queueJobId, content } = job.data

      const queueJob = await prisma.queueJob.findUnique({ where: { id: queueJobId } })
      if (!queueJob) return

      const session = await prisma.session.findUnique({ where: { id: queueJob.sessionId } })
      if (!session) return

      await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'RUNNING' } })

      const recipients = queueJob.recipients as Array<{ phone: string; variables: Record<string, string> }>
      const settings = session.settings as unknown as AntiBanSettings
      let progress = queueJob.progress

      for (const recipient of recipients.slice(progress)) {
        const blacklisted = await antiBanEngine.isBlacklisted(session.id, recipient.phone)
        if (blacklisted) {
          progress++
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
          continue
        }

        const check = await antiBanEngine.check(session.id, settings)
        if (!check.allowed) {
          // Re-queue this job with a 60s delay so the worker can process other jobs
          await messageQueue.add('send', { queueJobId, content }, { delay: 60000 })
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'PENDING' } })
          return
        }

        await antiBanEngine.sleep(check.delayMs)

        const text = applyVariables((content as any).message ?? '', recipient.variables)

        const msg = await prisma.message.create({
          data: {
            sessionId: session.id,
            to: recipient.phone,
            type: 'TEXT',
            content: { message: text },
            status: 'SENDING',
            queueJobId,
          },
        })

        try {
          await baileysManager.sendText(session.id, recipient.phone, text)
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'SENT', sentAt: new Date() } })
          await antiBanEngine.recordSent(session.id)
          await dispatchWebhook(session.id, 'message', { type: 'sent', to: recipient.phone })
        } catch (err: any) {
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'FAILED', error: err.message } })

          const failCount = await prisma.message.count({
            where: {
              sessionId: session.id, to: recipient.phone, status: 'FAILED',
              createdAt: { gte: new Date(Date.now() - 3600000) },
            },
          })
          if (failCount >= 3) {
            await antiBanEngine.addToBlacklist(session.id, recipient.phone, 'Repeated send failures')
          }
        }

        progress++
        await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
      }

      await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'DONE' } })
    },
    { connection, concurrency: 1 }
  )

  worker.on('failed', async (job, err) => {
    if (job) {
      await prisma.queueJob.update({ where: { id: job.data.queueJobId }, data: { status: 'FAILED' } }).catch(() => {})
    }
    console.error('Job failed:', err.message)
  })

  return worker
}
