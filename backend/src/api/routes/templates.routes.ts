import { Router } from 'express'
import { z } from 'zod'
import prisma from '../../prisma'

const router = Router()

const schema = z.object({
  name: z.string().min(1),
  content: z.string().min(1),
  variables: z.array(z.string()).default([]),
})

router.get('/', async (req, res) => {
  const templates = await prisma.template.findMany({ where: { userId: req.user!.userId }, orderBy: { createdAt: 'desc' } })
  res.json(templates)
})

router.post('/', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const vars = parsed.data.content.match(/\{\{(\w+)\}\}/g)?.map(v => v.slice(2, -2)) ?? []
  const template = await prisma.template.create({
    data: { ...parsed.data, variables: vars, userId: req.user!.userId },
  })
  res.status(201).json(template)
})

router.put('/:id', async (req, res) => {
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  // Verify ownership before update
  const existing = await prisma.template.findFirst({ where: { id: req.params.id, userId: req.user!.userId } })
  if (!existing) { res.status(404).json({ error: 'Template not found' }); return }
  const template = await prisma.template.update({ where: { id: req.params.id }, data: parsed.data })
  res.json(template)
})

router.delete('/:id', async (req, res) => {
  // Verify ownership before delete
  const existing = await prisma.template.findFirst({ where: { id: req.params.id, userId: req.user!.userId } })
  if (!existing) { res.status(404).json({ error: 'Template not found' }); return }
  await prisma.template.delete({ where: { id: req.params.id } })
  res.json({ message: 'Deleted' })
})

export default router
