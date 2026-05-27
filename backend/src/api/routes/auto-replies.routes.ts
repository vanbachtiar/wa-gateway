import { Router } from 'express'
import { z } from 'zod'
import prisma from '../../prisma'
import * as sessionService from '../../services/session.service'

const router = Router({ mergeParams: true })

const schema = z.object({
  triggerKeyword: z.string().min(1),
  matchType: z.enum(['EXACT', 'CONTAINS', 'REGEX']),
  responseContent: z.string().min(1),
  isActive: z.boolean().default(true),
})

// Helper to verify session ownership
async function checkSessionOwnership(sessionId: string, userId: string, role: string): Promise<boolean> {
  try {
    await sessionService.getSession(sessionId, userId, role)
    return true
  } catch {
    return false
  }
}

router.get('/:sessionId/auto-replies', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  const rules = await prisma.autoReply.findMany({ where: { sessionId: req.params.sessionId }, orderBy: { createdAt: 'desc' } })
  res.json(rules)
})

router.post('/:sessionId/auto-replies', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const rule = await prisma.autoReply.create({ data: { ...parsed.data, sessionId: req.params.sessionId } })
  res.status(201).json(rule)
})

router.put('/:sessionId/auto-replies/:ruleId', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const rule = await prisma.autoReply.update({ where: { id: req.params.ruleId }, data: parsed.data })
  res.json(rule)
})

router.delete('/:sessionId/auto-replies/:ruleId', async (req, res) => {
  if (!(await checkSessionOwnership(req.params.sessionId, req.user!.userId, req.user!.role))) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  await prisma.autoReply.delete({ where: { id: req.params.ruleId } })
  res.json({ message: 'Deleted' })
})

export default router
