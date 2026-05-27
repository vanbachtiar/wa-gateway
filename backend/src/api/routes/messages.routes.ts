import { Router } from 'express'
import { z } from 'zod'
import Redis from 'ioredis'
import { uploadImage, uploadDocument } from '../middleware/upload.middleware'
import * as messageService from '../../services/message.service'

const router = Router()
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

router.get('/', async (req, res) => {
  const { sessionId, status, page = '1', limit = '50' } = req.query as Record<string, string>
  const result = await messageService.listMessages(sessionId, status, Number(limit), Number(page))
  res.json(result)
})

router.post('/send-text', async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), message: z.string() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'TEXT', content: { message: parsed.data.message },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'TEXT', ...parsed.data }))
  res.json(msg)
})

router.post('/send-image', uploadImage, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), caption: z.string().optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Invalid request or missing file' }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'IMAGE', content: { filePath: req.file.path, caption: parsed.data.caption },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'IMAGE', filePath: req.file.path, ...parsed.data }))
  res.json(msg)
})

router.post('/send-document', uploadDocument, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), filename: z.string().optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Invalid request or missing file' }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'DOCUMENT', content: { filePath: req.file.path, filename: parsed.data.filename ?? req.file.originalname },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'DOCUMENT', filePath: req.file.path, ...parsed.data }))
  res.json(msg)
})

router.post('/send-button', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), to: z.string(), text: z.string(),
    buttons: z.array(z.object({ id: z.string(), displayText: z.string() })),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'BUTTON', content: { text: parsed.data.text, buttons: parsed.data.buttons },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'BUTTON', ...parsed.data }))
  res.json(msg)
})

export default router
