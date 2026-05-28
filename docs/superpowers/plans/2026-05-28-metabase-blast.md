# Metabase Blast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Metabase Blast" feature that fetches data from a Metabase public question URL and sends WhatsApp messages (to phone numbers or WA Groups) with scheduling and per-row variable interpolation.

**Architecture:** Extend existing `QueueJob` model with a `METABASE` enum type. A new `metabase.service.ts` handles URL parsing, CSV fetching, and parsing. The existing BullMQ worker (`message.job.ts`) is extended to detect `type = METABASE` and build recipients from live Metabase data at runtime. All existing anti-ban, rate-limiting, and scheduling infrastructure is reused.

**Tech Stack:** Node.js 20, TypeScript, Express 5, Prisma 5, BullMQ, axios (already installed), React 18, Tailwind CSS v4

---

## File Map

**Create:**
- `backend/src/services/metabase.service.ts` — URL parsing, CSV fetch via axios, CSV parse, preview
- `backend/src/api/routes/metabase-blast.routes.ts` — preview, create, list endpoints
- `backend/src/__tests__/metabase.service.test.ts` — unit tests for service
- `frontend/src/api/metabase-blast.ts` — API client
- `frontend/src/pages/MetabaseBlast.tsx` — list view + 3-step create modal

**Modify:**
- `backend/prisma/schema.prisma` — add `METABASE` to `QueueType` enum
- `backend/src/services/queue.service.ts` — add `createMetabaseJob()`
- `backend/src/worker/jobs/scheduler.job.ts` — extend scheduler query to include METABASE recurring jobs
- `backend/src/worker/jobs/message.job.ts` — extend worker to handle METABASE type
- `backend/src/api/server.ts` — register metabase-blast routes
- `frontend/src/components/layout/Sidebar.tsx` — add Metabase Blast nav item
- `frontend/src/App.tsx` — add `/metabase-blast` route

---

## Task 1: Add METABASE to Prisma schema and run migration

**Files:**
- Modify: `backend/prisma/schema.prisma`

- [ ] **Step 1: Add METABASE to QueueType enum**

Open `backend/prisma/schema.prisma`. Find the `QueueType` enum and add `METABASE`:

```prisma
enum QueueType {
  SCHEDULED
  BLAST
  RECURRING
  API
  METABASE
}
```

- [ ] **Step 2: Run migration**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx prisma migrate dev --name add_metabase_queue_type
```

Expected output: `Your database is now in sync with your schema.`

- [ ] **Step 3: Verify generated client**

```bash
npx prisma generate
```

Expected: `Generated Prisma Client` with no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/prisma/schema.prisma backend/prisma/migrations/
git commit -m "feat: add METABASE to QueueType enum"
```

---

## Task 2: Create metabase.service.ts with tests

**Files:**
- Create: `backend/src/services/metabase.service.ts`
- Create: `backend/src/__tests__/metabase.service.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `backend/src/__tests__/metabase.service.test.ts`:

```typescript
jest.mock('axios')
import axios from 'axios'
import { extractCardUuid, parseCsv, previewData } from '../services/metabase.service'

const mockAxios = axios as jest.Mocked<typeof axios>

describe('extractCardUuid', () => {
  test('extracts UUID from valid public question URL', () => {
    const url = 'https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345'
    expect(extractCardUuid(url)).toBe('abc12345-1234-1234-1234-abcdef012345')
  })

  test('throws on dashboard URL', () => {
    expect(() => extractCardUuid('https://metabase.example.com/dashboard/1')).toThrow('Invalid Metabase public question URL')
  })

  test('throws on empty string', () => {
    expect(() => extractCardUuid('')).toThrow('Invalid Metabase public question URL')
  })
})

describe('parseCsv', () => {
  test('parses simple CSV into array of objects', () => {
    const csv = 'name,phone\nBudi,628111111111\nAni,628222222222'
    const result = parseCsv(csv)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ name: 'Budi', phone: '628111111111' })
    expect(result[1]).toEqual({ name: 'Ani', phone: '628222222222' })
  })

  test('handles quoted values containing commas', () => {
    const csv = 'name,address\nBudi,"Jl. Sudirman, No. 1"'
    const result = parseCsv(csv)
    expect(result[0].address).toBe('Jl. Sudirman, No. 1')
  })

  test('returns empty array when CSV has only header row', () => {
    expect(parseCsv('name,phone\n')).toHaveLength(0)
  })

  test('returns empty array for empty string', () => {
    expect(parseCsv('')).toHaveLength(0)
  })
})

