import Redis from 'ioredis'
import prisma from '../prisma'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

const STOP_KEYWORDS = ['stop', 'berhenti', 'unsubscribe', 'jangan', 'hapus', 'keluar', 'opt out']

export interface AntiBanSettings {
  rateLimitPerHour: number
  rateLimitPerDay: number
  delayMinMs: number
  delayMaxMs: number
  warmupEnabled: boolean
  warmupCurrentDay: number
  warmupDailyMax: number
  warmupIncrement: number
  randomizeText: boolean
}

export interface AntiBanResult {
  allowed: boolean
  delayMs: number
  reason?: string
}

export class AntiBanEngine {
  getRandomDelay(minMs: number, maxMs: number): number {
    return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs
  }

  async check(sessionId: string, settings: AntiBanSettings): Promise<AntiBanResult> {
    const hourKey = `rate:hour:${sessionId}`
    const dayKey = `rate:day:${sessionId}`

    const [hourCount, dayCount] = await Promise.all([
      redis.get(hourKey).then(v => Number(v ?? 0)),
      redis.get(dayKey).then(v => Number(v ?? 0)),
    ])

    if (settings.warmupEnabled) {
      const quota = Math.min(
        settings.warmupDailyMax + (settings.warmupCurrentDay - 1) * settings.warmupIncrement,
        settings.rateLimitPerDay
      )
      if (dayCount >= quota) {
        return { allowed: false, delayMs: 0, reason: 'warmup_quota' }
      }
    }

    if (hourCount >= settings.rateLimitPerHour) {
      return { allowed: false, delayMs: 0, reason: 'rate_limit_hour' }
    }

    if (dayCount >= settings.rateLimitPerDay) {
      return { allowed: false, delayMs: 0, reason: 'rate_limit_day' }
    }

    return { allowed: true, delayMs: this.getRandomDelay(settings.delayMinMs, settings.delayMaxMs) }
  }

  async recordSent(sessionId: string): Promise<void> {
    const hourKey = `rate:hour:${sessionId}`
    const dayKey = `rate:day:${sessionId}`

    const [hourTtl, dayTtl] = await Promise.all([redis.ttl(hourKey), redis.ttl(dayKey)])

    await redis.incr(hourKey)
    if (hourTtl < 0) await redis.expire(hourKey, 3600)

    await redis.incr(dayKey)
    if (dayTtl < 0) await redis.expire(dayKey, 86400)
  }

  async isBlacklisted(sessionId: string, phone: string): Promise<boolean> {
    const entry = await prisma.phoneBlacklist.findFirst({ where: { sessionId, phone } })
    return entry !== null
  }

  async addToBlacklist(sessionId: string, phone: string, reason: string): Promise<void> {
    await prisma.phoneBlacklist.upsert({
      where: { sessionId_phone: { sessionId, phone } },
      update: { reason },
      create: { sessionId, phone, reason },
    })
  }

  isStopKeyword(message: string): boolean {
    const lower = message.toLowerCase().trim()
    return STOP_KEYWORDS.some(kw => lower.includes(kw))
  }

  sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

export const antiBanEngine = new AntiBanEngine()
