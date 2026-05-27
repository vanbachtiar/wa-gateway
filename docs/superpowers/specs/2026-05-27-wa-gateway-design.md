# WA Gateway v2.0 — Design Specification

**Date:** 2026-05-27  
**Status:** Approved  
**Language:** Indonesian UI, English code/comments

---

## 1. Overview

WA Gateway adalah aplikasi web untuk mengelola WhatsApp sebagai gateway pengiriman dan penerimaan pesan. Aplikasi mendukung multi-user dengan role, multiple WhatsApp sessions, message queue terjadwal, anti-ban system, webhook integration, dan REST API dengan dokumentasi built-in.

---

## 2. Architecture

### 2.1 Stack

| Layer | Teknologi |
|---|---|
| Frontend | React 18 + Vite + Tailwind CSS + shadcn/ui |
| Backend API | Node.js + Express 5 + TypeScript |
| WA Engine | @whiskeysockets/baileys (latest) |
| Queue | BullMQ + Redis 7 |
| Database | PostgreSQL 15 + Prisma ORM |
| Auth | JWT (access 15m + refresh 7d) + bcrypt |
| Process Manager | PM2 |
| File Storage | Local `/uploads/` |
| API Docs | Swagger UI via swagger-jsdoc |

### 2.2 Runtime Processes (PM2)

```
wa-gateway-api    → backend/src/api/server.ts     port 3000
                    - Express REST API
                    - Serve React build (frontend/dist)
                    - Auth middleware

wa-gateway-worker → backend/src/worker/index.ts
                    - Baileys WA session manager
                    - BullMQ job consumer
                    - Scheduler (node-cron)
                    - Anti-ban engine
```

Both processes share:
- **PostgreSQL** — persistent state (messages, sessions, users, etc.)
- **Redis** — BullMQ queue, rate limit counters, pub-sub events

### 2.3 Project Structure

```
wa-gateway/
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Sessions.tsx
│   │   │   ├── ApiTester.tsx
│   │   │   ├── Templates.tsx
│   │   │   ├── AutoReply.tsx
│   │   │   ├── Webhooks.tsx
│   │   │   ├── MessageQueue.tsx
│   │   │   ├── Groups.tsx
│   │   │   ├── ApiDocs.tsx
│   │   │   ├── AuditLogs.tsx
│   │   │   └── UserApprovals.tsx
│   │   ├── components/
│   │   │   ├── layout/     # Sidebar, Topbar, Layout
│   │   │   ├── ui/         # shadcn components
│   │   │   └── shared/     # StatusBadge, StatCard, QRModal
│   │   ├── api/            # Axios client + typed fetchers
│   │   ├── hooks/          # useAuth, useSession, useQueue
│   │   └── store/          # Zustand state
│   └── dist/               # Built output
│
├── backend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── server.ts
│   │   │   ├── middleware/  # auth, rateLimiter, apiKey, upload
│   │   │   └── routes/      # auth, users, sessions, messages, queue, templates, autoreplies, webhooks, groups, apikeys, audit, docs
│   │   ├── worker/
│   │   │   ├── index.ts     # BullMQ worker entrypoint
│   │   │   ├── jobs/        # processMessage, processBlast, processRecurring
│   │   │   └── wa/          # BaileysManager (session lifecycle)
│   │   ├── services/        # SessionService, MessageService, QueueService, UserService
│   │   ├── utils/
│   │   │   ├── anti-ban.ts  # AntiBanEngine
│   │   │   ├── scheduler.ts # Cron job manager
│   │   │   └── webhook.ts   # Outgoing webhook dispatcher
│   │   └── prisma/          # Prisma client singleton
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── sessions/            # Baileys auth state files (per phone number)
│   └── uploads/             # Uploaded media files
│
├── ecosystem.config.js
├── .env.example
└── package.json             # Root workspace (npm workspaces)
```

---

## 3. Database Schema

### 3.1 Prisma Models

