import { Router } from 'express'
import Redis from 'ioredis'
import prisma from '../../prisma'
import * as sessionService from '../../services/session.service'

const router = Router({ mergeParams: true })
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

// Helper to verify session ownership
async function checkSessionOwnership(sessionId: string, userId: string, role: string): Promise<boolean> {
  try {
    await sessionService.getSession(sessionId, userId, role)
    return true
  } catch {
    return false
  }
}

router.get('/:sessionId/groups', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  const groups = await prisma.waGroup.findMany({ where: { sessionId: req.params.sessionId }, orderBy: { name: 'asc' } })
  res.json(groups)
})

router.post('/:sessionId/groups/sync', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  await redis.publish('wa:sync-groups', JSON.stringify({ sessionId: req.params.sessionId }))
  res.json({ message: 'Group sync started' })
})

export default router
