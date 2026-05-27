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
  try {
    await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message }); return
  }
  await redis.publish('wa:connect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Connect signal sent' })
})

router.post('/:id/disconnect', async (req, res) => {
  try {
    await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message }); return
  }
  await redis.publish('wa:disconnect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Disconnect signal sent' })
})

router.put('/:id/settings', async (req, res) => {
  try {
    await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message }); return
  }
  const settingsSchema = z.object({
    rateLimitPerHour: z.number().min(1).max(1000).optional(),
    rateLimitPerDay: z.number().min(1).max(5000).optional(),
    delayMinMs: z.number().min(500).max(60000).optional(),
    delayMaxMs: z.number().min(1000).max(120000).optional(),
    warmupEnabled: z.boolean().optional(),
    warmupCurrentDay: z.number().min(1).max(30).optional(),
    warmupDailyMax: z.number().min(1).max(500).optional(),
    warmupIncrement: z.number().min(1).max(100).optional(),
    randomizeText: z.boolean().optional(),
  })
  const parsed = settingsSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const session = await sessionService.updateSessionSettings(req.params.id, parsed.data)
  res.json(session)
})

router.delete('/:id', async (req, res) => {
  try {
    await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message }); return
  }
  await sessionService.deleteSession(req.params.id)
  res.json({ message: 'Session deleted' })
})

export default router
