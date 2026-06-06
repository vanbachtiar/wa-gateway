import { FlowService } from '../services/flow.service'

jest.mock('../prisma', () => {
  const mockFlow = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  }
  const mockFlowConfig = {
    findUnique: jest.fn(),
    upsert: jest.fn(),
  }
  return {
    __esModule: true,
    default: { flow: mockFlow, flowConfig: mockFlowConfig },
    prisma: { flow: mockFlow, flowConfig: mockFlowConfig },
  }
})

import prisma from '../prisma'

const mockPrisma = prisma as any

describe('FlowService', () => {
  beforeEach(() => jest.clearAllMocks())

  describe('listBySession', () => {
    it('returns flows ordered by priority desc', async () => {
      const flows = [{ id: 'f1', priority: 10 }, { id: 'f2', priority: 0 }]
      ;(mockPrisma.flow.findMany as jest.Mock).mockResolvedValue(flows)
      const result = await FlowService.listBySession('sess1')
      expect(mockPrisma.flow.findMany).toHaveBeenCalledWith({
        where: { sessionId: 'sess1' },
        orderBy: { priority: 'desc' },
      })
      expect(result).toEqual(flows)
    })
  })

  describe('create', () => {
    it('creates a flow with default empty definition', async () => {
      const flow = { id: 'f1', name: 'Test', sessionId: 'sess1' }
      ;(mockPrisma.flow.create as jest.Mock).mockResolvedValue(flow)
      const result = await FlowService.create('sess1', 'Test')
      expect(mockPrisma.flow.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'sess1',
          name: 'Test',
          definition: { nodes: [], edges: [] },
        },
      })
      expect(result).toEqual(flow)
    })
  })

  describe('getConfig', () => {
    it('returns null when no config exists', async () => {
      ;(mockPrisma.flowConfig.findUnique as jest.Mock).mockResolvedValue(null)
      const result = await FlowService.getConfig('sess1')
      expect(result).toBeNull()
    })
  })

  describe('copyToSession', () => {
    it('throws when source flow not found', async () => {
      ;(mockPrisma.flow.findUnique as jest.Mock).mockResolvedValue(null)
      await expect(FlowService.copyToSession('nonexistent', 'sess2')).rejects.toThrow('Source flow not found')
    })
  })
})
