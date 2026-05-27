jest.mock('../prisma', () => {
  const mockPhoneBlacklist = {
    findFirst: jest.fn(),
    upsert: jest.fn(),
  }
  return {
    __esModule: true,
    default: { phoneBlacklist: mockPhoneBlacklist },
    prisma: { phoneBlacklist: mockPhoneBlacklist },
  }
})

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
    get: jest.fn().mockResolvedValue('0'),
    ttl: jest.fn().mockResolvedValue(3600),
  }))
})

import prisma from '../prisma'
import { AntiBanEngine } from '../utils/anti-ban'

// prisma is the default export: { phoneBlacklist: { findFirst, upsert } }
const mockPrisma = prisma as any

const defaultSettings = {
  rateLimitPerHour: 50,
  rateLimitPerDay: 300,
  delayMinMs: 1000,
  delayMaxMs: 3000,
  warmupEnabled: false,
  warmupCurrentDay: 1,
  warmupDailyMax: 20,
  warmupIncrement: 20,
  randomizeText: false,
}

test('getRandomDelay returns value in range', () => {
  const engine = new AntiBanEngine()
  for (let i = 0; i < 100; i++) {
    const delay = engine.getRandomDelay(1000, 3000)
    expect(delay).toBeGreaterThanOrEqual(1000)
    expect(delay).toBeLessThanOrEqual(3000)
  }
})

test('isBlacklisted returns true when found', async () => {
  mockPrisma.phoneBlacklist.findFirst.mockResolvedValue({ id: '1', phone: '081234' })
  const engine = new AntiBanEngine()
  const result = await engine.isBlacklisted('sess1', '081234')
  expect(result).toBe(true)
})

test('isBlacklisted returns false when not found', async () => {
  mockPrisma.phoneBlacklist.findFirst.mockResolvedValue(null)
  const engine = new AntiBanEngine()
  const result = await engine.isBlacklisted('sess1', '099999')
  expect(result).toBe(false)
})

test('isStopKeyword detects stop words', () => {
  const engine = new AntiBanEngine()
  expect(engine.isStopKeyword('stop')).toBe(true)
  expect(engine.isStopKeyword('STOP')).toBe(true)
  expect(engine.isStopKeyword('berhenti dong')).toBe(true)
  expect(engine.isStopKeyword('halo apa kabar')).toBe(false)
})