describe('previewData', () => {
  test('returns columns and first 5 rows only', async () => {
    const rows = Array.from({ length: 10 }, (_, i) => `User${i},6281111111${i}`).join('\n')
    const csvData = `name,phone\n${rows}`
    mockAxios.get = jest.fn().mockResolvedValue({ data: csvData })

    const result = await previewData('https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345')
    expect(result.columns).toEqual(['name', 'phone'])
    expect(result.rows).toHaveLength(5)
    expect(result.rows[0]).toHaveProperty('name')
    expect(result.rows[0]).toHaveProperty('phone')
  })

  test('propagates fetch error', async () => {
    mockAxios.get = jest.fn().mockRejectedValue(new Error('Network error'))
    await expect(previewData('https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345'))
      .rejects.toThrow('Network error')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx jest src/__tests__/metabase.service.test.ts --no-coverage 2>&1 | tail -20
```

Expected: FAIL — `Cannot find module '../services/metabase.service'`

- [ ] **Step 3: Implement metabase.service.ts**

Create `backend/src/services/metabase.service.ts`:

```typescript
import axios from 'axios'

export function extractCardUuid(publicUrl: string): string {
  const match = publicUrl.match(/\/public\/question\/([a-f0-9-]{36})/)
  if (!match) throw new Error('Invalid Metabase public question URL. Expected: https://metabase.example.com/public/question/<uuid>')
  return match[1]
}

function parseRow(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  result.push(current.trim())
  return result
}

export function parseCsv(csv: string): Record<string, string>[] {
  const lines = csv.trim().split('\n').filter(Boolean)
  if (lines.length < 2) return []
  const headers = parseRow(lines[0])
  return lines.slice(1).map(line => {
    const values = parseRow(line)
    const row: Record<string, string> = {}
    headers.forEach((h, i) => { row[h] = values[i] ?? '' })
    return row
  })
}

export async function fetchCsv(publicUrl: string): Promise<string> {
  const uuid = extractCardUuid(publicUrl)
  const parsed = new URL(publicUrl)
  const csvUrl = `${parsed.protocol}//${parsed.host}/api/public/card/${uuid}/query/csv`
  const response = await axios.get<string>(csvUrl, { responseType: 'text', timeout: 30000 })
  return response.data
}

export async function previewData(publicUrl: string): Promise<{ columns: string[]; rows: Record<string, string>[] }> {
  const csv = await fetchCsv(publicUrl)
  const rows = parseCsv(csv)
  const columns = rows.length > 0 ? Object.keys(rows[0]) : []
  return { columns, rows: rows.slice(0, 5) }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx jest src/__tests__/metabase.service.test.ts --no-coverage 2>&1 | tail -20
```

Expected: PASS — all 8 tests green.

- [ ] **Step 5: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/src/services/metabase.service.ts backend/src/__tests__/metabase.service.test.ts
git commit -m "feat: add metabase.service with CSV fetch, parse, and preview"
```

---

## Task 3: Add createMetabaseJob to queue.service.ts

**Files:**
- Modify: `backend/src/services/queue.service.ts`

- [ ] **Step 1: Add createMetabaseJob function**

Open `backend/src/services/queue.service.ts`. After the existing `createRecurringJob` function (after line 66), add:

```typescript
export async function createMetabaseJob(data: {
  sessionId: string
  name: string
  scheduleType: 'IMMEDIATE' | 'SCHEDULED' | 'RECURRING'
  scheduledAt?: Date
  cronExpr?: string
  content: {
    metabaseUrl: string
    recipientType: 'PHONE' | 'GROUP'
    recipientColumn: string
    useTemplate: boolean
    messageTemplate: string
    message: string
  }
}) {
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'METABASE',
      scheduledAt: data.scheduledAt,
      cronExpr: data.cronExpr,
      recipients: [],
      content: data.content,
      total: 0,
      status: 'PENDING',
    },
  })

  if (data.scheduleType === 'IMMEDIATE') {
    const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: {} })
    await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  } else if (data.scheduleType === 'SCHEDULED' && data.scheduledAt) {
    const delay = data.scheduledAt.getTime() - Date.now()
    const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: {} }, { delay: Math.max(delay, 0) })
    await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  }
  // RECURRING: scheduler.job.ts picks it up via cronExpr

  return job
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output (no errors).

- [ ] **Step 3: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/src/services/queue.service.ts
git commit -m "feat: add createMetabaseJob to queue service"
```

---

## Task 4: Create metabase-blast.routes.ts and register in server.ts

**Files:**
- Create: `backend/src/api/routes/metabase-blast.routes.ts`
- Modify: `backend/src/api/server.ts`

- [ ] **Step 1: Create the routes file**

Create `backend/src/api/routes/metabase-blast.routes.ts`:

```typescript
import { Router } from 'express'
import { z } from 'zod'
import { previewData } from '../../services/metabase.service'
import * as queueService from '../../services/queue.service'
import prisma from '../../prisma'

const router = Router()

router.post('/preview', async (req, res) => {
  const schema = z.object({ url: z.string().url() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Invalid URL' }); return }
  try {
    const data = await previewData(parsed.data.url)
    res.json(data)
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

const createSchema = z.object({
  sessionId: z.string(),
  name: z.string().min(1),
  scheduleType: z.enum(['IMMEDIATE', 'SCHEDULED', 'RECURRING']),
  scheduledAt: z.string().datetime().optional(),
  cronExpr: z.string().optional(),
  content: z.object({
    metabaseUrl: z.string().url(),
    recipientType: z.enum(['PHONE', 'GROUP']),
    recipientColumn: z.string().min(1),
    useTemplate: z.boolean(),
    messageTemplate: z.string().default(''),
    message: z.string().default(''),
  }),
})

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const { scheduleType, scheduledAt, ...rest } = parsed.data
  try {
    const job = await queueService.createMetabaseJob({
      ...rest,
      scheduleType,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
    })
    res.status(201).json(job)
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

router.get('/', async (req, res) => {
  const { page = '1', limit = '20' } = req.query as Record<string, string>
  const where: any = { type: 'METABASE' }
  if (req.user!.role !== 'ADMIN') {
    where.session = { userId: req.user!.userId }
  }
  const skip = (Number(page) - 1) * Number(limit)
  const [jobs, total] = await Promise.all([
    prisma.queueJob.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: { session: { select: { name: true } } },
    }),
    prisma.queueJob.count({ where }),
  ])
  res.json({ jobs, total })
})

export default router
```

- [ ] **Step 2: Register route in server.ts**

Open `backend/src/api/server.ts`. After the existing `app.use('/api/v1/audit-logs', auditLogsRoutes)` line, add:

```typescript
import metabaseBlastRoutes from './routes/metabase-blast.routes'
```

Add this to the top imports block (after the last import), then add the route registration after the auditLogsRoutes line:

```typescript
app.use('/api/v1/metabase-blast', metabaseBlastRoutes)
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output.

- [ ] **Step 4: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/src/api/routes/metabase-blast.routes.ts backend/src/api/server.ts
git commit -m "feat: add metabase-blast API routes (preview, create, list)"
```

---

## Task 5: Extend scheduler.job.ts to include METABASE recurring jobs

**Files:**
- Modify: `backend/src/worker/jobs/scheduler.job.ts`

- [ ] **Step 1: Update the scheduler query**

Open `backend/src/worker/jobs/scheduler.job.ts`. Find the `findMany` call at line 8 and change `type: 'RECURRING'` to include METABASE:

**Before:**
```typescript
const recurringJobs = await prisma.queueJob.findMany({
  where: { type: 'RECURRING', status: { in: ['PENDING', 'DONE'] }, cronExpr: { not: null } },
})
```

**After:**
```typescript
const recurringJobs = await prisma.queueJob.findMany({
  where: { type: { in: ['RECURRING', 'METABASE'] }, status: { in: ['PENDING', 'DONE'] }, cronExpr: { not: null } },
})
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/src/worker/jobs/scheduler.job.ts
git commit -m "fix: extend scheduler to also run METABASE recurring jobs"
```

---

## Task 6: Extend message.job.ts to handle METABASE type

**Files:**
- Modify: `backend/src/worker/jobs/message.job.ts`

- [ ] **Step 1: Replace entire file with extended version**

Replace `backend/src/worker/jobs/message.job.ts` with:

```typescript
import { Worker, Job, ConnectionOptions } from 'bullmq'
import prisma from '../../prisma'
import { baileysManager } from '../wa/baileys-manager'
import { antiBanEngine, AntiBanSettings } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'
import { messageQueue } from '../../services/queue.service'
import { fetchCsv, parseCsv } from '../../services/metabase.service'

const connection: ConnectionOptions = { url: process.env.REDIS_URL ?? 'redis://localhost:6379', maxRetriesPerRequest: null }

function applyVariables(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`)
}

interface MetabaseJobContent {
  metabaseUrl: string
  recipientType: 'PHONE' | 'GROUP'
  recipientColumn: string
  useTemplate: boolean
  messageTemplate: string
  message: string
}

export function startMessageWorker() {
  const worker = new Worker(
    'wa-messages',
    async (job: Job) => {
      const { queueJobId, content } = job.data

      const queueJob = await prisma.queueJob.findUnique({ where: { id: queueJobId } })
      if (!queueJob) return

      const session = await prisma.session.findUnique({ where: { id: queueJob.sessionId } })
      if (!session) return

      await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'RUNNING' } })

      let recipients = queueJob.recipients as Array<{ phone: string; variables: Record<string, string> }>

      // For METABASE jobs: build recipients from fresh Metabase CSV data at runtime
      if (queueJob.type === 'METABASE') {
        const mc = queueJob.content as unknown as MetabaseJobContent
        const csv = await fetchCsv(mc.metabaseUrl)
        const rows = parseCsv(csv)

        if (mc.recipientType === 'GROUP') {
          const groups = await prisma.waGroup.findMany({ where: { sessionId: queueJob.sessionId } })
          const groupMap = new Map(groups.map(g => [g.name.toLowerCase(), g.groupJid]))
          recipients = rows
            .filter(row => row[mc.recipientColumn])
            .flatMap(row => {
              const jid = groupMap.get(row[mc.recipientColumn].toLowerCase())
              return jid ? [{ phone: jid, variables: row }] : []
            })
        } else {
          recipients = rows
            .filter(row => row[mc.recipientColumn])
            .map(row => ({
              phone: row[mc.recipientColumn].replace(/\D/g, ''),
              variables: row,
            }))
            .filter(r => r.phone.length >= 8)
        }

        await prisma.queueJob.update({ where: { id: queueJobId }, data: { total: recipients.length, progress: 0 } })
      }

      const settings = session.settings as unknown as AntiBanSettings
      let progress = queueJob.type === 'METABASE' ? 0 : queueJob.progress

      for (const recipient of recipients.slice(progress)) {
        const blacklisted = await antiBanEngine.isBlacklisted(session.id, recipient.phone)
        if (blacklisted) {
          progress++
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
          continue
        }

        const check = await antiBanEngine.check(session.id, settings)
        if (!check.allowed) {
          await messageQueue.add('send', { queueJobId, content }, { delay: 60000 })
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'PENDING' } })
          return
        }

        await antiBanEngine.sleep(check.delayMs)

        // Resolve message text: METABASE uses its own content fields, others use BullMQ payload content
        let text: string
        if (queueJob.type === 'METABASE') {
          const mc = queueJob.content as unknown as MetabaseJobContent
          text = mc.useTemplate
            ? applyVariables(mc.messageTemplate, recipient.variables)
            : mc.message
        } else {
          text = applyVariables((content as any).message ?? '', recipient.variables)
        }

        const msg = await prisma.message.create({
          data: {
            sessionId: session.id,
            to: recipient.phone,
            type: 'TEXT',
            content: { message: text },
            status: 'SENDING',
            queueJobId,
          },
        })

        try {
          await baileysManager.sendText(session.id, recipient.phone, text)
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'SENT', sentAt: new Date() } })
          await antiBanEngine.recordSent(session.id)
          await dispatchWebhook(session.id, 'message', { type: 'sent', to: recipient.phone })
        } catch (err: any) {
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'FAILED', error: err.message } })

          const failCount = await prisma.message.count({
            where: {
              sessionId: session.id, to: recipient.phone, status: 'FAILED',
              createdAt: { gte: new Date(Date.now() - 3600000) },
            },
          })
          if (failCount >= 3) {
            await antiBanEngine.addToBlacklist(session.id, recipient.phone, 'Repeated send failures')
          }
        }

        progress++
        await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
      }

      await prisma.queueJob.update({ where: { id: queueJobId }, data: { status: 'DONE' } })
    },
    { connection, concurrency: 1 }
  )

  worker.on('failed', async (job, err) => {
    if (job) {
      await prisma.queueJob.update({ where: { id: job.data.queueJobId }, data: { status: 'FAILED' } }).catch(() => {})
    }
    console.error('Job failed:', err.message)
  })

  return worker
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output.