```prisma
model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  role         Role     @default(USER)
  status       UserStatus @default(PENDING)
  createdAt    DateTime @default(now())

  sessions     Session[]
  templates    Template[]
  apiKeys      ApiKey[]
  auditLogs    AuditLog[]
}

enum Role { ADMIN USER }
enum UserStatus { PENDING ACTIVE BANNED }

model Session {
  id           String        @id @default(cuid())
  name         String
  phoneNumber  String?
  status       SessionStatus @default(DISCONNECTED)
  qrCode       String?
  authDataPath String
  settings     Json          // AntiBanSettings
  userId       String
  createdAt    DateTime      @default(now())

  user         User          @relation(fields: [userId], references: [id])
  messages     Message[]
  queueJobs    QueueJob[]
  autoReplies  AutoReply[]
  webhooks     Webhook[]
  groups       WaGroup[]
  blacklist    PhoneBlacklist[]
}

enum SessionStatus { DISCONNECTED CONNECTING CONNECTED }

model Message {
  id        String        @id @default(cuid())
  sessionId String
  to        String
  type      MessageType
  content   Json
  status    MessageStatus @default(QUEUED)
  sentAt    DateTime?
  error     String?
  createdAt DateTime      @default(now())
  queueJobId String?

  session   Session       @relation(fields: [sessionId], references: [id])
}

enum MessageType { TEXT IMAGE DOCUMENT BUTTON LIST }
enum MessageStatus { QUEUED SENDING SENT FAILED }

model QueueJob {
  id           String      @id @default(cuid())
  sessionId    String
  name         String
  type         QueueType
  scheduledAt  DateTime?
  cronExpr     String?
  templateId   String?
  recipients   Json        // Array of { phone, variables }
  status       QueueStatus @default(PENDING)
  progress     Int         @default(0)
  total        Int         @default(0)
  bullJobId    String?
  createdAt    DateTime    @default(now())

  session      Session     @relation(fields: [sessionId], references: [id])
  messages     Message[]
}

enum QueueType { SCHEDULED BLAST RECURRING API }
enum QueueStatus { PENDING RUNNING DONE FAILED PAUSED }

model Template {
  id        String   @id @default(cuid())
  name      String
  content   String
  variables Json     // Array of variable names
  userId    String
  createdAt DateTime @default(now())

  user      User     @relation(fields: [userId], references: [id])
}

model AutoReply {
  id             String    @id @default(cuid())
  sessionId      String
  triggerKeyword String
  matchType      MatchType
  responseContent String
  isActive       Boolean   @default(true)
  createdAt      DateTime  @default(now())

  session        Session   @relation(fields: [sessionId], references: [id])
}

enum MatchType { EXACT CONTAINS REGEX }

model Webhook {
  id        String   @id @default(cuid())
  sessionId String
  url       String
  events    Json     // ["message", "connected", "disconnected"]
  secret    String?
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())

  session   Session  @relation(fields: [sessionId], references: [id])
}

model ApiKey {
  id         String   @id @default(cuid())
  userId     String
  keyHash    String
  keyPreview String   // first 4 + last 4 chars visible
  createdAt  DateTime @default(now())
  lastUsedAt DateTime?

  user       User     @relation(fields: [userId], references: [id])
}

model AuditLog {
  id         String   @id @default(cuid())
  userId     String?
  action     String
  targetType String?
  targetId   String?
  meta       Json?
  ip         String?
  createdAt  DateTime @default(now())

  user       User?    @relation(fields: [userId], references: [id])
}

model WaGroup {
  id               String   @id @default(cuid())
  sessionId        String
  groupJid         String
  name             String
  participantCount Int
  syncedAt         DateTime @default(now())

  session          Session  @relation(fields: [sessionId], references: [id])
}

model PhoneBlacklist {
  id        String   @id @default(cuid())
  sessionId String
  phone     String
  reason    String?
  addedAt   DateTime @default(now())

  session   Session  @relation(fields: [sessionId], references: [id])
}
```

### 3.2 Anti-ban Settings JSON Shape

```json
{
  "rateLimitPerHour": 50,
  "rateLimitPerDay": 300,
  "delayMinMs": 3000,
  "delayMaxMs": 8000,
  "warmupEnabled": true,
  "warmupCurrentDay": 1,
  "warmupDailyMax": 20,
  "warmupIncrement": 20,
  "randomizeText": false
}
```

---

## 4. REST API

**Base URL:** `/api/v1`  
**Auth:** Bearer JWT (for browser UI) or `X-API-Key` header (for external integrations)

### 4.1 Auth
| Method | Path | Description |
|---|---|---|
| POST | `/auth/login` | Email + password → access + refresh token |
| POST | `/auth/logout` | Invalidate refresh token |
| POST | `/auth/refresh` | Rotate tokens |
| POST | `/auth/register` | Self-register (status = PENDING, admin must approve) |

### 4.2 Users (admin only for list/status)
| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Current user profile |
| PUT | `/users/me` | Update name/password |
| GET | `/users` | List all users |
| PUT | `/users/:id/status` | Approve / ban user |

### 4.3 Sessions
| Method | Path | Description |
|---|---|---|
| GET | `/sessions` | List sessions |
| POST | `/sessions` | Create session |
| GET | `/sessions/:id` | Get session detail + status |
| PUT | `/sessions/:id` | Update name/settings |
| DELETE | `/sessions/:id` | Delete session + cleanup |
| GET | `/sessions/:id/qr` | Get current QR code (polling) |
| POST | `/sessions/:id/connect` | Initiate connection |
| POST | `/sessions/:id/disconnect` | Disconnect session |

