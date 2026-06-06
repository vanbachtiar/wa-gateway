import 'dotenv/config'
import Redis from 'ioredis'
import { startMessageWorker } from './jobs/message.job'
import { startScheduler } from './jobs/scheduler.job'
import { baileysManager } from './wa/baileys-manager'
import prisma from '../prisma'

const sub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

async function main() {
  console.log('WA Worker starting...')

  // Resume sessions that were connected/connecting before restart
  const sessions = await prisma.session.findMany({
    where: { status: { in: ['CONNECTED', 'CONNECTING'] } },
  })
  for (const session of sessions) {
    console.log(`Resuming session: ${session.name}`)
    await baileysManager.connect(session.id).catch(err =>
      console.error(`Resume failed for ${session.id}:`, err.message)
    )
  }

  // Subscribe to Redis pub-sub commands from API process
  await sub.subscribe('wa:connect', 'wa:disconnect', 'wa:send', 'wa:sync-groups', 'wa:inbox-reply')

  sub.on('message', async (channel, message) => {
    const data = JSON.parse(message)

    if (channel === 'wa:connect') {
      await baileysManager.connect(data.sessionId).catch(err =>
        console.error('Connect error:', err.message)
      )
    }

    if (channel === 'wa:disconnect') {
      await baileysManager.disconnect(data.sessionId).catch(err =>
        console.error('Disconnect error:', err.message)
      )
    }

    if (channel === 'wa:send') {
      try {
        if (data.type === 'TEXT') await baileysManager.sendText(data.sessionId, data.to, data.message)
        if (data.type === 'IMAGE') await baileysManager.sendImage(data.sessionId, data.to, data.filePath, data.caption)
        if (data.type === 'DOCUMENT') await baileysManager.sendDocument(data.sessionId, data.to, data.filePath, data.filename ?? 'file')
        if (data.type === 'BUTTON') await baileysManager.sendButton(data.sessionId, data.to, data.text, data.buttons)
        await prisma.message.update({ where: { id: data.messageId }, data: { status: 'SENT', sentAt: new Date() } })
      } catch (err: any) {
        await prisma.message.update({ where: { id: data.messageId }, data: { status: 'FAILED', error: err.message } })
      }
    }

    if (channel === 'wa:sync-groups') {
      await baileysManager.syncGroups(data.sessionId).catch(err =>
        console.error('Sync groups error:', err.message)
      )
    }

    if (channel === 'wa:inbox-reply') {
      await baileysManager.sendText(data.sessionId, data.jid, data.text).catch(err =>
        console.error('Inbox reply send error:', err.message)
      )
    }
  })

  startMessageWorker()
  await startScheduler()

  console.log('WA Worker ready')
}

main().catch(err => {
  console.error('Worker fatal error:', err)
  process.exit(1)
})
