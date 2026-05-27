import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const prisma = new PrismaClient()

async function main() {
  const existing = await prisma.user.findFirst({ where: { role: 'ADMIN' } })
  if (existing) {
    console.log('Admin already exists, skipping seed.')
    return
  }

  const passwordHash = await bcrypt.hash('admin123', 12)
  const admin = await prisma.user.create({
    data: {
      name: 'Administrator',
      email: 'admin@wagateway.local',
      passwordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  })

  const rawKey = `wak_${crypto.randomBytes(32).toString('hex')}`
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex')
  const keyPreview = `${rawKey.slice(0, 8)}...${rawKey.slice(-4)}`

  await prisma.apiKey.create({
    data: { userId: admin.id, keyHash, keyPreview },
  })

  console.log('✅ Admin created: admin@wagateway.local / admin123')
  console.log(`🔑 API Key (save this): ${rawKey}`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