### 4.4 Messages
| Method | Path | Description |
|---|---|---|
| POST | `/messages/send-text` | Send text message |
| POST | `/messages/send-image` | Send image (multipart) |
| POST | `/messages/send-document` | Send document (multipart) |
| POST | `/messages/send-button` | Send button message |
| GET | `/messages` | List messages (filter: session, status, date) |

### 4.5 Message Queue
| Method | Path | Description |
|---|---|---|
| GET | `/queue` | List queue jobs |
| POST | `/queue/scheduled` | Create scheduled job |
| POST | `/queue/blast` | Create blast job (CSV upload) |
| POST | `/queue/recurring` | Create recurring/cron job |
| GET | `/queue/:id` | Job detail + progress |
| PUT | `/queue/:id` | Update job (before run) |
| DELETE | `/queue/:id` | Delete/cancel job |
| POST | `/queue/:id/pause` | Pause running job |
| POST | `/queue/:id/resume` | Resume paused job |

### 4.6 Templates
| Method | Path | Description |
|---|---|---|
| GET | `/templates` | List templates |
| POST | `/templates` | Create template |
| PUT | `/templates/:id` | Update template |
| DELETE | `/templates/:id` | Delete template |

### 4.7 Auto-Reply
| Method | Path | Description |
|---|---|---|
| GET | `/sessions/:id/auto-replies` | List rules |
| POST | `/sessions/:id/auto-replies` | Create rule |
| PUT | `/sessions/:id/auto-replies/:ruleId` | Update rule |
| DELETE | `/sessions/:id/auto-replies/:ruleId` | Delete rule |

### 4.8 Webhooks
| Method | Path | Description |
|---|---|---|
| GET | `/sessions/:id/webhooks` | List webhooks |
| POST | `/sessions/:id/webhooks` | Create webhook |
| PUT | `/sessions/:id/webhooks/:wid` | Update webhook |
| DELETE | `/sessions/:id/webhooks/:wid` | Delete webhook |
| POST | `/sessions/:id/webhooks/:wid/test` | Send test payload |

### 4.9 Groups
| Method | Path | Description |
|---|---|---|
| GET | `/sessions/:id/groups` | List groups |
| POST | `/sessions/:id/groups/sync` | Re-sync groups from WA |

### 4.10 API Keys
| Method | Path | Description |
|---|---|---|
| GET | `/apikeys` | List user's API keys (masked) |
| POST | `/apikeys/regenerate` | Generate new key (old revoked) |

### 4.11 Audit Logs
| Method | Path | Description |
|---|---|---|
| GET | `/audit-logs` | List logs (filter: userId, action, dateFrom, dateTo) |

### 4.12 API Docs
| Method | Path | Description |
|---|---|---|
| GET | `/docs` | Swagger UI |
| GET | `/docs/spec.json` | OpenAPI 3.0 JSON |

---

## 5. Frontend Pages

### 5.1 Layout
- **Sidebar** (fixed left, 240px): Logo "WA Gateway v2.0", nav grouped by MAIN / AUTOMATION / SYSTEM, user avatar + settings at bottom
- **Topbar**: Page title, search icon, logout button
- **Main content**: Scrollable, white background

### 5.2 Dashboard
- Green gradient welcome banner
- 4 stat cards: Total Sessions, Connected, Pesan Hari Ini, Total Pesan
- API Key widget: masked key display, Regenerate button, curl usage example
- Quick Actions panel: 4 shortcut buttons
- Tips Keamanan panel (gold/blue card)

### 5.3 WA Sessions
- Session list cards: name, phone, status badge (Disconnect/Connecting/Connected), warm-up day indicator
- Connect button → opens QR modal (polls `/sessions/:id/qr` every 2s)
- Per-session settings drawer: anti-ban config form (rate limit, delay range, warm-up toggle)
- Blacklist tab per session

### 5.4 API Tester
- Form: select session, select type (text/image/doc/button), phone input, content fields
- Send button → shows response JSON
- Recent sends history table

### 5.5 Templates
- Card list with template name, preview, variable badges
- Create/Edit modal with live variable detection `{{name}}`
- Copy to clipboard button

### 5.6 Auto-Reply
- Select session dropdown
- Rules table: keyword, match type badge, response preview, active toggle, actions
- Create/Edit rule modal

### 5.7 Webhooks (n8n)
- Select session dropdown
- Webhook list: URL (truncated), events badges, active toggle, test button, actions
- Create/Edit webhook modal with HMAC secret option

### 5.8 Message Queue
- Filter bar: session, status, type
- Job table: name, type badge, status badge + progress bar, scheduled time, recipients count, actions
- Create Job wizard (3-step modal): 1) Type selection, 2) Recipients (manual/CSV upload) + template, 3) Scheduling
- Job detail drawer: per-message status breakdown

