import { Router } from 'express'
import { z } from 'zod'
import axios from 'axios'
import prisma from '../../prisma'

const router = Router({ mergeParams: true })

const schema = z.object({
  url: z.string().url(),
  events: z.array(z.enum(['message', 'connected', 'disconnected'])),
  secret: z.string().optional(),
  isActive: z.boolean().default(true),
})

router.get('/:sessionId/webhooks', async (req, res) => {
  const hooks = await prisma.webhook.findMany({ where: { sessionId: req.params.sessionId } })
  res.json(hooks)
})

router.post('/:sessionId/webhooks', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const hook = await prisma.webhook.create({ data: { ...parsed.data, sessionId: req.params.sessionId } })
  res.status(201).json(hook)
})

router.put('/:sessionId/webhooks/:wid', async (req, res) => {
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const hook = await prisma.webhook.update({ where: { id: req.params.wid }, data: parsed.data })
  res.json(hook)
})

router.delete('/:sessionId/webhooks/:wid', async (req, res) => {
  await prisma.webhook.delete({ where: { id: req.params.wid } })
  res.json({ message: 'Deleted' })
})

router.post('/:sessionId/webhooks/:wid/test', async (req, res) => {
  const hook = await prisma.webhook.findUnique({ where: { id: req.params.wid } })
  if (!hook) { res.status(404).json({ error: 'Webhook not found' }); return }
  try {
    await axios.post(hook.url, { event: 'test', sessionId: req.params.sessionId, timestamp: new Date().toISOString() }, { timeout: 5000 })
    res.json({ message: 'Test payload sent' })
  } catch (err: any) {
    res.status(502).json({ error: `Webhook failed: ${err.message}` })
  }
})

export default router
