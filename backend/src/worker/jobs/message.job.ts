import { Worker, Job, ConnectionOptions } from 'bullmq'
import prisma from '../../prisma'
import { baileysManager } from '../wa/baileys-manager'
import { antiBanEngine, AntiBanSettings } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'
import { messageQueue } from '../../services/queue.service'
import { fetchCsv, parseCsv } from '../../services/metabase.service'

const connection: ConnectionOptions = { url: process.env.REDIS_URL ?? 'redis://localhost:6379', maxRetriesPerRequest: null }

function applyVariables(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`)
}

interface MetabaseJobContent {
  metabaseUrl: string
  recipientType: 'PHONE' | 'GROUP'
  recipientColumn: string
  useTemplate: boolean
  messageTemplate: string
  message: string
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

      let recipients = queueJob.recipients as Array<{ phone: string; variables: Record<string, string> }>

      // For METABASE jobs: build recipients from fresh Metabase CSV data at runtime
      if (queueJob.type === 'METABASE') {
        const mc = queueJob.content as unknown as MetabaseJobContent
        const csv = await fetchCsv(mc.metabaseUrl)
        const rows = parseCsv(csv)

        if (mc.recipientType === 'GROUP') {
          const groups = await prisma.waGroup.findMany({ where: { sessionId: queueJob.sessionId } })
          const groupMap = new Map(groups.map(g => [g.name.toLowerCase(), g.groupJid]))
          recipients = rows
            .filter(row => row[mc.recipientColumn])
            .flatMap(row => {
              const jid = groupMap.get(row[mc.recipientColumn].toLowerCase())
              return jid ? [{ phone: jid, variables: row }] : []
            })
        } else {
          recipients = rows
            .filter(row => row[mc.recipientColumn])
            .map(row => ({
              phone: row[mc.recipientColumn].replace(/\D/g, ''),
              variables: row,
            }))
            .filter(r => r.phone.length >= 8)
        }

        await prisma.queueJob.update({ where: { id: queueJobId }, data: { total: recipients.length, progress: 0 } })
      }

      const settings = session.settings as unknown as AntiBanSettings
      let progress = queueJob.type === 'METABASE' ? 0 : queueJob.progress

      for (const recipient of recipients.slice(progress)) {
        const blacklisted = await antiBanEngine.isBlacklisted(session.id, recipient.phone)
        if (blacklisted) {
          progress++
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
          continue
        }

        const check = await antiBanEngine.check(session.id, settings)
        if (!check.allowed) {
          await messageQueue.add('send', { queueJobId, content }, { delay: 60000 })
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'PENDING' } })
          return
        }

        await antiBanEngine.sleep(check.delayMs)

        // Resolve message text: METABASE uses its own content fields, others use BullMQ payload content
        let text: string
        if (queueJob.type === 'METABASE') {
          const mc = queueJob.content as unknown as MetabaseJobContent
          text = mc.useTemplate
            ? applyVariables(mc.messageTemplate, recipient.variables)
            : mc.message
        } else {
          text = applyVariables((content as any).message ?? '', recipient.variables)
        }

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
