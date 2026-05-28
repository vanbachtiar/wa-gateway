# Metabase Blast — Design Spec

Date: 2026-05-28

## Overview

New "Metabase Blast" menu that fetches data from a Metabase public question URL and sends WhatsApp messages (to individual phone numbers or WA Groups) with optional per-row variable interpolation. Supports immediate, scheduled, and recurring (cron) delivery — reusing all existing anti-ban, rate-limiting, and BullMQ infrastructure.

## Approach

Extend the existing `QueueJob` model with a new `METABASE` type (Approach B). No new DB tables. All scheduling, progress tracking, and rate-limiting logic is inherited from the existing queue worker.

---

## 1. Database

### Prisma schema change

Add `METABASE` to the `QueueType` enum:

```prisma
enum QueueType {
  SCHEDULED
  BLAST
  RECURRING
  API
  METABASE
}
```

### `content` JSON structure for METABASE jobs

```json
{
  "metabaseUrl": "https://metabase.company.com/public/question/abc-uuid",
  "recipientType": "PHONE",
  "recipientColumn": "phone_number",
  "useTemplate": true,
  "messageTemplate": "Halo {{nama}}, tagihan Rp{{jumlah}} jatuh tempo {{tanggal}}.",
  "message": ""
}
```

| Field | Type | Description |
|---|---|---|
| `metabaseUrl` | string | Full Metabase public question URL |
| `recipientType` | `"PHONE"` \| `"GROUP"` | Target type per job |
| `recipientColumn` | string | Column name whose value is the recipient. For PHONE: raw phone number (digits only). For GROUP: group name matched against `WaGroup.name` (case-insensitive, first match wins) |
| `useTemplate` | boolean | `true` = template with `{{var}}`, `false` = static message |
| `messageTemplate` | string | Template string with `{{column_name}}` placeholders |
| `message` | string | Static message (used when `useTemplate = false`) |

The `recipients` column on `QueueJob` is populated at runtime (when the job executes), not at creation time. For recurring jobs this means data is always fresh from Metabase.

---

## 2. Backend

### New files

#### `backend/src/services/metabase.service.ts`

| Function | Description |
|---|---|
| `extractCardUuid(publicUrl)` | Extract UUID from `/public/question/<UUID>` URL |
| `fetchCsv(publicUrl)` | Build `/api/public/card/<UUID>/query/csv`, fetch, return raw CSV string |
| `parseCsv(csv)` | Parse CSV to `{ [column]: string }[]` |
| `previewData(publicUrl)` | Return `{ columns: string[], rows: object[] }` (first 5 rows) |

Error cases: invalid URL format, Metabase returns non-200, CSV parse failure — all throw descriptive errors propagated to the API response.

