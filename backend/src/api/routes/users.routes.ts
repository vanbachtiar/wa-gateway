import { Router } from 'express'
import { z } from 'zod'
import * as userService from '../../services/user.service'
import { adminOnly } from '../middleware/admin.middleware'

const router = Router()

router.get('/me', async (req, res) => {
  const user = await userService.getUser(req.user!.userId)
  res.json(user)
})

router.put('/me', async (req, res) => {
  const schema = z.object({ name: z.string().min(2).optional(), password: z.string().min(6).optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const user = await userService.updateUser(req.user!.userId, parsed.data)
  res.json(user)
})

router.get('/', adminOnly, async (_req, res) => {
  const users = await userService.listUsers()
  res.json(users)
})

router.put('/:id/status', adminOnly, async (req, res) => {
  const schema = z.object({ status: z.enum(['ACTIVE', 'BANNED']) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const user = await userService.setUserStatus(req.params.id as string, parsed.data.status)
  res.json(user)
})

export default router
