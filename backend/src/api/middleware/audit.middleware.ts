import { Request, Response, NextFunction } from 'express'
import prisma from '../../prisma'

const AUDIT_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']

export function auditMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (!AUDIT_METHODS.includes(req.method)) return next()

  const action = `${req.method} ${req.path}`
  const userId = req.user?.userId ?? null
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] ?? req.socket.remoteAddress ?? null

  prisma.auditLog
    .create({ data: { userId, action, ip, meta: req.body ?? null } })
    .catch(() => {})

  next()
}
