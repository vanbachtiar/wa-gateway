import { Router } from 'express'
import { z } from 'zod'
import Redis from 'ioredis'
import * as sessionService from '../../services/session.service'

const router = Router()
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

const createSchema = z.object({ name: z.string().min(1) })

router.get('/', async (req, res) => {
  const sessions = await sessionService.listSessions(req.user!.userId, req.user!.role)
  res.json(sessions)
})

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const session = await sessionService.createSession(req.user!.userId, parsed.data.name)
  res.status(201).json(session)
})

router.get('/:id', async (req, res) => {
  try {
    const session = await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
    res.json(session)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message })
  }
})

router.get('/:id/qr', async (req, res) => {
  try {
    const session = await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
    res.json({ qrCode: session.qrCode, status: session.status })
  } catch (err: any) {
    res.status(404).json({ error: err.message })
  }
})

router.post('/:id/connect', async (req, res) => {
  await redis.publish('wa:connect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Connect signal sent' })
})

router.post('/:id/disconnect', async (req, res) => {
  await redis.publish('wa:disconnect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Disconnect signal sent' })
})

router.put('/:id/settings', async (req, res) => {
  const session = await sessionService.updateSessionSettings(req.params.id, req.body)
  res.json(session)
})

router.delete('/:id', async (req, res) => {
  await sessionService.deleteSession(req.params.id)
  res.json({ message: 'Session deleted' })
})

export default router
