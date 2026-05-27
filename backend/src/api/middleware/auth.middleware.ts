import { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../../utils/token'
import prisma from '../../prisma'
import { hashApiKey } from '../../services/auth.service'

declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; role: string; email: string }
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string | undefined
  if (apiKey) {
    const hash = hashApiKey(apiKey)
    const key = await prisma.apiKey.findFirst({ where: { keyHash: hash }, include: { user: true } })
    if (!key || key.user.status !== 'ACTIVE') {
      res.status(401).json({ error: 'Invalid API key' })
      return
    }
    await prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } })
    req.user = { userId: key.user.id, role: key.user.role, email: key.user.email }
    return next()
  }

  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  try {
    const token = authHeader.slice(7)
    req.user = verifyAccessToken(token)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
