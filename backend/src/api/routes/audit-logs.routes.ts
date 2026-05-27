import { Router } from 'express'
import prisma from '../../prisma'
import { adminOnly } from '../middleware/admin.middleware'

const router = Router()

router.get('/', adminOnly, async (req, res) => {
  const { page = '1', limit = '50', userId, action, from, to } = req.query as Record<string, string>
  const skip = (Number(page) - 1) * Number(limit)

  const where: Record<string, any> = {}
  if (userId) where.userId = userId
  if (action) where.action = { contains: action, mode: 'insensitive' }
  if (from || to) where.createdAt = {
    ...(from ? { gte: new Date(from) } : {}),
    ...(to ? { lte: new Date(to) } : {}),
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where, skip, take: Number(limit), orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ])
  res.json({ logs, total, page: Number(page), limit: Number(limit) })
})

export default router