#### `backend/src/api/routes/metabase-blast.routes.ts`

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/metabase-blast/preview` | Accepts `{ url }`, returns `{ columns, rows }` |
| `POST` | `/api/v1/metabase-blast` | Create METABASE QueueJob |
| `GET` | `/api/v1/metabase-blast` | List QueueJobs where type = METABASE owned by user |

Pause and delete reuse existing `/api/v1/queue/:id/pause` and `/api/v1/queue/:id` DELETE endpoints.

### Modified files

#### `backend/src/services/queue.service.ts`

Add `createMetabaseJob(data)`:
- Validates sessionId ownership
- Creates `QueueJob` with `type: METABASE`, `recipients: []`, `content: { metabaseUrl, recipientType, recipientColumn, useTemplate, messageTemplate, message }`
- If schedule = immediate: enqueues BullMQ job immediately
- If schedule = scheduled: enqueues with `delay`
- If schedule = recurring: saves `cronExpr`, scheduler picks it up

#### `backend/src/worker/jobs/message.job.ts`

When processing a job with `type = METABASE`:
1. Read `content.metabaseUrl` — fetch CSV via `metabase.service.fetchCsv()`
2. Parse rows via `parseCsv()`
3. Filter rows missing the recipient column value
4. For each row:
   - Resolve recipient: raw phone string (PHONE) or group JID (GROUP)
   - Render message: static or interpolate `{{column}}` placeholders from row data
   - Apply rate-limit check (existing anti-ban logic)
   - Send via Baileys
5. Update `QueueJob.progress` and `QueueJob.total` as sends complete

#### `backend/src/api/server.ts`

Register new route:
```ts
import metabaseBlastRoutes from './routes/metabase-blast.routes'
app.use('/api/v1/metabase-blast', metabaseBlastRoutes)
```

#### `backend/src/worker/jobs/scheduler.job.ts`

No changes required — existing RECURRING handler fires all recurring jobs regardless of `QueueType`. METABASE recurring jobs are picked up automatically.

---

## 3. Frontend

### New files

#### `frontend/src/api/metabase-blast.ts`

```ts
export const metabaseBlastApi = {
  preview: (url: string) => client.post('/metabase-blast/preview', { url }).then(r => r.data),
  list: (params?) => client.get('/metabase-blast', { params }).then(r => r.data),
  create: (data) => client.post('/metabase-blast', data).then(r => r.data),
}
```

Pause/delete go through existing `queueApi.pause(id)` and `queueApi.delete(id)`.

#### `frontend/src/pages/MetabaseBlast.tsx`

**List view** — table with columns: Nama, Session, Tipe Jadwal, Status, Progress, Waktu, Aksi.

**Create modal — 3 steps:**

*Step 1 — Sumber Data*
- Text input: Metabase public question URL
- "Fetch Preview" button → calls `/preview`, shows 5-row table with all columns
- Inline error if URL invalid or unreachable

*Step 2 — Mapping & Pesan*
- Session dropdown (all sessions, status label shown)
- Job name input
- Target type radio: `Nomor Individual` / `WA Group`
- "Kolom penerima" dropdown — populated from Step 1 columns
- Message mode toggle: `Statis` / `Template variabel`
  - Static: plain textarea
  - Template: textarea + column chips (click to insert `{{column_name}}` at cursor)

*Step 3 — Jadwal*
- Radio: `Sekarang` / `Terjadwal` / `Berulang (Cron)`
- Conditional: datetime-local input or cron expression input

### Modified files

#### `frontend/src/components/layout/Sidebar.tsx`

Add to AUTOMATION group:
```ts
{ label: 'Metabase Blast', path: '/metabase-blast', icon: Database }
```

#### `frontend/src/App.tsx`

```tsx
import MetabaseBlast from './pages/MetabaseBlast'
<Route path="/metabase-blast" element={<MetabaseBlast />} />
```

---

## 4. Data Flow

### Job creation (immediate)
```
User → POST /metabase-blast → createMetabaseJob() → QueueJob(METABASE, recipients=[]) → BullMQ enqueue
Worker → message.job.ts → fetch CSV → parse → send per row → update progress
```

### Job creation (recurring)
```
User → POST /metabase-blast → createMetabaseJob() → QueueJob(METABASE, cronExpr, recipients=[])
Scheduler (every 60s) → finds due METABASE recurring job → BullMQ enqueue
Worker → fetch CSV (fresh data) → parse → send per row → update progress
```

### Preview flow
```
User pastes URL → POST /preview → metabase.service.previewData() → return columns + 5 rows
Frontend shows preview table → user selects recipient column → proceeds to Step 2
```

---

## 5. Error Handling

| Scenario | Handling |
|---|---|
| Invalid Metabase URL format | 400 from `/preview`, shown inline in modal |
| Metabase returns 404/403 | 400 propagated, shown inline |
| Recipient column has empty value in a row | Skip that row, continue |
| PHONE: recipient value not a valid phone number | Skip that row, continue |
| GROUP: group name not found in WaGroup table | Skip that row, continue |
| Metabase fetch fails mid-job (worker) | Job status → FAILED, error stored |
| Rate limit hit during send | Existing re-queue mechanism handles it |

---

## 6. Out of Scope

- Metabase authentication (username/password/token) — only public URLs supported
- Sending image or document attachments from Metabase data
- Per-row scheduling (each row at a different time)
- Metabase dashboard URLs (only question/card URLs)
