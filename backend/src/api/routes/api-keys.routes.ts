import { Router } from 'express'
import prisma from '../../prisma'
import { generateApiKey } from '../../services/auth.service'

const router = Router()

router.get('/', async (req, res) => {
  const keys = await prisma.apiKey.findMany({
    where: { userId: req.user!.userId },
    select: { id: true, keyPreview: true, createdAt: true, lastUsedAt: true },
  })
  res.json(keys)
})

router.post('/regenerate', async (req, res) => {
  const { raw, hash, preview } = generateApiKey()
  await prisma.apiKey.deleteMany({ where: { userId: req.user!.userId } })
  const key = await prisma.apiKey.create({
    data: { userId: req.user!.userId, keyHash: hash, keyPreview: preview },
  })
  res.json({ id: key.id, key: raw, preview, message: 'Save this key — it will not be shown again' })
})

export default router
