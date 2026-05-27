import prisma from '../prisma'

export async function createMessage(data: {
  sessionId: string
  to: string
  type: string
  content: object
  queueJobId?: string
}) {
  return prisma.message.create({ data: data as any })
}

export async function updateMessageStatus(id: string, status: string, error?: string) {
  return prisma.message.update({
    where: { id },
    data: { status: status as any, sentAt: status === 'SENT' ? new Date() : undefined, error },
  })
}

export async function listMessages(sessionId?: string, status?: string, limit = 50, page = 1) {
  const where: Record<string, any> = {}
  if (sessionId) where.sessionId = sessionId
  if (status) where.status = status
  const skip = (page - 1) * limit
  const [messages, total] = await Promise.all([
    prisma.message.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.message.count({ where }),
  ])
  return { messages, total, page, limit }
}
