import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import prisma from '../prisma'
import { signAccessToken, signRefreshToken, verifyRefreshToken, TokenPayload } from '../utils/token'

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.status !== 'ACTIVE') throw new Error('Invalid credentials')

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) throw new Error('Invalid credentials')

  const payload: TokenPayload = { userId: user.id, role: user.role, email: user.email }
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }
}

export async function register(name: string, email: string, password: string) {
  const exists = await prisma.user.findUnique({ where: { email } })
  if (exists) throw new Error('Email already registered')

  const passwordHash = await bcrypt.hash(password, 12)
  return prisma.user.create({
    data: { name, email, passwordHash },
    select: { id: true, name: true, email: true, role: true, status: true },
  })
}

export async function refreshTokens(token: string) {
  const payload = verifyRefreshToken(token)
  const user = await prisma.user.findUnique({ where: { id: payload.userId } })
  if (!user || user.status !== 'ACTIVE') throw new Error('User not active')

  const newPayload: TokenPayload = { userId: user.id, role: user.role, email: user.email }
  return {
    accessToken: signAccessToken(newPayload),
    refreshToken: signRefreshToken(newPayload),
  }
}

export function generateApiKey(): { raw: string; hash: string; preview: string } {
  const raw = `wak_${crypto.randomBytes(32).toString('hex')}`
  const hash = crypto.createHash('sha256').update(raw).digest('hex')
  const preview = `${raw.slice(0, 8)}...${raw.slice(-4)}`
  return { raw, hash, preview }
}

export function hashApiKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}