### 5.9 WA Groups
- Select session dropdown
- Group list: name, JID, participant count, last synced
- Sync button (triggers group fetch from WA)

### 5.10 API Docs
- Embedded Swagger UI iframe or React component pointing to `/api/v1/docs`

### 5.11 Audit Logs
- Table: timestamp, user, action, target, IP
- Filter: date range picker, user select, action keyword search
- Export to CSV button

### 5.12 User Approvals
- Tabs: Pending / Active / Banned
- User cards: name, email, registered date
- Approve / Ban buttons (admin only, page hidden from non-admin)

---

## 6. Anti-ban System

### 6.1 AntiBanEngine (`backend/src/utils/anti-ban.ts`)

```typescript
interface AntiBanResult {
  allowed: boolean
  delayMs: number
  reason?: string  // "rate_limit_hour" | "rate_limit_day" | "warmup_quota"
}

class AntiBanEngine {
  async check(sessionId: string, phone: string): Promise<AntiBanResult>
  async recordSent(sessionId: string): Promise<void>
  async isBlacklisted(sessionId: string, phone: string): Promise<boolean>
  async addToBlacklist(sessionId: string, phone: string, reason: string): Promise<void>
  private randomDelay(minMs: number, maxMs: number): number
  private getWarmupQuota(settings: AntiBanSettings): number
}
```

Rate limit counters stored in Redis with TTL keys:
- `rate:hour:{sessionId}` — TTL 1 hour, increments each send
- `rate:day:{sessionId}` — TTL 24 hours, increments each send

### 6.2 Warm-up Progression

Day 1: 20/day → Day 2: 40/day → Day 3: 60/day → ... → Day N: normal limit

`warmupCurrentDay` incremented automatically at midnight via cron job. Worker checks remaining quota before each send.

### 6.3 Auto-blacklist Triggers
- Recipient replies with keywords: "stop", "berhenti", "unsubscribe", "jangan", "hapus"
- Baileys throws `DisconnectReason.badSession` or blocked error for specific number
- 3 consecutive send failures to same number within 1 hour

---

## 7. Message Queue Processing

### 7.1 BullMQ Queue: `"wa-messages"`

Job payload:
```typescript
{
  queueJobId: string
  sessionId: string
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  messageContent: MessageContent
  antiBanSettings: AntiBanSettings
}
```

### 7.2 Job Processing Flow

```
1. Worker picks job from BullMQ
2. Update QueueJob.status = RUNNING
3. For each recipient:
   a. Check blacklist → skip if blacklisted
   b. AntiBanEngine.check() → if denied, push to end of queue or reschedule
   c. Apply variable substitution to template
   d. Random delay (delayMinMs to delayMaxMs)
   e. Send via Baileys
   f. Update progress counter
   g. Update Message record (status: SENT or FAILED)
   h. AntiBanEngine.recordSent()
   i. Fire webhooks for each sent message
4. Update QueueJob.status = DONE | FAILED
```

### 7.3 Recurring Jobs

`node-cron` schedules cron expression at worker startup. On trigger, creates a new BullMQ job with same configuration. Cron state persisted in DB so it survives worker restart.

### 7.4 API-triggered Queue

`POST /messages/send-*` endpoints add to BullMQ with immediate priority. Processed FIFO, subject to anti-ban checks.

---

## 8. Security

- **JWT:** Access token 15 min, refresh token 7 days (stored in httpOnly cookie)
- **API Key:** Generated as `wak_<random 48 chars>`. SHA-256 hashed before storage. `keyPreview` field stores first 8 + last 4 chars (e.g. `wak_XXXX...Ae1iX`) — this preview is always displayable. Full key shown ONCE at generation/regeneration in a dismissible modal. UI "Hidden" toggle shows/hides the preview string only, not the full key.
- **CORS:** Whitelist only trusted origins in production
- **Rate limiting:** Express rate-limiter on auth endpoints (5 req/min per IP)
- **Input validation:** Zod schemas on all request bodies
- **File uploads:** Validate MIME type + size limit (10MB), store outside web root
- **Audit logging:** All auth events, session connect/disconnect, user status changes, API key regeneration

---

## 9. Environment Variables

```env
DATABASE_URL=postgresql://user:pass@localhost:5432/wagateway
REDIS_URL=redis://localhost:6379
JWT_SECRET=<random 64 chars>
JWT_REFRESH_SECRET=<random 64 chars>
PORT=3000
UPLOAD_DIR=./uploads
SESSION_DIR=./sessions
NODE_ENV=production
CORS_ORIGINS=http://localhost:3000
```

---

## 10. Non-Goals (Out of Scope)

- End-to-end encryption key management (handled by Baileys internally)
- Paid/billing features
- Mobile app
- Multi-tenant (separate DB per user) — this is multi-user single-tenant
- Push notifications to browser (will use polling for QR and queue status)
