import { Router, Request, Response } from 'express'
import { z } from 'zod'
import Redis from 'ioredis'
import prisma from '../../prisma'
import { inboxEvents } from '../../utils/inbox-events'
import { verifyAccessToken } from '../../utils/token'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')
const router = Router()

// SSE endpoint — registered separately in server.ts (before authMiddleware)
// Auth is done manually here via ?token= query param (EventSource cannot send headers)
export function inboxSseHandler(req: Request, res: Response): void {
  const { sessionId, token } = req.query as Record<string, string>
  if (!token || !sessionId) { res.status(401).end(); return }
  try { verifyAccessToken(token) } catch { res.status(401).end(); return }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  const handler = (msg: unknown) => res.write(`data: ${JSON.stringify(msg)}\n\n`)
  inboxEvents.on(sessionId, handler)
  req.on('close', () => inboxEvents.off(sessionId, handler))
}

// GET /chats?sessionId=
router.get('/chats', async (req, res) => {
  const { sessionId } = req.query as Record<string, string>
  if (!sessionId) { res.status(400).json({ error: 'sessionId required' }); return }

  const session = await prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) { res.status(404).json({ error: 'Session not found' }); return }
  if (req.user!.role !== 'ADMIN' && session.userId !== req.user!.userId) {
    res.status(403).json({ error: 'Forbidden' }); return
  }

  const latestPerJid = await prisma.inboxMessage.findMany({
    where: { sessionId },
    orderBy: { timestamp: 'desc' },
    distinct: ['jid'],
  })

  const chats = await Promise.all(latestPerJid.map(async (latest) => {
    const lastOut = await prisma.inboxMessage.findFirst({
      where: { sessionId, jid: latest.jid, direction: 'OUT' },
      orderBy: { timestamp: 'desc' },
    })
    const lastReadStr = await redis.get(`inbox:read:${sessionId}:${encodeURIComponent(latest.jid)}`)
    const lastReadAt = lastReadStr ? new Date(lastReadStr) : new Date(0)
    const lastOutAt = lastOut?.timestamp ?? new Date(0)
    const cutoff = lastReadAt > lastOutAt ? lastReadAt : lastOutAt
    const unreadCount = await prisma.inboxMessage.count({
      where: {
        sessionId, jid: latest.jid, direction: 'IN',
        timestamp: { gt: cutoff },
      },
    })
    return { jid: latest.jid, senderName: latest.senderName, lastMessage: latest, unreadCount }
  }))

  res.json({ chats })
})

// GET /chats/:jid/messages?sessionId=&page=
router.get('/chats/:jid/messages', async (req, res) => {
  const { sessionId, page = '1' } = req.query as Record<string, string>
  const jid = decodeURIComponent(req.params.jid)
  if (!sessionId) { res.status(400).json({ error: 'sessionId required' }); return }

  const session = await prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) { res.status(404).json({ error: 'Session not found' }); return }
  if (req.user!.role !== 'ADMIN' && session.userId !== req.user!.userId) {
    res.status(403).json({ error: 'Forbidden' }); return
  }

  const limit = 50
  const skip = (Number(page) - 1) * limit
  const [messages, total] = await Promise.all([
    prisma.inboxMessage.findMany({ where: { sessionId, jid }, orderBy: { timestamp: 'asc' }, skip, take: limit }),
    prisma.inboxMessage.count({ where: { sessionId, jid } }),
  ])
  res.json({ messages, total })
})

// POST /chats/:jid/read — mark all messages in this chat as read
router.post('/chats/:jid/read', async (req, res) => {
  const { sessionId } = req.body
  const jid = decodeURIComponent(req.params.jid)
  if (!sessionId) { res.status(400).json({ error: 'sessionId required' }); return }

  const session = await prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) { res.status(404).json({ error: 'Session not found' }); return }
  if (req.user!.role !== 'ADMIN' && session.userId !== req.user!.userId) {
    res.status(403).json({ error: 'Forbidden' }); return
  }

  await redis.set(`inbox:read:${sessionId}:${encodeURIComponent(jid)}`, new Date().toISOString())
  res.json({ ok: true })
})

// POST /chats/:jid/reply
router.post('/chats/:jid/reply', async (req, res) => {
  const schema = z.object({ sessionId: z.string(), text: z.string().min(1) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }

  const jid = decodeURIComponent(req.params.jid)
  const { sessionId, text } = parsed.data

  const session = await prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) { res.status(404).json({ error: 'Session not found' }); return }
  if (req.user!.role !== 'ADMIN' && session.userId !== req.user!.userId) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  if (session.status !== 'CONNECTED') { res.status(400).json({ error: 'Session not connected' }); return }

  try {
    await redis.publish('wa:inbox-reply', JSON.stringify({ sessionId, jid, text }))
    const saved = await prisma.inboxMessage.create({
      data: {
        sessionId, jid,
        waMessageId: `out_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        direction: 'OUT', type: 'TEXT', text, timestamp: new Date(),
      },
    })
    inboxEvents.emit(sessionId, saved)
    res.json(saved)
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

export default router
