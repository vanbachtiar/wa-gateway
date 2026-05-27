import cron from 'node-cron'
import prisma from '../../prisma'
import { messageQueue } from '../../services/queue.service'

export async function startScheduler() {
  // Every minute: check for recurring jobs
  cron.schedule('* * * * *', async () => {
    const recurringJobs = await prisma.queueJob.findMany({
      where: { type: 'RECURRING', status: { in: ['PENDING', 'DONE'] }, cronExpr: { not: null } },
    })

    for (const job of recurringJobs) {
      if (job.cronExpr && cron.validate(job.cronExpr)) {
        await messageQueue.add('send', { queueJobId: job.id, content: job.content ?? {} })
        await prisma.queueJob.update({ where: { id: job.id }, data: { status: 'RUNNING' } })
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
