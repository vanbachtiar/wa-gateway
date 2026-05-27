import { Router } from 'express'
import { z } from 'zod'
import fs from 'fs'
import { uploadCsv } from '../middleware/upload.middleware'
import * as queueService from '../../services/queue.service'
import prisma from '../../prisma'

const router = Router()

const recipientSchema = z.array(z.object({
  phone: z.string(),
  variables: z.record(z.string()).default({}),
}))

async function checkQueueJobOwnership(jobId: string, userId: string, role: string) {
  const job = await prisma.queueJob.findUnique({ where: { id: jobId }, include: { session: true } })
  if (!job) return null
  if (role !== 'ADMIN' && job.session.userId !== userId) return null
  return job
}

router.get('/', async (req, res) => {
  const { sessionId, status, page = '1', limit = '20' } = req.query as Record<string, string>
  const result = await queueService.listJobs(sessionId, status, Number(page), Number(limit))
  res.json(result)
})

router.post('/scheduled', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), name: z.string(),
    scheduledAt: z.string().datetime(),
    recipients: recipientSchema,
    content: z.object({ message: z.string() }),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const job = await queueService.createScheduledJob({ ...parsed.data, scheduledAt: new Date(parsed.data.scheduledAt) })
  res.status(201).json(job)
})

router.post('/blast', uploadCsv, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), name: z.string(), message: z.string() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Missing required fields or CSV file' }); return }

  let recipients: Array<{ phone: string; variables: Record<string, string> }>
  try {
    const csv = fs.readFileSync(req.file.path, 'utf-8')
    const lines = csv.trim().split('\n').slice(1)
    recipients = lines
      .map(line => ({ phone: line.split(',')[0].trim().replace(/\D/g, ''), variables: {} as Record<string, string> }))
      .filter(r => r.phone.length >= 8)
  } catch (err: any) {
    res.status(400).json({ error: 'Failed to parse CSV file' })
    return
  } finally {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path)
    }
  }

  const job = await queueService.createBlastJob({
    sessionId: parsed.data.sessionId,
    name: parsed.data.name,
    recipients,
    content: { message: parsed.data.message },
  })
  res.status(201).json(job)
})

router.post('/recurring', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), name: z.string(), cronExpr: z.string(),
    recipients: recipientSchema,
    content: z.object({ message: z.string() }),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const job = await queueService.createRecurringJob(parsed.data)
  res.status(201).json(job)
})

router.get('/:id', async (req, res) => {
  const job = await prisma.queueJob.findUnique({ where: { id: req.params.id } })
  if (!job) { res.status(404).json({ error: 'Not found' }); return }
  res.json(job)
})

router.post('/:id/pause', async (req, res) => {
  const job = await checkQueueJobOwnership(req.params.id, req.user!.userId, req.user!.role)
  if (!job) { res.status(404).json({ error: 'Not found' }); return }
  const updated = await queueService.pauseJob(req.params.id)
  res.json(updated)
})

router.delete('/:id', async (req, res) => {
  const job = await checkQueueJobOwnership(req.params.id, req.user!.userId, req.user!.role)
  if (!job) { res.status(404).json({ error: 'Not found' }); return }
  await queueService.deleteJob(req.params.id)
  res.json({ message: 'Deleted' })
})

export default router
