import { Queue, ConnectionOptions } from 'bullmq'
import prisma from '../prisma'

const connection: ConnectionOptions = { url: process.env.REDIS_URL ?? 'redis://localhost:6379', maxRetriesPerRequest: null }
export const messageQueue = new Queue('wa-messages', { connection })

export async function createScheduledJob(data: {
  sessionId: string; name: string; scheduledAt: Date
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  const delay = data.scheduledAt.getTime() - Date.now()
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'SCHEDULED',
      scheduledAt: data.scheduledAt,
      recipients: data.recipients,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
  const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: data.content }, { delay: Math.max(delay, 0) })
  await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  return job
}

export async function createBlastJob(data: {
  sessionId: string; name: string
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'BLAST',
      recipients: data.recipients,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
  const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: data.content })
  await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  return job
}

export async function createRecurringJob(data: {
  sessionId: string; name: string; cronExpr: string
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  return prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'RECURRING',
      cronExpr: data.cronExpr,
      recipients: data.recipients,
      content: data.content,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
}

export async function createMetabaseJob(data: {
  sessionId: string
  name: string
  scheduleType: 'IMMEDIATE' | 'SCHEDULED' | 'RECURRING'
  scheduledAt?: Date
  cronExpr?: string
  content: {
    metabaseUrl: string
    recipientType: 'PHONE' | 'GROUP'
    recipientColumn: string
    useTemplate: boolean
    messageTemplate: string
    message: string
  }
}) {
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'METABASE',
      scheduledAt: data.scheduledAt,
      cronExpr: data.cronExpr,
      recipients: [],
      content: data.content,
      total: 0,
      status: 'PENDING',
    },
  })

  if (data.scheduleType === 'IMMEDIATE') {
    const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: {} })
    await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  } else if (data.scheduleType === 'SCHEDULED' && data.scheduledAt) {
    const delay = data.scheduledAt.getTime() - Date.now()
    const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: {} }, { delay: Math.max(delay, 0) })
    await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  }
  // RECURRING: scheduler.job.ts picks it up via cronExpr

  return job
}

export async function listJobs(sessionId?: string, status?: string, page = 1, limit = 20) {
  const where: Record<string, any> = {}
  if (sessionId) where.sessionId = sessionId
  if (status) where.status = status
  const skip = (page - 1) * limit
  const [jobs, total] = await Promise.all([
    prisma.queueJob.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.queueJob.count({ where }),
  ])
  return { jobs, total, page, limit }
}

export async function pauseJob(id: string) {
  const job = await prisma.queueJob.findUnique({ where: { id } })
  if (job?.bullJobId) {
    const bullJob = await messageQueue.getJob(job.bullJobId)
    await bullJob?.remove()
  }
  return prisma.queueJob.update({ where: { id }, data: { status: 'PAUSED' } })
}

export async function deleteJob(id: string) {
  const job = await prisma.queueJob.findUnique({ where: { id } })
  if (job?.bullJobId) {
    const bullJob = await messageQueue.getJob(job.bullJobId)
    await bullJob?.remove()
  }
  return prisma.queueJob.delete({ where: { id } })
}
