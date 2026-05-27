import bcrypt from 'bcryptjs'
import prisma from '../prisma'

export async function listUsers() {
  return prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, status: true, createdAt: true } })
}

export async function getUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, status: true } })
}

export async function updateUser(id: string, data: { name?: string; password?: string }) {
  const update: Record<string, string> = {}
  if (data.name) update.name = data.name
  if (data.password) update.passwordHash = await bcrypt.hash(data.password, 12)
  return prisma.user.update({ where: { id }, data: update, select: { id: true, name: true, email: true } })
}

export async function setUserStatus(id: string, status: 'ACTIVE' | 'BANNED') {
  return prisma.user.update({ where: { id }, data: { status } })
}
