import cron from 'node-cron'
import * as cronParser from 'cron-parser'
import prisma from '../../prisma'
import { messageQueue } from '../../services/queue.service'

export async function startScheduler() {
  cron.schedule('* * * * *', async () => {
    const recurringJobs = await prisma.queueJob.findMany({
      where: { type: { in: ['RECURRING', 'METABASE'] }, status: { in: ['PENDING', 'DONE'] }, cronExpr: { not: null } },
    })

    const now = new Date()
    for (const job of recurringJobs) {
      if (!job.cronExpr || !cron.validate(job.cronExpr)) continue
      try {
        const interval = cronParser.parseExpression(job.cronExpr)
        const prev = interval.prev().toDate()
        const diffMs = now.getTime() - prev.getTime()
        if (diffMs < 60000) {
          await messageQueue.add('send', { queueJobId: job.id, content: job.content ?? {} })
          await prisma.queueJob.update({ where: { id: job.id }, data: { status: 'RUNNING' } })
        }
      } catch {
        // skip invalid cron expressions
      }
    }
  })

  // Every midnight: advance warmup day counters for all sessions
  cron.schedule('0 0 * * *', async () => {
    const sessions = await prisma.session.findMany()
    for (const session of sessions) {
      const settings = session.settings as Record<string, any>
      if (settings.warmupEnabled && settings.warmupCurrentDay < 30) {
        await prisma.session.update({
          where: { id: session.id },
          data: { settings: { ...settings, warmupCurrentDay: settings.warmupCurrentDay + 1 } },
        })
      }
    }
  })

  console.log('Scheduler started')
}
