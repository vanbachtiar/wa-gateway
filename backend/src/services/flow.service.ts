import prisma from '../prisma'
import { Prisma } from '@prisma/client'
import { FlowDefinition } from '../types/flow.types'

export const FlowService = {
  async listBySession(sessionId: string) {
    return prisma.flow.findMany({
      where: { sessionId },
      orderBy: { priority: 'desc' },
    })
  },

  async getById(id: string) {
    return prisma.flow.findUnique({ where: { id } })
  },

  async create(sessionId: string, name: string) {
    return prisma.flow.create({
      data: {
        sessionId,
        name,
        definition: { nodes: [], edges: [] } as unknown as Prisma.InputJsonValue,
      },
    })
  },

  async update(id: string, data: {
    name?: string
    definition?: FlowDefinition
    isActive?: boolean
    priority?: number
  }) {
    const { definition, ...rest } = data
    return prisma.flow.update({
      where: { id },
      data: {
        ...rest,
        ...(definition !== undefined && {
          definition: definition as unknown as Prisma.InputJsonValue,
        }),
      },
    })
  },

  async delete(id: string) {
    return prisma.flow.delete({ where: { id } })
  },

  async copyToSession(sourceId: string, targetSessionId: string) {
    const source = await prisma.flow.findUnique({ where: { id: sourceId } })
    if (!source) throw new Error('Source flow not found')
    return prisma.flow.create({
      data: {
        sessionId: targetSessionId,
        name: `${source.name} (copy)`,
        definition: source.definition as unknown as Prisma.InputJsonValue,
        isActive: false,
      },
    })
  },

  async getConfig(sessionId: string) {
    return prisma.flowConfig.findUnique({ where: { sessionId } })
  },

  async upsertConfig(sessionId: string, data: {
    stateTimeoutMinutes?: number
    fallbackMessage?: string | null
  }) {
    return prisma.flowConfig.upsert({
      where: { sessionId },
      create: { sessionId, ...data },
      update: data,
    })
  },
}