- [ ] **Step 3: Run full test suite**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/backend
npx jest --no-coverage 2>&1 | tail -20
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add backend/src/worker/jobs/message.job.ts
git commit -m "feat: extend message worker to handle METABASE job type"
```

---

## Task 7: Create frontend API client

**Files:**
- Create: `frontend/src/api/metabase-blast.ts`

- [ ] **Step 1: Create the API client**

Create `frontend/src/api/metabase-blast.ts`:

```typescript
import client from './client'

export const metabaseBlastApi = {
  preview: (url: string) =>
    client.post('/metabase-blast/preview', { url }).then(r => r.data) as Promise<{ columns: string[]; rows: Record<string, string>[] }>,
  list: (params?: Record<string, string>) =>
    client.get('/metabase-blast', { params }).then(r => r.data),
  create: (data: object) =>
    client.post('/metabase-blast', data).then(r => r.data),
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/frontend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add frontend/src/api/metabase-blast.ts
git commit -m "feat: add metabase-blast API client"
```

---

## Task 8: Create MetabaseBlast.tsx page

**Files:**
- Create: `frontend/src/pages/MetabaseBlast.tsx`

- [ ] **Step 1: Create the page**

Create `frontend/src/pages/MetabaseBlast.tsx`:

```typescript
import { useEffect, useState, useRef } from 'react'
import { Plus, Pause, Trash2, ChevronRight, Database } from 'lucide-react'
import { format } from 'date-fns'
import { metabaseBlastApi } from '../api/metabase-blast'
import { sessionsApi } from '../api/sessions'
import { queueApi } from '../api/queue'
import StatusBadge from '../components/shared/StatusBadge'

function scheduleLabel(job: any) {
  if (job.cronExpr) return 'Berulang'
  if (job.scheduledAt) return 'Terjadwal'
  return 'Segera'
}

export default function MetabaseBlast() {
  const [jobs, setJobs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [showCreate, setShowCreate] = useState(false)

  async function load() {
    const result = await metabaseBlastApi.list()
    setJobs(result.jobs)
    setTotal(result.total)
  }

  useEffect(() => { load() }, [])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">
          Metabase Blast <span className="text-sm font-normal text-gray-500">({total} total)</span>
        </h2>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Buat Job
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['Nama', 'Session', 'Jadwal', 'Status', 'Progress', 'Waktu', 'Aksi'].map(h => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {jobs.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center py-16 text-gray-400">
                  <Database className="mx-auto mb-2 text-gray-300" size={32} />
                  <p>Belum ada job Metabase Blast</p>
                </td>
              </tr>
            )}
            {jobs.map(job => (
              <tr key={job.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-medium text-gray-900">{job.name}</td>
                <td className="px-4 py-3 text-xs text-gray-500">{job.session?.name}</td>
                <td className="px-4 py-3">
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{scheduleLabel(job)}</span>
                </td>
                <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                <td className="px-4 py-3">
                  {job.total > 0 && (
                    <div>
                      <div className="w-32 bg-gray-100 rounded-full h-1.5 mb-1">
                        <div className="bg-emerald-500 h-1.5 rounded-full"
                          style={{ width: `${(job.progress / job.total) * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{job.progress}/{job.total}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">
                  {job.scheduledAt
                    ? format(new Date(job.scheduledAt), 'dd/MM/yy HH:mm')
                    : job.cronExpr ?? 'Segera'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {job.status === 'RUNNING' && (
                      <button onClick={() => queueApi.pause(job.id).then(load)}
                        className="p-1.5 hover:bg-orange-50 text-orange-600 rounded">
                        <Pause size={14} />
                      </button>
                    )}
                    <button onClick={() => queueApi.delete(job.id).then(load)}
                      className="p-1.5 hover:bg-red-50 text-red-500 rounded">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <CreateMetabaseJobModal onClose={() => { setShowCreate(false); load() }} />
      )}
    </div>
  )
}

function CreateMetabaseJobModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1)
  const [sessions, setSessions] = useState<any[]>([])

  // Step 1
  const [url, setUrl] = useState('')
  const [fetchingPreview, setFetchingPreview] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [preview, setPreview] = useState<{ columns: string[]; rows: Record<string, string>[] } | null>(null)

  // Step 2
  const [sessionId, setSessionId] = useState('')
  const [name, setName] = useState('')
  const [recipientType, setRecipientType] = useState<'PHONE' | 'GROUP'>('PHONE')
  const [recipientColumn, setRecipientColumn] = useState('')
  const [useTemplate, setUseTemplate] = useState(false)
  const [messageTemplate, setMessageTemplate] = useState('')
  const [message, setMessage] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Step 3
  const [scheduleType, setScheduleType] = useState<'IMMEDIATE' | 'SCHEDULED' | 'RECURRING'>('IMMEDIATE')
  const [scheduledAt, setScheduledAt] = useState('')
  const [cronExpr, setCronExpr] = useState('0 9 * * *')

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => { sessionsApi.list().then(setSessions) }, [])

  async function handleFetchPreview() {
    setFetchingPreview(true)
    setPreviewError('')
    setPreview(null)
    try {
      const data = await metabaseBlastApi.preview(url)
      setPreview(data)
      if (data.columns.length > 0) setRecipientColumn(data.columns[0])
    } catch (err: any) {
      setPreviewError(err.response?.data?.error ?? 'Gagal mengambil data dari Metabase')
    } finally {
      setFetchingPreview(false)
    }
  }

  function insertColumn(col: string) {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const inserted = `{{${col}}}`
    const newText = messageTemplate.slice(0, start) + inserted + messageTemplate.slice(end)
    setMessageTemplate(newText)
    setTimeout(() => {
      ta.selectionStart = ta.selectionEnd = start + inserted.length
      ta.focus()
    }, 0)
  }

  const step1Valid = preview !== null
  const step2Valid = !!(sessionId && name && recipientColumn && (useTemplate ? messageTemplate : message))

  async function handleSave() {
    if (scheduleType === 'SCHEDULED' && !scheduledAt) {
      setSaveError('Pilih waktu kirim terlebih dahulu.')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      await metabaseBlastApi.create({
        sessionId,
        name,
        scheduleType,
        scheduledAt: scheduleType === 'SCHEDULED' ? new Date(scheduledAt).toISOString() : undefined,
        cronExpr: scheduleType === 'RECURRING' ? cronExpr : undefined,
        content: {
          metabaseUrl: url,
          recipientType,
          recipientColumn,
          useTemplate,
          messageTemplate: useTemplate ? messageTemplate : '',
          message: useTemplate ? '' : message,
        },
      })
      onClose()
    } catch (err: any) {
      setSaveError(err.response?.data?.error ?? 'Gagal menyimpan job')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-6">
          {[1, 2, 3].map(s => (
            <div key={s} className={`flex items-center gap-2 ${s < 3 ? 'flex-1' : ''}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold
                ${step >= s ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>{s}</div>
              {s < 3 && <div className={`flex-1 h-0.5 ${step > s ? 'bg-emerald-500' : 'bg-gray-100'}`} />}
            </div>
          ))}
        </div>

        {/* Step 1: Sumber Data */}
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Sumber Data Metabase</h3>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">URL Public Question Metabase</label>
              <div className="flex gap-2">
                <input
                  value={url} onChange={e => setUrl(e.target.value)}
                  placeholder="https://metabase.example.com/public/question/abc-uuid"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button onClick={handleFetchPreview} disabled={!url || fetchingPreview}
                  className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
                  {fetchingPreview ? 'Fetching...' : 'Preview'}
                </button>
              </div>
              {previewError && <p className="text-xs text-red-500 mt-1">{previewError}</p>}
            </div>

            {preview && (
              <div>
                <p className="text-xs text-gray-500 mb-2">
                  {preview.rows.length} baris pertama ({preview.columns.length} kolom):
                </p>
                <div className="overflow-x-auto border border-gray-100 rounded-lg">
                  <table className="text-xs w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {preview.columns.map(col => (
                          <th key={col} className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {preview.rows.map((row, i) => (
                        <tr key={i}>
                          {preview.columns.map(col => (
                            <td key={col} className="px-3 py-2 text-gray-700 whitespace-nowrap">{row[col]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Mapping & Pesan */}
        {step === 2 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Mapping & Pesan</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
                <select value={sessionId} onChange={e => setSessionId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                  <option value="">Pilih session...</option>
                  {sessions.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.status !== 'CONNECTED' ? ` (${s.status})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Nama Job</label>
                <input value={name} onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Tipe Penerima</label>
              <div className="flex gap-3">
                {(['PHONE', 'GROUP'] as const).map(t => (
                  <label key={t} className={`flex items-center gap-2 px-4 py-2 border-2 rounded-xl cursor-pointer text-sm
                    ${recipientType === t ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-100 text-gray-600 hover:border-gray-200'}`}>
                    <input type="radio" checked={recipientType === t} onChange={() => setRecipientType(t)} className="sr-only" />
                    {t === 'PHONE' ? 'Nomor Individual' : 'WA Group'}
                  </label>
                ))}
              </div>
              {recipientType === 'GROUP' && (
                <p className="text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg mt-2">
                  Nilai kolom akan dicocokkan dengan nama Group WA yang sudah di-sync pada session yang dipilih.
                </p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Kolom Penerima</label>
              <select value={recipientColumn} onChange={e => setRecipientColumn(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                {preview?.columns.map(col => <option key={col} value={col}>{col}</option>)}
              </select>
              <p className="text-xs text-gray-400 mt-1">
                {recipientType === 'PHONE' ? 'Kolom yang berisi nomor HP (contoh: 628123456789)' : 'Kolom yang berisi nama Group WA'}
              </p>
            </div>

            <div>
              <div className="flex items-center gap-3 mb-2">
                <label className="text-sm font-medium text-gray-700">Format Pesan</label>
                <div className="flex border border-gray-200 rounded-lg overflow-hidden text-xs">
                  <button onClick={() => setUseTemplate(false)}
                    className={`px-3 py-1 ${!useTemplate ? 'bg-emerald-500 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                    Statis
                  </button>
                  <button onClick={() => setUseTemplate(true)}
                    className={`px-3 py-1 ${useTemplate ? 'bg-emerald-500 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                    Template variabel
                  </button>
                </div>
              </div>

              {useTemplate ? (
                <div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {preview?.columns.filter(c => c !== recipientColumn).map(col => (
                      <button key={col} onClick={() => insertColumn(col)}
                        className="text-xs px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded hover:bg-emerald-100">
                        {`{{${col}}}`}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={messageTemplate}
                    onChange={e => setMessageTemplate(e.target.value)}
                    rows={4}
                    placeholder="Halo {{nama}}, tagihan Rp{{jumlah}} jatuh tempo {{tanggal}}."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
                  />
                </div>
              ) : (
                <textarea value={message} onChange={e => setMessage(e.target.value)}
                  rows={4} placeholder="Tulis pesan di sini..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              )}
            </div>
          </div>
        )}

        {/* Step 3: Jadwal */}
        {step === 3 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Jadwal Pengiriman</h3>
            <div className="space-y-2">
              {([
                { value: 'IMMEDIATE', label: 'Sekarang', desc: 'Job langsung dieksekusi' },
                { value: 'SCHEDULED', label: 'Terjadwal', desc: 'Kirim pada tanggal & waktu tertentu' },
                { value: 'RECURRING', label: 'Berulang (Cron)', desc: 'Fetch & kirim berulang — data selalu fresh dari Metabase' },
              ] as const).map(opt => (
                <label key={opt.value} className={`flex items-start gap-3 p-3 border-2 rounded-xl cursor-pointer
                  ${scheduleType === opt.value ? 'border-emerald-500 bg-emerald-50' : 'border-gray-100 hover:border-gray-200'}`}>
                  <input type="radio" value={opt.value} checked={scheduleType === opt.value}
                    onChange={() => setScheduleType(opt.value)} className="mt-0.5" />
                  <div>
                    <div className="font-medium text-sm">{opt.label}</div>
                    <div className="text-xs text-gray-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            {scheduleType === 'SCHEDULED' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Waktu Kirim</label>
                <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            )}
            {scheduleType === 'RECURRING' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Cron Expression</label>
                <input value={cronExpr} onChange={e => setCronExpr(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
                <p className="text-xs text-gray-400 mt-1">Contoh: <code>0 9 * * *</code> = setiap hari jam 9 pagi</p>
              </div>
            )}
          </div>
        )}

        {saveError && <p className="mt-3 text-xs text-red-500">{saveError}</p>}
        <div className="flex gap-3 mt-3">
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
            Batal
          </button>
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
              Kembali
            </button>
          )}
          {step < 3 ? (
            <button
              onClick={() => setStep(s => s + 1)}
              disabled={(step === 1 && !step1Valid) || (step === 2 && !step2Valid)}
              className="flex-1 flex items-center justify-center gap-2 bg-emerald-500 text-white py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
              Lanjut <ChevronRight size={16} />
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving}
              className="flex-1 bg-emerald-500 text-white py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan Job'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/frontend
npx tsc --noEmit 2>&1 | head -20
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add frontend/src/pages/MetabaseBlast.tsx
git commit -m "feat: add MetabaseBlast page with list view and 3-step create modal"
```

---

## Task 9: Add Sidebar nav item, App route, build, and restart

**Files:**
- Modify: `frontend/src/components/layout/Sidebar.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Add nav item to Sidebar.tsx**

Open `frontend/src/components/layout/Sidebar.tsx`.

Add `Database` to the lucide-react import:
```typescript
import { LayoutDashboard, Smartphone, TestTube, FileText, Reply, Webhook, ListOrdered, Users2, BookOpen, ClipboardList, UserCheck, LogOut, Database } from 'lucide-react'
```

Add to the AUTOMATION group items array (after the Message Queue entry):
```typescript
{ label: 'Metabase Blast', path: '/metabase-blast', icon: Database },
```

- [ ] **Step 2: Add route to App.tsx**

Open `frontend/src/App.tsx`.

Add import after the MessageQueue import:
```typescript
import MetabaseBlast from './pages/MetabaseBlast'
```

Add route inside the Layout route (after the queue route):
```typescript
<Route path="metabase-blast" element={<MetabaseBlast />} />
```

- [ ] **Step 3: Build frontend**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH/frontend
npm run build 2>&1 | tail -10
```

Expected: `✓ built in Xms` with no errors.

- [ ] **Step 4: Restart PM2 processes**

```bash
pm2 restart wa-gateway-api wa-gateway-worker
pm2 status
```

Expected: both processes show `online`.

- [ ] **Step 5: Smoke test**

Open `http://localhost:3000/metabase-blast` in browser.
- Verify "Metabase Blast" appears in sidebar under AUTOMATION
- Verify empty state table renders
- Verify "+ Buat Job" button opens modal
- Verify Step 1 shows URL input and Preview button
- Verify Step 2 shows after preview loads (session, name, recipient type, column dropdown, message)
- Verify Step 3 shows schedule options

- [ ] **Step 6: Commit**

```bash
cd /Users/vanbachtiar/Documents/CODING/CLAUDE/WA-DASH
git add frontend/src/components/layout/Sidebar.tsx frontend/src/App.tsx
git commit -m "feat: add Metabase Blast to sidebar and routing"
```
