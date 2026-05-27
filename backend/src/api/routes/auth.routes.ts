import { Router } from 'express'
import { z } from 'zod'
import * as authService from '../../services/auth.service'

const router = Router()

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
})

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() })
    return
  }
  try {
    const result = await authService.login(parsed.data.email, parsed.data.password)
    res.json(result)
  } catch (err: any) {
    res.status(401).json({ error: err.message })
  }
})

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() })
    return
  }
  try {
    const user = await authService.register(parsed.data.name, parsed.data.email, parsed.data.password)
    res.status(201).json({ message: 'Registration submitted. Awaiting admin approval.', user })
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body
  if (!refreshToken) {
    res.status(400).json({ error: 'refreshToken required' })
    return
  }
  try {
    const tokens = await authService.refreshTokens(refreshToken)
    res.json(tokens)
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' })
  }
})

router.post('/logout', (_req, res) => {
  res.json({ message: 'Logged out' })
})

export default router
