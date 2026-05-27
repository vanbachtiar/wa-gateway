import { Router } from 'express'
import Redis from 'ioredis'
import prisma from '../../prisma'

const router = Router({ mergeParams: true })
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

router.get('/:sessionId/groups', async (req, res) => {
  const groups = await prisma.waGroup.findMany({ where: { sessionId: req.params.sessionId }, orderBy: { name: 'asc' } })
  res.json(groups)
})

router.post('/:sessionId/groups/sync', async (req, res) => {
  await redis.publish('wa:sync-groups', JSON.stringify({ sessionId: req.params.sessionId }))
  res.json({ message: 'Group sync started' })
})

export default router
