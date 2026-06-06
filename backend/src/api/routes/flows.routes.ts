import { Router, Request, Response } from 'express'
import { Prisma } from '@prisma/client'
import { FlowService } from '../../services/flow.service'
import * as sessionService from '../../services/session.service'

const router = Router()

// Helper to verify session ownership
async function checkSessionOwnership(sessionId: string, userId: string, role: string): Promise<boolean> {
  try {
    await sessionService.getSession(sessionId, userId, role)
    return true
  } catch {
    return false
  }
}

// IMPORTANT: /config/:sessionId MUST be registered before /:id
router.get('/config/:sessionId', async (req: Request, res: Response) => {
  try {
    const sessionId = req.params['sessionId'] as string
    if (!(await checkSessionOwnership(sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const config = await FlowService.getConfig(sessionId)
    res.json(config)
  } catch (err) {
    res.status(500).json({ error: 'Failed to get config' })
  }
})

router.put('/config/:sessionId', async (req: Request, res: Response) => {
  try {
    const sessionId = req.params['sessionId'] as string
    if (!(await checkSessionOwnership(sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const config = await FlowService.upsertConfig(sessionId, req.body)
    res.json(config)
  } catch (err) {
    res.status(500).json({ error: 'Failed to update config' })
  }
})

router.get('/', async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.query
    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ error: 'sessionId required' })
    }
    if (!(await checkSessionOwnership(sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const flows = await FlowService.listBySession(sessionId)
    res.json(flows)
  } catch (err) {
    res.status(500).json({ error: 'Failed to list flows' })
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const { sessionId, name } = req.body
    if (!sessionId || !name) {
      return res.status(400).json({ error: 'sessionId and name required' })
    }
    if (!(await checkSessionOwnership(sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const flow = await FlowService.create(sessionId, name)
    res.status(201).json(flow)
  } catch (err) {
    res.status(500).json({ error: 'Failed to create flow' })
  }
})

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const flow = await FlowService.getById(req.params['id'] as string)
    if (!flow) return res.status(404).json({ error: 'Flow not found' })
    if (!(await checkSessionOwnership(flow.sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    res.json(flow)
  } catch (err) {
    res.status(500).json({ error: 'Failed to get flow' })
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const flow = await FlowService.getById(req.params['id'] as string)
    if (!flow) return res.status(404).json({ error: 'Flow not found' })
    if (!(await checkSessionOwnership(flow.sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const updated = await FlowService.update(req.params['id'] as string, req.body)
    res.json(updated)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return res.status(404).json({ error: 'Flow not found' })
    }
    res.status(500).json({ error: 'Failed to update flow' })
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const flow = await FlowService.getById(req.params['id'] as string)
    if (!flow) return res.status(404).json({ error: 'Flow not found' })
    if (!(await checkSessionOwnership(flow.sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    await FlowService.delete(req.params['id'] as string)
    res.status(204).end()
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return res.status(404).json({ error: 'Flow not found' })
    }
    res.status(500).json({ error: 'Failed to delete flow' })
  }
})

router.post('/:id/copy', async (req: Request, res: Response) => {
  try {
    const { targetSessionId } = req.body
    if (!targetSessionId) {
      return res.status(400).json({ error: 'targetSessionId required' })
    }
    // Check ownership of source flow's session
    const sourceFlow = await FlowService.getById(req.params['id'] as string)
    if (!sourceFlow) return res.status(404).json({ error: 'Source flow not found' })
    if (!(await checkSessionOwnership(sourceFlow.sessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    // Check ownership of target session
    if (!(await checkSessionOwnership(targetSessionId, req.user!.userId, req.user!.role))) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    const flow = await FlowService.copyToSession(req.params['id'] as string, targetSessionId)
    res.status(201).json(flow)
  } catch (err) {
    if (err instanceof Error && err.message === 'Source flow not found') {
      return res.status(404).json({ error: err.message })
    }
    res.status(500).json({ error: 'Failed to copy flow' })
  }
})

export default router
