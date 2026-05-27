import prisma from '../prisma'

const DEFAULT_SETTINGS = {
  rateLimitPerHour: 50,
  rateLimitPerDay: 300,
  delayMinMs: 3000,
  delayMaxMs: 8000,
  warmupEnabled: false,
  warmupCurrentDay: 1,
  warmupDailyMax: 20,
  warmupIncrement: 20,
  randomizeText: false,
}

export async function listSessions(userId: string, role: string) {
  if (role === 'ADMIN') return prisma.session.findMany({ include: { user: { select: { name: true, email: true } } } })
  return prisma.session.findMany({ where: { userId } })
}

export async function createSession(userId: string, name: string) {
  const authDataPath = `${userId}_${Date.now()}`
  return prisma.session.create({
    data: { name, userId, authDataPath, settings: DEFAULT_SETTINGS },
  })
}

export async function getSession(id: string, userId: string, role: string) {
  const session = await prisma.session.findUnique({ where: { id } })
  if (!session) throw new Error('Session not found')
  if (role !== 'ADMIN' && session.userId !== userId) throw new Error('Forbidden')
  return session
}

export async function updateSessionSettings(id: string, settings: object) {
  return prisma.session.update({ where: { id }, data: { settings } })
}

export async function deleteSession(id: string) {
  return prisma.session.delete({ where: { id } })
}

export async function setQrCode(id: string, qrCode: string | null) {
  return prisma.session.update({ where: { id }, data: { qrCode, status: qrCode ? 'CONNECTING' : 'DISCONNECTED' } })
}

export async function setSessionConnected(id: string, phoneNumber: string) {
  return prisma.session.update({ where: { id }, data: { status: 'CONNECTED', phoneNumber, qrCode: null } })
}

export async function setSessionDisconnected(id: string) {
  return prisma.session.update({ where: { id }, data: { status: 'DISCONNECTED', qrCode: null } })
}
