import { Router } from 'express'
import { z } from 'zod'
import { previewData } from '../../services/metabase.service'
import * as queueService from '../../services/queue.service'
import prisma from '../../prisma'

const router = Router()

router.post('/preview', async (req, res) => {
  const schema = z.object({ url: z.string().url() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Invalid URL' }); return }
  try {
    const data = await previewData(parsed.data.url)
    res.json(data)
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

const createSchema = z.object({
  sessionId: z.string(),
  name: z.string().min(1),
  scheduleType: z.enum(['IMMEDIATE', 'SCHEDULED', 'RECURRING']),
  scheduledAt: z.string().datetime().optional(),
  cronExpr: z.string().optional(),
  content: z.object({
    metabaseUrl: z.string().url(),
    recipientType: z.enum(['PHONE', 'GROUP']),
    recipientColumn: z.string().min(1),
    useTemplate: z.boolean(),
    messageTemplate: z.string().default(''),
    message: z.string().default(''),
  }),
})

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const { scheduleType, scheduledAt, cronExpr, sessionId, name, content } = parsed.data
  try {
    const session = await prisma.session.findUnique({ where: { id: sessionId } })
    if (!session) { res.status(404).json({ error: 'Session not found' }); return }
    if (req.user!.role !== 'ADMIN' && session.userId !== req.user!.userId) {
      res.status(403).json({ error: 'Forbidden' }); return
    }
    const job = await queueService.createMetabaseJob({
      sessionId,
      name,
      content,
      scheduleType,
      scheduledAt: scheduleType === 'SCHEDULED' && scheduledAt ? new Date(scheduledAt) : undefined,
      cronExpr: scheduleType === 'RECURRING' ? cronExpr : undefined,
    })
    res.status(201).json(job)
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

router.get('/', async (req, res) => {
  const { page = '1', limit = '20' } = req.query as Record<string, string>
  const where: any = { type: 'METABASE' }
  if (req.user!.role !== 'ADMIN') {
    where.session = { userId: req.user!.userId }
  }
  const skip = (Number(page) - 1) * Number(limit)
  const [jobs, total] = await Promise.all([
    prisma.queueJob.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: { session: { select: { name: true } } },
    }),
    prisma.queueJob.count({ where }),
  ])
  res.json({ jobs, total })
})

export default router
