import axios from 'axios'
import crypto from 'crypto'
import prisma from '../prisma'

export type WebhookEvent = 'message' | 'connected' | 'disconnected'

export async function dispatchWebhook(sessionId: string, event: WebhookEvent, data: object): Promise<void> {
  const hooks = await prisma.webhook.findMany({
    where: { sessionId, isActive: true },
  })

  const payload = { event, sessionId, data, timestamp: new Date().toISOString() }
  const payloadStr = JSON.stringify(payload)

  await Promise.allSettled(
    hooks
      .filter(h => (h.events as string[]).includes(event))
      .map(async (hook) => {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (hook.secret) {
          const sig = crypto.createHmac('sha256', hook.secret).update(payloadStr).digest('hex')
          headers['X-WA-Signature'] = sig
        }
        await axios.post(hook.url, payload, { headers, timeout: 5000 })
      })
  )
}
