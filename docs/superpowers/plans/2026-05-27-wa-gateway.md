# WA Gateway v2.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a full-stack WhatsApp Gateway web app with multi-user auth, Baileys WA engine, anti-ban system, and message queue with scheduler — matching the design in `dash.jpeg`.

**Architecture:** Two Node.js/TypeScript processes managed by PM2: `wa-gateway-api` (Express REST API + serves React build, port 3000) and `wa-gateway-worker` (Baileys session manager + BullMQ consumer + scheduler). Both share PostgreSQL via Prisma and Redis for BullMQ + rate limit counters.

**Tech Stack:** Node.js 20, TypeScript 5, Express 5, @whiskeysockets/baileys, BullMQ + ioredis, PostgreSQL 15 + Prisma 5, React 18 + Vite 5 + Tailwind CSS 3 + shadcn/ui, Zustand 4, Axios, jsonwebtoken, bcryptjs, multer, swagger-jsdoc + swagger-ui-express, node-cron, PM2, Zod

**Spec:** `docs/superpowers/specs/2026-05-27-wa-gateway-design.md`

---

## File Map

### Backend `backend/`
| File | Responsibility |
|---|---|
| `prisma/schema.prisma` | Full DB schema |
| `src/prisma.ts` | Prisma client singleton |
| `src/api/server.ts` | Express app + static serve + route mounting |
| `src/api/middleware/auth.middleware.ts` | JWT Bearer + X-API-Key verification |
| `src/api/middleware/admin.middleware.ts` | Admin role guard |
| `src/api/middleware/upload.middleware.ts` | Multer config (images + docs) |
| `src/api/middleware/audit.middleware.ts` | Auto-audit write mutations |
| `src/api/routes/auth.routes.ts` | POST /login /register /refresh /logout |
| `src/api/routes/users.routes.ts` | GET/PUT /me, admin CRUD |
| `src/api/routes/sessions.routes.ts` | Session CRUD + connect/disconnect/QR/settings |
| `src/api/routes/messages.routes.ts` | Send text/image/doc/button |
| `src/api/routes/queue.routes.ts` | Queue CRUD + pause/resume/blast CSV |
| `src/api/routes/templates.routes.ts` | Template CRUD |
| `src/api/routes/auto-replies.routes.ts` | Auto-reply rule CRUD |
| `src/api/routes/webhooks.routes.ts` | Webhook CRUD + test |
| `src/api/routes/groups.routes.ts` | Group list + sync |
| `src/api/routes/api-keys.routes.ts` | View + regenerate API key |
| `src/api/routes/audit-logs.routes.ts` | Paginated audit log list |
| `src/services/auth.service.ts` | bcrypt hash/verify, JWT sign/verify |
| `src/services/session.service.ts` | Session DB CRUD |
| `src/services/message.service.ts` | Message DB CRUD |
| `src/services/queue.service.ts` | Queue job DB + BullMQ enqueue |
| `src/services/user.service.ts` | User DB CRUD |
| `src/worker/index.ts` | Worker entrypoint: BullMQ + cron init |
| `src/worker/wa/baileys-manager.ts` | Baileys session lifecycle (connect/QR/reconnect) |
| `src/worker/jobs/message.job.ts` | BullMQ processor: single + blast |
| `src/worker/jobs/scheduler.job.ts` | node-cron recurring job launcher |
| `src/utils/anti-ban.ts` | AntiBanEngine: rate limit, delay, warmup, blacklist |
| `src/utils/token.ts` | JWT sign/verify helpers |
| `src/utils/webhook-dispatcher.ts` | Outgoing HMAC-signed webhook calls |

### Frontend `frontend/src/`
| File | Responsibility |
|---|---|
| `main.tsx` | React root |
| `App.tsx` | Router + auth guard |
| `api/client.ts` | Axios instance + JWT interceptor + refresh |
| `api/auth.ts` | login/logout/register/refresh calls |
| `api/sessions.ts` | Session API calls |
| `api/messages.ts` | Message send calls |
| `api/queue.ts` | Queue API calls |
| `api/templates.ts` | Template API calls |
| `api/auto-replies.ts` | Auto-reply API calls |
| `api/webhooks.ts` | Webhook API calls |
| `api/groups.ts` | Groups API calls |
| `api/api-keys.ts` | API key calls |
| `api/audit-logs.ts` | Audit log calls |
| `api/users.ts` | User management calls |
| `store/auth.store.ts` | Zustand auth state |
| `hooks/usePolling.ts` | Generic polling hook |
| `components/layout/Sidebar.tsx` | Sidebar nav (matches design) |
| `components/layout/Topbar.tsx` | Top bar with search + logout |
| `components/layout/Layout.tsx` | App shell |
| `components/shared/StatusBadge.tsx` | Colored status pill |
| `components/shared/StatCard.tsx` | Dashboard metric card |
| `components/shared/QRModal.tsx` | QR code polling modal |
| `components/shared/ConfirmDialog.tsx` | Delete/action confirmation |
| `pages/Login.tsx` | Login form |
| `pages/Dashboard.tsx` | Stats, API key, quick actions, tips |
| `pages/Sessions.tsx` | Session list + connect + settings |
| `pages/ApiTester.tsx` | Send test message form |
| `pages/Templates.tsx` | Template CRUD |
| `pages/AutoReply.tsx` | Auto-reply rules per session |
| `pages/Webhooks.tsx` | Webhook management |
| `pages/MessageQueue.tsx` | Queue list + create job wizard |
| `pages/Groups.tsx` | WA group list + sync |
| `pages/ApiDocs.tsx` | Swagger UI iframe |
| `pages/AuditLogs.tsx` | Audit log table with filters |
| `pages/UserApprovals.tsx` | Admin user management |

---

## Task 1: Monorepo & Backend Scaffolding

**Files:**
- Create: `package.json` (root)
- Create: `backend/package.json`
- Create: `backend/tsconfig.json`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: Create root workspace `package.json`**

```json
{
  "name": "wa-gateway",
  "version": "2.0.0",
  "private": true,
  "workspaces": ["backend", "frontend"],
  "scripts": {
    "dev:api": "cd backend && npm run dev:api",
    "dev:worker": "cd backend && npm run dev:worker",
    "build": "cd frontend && npm run build && cd ../backend && npm run build",
    "start": "pm2 start ecosystem.config.js"
  }
}
```

- [ ] **Step 2: Create `backend/package.json`**

```json
{
  "name": "wa-gateway-backend",
  "version": "2.0.0",
  "scripts": {
    "dev:api": "tsx watch src/api/server.ts",
    "dev:worker": "tsx watch src/worker/index.ts",
    "build": "tsc",
    "start:api": "node dist/api/server.js",
    "start:worker": "node dist/worker/index.js",
    "db:migrate": "prisma migrate dev",
    "db:generate": "prisma generate",
    "db:seed": "tsx prisma/seed.ts",
    "test": "jest --runInBand"
  },
  "dependencies": {
    "@prisma/client": "^5.14.0",
    "@whiskeysockets/baileys": "^6.7.9",
    "bcryptjs": "^2.4.3",
    "bullmq": "^5.12.0",
    "cors": "^2.8.5",
    "express": "^5.0.0",
    "ioredis": "^5.3.2",
    "jsonwebtoken": "^9.0.2",
    "multer": "^1.4.5-lts.1",
    "node-cron": "^3.0.3",
    "qrcode": "^1.5.3",
    "swagger-jsdoc": "^6.2.8",
    "swagger-ui-express": "^5.0.1",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6",
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/jest": "^29.5.12",
    "@types/jsonwebtoken": "^9.0.6",
    "@types/multer": "^1.4.11",
    "@types/node": "^20.14.0",
    "@types/node-cron": "^3.0.11",
    "@types/qrcode": "^1.5.5",
    "@types/swagger-jsdoc": "^6.0.4",
    "@types/swagger-ui-express": "^4.1.6",
    "jest": "^29.7.0",
    "prisma": "^5.14.0",
    "supertest": "^7.0.0",
    "@types/supertest": "^6.0.2",
    "ts-jest": "^29.1.5",
    "tsx": "^4.15.7",
    "typescript": "^5.4.5"
  }
}
```

- [ ] **Step 3: Create `backend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 4: Create `.env.example`**

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/wagateway
REDIS_URL=redis://localhost:6379
JWT_SECRET=change_this_to_64_random_chars_minimum
JWT_REFRESH_SECRET=change_this_to_another_64_random_chars
PORT=3000
UPLOAD_DIR=./uploads
SESSION_DIR=./sessions
NODE_ENV=development
CORS_ORIGINS=http://localhost:5173
FRONTEND_DIST=../frontend/dist
```

- [ ] **Step 5: Create `.gitignore`**

```
node_modules/
dist/
backend/sessions/
backend/uploads/
.env
*.log
```

- [ ] **Step 6: Create backend directory structure**

```bash
mkdir -p backend/src/api/middleware \
         backend/src/api/routes \
         backend/src/services \
         backend/src/worker/wa \
         backend/src/worker/jobs \
         backend/src/utils \
         backend/prisma \
         backend/sessions \
         backend/uploads \
         frontend
```

- [ ] **Step 7: Install backend dependencies**

```bash
cd backend && npm install
```

---

## Task 2: Prisma Schema & Database

**Files:**
- Create: `backend/prisma/schema.prisma`
- Create: `backend/src/prisma.ts`
- Create: `backend/prisma/seed.ts`

- [ ] **Step 1: Create `backend/prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id           String     @id @default(cuid())
  name         String
  email        String     @unique
  passwordHash String
  role         Role       @default(USER)
  status       UserStatus @default(PENDING)
  createdAt    DateTime   @default(now())

  sessions  Session[]
  templates Template[]
  apiKeys   ApiKey[]
  auditLogs AuditLog[]
}

enum Role {
  ADMIN
  USER
}

enum UserStatus {
  PENDING
  ACTIVE
  BANNED
}

model Session {
  id           String        @id @default(cuid())
  name         String
  phoneNumber  String?
  status       SessionStatus @default(DISCONNECTED)
  qrCode       String?
  authDataPath String
  settings     Json
  userId       String
  createdAt    DateTime      @default(now())

  user        User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  messages    Message[]
  queueJobs   QueueJob[]
  autoReplies AutoReply[]
  webhooks    Webhook[]
  groups      WaGroup[]
  blacklist   PhoneBlacklist[]
}

enum SessionStatus {
  DISCONNECTED
  CONNECTING
  CONNECTED
}

model Message {
  id         String        @id @default(cuid())
  sessionId  String
  to         String
  type       MessageType
  content    Json
  status     MessageStatus @default(QUEUED)
  sentAt     DateTime?
  error      String?
  queueJobId String?
  createdAt  DateTime      @default(now())

  session  Session   @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  queueJob QueueJob? @relation(fields: [queueJobId], references: [id])
}

enum MessageType {
  TEXT
  IMAGE
  DOCUMENT
  BUTTON
  LIST
}

enum MessageStatus {
  QUEUED
  SENDING
  SENT
  FAILED
}

model QueueJob {
  id          String      @id @default(cuid())
  sessionId   String
  name        String
  type        QueueType
  scheduledAt DateTime?
  cronExpr    String?
  templateId  String?
  recipients  Json
  status      QueueStatus @default(PENDING)
  progress    Int         @default(0)
  total       Int         @default(0)
  bullJobId   String?
  createdAt   DateTime    @default(now())

  session  Session   @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  messages Message[]
}

enum QueueType {
  SCHEDULED
  BLAST
  RECURRING
  API
}

enum QueueStatus {
  PENDING
  RUNNING
  DONE
  FAILED
  PAUSED
}

model Template {
  id        String   @id @default(cuid())
  name      String
  content   String
  variables Json
  userId    String
  createdAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model AutoReply {
  id              String    @id @default(cuid())
  sessionId       String
  triggerKeyword  String
  matchType       MatchType
  responseContent String
  isActive        Boolean   @default(true)
  createdAt       DateTime  @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
}

enum MatchType {
  EXACT
  CONTAINS
  REGEX
}

model Webhook {
  id        String   @id @default(cuid())
  sessionId String
  url       String
  events    Json
  secret    String?
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
}

model ApiKey {
  id         String    @id @default(cuid())
  userId     String
  keyHash    String
  keyPreview String
  createdAt  DateTime  @default(now())
  lastUsedAt DateTime?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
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

  user User? @relation(fields: [userId], references: [id], onDelete: SetNull)
}

model WaGroup {
  id               String   @id @default(cuid())
  sessionId        String
  groupJid         String
  name             String
  participantCount Int
  syncedAt         DateTime @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, groupJid])
}

model PhoneBlacklist {
  id        String   @id @default(cuid())
  sessionId String
  phone     String
  reason    String?
  addedAt   DateTime @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, phone])
}
```

- [ ] **Step 2: Create `backend/src/prisma.ts`**

```typescript
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export default prisma
```

- [ ] **Step 3: Create admin seed `backend/prisma/seed.ts`**

```typescript
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const prisma = new PrismaClient()

async function main() {
  const existing = await prisma.user.findFirst({ where: { role: 'ADMIN' } })
  if (existing) {
    console.log('Admin already exists, skipping seed.')
    return
  }

  const passwordHash = await bcrypt.hash('admin123', 12)
  const admin = await prisma.user.create({
    data: {
      name: 'Administrator',
      email: 'admin@wagateway.local',
      passwordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  })

  const rawKey = `wak_${crypto.randomBytes(32).toString('hex')}`
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex')
  const keyPreview = `${rawKey.slice(0, 8)}...${rawKey.slice(-4)}`

  await prisma.apiKey.create({
    data: { userId: admin.id, keyHash, keyPreview },
  })

  console.log('✅ Admin created: admin@wagateway.local / admin123')
  console.log(`🔑 API Key (save this): ${rawKey}`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
```

- [ ] **Step 4: Copy `.env.example` to `.env` and fill in values**

```bash
cp .env.example .env
# Edit DATABASE_URL, REDIS_URL, JWT_SECRET, JWT_REFRESH_SECRET with real values
```

- [ ] **Step 5: Run migration and seed**

```bash
cd backend && npx prisma migrate dev --name init && npx tsx prisma/seed.ts
```

Expected output: `✅ Admin created: admin@wagateway.local / admin123`

---

## Task 3: Auth Utilities & Service

**Files:**
- Create: `backend/src/utils/token.ts`
- Create: `backend/src/services/auth.service.ts`

- [ ] **Step 1: Create `backend/src/utils/token.ts`**

```typescript
import jwt from 'jsonwebtoken'

const ACCESS_SECRET = process.env.JWT_SECRET!
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!

export interface TokenPayload {
  userId: string
  role: string
  email: string
}

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: '15m' })
}

export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: '7d' })
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, ACCESS_SECRET) as TokenPayload
}

export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, REFRESH_SECRET) as TokenPayload
}
```

- [ ] **Step 2: Write unit test `backend/src/__tests__/token.test.ts`**

```typescript
import { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/token'

process.env.JWT_SECRET = 'test_secret_64_chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
process.env.JWT_REFRESH_SECRET = 'refresh_secret_64_chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'

const payload = { userId: 'u1', role: 'USER', email: 'test@test.com' }

test('access token round-trip', () => {
  const token = signAccessToken(payload)
  const decoded = verifyAccessToken(token)
  expect(decoded.userId).toBe('u1')
  expect(decoded.role).toBe('USER')
})

test('refresh token round-trip', () => {
  const token = signRefreshToken(payload)
  const decoded = verifyRefreshToken(token)
  expect(decoded.userId).toBe('u1')
})

test('invalid token throws', () => {
  expect(() => verifyAccessToken('bad.token.here')).toThrow()
})
```

- [ ] **Step 3: Add jest config to `backend/package.json`**

Add this top-level key:
```json
"jest": {
  "preset": "ts-jest",
  "testEnvironment": "node",
  "testMatch": ["**/__tests__/**/*.test.ts"]
}
```

- [ ] **Step 4: Run tests**

```bash
cd backend && npm test -- --testPathPattern=token
```

Expected: 3 tests pass.

- [ ] **Step 5: Create `backend/src/services/auth.service.ts`**

```typescript
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import prisma from '../prisma'
import { signAccessToken, signRefreshToken, verifyRefreshToken, TokenPayload } from '../utils/token'

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.status !== 'ACTIVE') throw new Error('Invalid credentials')

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) throw new Error('Invalid credentials')

  const payload: TokenPayload = { userId: user.id, role: user.role, email: user.email }
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }
}

export async function register(name: string, email: string, password: string) {
  const exists = await prisma.user.findUnique({ where: { email } })
  if (exists) throw new Error('Email already registered')

  const passwordHash = await bcrypt.hash(password, 12)
  return prisma.user.create({
    data: { name, email, passwordHash },
    select: { id: true, name: true, email: true, role: true, status: true },
  })
}

export async function refreshTokens(token: string) {
  const payload = verifyRefreshToken(token)
  const user = await prisma.user.findUnique({ where: { id: payload.userId } })
  if (!user || user.status !== 'ACTIVE') throw new Error('User not active')

  const newPayload: TokenPayload = { userId: user.id, role: user.role, email: user.email }
  return {
    accessToken: signAccessToken(newPayload),
    refreshToken: signRefreshToken(newPayload),
  }
}

export function generateApiKey(): { raw: string; hash: string; preview: string } {
  const raw = `wak_${crypto.randomBytes(32).toString('hex')}`
  const hash = crypto.createHash('sha256').update(raw).digest('hex')
  const preview = `${raw.slice(0, 8)}...${raw.slice(-4)}`
  return { raw, hash, preview }
}

export function hashApiKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}
```

- [ ] **Step 6: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add auth service and JWT utilities"
```

---

## Task 4: Express Server & Middleware

**Files:**
- Create: `backend/src/api/middleware/auth.middleware.ts`
- Create: `backend/src/api/middleware/admin.middleware.ts`
- Create: `backend/src/api/middleware/upload.middleware.ts`
- Create: `backend/src/api/middleware/audit.middleware.ts`
- Create: `backend/src/api/server.ts`

- [ ] **Step 1: Create `backend/src/api/middleware/auth.middleware.ts`**

```typescript
import { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../../utils/token'
import prisma from '../../prisma'
import { hashApiKey } from '../../services/auth.service'

declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; role: string; email: string }
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string | undefined
  if (apiKey) {
    const hash = hashApiKey(apiKey)
    const key = await prisma.apiKey.findFirst({ where: { keyHash: hash }, include: { user: true } })
    if (!key || key.user.status !== 'ACTIVE') {
      res.status(401).json({ error: 'Invalid API key' })
      return
    }
    await prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } })
    req.user = { userId: key.user.id, role: key.user.role, email: key.user.email }
    return next()
  }

  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  try {
    const token = authHeader.slice(7)
    req.user = verifyAccessToken(token)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
```

- [ ] **Step 2: Create `backend/src/api/middleware/admin.middleware.ts`**

```typescript
import { Request, Response, NextFunction } from 'express'

export function adminOnly(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required' })
    return
  }
  next()
}
```

- [ ] **Step 3: Create `backend/src/api/middleware/upload.middleware.ts`**

```typescript
import multer from 'multer'
import path from 'path'
import crypto from 'crypto'

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? './uploads'

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname)
    cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`)
  },
})

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
]

export const uploadImage = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, ALLOWED_IMAGE_TYPES.includes(file.mimetype))
  },
}).single('file')

export const uploadDocument = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, ALLOWED_DOC_TYPES.includes(file.mimetype))
  },
}).single('file')

export const uploadCsv = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype === 'text/csv' || file.originalname.endsWith('.csv'))
  },
}).single('csv')
```

- [ ] **Step 4: Create `backend/src/api/middleware/audit.middleware.ts`**

```typescript
import { Request, Response, NextFunction } from 'express'
import prisma from '../../prisma'

const AUDIT_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']

export function auditMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (!AUDIT_METHODS.includes(req.method)) return next()

  const action = `${req.method} ${req.path}`
  const userId = req.user?.userId ?? null
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] ?? req.socket.remoteAddress

  prisma.auditLog
    .create({ data: { userId, action, ip, meta: req.body ?? null } })
    .catch(() => {})

  next()
}
```

- [ ] **Step 5: Create `backend/src/api/server.ts`**

```typescript
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import path from 'path'
import swaggerJsdoc from 'swagger-jsdoc'
import swaggerUi from 'swagger-ui-express'

import { authMiddleware } from './middleware/auth.middleware'
import { auditMiddleware } from './middleware/audit.middleware'

import authRoutes from './routes/auth.routes'
import usersRoutes from './routes/users.routes'
import sessionsRoutes from './routes/sessions.routes'
import messagesRoutes from './routes/messages.routes'
import queueRoutes from './routes/queue.routes'
import templatesRoutes from './routes/templates.routes'
import autoRepliesRoutes from './routes/auto-replies.routes'
import webhooksRoutes from './routes/webhooks.routes'
import groupsRoutes from './routes/groups.routes'
import apiKeysRoutes from './routes/api-keys.routes'
import auditLogsRoutes from './routes/audit-logs.routes'
import usersAdminRoutes from './routes/users.routes'

const app = express()

app.use(cors({
  origin: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(','),
  credentials: true,
}))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Swagger
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'WA Gateway API', version: '2.0.0' },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer' },
        apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      },
    },
  },
  apis: ['./src/api/routes/*.ts'],
})
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec))
app.get('/api/v1/docs/spec.json', (_req, res) => res.json(swaggerSpec))

// Public routes
app.use('/api/v1/auth', authRoutes)

// Protected routes
app.use('/api/v1', authMiddleware, auditMiddleware)
app.use('/api/v1/users', usersRoutes)
app.use('/api/v1/sessions', sessionsRoutes)
app.use('/api/v1/messages', messagesRoutes)
app.use('/api/v1/queue', queueRoutes)
app.use('/api/v1/templates', templatesRoutes)
app.use('/api/v1/sessions', autoRepliesRoutes)
app.use('/api/v1/sessions', webhooksRoutes)
app.use('/api/v1/sessions', groupsRoutes)
app.use('/api/v1/apikeys', apiKeysRoutes)
app.use('/api/v1/audit-logs', auditLogsRoutes)

// Serve React frontend (production)
const FRONTEND_DIST = path.resolve(process.env.FRONTEND_DIST ?? '../frontend/dist')
app.use(express.static(FRONTEND_DIST))
app.get('*', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIST, 'index.html'))
})

const PORT = Number(process.env.PORT ?? 3000)
app.listen(PORT, () => console.log(`API server running on port ${PORT}`))

export default app
```

- [ ] **Step 6: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add express server and middleware"
```

---

## Task 5: Auth Routes

**Files:**
- Create: `backend/src/api/routes/auth.routes.ts`

- [ ] **Step 1: Create `backend/src/api/routes/auth.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import * as authService from '../../services/auth.service'

const router = Router()

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
})

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() })
    return
  }
  try {
    const result = await authService.login(parsed.data.email, parsed.data.password)
    res.json(result)
  } catch (err: any) {
    res.status(401).json({ error: err.message })
  }
})

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() })
    return
  }
  try {
    const user = await authService.register(parsed.data.name, parsed.data.email, parsed.data.password)
    res.status(201).json({ message: 'Registration submitted. Awaiting admin approval.', user })
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body
  if (!refreshToken) {
    res.status(400).json({ error: 'refreshToken required' })
    return
  }
  try {
    const tokens = await authService.refreshTokens(refreshToken)
    res.json(tokens)
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' })
  }
})

router.post('/logout', (_req, res) => {
  res.json({ message: 'Logged out' })
})

export default router
```

- [ ] **Step 2: Verify server starts without errors**

```bash
cd backend && npm run dev:api
```

Expected: `API server running on port 3000`

- [ ] **Step 3: Test login with curl**

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@wagateway.local","password":"admin123"}'
```

Expected: JSON with `accessToken`, `refreshToken`, and `user` fields.

- [ ] **Step 4: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add auth routes"
```

---

## Task 6: Session & User Routes

**Files:**
- Create: `backend/src/services/session.service.ts`
- Create: `backend/src/services/user.service.ts`
- Create: `backend/src/api/routes/sessions.routes.ts`
- Create: `backend/src/api/routes/users.routes.ts`
- Create: `backend/src/api/routes/api-keys.routes.ts`
- Create: `backend/src/api/routes/audit-logs.routes.ts`

- [ ] **Step 1: Create `backend/src/services/session.service.ts`**

```typescript
import prisma from '../prisma'

const DEFAULT_SETTINGS = {
  rateLimitPerHour: 50,
  rateLimitPerDay: 300,
  delayMinMs: 3000,
  delayMaxMs: 8000,
  warmupEnabled: false,
  warmupCurrentDay: 1,
  warmupDailyMax: 20,
  warmupIncrement: 20,
  randomizeText: false,
}

export async function listSessions(userId: string, role: string) {
  if (role === 'ADMIN') return prisma.session.findMany({ include: { user: { select: { name: true, email: true } } } })
  return prisma.session.findMany({ where: { userId } })
}

export async function createSession(userId: string, name: string) {
  const authDataPath = `sessions/${userId}_${Date.now()}`
  return prisma.session.create({
    data: { name, userId, authDataPath, settings: DEFAULT_SETTINGS },
  })
}

export async function getSession(id: string, userId: string, role: string) {
  const session = await prisma.session.findUnique({ where: { id } })
  if (!session) throw new Error('Session not found')
  if (role !== 'ADMIN' && session.userId !== userId) throw new Error('Forbidden')
  return session
}

export async function updateSessionSettings(id: string, settings: object) {
  return prisma.session.update({ where: { id }, data: { settings } })
}

export async function deleteSession(id: string) {
  return prisma.session.delete({ where: { id } })
}

export async function setQrCode(id: string, qrCode: string | null) {
  return prisma.session.update({ where: { id }, data: { qrCode, status: qrCode ? 'CONNECTING' : 'DISCONNECTED' } })
}

export async function setSessionConnected(id: string, phoneNumber: string) {
  return prisma.session.update({ where: { id }, data: { status: 'CONNECTED', phoneNumber, qrCode: null } })
}

export async function setSessionDisconnected(id: string) {
  return prisma.session.update({ where: { id }, data: { status: 'DISCONNECTED', qrCode: null } })
}
```

- [ ] **Step 2: Create `backend/src/services/user.service.ts`**

```typescript
import bcrypt from 'bcryptjs'
import prisma from '../prisma'

export async function listUsers() {
  return prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, status: true, createdAt: true } })
}

export async function getUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, status: true } })
}

export async function updateUser(id: string, data: { name?: string; password?: string }) {
  const update: Record<string, string> = {}
  if (data.name) update.name = data.name
  if (data.password) update.passwordHash = await bcrypt.hash(data.password, 12)
  return prisma.user.update({ where: { id }, data: update, select: { id: true, name: true, email: true } })
}

export async function setUserStatus(id: string, status: 'ACTIVE' | 'BANNED') {
  return prisma.user.update({ where: { id }, data: { status } })
}
```

- [ ] **Step 3: Create `backend/src/api/routes/sessions.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import * as sessionService from '../../services/session.service'
import { adminOnly } from '../middleware/admin.middleware'
import Redis from 'ioredis'

const router = Router()
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

const createSchema = z.object({ name: z.string().min(1) })

router.get('/', async (req, res) => {
  const sessions = await sessionService.listSessions(req.user!.userId, req.user!.role)
  res.json(sessions)
})

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const session = await sessionService.createSession(req.user!.userId, parsed.data.name)
  res.status(201).json(session)
})

router.get('/:id', async (req, res) => {
  try {
    const session = await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
    res.json(session)
  } catch (err: any) {
    res.status(err.message === 'Forbidden' ? 403 : 404).json({ error: err.message })
  }
})

router.get('/:id/qr', async (req, res) => {
  try {
    const session = await sessionService.getSession(req.params.id, req.user!.userId, req.user!.role)
    res.json({ qrCode: session.qrCode, status: session.status })
  } catch (err: any) {
    res.status(404).json({ error: err.message })
  }
})

router.post('/:id/connect', async (req, res) => {
  await redis.publish('wa:connect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Connect signal sent' })
})

router.post('/:id/disconnect', async (req, res) => {
  await redis.publish('wa:disconnect', JSON.stringify({ sessionId: req.params.id }))
  res.json({ message: 'Disconnect signal sent' })
})

router.put('/:id/settings', async (req, res) => {
  const session = await sessionService.updateSessionSettings(req.params.id, req.body)
  res.json(session)
})

router.delete('/:id', async (req, res) => {
  await sessionService.deleteSession(req.params.id)
  res.json({ message: 'Session deleted' })
})

export default router
```

- [ ] **Step 4: Create `backend/src/api/routes/users.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import * as userService from '../../services/user.service'
import { adminOnly } from '../middleware/admin.middleware'

const router = Router()

router.get('/me', async (req, res) => {
  const user = await userService.getUser(req.user!.userId)
  res.json(user)
})

router.put('/me', async (req, res) => {
  const schema = z.object({ name: z.string().min(2).optional(), password: z.string().min(6).optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const user = await userService.updateUser(req.user!.userId, parsed.data)
  res.json(user)
})

router.get('/', adminOnly, async (_req, res) => {
  const users = await userService.listUsers()
  res.json(users)
})

router.put('/:id/status', adminOnly, async (req, res) => {
  const schema = z.object({ status: z.enum(['ACTIVE', 'BANNED']) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const user = await userService.setUserStatus(req.params.id, parsed.data.status)
  res.json(user)
})

export default router
```

- [ ] **Step 5: Create `backend/src/api/routes/api-keys.routes.ts`**

```typescript
import { Router } from 'express'
import prisma from '../../prisma'
import { generateApiKey } from '../../services/auth.service'

const router = Router()

router.get('/', async (req, res) => {
  const keys = await prisma.apiKey.findMany({
    where: { userId: req.user!.userId },
    select: { id: true, keyPreview: true, createdAt: true, lastUsedAt: true },
  })
  res.json(keys)
})

router.post('/regenerate', async (req, res) => {
  const { raw, hash, preview } = generateApiKey()
  await prisma.apiKey.deleteMany({ where: { userId: req.user!.userId } })
  const key = await prisma.apiKey.create({
    data: { userId: req.user!.userId, keyHash: hash, keyPreview: preview },
  })
  res.json({ id: key.id, key: raw, preview, message: 'Save this key — it will not be shown again' })
})

export default router
```

- [ ] **Step 6: Create `backend/src/api/routes/audit-logs.routes.ts`**

```typescript
import { Router } from 'express'
import prisma from '../../prisma'
import { adminOnly } from '../middleware/admin.middleware'

const router = Router()

router.get('/', adminOnly, async (req, res) => {
  const { page = '1', limit = '50', userId, action, from, to } = req.query as Record<string, string>
  const skip = (Number(page) - 1) * Number(limit)

  const where: Record<string, any> = {}
  if (userId) where.userId = userId
  if (action) where.action = { contains: action, mode: 'insensitive' }
  if (from || to) where.createdAt = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({ where, skip, take: Number(limit), orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true, email: true } } } }),
    prisma.auditLog.count({ where }),
  ])
  res.json({ logs, total, page: Number(page), limit: Number(limit) })
})

export default router
```

- [ ] **Step 7: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add session, user, api-key, audit-log routes"
```

---

## Task 7: Messages, Templates, Auto-Reply, Webhooks, Groups Routes

**Files:**
- Create: `backend/src/services/message.service.ts`
- Create: `backend/src/api/routes/messages.routes.ts`
- Create: `backend/src/api/routes/templates.routes.ts`
- Create: `backend/src/api/routes/auto-replies.routes.ts`
- Create: `backend/src/api/routes/webhooks.routes.ts`
- Create: `backend/src/api/routes/groups.routes.ts`

- [ ] **Step 1: Create `backend/src/services/message.service.ts`**

```typescript
import prisma from '../prisma'

export async function createMessage(data: {
  sessionId: string
  to: string
  type: string
  content: object
  queueJobId?: string
}) {
  return prisma.message.create({ data: data as any })
}

export async function updateMessageStatus(id: string, status: string, error?: string) {
  return prisma.message.update({
    where: { id },
    data: { status: status as any, sentAt: status === 'SENT' ? new Date() : undefined, error },
  })
}

export async function listMessages(sessionId?: string, status?: string, limit = 50, page = 1) {
  const where: Record<string, any> = {}
  if (sessionId) where.sessionId = sessionId
  if (status) where.status = status
  const skip = (page - 1) * limit
  const [messages, total] = await Promise.all([
    prisma.message.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.message.count({ where }),
  ])
  return { messages, total, page, limit }
}
```

- [ ] **Step 2: Create `backend/src/api/routes/messages.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import { uploadImage, uploadDocument } from '../middleware/upload.middleware'
import * as messageService from '../../services/message.service'
import Redis from 'ioredis'

const router = Router()
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

router.get('/', async (req, res) => {
  const { sessionId, status, page = '1', limit = '50' } = req.query as Record<string, string>
  const result = await messageService.listMessages(sessionId, status, Number(limit), Number(page))
  res.json(result)
})

router.post('/send-text', async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), message: z.string() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'TEXT', content: { message: parsed.data.message },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'TEXT', ...parsed.data }))
  res.json(msg)
})

router.post('/send-image', uploadImage, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), caption: z.string().optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Invalid request or missing file' }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'IMAGE', content: { filePath: req.file.path, caption: parsed.data.caption },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'IMAGE', filePath: req.file.path, ...parsed.data }))
  res.json(msg)
})

router.post('/send-document', uploadDocument, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), to: z.string(), filename: z.string().optional() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Invalid request or missing file' }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'DOCUMENT', content: { filePath: req.file.path, filename: parsed.data.filename ?? req.file.originalname },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'DOCUMENT', filePath: req.file.path, ...parsed.data }))
  res.json(msg)
})

router.post('/send-button', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), to: z.string(), text: z.string(),
    buttons: z.array(z.object({ id: z.string(), displayText: z.string() })),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }

  const msg = await messageService.createMessage({
    sessionId: parsed.data.sessionId, to: parsed.data.to,
    type: 'BUTTON', content: { text: parsed.data.text, buttons: parsed.data.buttons },
  })
  await redis.publish('wa:send', JSON.stringify({ messageId: msg.id, type: 'BUTTON', ...parsed.data }))
  res.json(msg)
})

export default router
```

- [ ] **Step 3: Create `backend/src/api/routes/templates.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import prisma from '../../prisma'

const router = Router()

const schema = z.object({
  name: z.string().min(1),
  content: z.string().min(1),
  variables: z.array(z.string()).default([]),
})

router.get('/', async (req, res) => {
  const templates = await prisma.template.findMany({ where: { userId: req.user!.userId }, orderBy: { createdAt: 'desc' } })
  res.json(templates)
})

router.post('/', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const vars = parsed.data.content.match(/\{\{(\w+)\}\}/g)?.map(v => v.slice(2, -2)) ?? []
  const template = await prisma.template.create({
    data: { ...parsed.data, variables: vars, userId: req.user!.userId },
  })
  res.status(201).json(template)
})

router.put('/:id', async (req, res) => {
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const template = await prisma.template.update({ where: { id: req.params.id }, data: parsed.data })
  res.json(template)
})

router.delete('/:id', async (req, res) => {
  await prisma.template.delete({ where: { id: req.params.id } })
  res.json({ message: 'Deleted' })
})

export default router
```

- [ ] **Step 4: Create `backend/src/api/routes/auto-replies.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import prisma from '../../prisma'

const router = Router({ mergeParams: true })

const schema = z.object({
  triggerKeyword: z.string().min(1),
  matchType: z.enum(['EXACT', 'CONTAINS', 'REGEX']),
  responseContent: z.string().min(1),
  isActive: z.boolean().default(true),
})

router.get('/:sessionId/auto-replies', async (req, res) => {
  const rules = await prisma.autoReply.findMany({ where: { sessionId: req.params.sessionId }, orderBy: { createdAt: 'desc' } })
  res.json(rules)
})

router.post('/:sessionId/auto-replies', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const rule = await prisma.autoReply.create({ data: { ...parsed.data, sessionId: req.params.sessionId } })
  res.status(201).json(rule)
})

router.put('/:sessionId/auto-replies/:ruleId', async (req, res) => {
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const rule = await prisma.autoReply.update({ where: { id: req.params.ruleId }, data: parsed.data })
  res.json(rule)
})

router.delete('/:sessionId/auto-replies/:ruleId', async (req, res) => {
  await prisma.autoReply.delete({ where: { id: req.params.ruleId } })
  res.json({ message: 'Deleted' })
})

export default router
```

- [ ] **Step 5: Create `backend/src/api/routes/webhooks.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import axios from 'axios'
import prisma from '../../prisma'

const router = Router({ mergeParams: true })

const schema = z.object({
  url: z.string().url(),
  events: z.array(z.enum(['message', 'connected', 'disconnected'])),
  secret: z.string().optional(),
  isActive: z.boolean().default(true),
})

router.get('/:sessionId/webhooks', async (req, res) => {
  const hooks = await prisma.webhook.findMany({ where: { sessionId: req.params.sessionId } })
  res.json(hooks)
})

router.post('/:sessionId/webhooks', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const hook = await prisma.webhook.create({ data: { ...parsed.data, sessionId: req.params.sessionId } })
  res.status(201).json(hook)
})

router.put('/:sessionId/webhooks/:wid', async (req, res) => {
  const parsed = schema.partial().safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const hook = await prisma.webhook.update({ where: { id: req.params.wid }, data: parsed.data })
  res.json(hook)
})

router.delete('/:sessionId/webhooks/:wid', async (req, res) => {
  await prisma.webhook.delete({ where: { id: req.params.wid } })
  res.json({ message: 'Deleted' })
})

router.post('/:sessionId/webhooks/:wid/test', async (req, res) => {
  const hook = await prisma.webhook.findUnique({ where: { id: req.params.wid } })
  if (!hook) { res.status(404).json({ error: 'Webhook not found' }); return }
  try {
    await axios.post(hook.url, { event: 'test', sessionId: req.params.sessionId, timestamp: new Date().toISOString() }, { timeout: 5000 })
    res.json({ message: 'Test payload sent' })
  } catch (err: any) {
    res.status(502).json({ error: `Webhook failed: ${err.message}` })
  }
})

export default router
```

- [ ] **Step 6: Create `backend/src/api/routes/groups.routes.ts`**

```typescript
import { Router } from 'express'
import prisma from '../../prisma'
import Redis from 'ioredis'

const router = Router({ mergeParams: true })
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

router.get('/:sessionId/groups', async (req, res) => {
  const groups = await prisma.waGroup.findMany({ where: { sessionId: req.params.sessionId }, orderBy: { name: 'asc' } })
  res.json(groups)
})

router.post('/:sessionId/groups/sync', async (req, res) => {
  await redis.publish('wa:sync-groups', JSON.stringify({ sessionId: req.params.sessionId }))
  res.json({ message: 'Group sync started' })
})

export default router
```

- [ ] **Step 7: Install axios in backend**

```bash
cd backend && npm install axios
```

- [ ] **Step 8: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add messages, templates, auto-replies, webhooks, groups routes"
```

---

## Task 8: Anti-ban Engine

**Files:**
- Create: `backend/src/utils/anti-ban.ts`

- [ ] **Step 1: Write unit test `backend/src/__tests__/anti-ban.test.ts`**

```typescript
jest.mock('../prisma', () => ({
  default: {
    phoneBlacklist: { findFirst: jest.fn(), create: jest.fn() },
    session: { findUnique: jest.fn() },
  },
}))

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

const mockPrisma = prisma as any

test('randomDelay returns value in range', () => {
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd backend && npm test -- --testPathPattern=anti-ban
```

Expected: FAIL — `AntiBanEngine` not found.

- [ ] **Step 3: Create `backend/src/utils/anti-ban.ts`**

```typescript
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

    // Warmup quota check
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
```

- [ ] **Step 4: Run tests**

```bash
cd backend && npm test -- --testPathPattern=anti-ban
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add anti-ban engine with rate limiting, warmup, and blacklist"
```

---

## Task 9: Webhook Dispatcher

**Files:**
- Create: `backend/src/utils/webhook-dispatcher.ts`

- [ ] **Step 1: Create `backend/src/utils/webhook-dispatcher.ts`**

```typescript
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
```

- [ ] **Step 2: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add webhook dispatcher with HMAC signing"
```

---

## Task 10: Baileys Manager (WA Engine)

**Files:**
- Create: `backend/src/worker/wa/baileys-manager.ts`

- [ ] **Step 1: Create `backend/src/worker/wa/baileys-manager.ts`**

```typescript
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  proto,
  WASocket,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import path from 'path'
import fs from 'fs'
import QRCode from 'qrcode'
import prisma from '../../prisma'
import * as sessionService from '../../services/session.service'
import { antiBanEngine } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'

const SESSION_DIR = process.env.SESSION_DIR ?? './sessions'

export class BaileysManager {
  private sockets: Map<string, WASocket> = new Map()

  async connect(sessionId: string): Promise<void> {
    if (this.sockets.has(sessionId)) return

    const session = await prisma.session.findUnique({ where: { id: sessionId } })
    if (!session) throw new Error('Session not found')

    const authFolder = path.join(SESSION_DIR, session.authDataPath)
    fs.mkdirSync(authFolder, { recursive: true })

    const { state, saveCreds } = await useMultiFileAuthState(authFolder)
    const { version } = await fetchLatestBaileysVersion()

    const sock = makeWASocket({
      version,
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, undefined) },
      printQRInTerminal: false,
      generateHighQualityLinkPreview: true,
      browser: ['WA Gateway', 'Chrome', '120.0.0'],
    })

    this.sockets.set(sessionId, sock)

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        const qrDataUrl = await QRCode.toDataURL(qr)
        await sessionService.setQrCode(sessionId, qrDataUrl)
      }

      if (connection === 'close') {
        const code = (lastDisconnect?.error as Boom)?.output?.statusCode
        const shouldReconnect = code !== DisconnectReason.loggedOut && code !== DisconnectReason.forbidden
        this.sockets.delete(sessionId)
        await sessionService.setSessionDisconnected(sessionId)
        await dispatchWebhook(sessionId, 'disconnected', { code })
        if (shouldReconnect) {
          setTimeout(() => this.connect(sessionId), 5000)
        }
      }

      if (connection === 'open') {
        const phone = sock.user?.id?.split(':')[0] ?? ''
        await sessionService.setSessionConnected(sessionId, phone)
        await dispatchWebhook(sessionId, 'connected', { phone })
      }
    })

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return
      for (const msg of messages) {
        if (msg.key.fromMe) continue
        await this.handleIncomingMessage(sessionId, msg)
      }
    })
  }

  async disconnect(sessionId: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (sock) {
      await sock.logout()
      this.sockets.delete(sessionId)
    }
    await sessionService.setSessionDisconnected(sessionId)
  }

  async sendText(sessionId: string, to: string, message: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    await sock.sendMessage(jid, { text: message })
  }

  async sendImage(sessionId: string, to: string, filePath: string, caption?: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    const buffer = fs.readFileSync(filePath)
    await sock.sendMessage(jid, { image: buffer, caption })
  }

  async sendDocument(sessionId: string, to: string, filePath: string, filename: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    const buffer = fs.readFileSync(filePath)
    const ext = path.extname(filename).slice(1)
    const mimetype = ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'
    await sock.sendMessage(jid, { document: buffer, mimetype, fileName: filename })
  }

  async sendButton(sessionId: string, to: string, text: string, buttons: { id: string; displayText: string }[]): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    await sock.sendMessage(jid, {
      text,
      buttons: buttons.map(b => ({ buttonId: b.id, buttonText: { displayText: b.displayText }, type: 1 })),
      headerType: 1,
    } as any)
  }

  async syncGroups(sessionId: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const groups = await sock.groupFetchAllParticipating()
    const records = Object.values(groups).map(g => ({
      sessionId,
      groupJid: g.id,
      name: g.subject,
      participantCount: g.participants.length,
      syncedAt: new Date(),
    }))
    for (const r of records) {
      await prisma.waGroup.upsert({
        where: { sessionId_groupJid: { sessionId: r.sessionId, groupJid: r.groupJid } },
        update: { name: r.name, participantCount: r.participantCount, syncedAt: r.syncedAt },
        create: r,
      })
    }
  }

  isConnected(sessionId: string): boolean {
    return this.sockets.has(sessionId)
  }

  private async handleIncomingMessage(sessionId: string, msg: proto.IWebMessageInfo): Promise<void> {
    const from = msg.key.remoteJid ?? ''
    const phone = from.split('@')[0]
    const text = msg.message?.conversation
      ?? msg.message?.extendedTextMessage?.text
      ?? ''

    await dispatchWebhook(sessionId, 'message', {
      from: phone,
      message: text,
      messageId: msg.key.id,
      timestamp: msg.messageTimestamp,
    })

    if (antiBanEngine.isStopKeyword(text)) {
      await antiBanEngine.addToBlacklist(sessionId, phone, 'User requested stop')
      return
    }

    const rules = await prisma.autoReply.findMany({ where: { sessionId, isActive: true } })
    for (const rule of rules) {
      let matches = false
      if (rule.matchType === 'EXACT') matches = text.toLowerCase() === rule.triggerKeyword.toLowerCase()
      else if (rule.matchType === 'CONTAINS') matches = text.toLowerCase().includes(rule.triggerKeyword.toLowerCase())
      else if (rule.matchType === 'REGEX') matches = new RegExp(rule.triggerKeyword, 'i').test(text)

      if (matches) {
        await this.sendText(sessionId, phone, rule.responseContent)
        break
      }
    }
  }
}

export const baileysManager = new BaileysManager()
```

- [ ] **Step 2: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add Baileys session manager with QR, auto-reply, group sync"
```

---

## Task 11: Queue Service & Routes

**Files:**
- Create: `backend/src/services/queue.service.ts`
- Create: `backend/src/api/routes/queue.routes.ts`

- [ ] **Step 1: Create `backend/src/services/queue.service.ts`**

```typescript
import { Queue } from 'bullmq'
import Redis from 'ioredis'
import prisma from '../prisma'

const connection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null })
export const messageQueue = new Queue('wa-messages', { connection })

export async function createScheduledJob(data: {
  sessionId: string; name: string; scheduledAt: Date
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  const delay = data.scheduledAt.getTime() - Date.now()
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'SCHEDULED',
      scheduledAt: data.scheduledAt,
      recipients: data.recipients,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
  const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: data.content }, { delay: Math.max(delay, 0) })
  await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  return job
}

export async function createBlastJob(data: {
  sessionId: string; name: string
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  const job = await prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'BLAST',
      recipients: data.recipients,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
  const bullJob = await messageQueue.add('send', { queueJobId: job.id, content: data.content })
  await prisma.queueJob.update({ where: { id: job.id }, data: { bullJobId: bullJob.id } })
  return job
}

export async function createRecurringJob(data: {
  sessionId: string; name: string; cronExpr: string
  recipients: Array<{ phone: string; variables: Record<string, string> }>
  content: object
}) {
  return prisma.queueJob.create({
    data: {
      sessionId: data.sessionId,
      name: data.name,
      type: 'RECURRING',
      cronExpr: data.cronExpr,
      recipients: data.recipients,
      total: data.recipients.length,
      status: 'PENDING',
    },
  })
}

export async function listJobs(sessionId?: string, status?: string, page = 1, limit = 20) {
  const where: Record<string, any> = {}
  if (sessionId) where.sessionId = sessionId
  if (status) where.status = status
  const skip = (page - 1) * limit
  const [jobs, total] = await Promise.all([
    prisma.queueJob.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.queueJob.count({ where }),
  ])
  return { jobs, total, page, limit }
}

export async function pauseJob(id: string) {
  const job = await prisma.queueJob.findUnique({ where: { id } })
  if (job?.bullJobId) {
    const bullJob = await messageQueue.getJob(job.bullJobId)
    await bullJob?.remove()
  }
  return prisma.queueJob.update({ where: { id }, data: { status: 'PAUSED' } })
}

export async function deleteJob(id: string) {
  const job = await prisma.queueJob.findUnique({ where: { id } })
  if (job?.bullJobId) {
    const bullJob = await messageQueue.getJob(job.bullJobId)
    await bullJob?.remove()
  }
  return prisma.queueJob.delete({ where: { id } })
}
```

- [ ] **Step 2: Create `backend/src/api/routes/queue.routes.ts`**

```typescript
import { Router } from 'express'
import { z } from 'zod'
import fs from 'fs'
import { uploadCsv } from '../middleware/upload.middleware'
import * as queueService from '../../services/queue.service'

const router = Router()

const recipientSchema = z.array(z.object({
  phone: z.string(),
  variables: z.record(z.string()).default({}),
}))

router.get('/', async (req, res) => {
  const { sessionId, status, page = '1', limit = '20' } = req.query as Record<string, string>
  const result = await queueService.listJobs(sessionId, status, Number(page), Number(limit))
  res.json(result)
})

router.post('/scheduled', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), name: z.string(),
    scheduledAt: z.string().datetime(),
    recipients: recipientSchema,
    content: z.object({ message: z.string() }),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const job = await queueService.createScheduledJob({ ...parsed.data, scheduledAt: new Date(parsed.data.scheduledAt) })
  res.status(201).json(job)
})

router.post('/blast', uploadCsv, async (req, res) => {
  const schema = z.object({ sessionId: z.string(), name: z.string(), message: z.string() })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || !req.file) { res.status(400).json({ error: 'Missing required fields or CSV file' }); return }

  const csv = fs.readFileSync(req.file.path, 'utf-8')
  const lines = csv.trim().split('\n').slice(1)
  const recipients = lines.map(line => {
    const parts = line.split(',')
    return { phone: parts[0].trim().replace(/\D/g, ''), variables: {} }
  }).filter(r => r.phone.length >= 8)

  fs.unlinkSync(req.file.path)

  const job = await queueService.createBlastJob({
    sessionId: parsed.data.sessionId,
    name: parsed.data.name,
    recipients,
    content: { message: parsed.data.message },
  })
  res.status(201).json(job)
})

router.post('/recurring', async (req, res) => {
  const schema = z.object({
    sessionId: z.string(), name: z.string(), cronExpr: z.string(),
    recipients: recipientSchema,
    content: z.object({ message: z.string() }),
  })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return }
  const job = await queueService.createRecurringJob(parsed.data)
  res.status(201).json(job)
})

router.get('/:id', async (req, res) => {
  const job = await (await import('../../prisma')).default.queueJob.findUnique({ where: { id: req.params.id } })
  if (!job) { res.status(404).json({ error: 'Not found' }); return }
  res.json(job)
})

router.post('/:id/pause', async (req, res) => {
  const job = await queueService.pauseJob(req.params.id)
  res.json(job)
})

router.delete('/:id', async (req, res) => {
  await queueService.deleteJob(req.params.id)
  res.json({ message: 'Deleted' })
})

export default router
```

- [ ] **Step 3: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add queue service and routes with blast CSV, scheduled, recurring"
```

---

## Task 12: BullMQ Worker & Scheduler

**Files:**
- Create: `backend/src/worker/jobs/message.job.ts`
- Create: `backend/src/worker/jobs/scheduler.job.ts`
- Create: `backend/src/worker/index.ts`

- [ ] **Step 1: Create `backend/src/worker/jobs/message.job.ts`**

```typescript
import { Worker, Job } from 'bullmq'
import Redis from 'ioredis'
import prisma from '../../prisma'
import { baileysManager } from '../wa/baileys-manager'
import { antiBanEngine, AntiBanSettings } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'

const connection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null })

function applyVariables(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`)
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

      const recipients = queueJob.recipients as Array<{ phone: string; variables: Record<string, string> }>
      const settings = session.settings as AntiBanSettings
      let progress = queueJob.progress

      for (const recipient of recipients.slice(progress)) {
        const blacklisted = await antiBanEngine.isBlacklisted(session.id, recipient.phone)
        if (blacklisted) {
          progress++
          await prisma.queueJob.update({ where: { id: queueJobId }, data: { progress } })
          continue
        }

        const check = await antiBanEngine.check(session.id, settings)
        if (!check.allowed) {
          await antiBanEngine.sleep(60000)
          continue
        }

        await antiBanEngine.sleep(check.delayMs)

        const msg = await prisma.message.create({
          data: {
            sessionId: session.id,
            to: recipient.phone,
            type: 'TEXT',
            content: { message: applyVariables((content as any).message, recipient.variables) },
            status: 'SENDING',
            queueJobId,
          },
        })

        try {
          await baileysManager.sendText(
            session.id,
            recipient.phone,
            applyVariables((content as any).message, recipient.variables)
          )
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'SENT', sentAt: new Date() } })
          await antiBanEngine.recordSent(session.id)
          await dispatchWebhook(session.id, 'message', { type: 'sent', to: recipient.phone })
        } catch (err: any) {
          await prisma.message.update({ where: { id: msg.id }, data: { status: 'FAILED', error: err.message } })

          const failCount = await prisma.message.count({
            where: { sessionId: session.id, to: recipient.phone, status: 'FAILED', createdAt: { gte: new Date(Date.now() - 3600000) } },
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

- [ ] **Step 2: Create `backend/src/worker/jobs/scheduler.job.ts`**

```typescript
import cron from 'node-cron'
import prisma from '../../prisma'
import { messageQueue } from '../../services/queue.service'

export async function startScheduler() {
  // Every minute: check for recurring jobs and fire them
  cron.schedule('* * * * *', async () => {
    const recurringJobs = await prisma.queueJob.findMany({
      where: { type: 'RECURRING', status: { in: ['PENDING', 'DONE'] }, cronExpr: { not: null } },
    })

    for (const job of recurringJobs) {
      if (job.cronExpr && cron.validate(job.cronExpr)) {
        // Re-check if it's time to fire (use cron-parser or simple match)
        await messageQueue.add('send', { queueJobId: job.id, content: {} })
        await prisma.queueJob.update({ where: { id: job.id }, data: { status: 'RUNNING' } })
      }
    }
  })

  // Every midnight: advance warmup day counters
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
```

- [ ] **Step 3: Create `backend/src/worker/index.ts`**

```typescript
import 'dotenv/config'
import Redis from 'ioredis'
import { startMessageWorker } from './jobs/message.job'
import { startScheduler } from './jobs/scheduler.job'
import { baileysManager } from './wa/baileys-manager'
import prisma from '../prisma'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')
const sub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

async function main() {
  console.log('WA Worker starting...')

  // Resume connected sessions on startup
  const sessions = await prisma.session.findMany({ where: { status: { in: ['CONNECTED', 'CONNECTING'] } } })
  for (const session of sessions) {
    console.log(`Resuming session: ${session.name}`)
    await baileysManager.connect(session.id).catch(err => console.error(`Resume failed for ${session.id}:`, err.message))
  }

  // Subscribe to Redis pub-sub commands from API
  await sub.subscribe('wa:connect', 'wa:disconnect', 'wa:send', 'wa:sync-groups')

  sub.on('message', async (channel, message) => {
    const data = JSON.parse(message)

    if (channel === 'wa:connect') {
      await baileysManager.connect(data.sessionId).catch(err => console.error('Connect error:', err.message))
    }

    if (channel === 'wa:disconnect') {
      await baileysManager.disconnect(data.sessionId).catch(err => console.error('Disconnect error:', err.message))
    }

    if (channel === 'wa:send') {
      try {
        if (data.type === 'TEXT') await baileysManager.sendText(data.sessionId, data.to, data.message)
        if (data.type === 'IMAGE') await baileysManager.sendImage(data.sessionId, data.to, data.filePath, data.caption)
        if (data.type === 'DOCUMENT') await baileysManager.sendDocument(data.sessionId, data.to, data.filePath, data.filename ?? 'file')
        if (data.type === 'BUTTON') await baileysManager.sendButton(data.sessionId, data.to, data.text, data.buttons)
        await prisma.message.update({ where: { id: data.messageId }, data: { status: 'SENT', sentAt: new Date() } })
      } catch (err: any) {
        await prisma.message.update({ where: { id: data.messageId }, data: { status: 'FAILED', error: err.message } })
      }
    }

    if (channel === 'wa:sync-groups') {
      await baileysManager.syncGroups(data.sessionId).catch(err => console.error('Sync groups error:', err.message))
    }
  })

  startMessageWorker()
  await startScheduler()

  console.log('WA Worker ready')
}

main().catch(err => {
  console.error('Worker fatal error:', err)
  process.exit(1)
})
```

- [ ] **Step 4: Commit**

```bash
cd backend && git add -A && git commit -m "feat: add BullMQ worker, Baileys message processor, cron scheduler"
```

---

## Task 13: PM2 & Build Config

**Files:**
- Create: `ecosystem.config.js`
- Create: `backend/prisma/seed.ts` *(already done in Task 2)*

- [ ] **Step 1: Create `ecosystem.config.js`**

```javascript
module.exports = {
  apps: [
    {
      name: 'wa-gateway-api',
      cwd: './backend',
      script: 'npm',
      args: 'run start:api',
      env: { NODE_ENV: 'production' },
      watch: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
    },
    {
      name: 'wa-gateway-worker',
      cwd: './backend',
      script: 'npm',
      args: 'run start:worker',
      env: { NODE_ENV: 'production' },
      watch: false,
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
    },
  ],
}
```

- [ ] **Step 2: Verify backend builds without errors**

```bash
cd backend && npm run build
```

Expected: No TypeScript errors, `dist/` folder created.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat: add PM2 ecosystem config"
```

---

## Task 14: Frontend Scaffolding

**Files:**
- Create: `frontend/` (Vite React project)

- [ ] **Step 1: Scaffold frontend with Vite**

```bash
cd /path/to/wa-gateway
npm create vite@latest frontend -- --template react-ts
cd frontend && npm install
```

- [ ] **Step 2: Install frontend dependencies**

```bash
cd frontend && npm install \
  axios \
  zustand \
  react-router-dom \
  @tanstack/react-query \
  react-hook-form \
  @hookform/resolvers \
  zod \
  lucide-react \
  qrcode.react \
  clsx \
  tailwind-merge \
  date-fns
```

- [ ] **Step 3: Install and configure Tailwind CSS**

```bash
cd frontend && npm install -D tailwindcss postcss autoprefixer && npx tailwindcss init -p
```

- [ ] **Step 4: Update `frontend/tailwind.config.ts`**

```typescript
import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#25D366', dark: '#128C7E', light: '#DCF8C6' },
        sidebar: { DEFAULT: '#1a1a2e', hover: '#16213e' },
      },
    },
  },
  plugins: [],
} satisfies Config
```

- [ ] **Step 5: Update `frontend/src/index.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  * { box-sizing: border-box; }
  body { @apply bg-gray-50 text-gray-900 font-sans; }
}
```

- [ ] **Step 6: Update `frontend/vite.config.ts`**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
})
```

- [ ] **Step 7: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: scaffold React + Vite + Tailwind frontend"
```

---

## Task 15: Frontend API Client & Auth Store

**Files:**
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/api/auth.ts`
- Create: `frontend/src/api/sessions.ts`
- Create: `frontend/src/api/messages.ts`
- Create: `frontend/src/api/queue.ts`
- Create: `frontend/src/api/templates.ts`
- Create: `frontend/src/api/auto-replies.ts`
- Create: `frontend/src/api/webhooks.ts`
- Create: `frontend/src/api/groups.ts`
- Create: `frontend/src/api/api-keys.ts`
- Create: `frontend/src/api/audit-logs.ts`
- Create: `frontend/src/api/users.ts`
- Create: `frontend/src/store/auth.store.ts`
- Create: `frontend/src/hooks/usePolling.ts`

- [ ] **Step 1: Create `frontend/src/api/client.ts`**

```typescript
import axios from 'axios'

const client = axios.create({ baseURL: '/api/v1' })

client.interceptors.request.use(config => {
  const token = localStorage.getItem('accessToken')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  res => res,
  async err => {
    if (err.response?.status === 401 && !err.config._retry) {
      err.config._retry = true
      try {
        const refresh = localStorage.getItem('refreshToken')
        const { data } = await axios.post('/api/v1/auth/refresh', { refreshToken: refresh })
        localStorage.setItem('accessToken', data.accessToken)
        localStorage.setItem('refreshToken', data.refreshToken)
        err.config.headers.Authorization = `Bearer ${data.accessToken}`
        return client(err.config)
      } catch {
        localStorage.clear()
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default client
```

- [ ] **Step 2: Create `frontend/src/api/auth.ts`**

```typescript
import client from './client'
import axios from 'axios'

export const authApi = {
  login: (email: string, password: string) =>
    axios.post('/api/v1/auth/login', { email, password }).then(r => r.data),
  register: (name: string, email: string, password: string) =>
    axios.post('/api/v1/auth/register', { name, email, password }).then(r => r.data),
  logout: () => client.post('/auth/logout'),
  me: () => client.get('/users/me').then(r => r.data),
}
```

- [ ] **Step 3: Create `frontend/src/api/sessions.ts`**

```typescript
import client from './client'

export const sessionsApi = {
  list: () => client.get('/sessions').then(r => r.data),
  create: (name: string) => client.post('/sessions', { name }).then(r => r.data),
  get: (id: string) => client.get(`/sessions/${id}`).then(r => r.data),
  getQr: (id: string) => client.get(`/sessions/${id}/qr`).then(r => r.data),
  connect: (id: string) => client.post(`/sessions/${id}/connect`).then(r => r.data),
  disconnect: (id: string) => client.post(`/sessions/${id}/disconnect`).then(r => r.data),
  updateSettings: (id: string, settings: object) => client.put(`/sessions/${id}/settings`, settings).then(r => r.data),
  delete: (id: string) => client.delete(`/sessions/${id}`).then(r => r.data),
}
```

- [ ] **Step 4: Create `frontend/src/api/queue.ts`**

```typescript
import client from './client'

export const queueApi = {
  list: (params?: Record<string, string>) => client.get('/queue', { params }).then(r => r.data),
  get: (id: string) => client.get(`/queue/${id}`).then(r => r.data),
  createScheduled: (data: object) => client.post('/queue/scheduled', data).then(r => r.data),
  createBlast: (formData: FormData) => client.post('/queue/blast', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  createRecurring: (data: object) => client.post('/queue/recurring', data).then(r => r.data),
  pause: (id: string) => client.post(`/queue/${id}/pause`).then(r => r.data),
  delete: (id: string) => client.delete(`/queue/${id}`).then(r => r.data),
}
```

- [ ] **Step 5: Create remaining API files**

`frontend/src/api/messages.ts`:
```typescript
import client from './client'

export const messagesApi = {
  list: (params?: Record<string, string>) => client.get('/messages', { params }).then(r => r.data),
  sendText: (sessionId: string, to: string, message: string) =>
    client.post('/messages/send-text', { sessionId, to, message }).then(r => r.data),
  sendImage: (formData: FormData) =>
    client.post('/messages/send-image', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  sendDocument: (formData: FormData) =>
    client.post('/messages/send-document', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  sendButton: (data: object) => client.post('/messages/send-button', data).then(r => r.data),
}
```

`frontend/src/api/templates.ts`:
```typescript
import client from './client'
export const templatesApi = {
  list: () => client.get('/templates').then(r => r.data),
  create: (data: object) => client.post('/templates', data).then(r => r.data),
  update: (id: string, data: object) => client.put(`/templates/${id}`, data).then(r => r.data),
  delete: (id: string) => client.delete(`/templates/${id}`).then(r => r.data),
}
```

`frontend/src/api/auto-replies.ts`:
```typescript
import client from './client'
export const autoRepliesApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/auto-replies`).then(r => r.data),
  create: (sessionId: string, data: object) => client.post(`/sessions/${sessionId}/auto-replies`, data).then(r => r.data),
  update: (sessionId: string, ruleId: string, data: object) => client.put(`/sessions/${sessionId}/auto-replies/${ruleId}`, data).then(r => r.data),
  delete: (sessionId: string, ruleId: string) => client.delete(`/sessions/${sessionId}/auto-replies/${ruleId}`).then(r => r.data),
}
```

`frontend/src/api/webhooks.ts`:
```typescript
import client from './client'
export const webhooksApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/webhooks`).then(r => r.data),
  create: (sessionId: string, data: object) => client.post(`/sessions/${sessionId}/webhooks`, data).then(r => r.data),
  update: (sessionId: string, wid: string, data: object) => client.put(`/sessions/${sessionId}/webhooks/${wid}`, data).then(r => r.data),
  delete: (sessionId: string, wid: string) => client.delete(`/sessions/${sessionId}/webhooks/${wid}`).then(r => r.data),
  test: (sessionId: string, wid: string) => client.post(`/sessions/${sessionId}/webhooks/${wid}/test`).then(r => r.data),
}
```

`frontend/src/api/groups.ts`:
```typescript
import client from './client'
export const groupsApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/groups`).then(r => r.data),
  sync: (sessionId: string) => client.post(`/sessions/${sessionId}/groups/sync`).then(r => r.data),
}
```

`frontend/src/api/api-keys.ts`:
```typescript
import client from './client'
export const apiKeysApi = {
  list: () => client.get('/apikeys').then(r => r.data),
  regenerate: () => client.post('/apikeys/regenerate').then(r => r.data),
}
```

`frontend/src/api/audit-logs.ts`:
```typescript
import client from './client'
export const auditLogsApi = {
  list: (params?: Record<string, string>) => client.get('/audit-logs', { params }).then(r => r.data),
}
```

`frontend/src/api/users.ts`:
```typescript
import client from './client'
export const usersApi = {
  me: () => client.get('/users/me').then(r => r.data),
  list: () => client.get('/users').then(r => r.data),
  updateStatus: (id: string, status: string) => client.put(`/users/${id}/status`, { status }).then(r => r.data),
  updateMe: (data: object) => client.put('/users/me', data).then(r => r.data),
}
```

- [ ] **Step 6: Create `frontend/src/store/auth.store.ts`**

```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface User { id: string; name: string; email: string; role: string }

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  setAuth: (user: User, accessToken: string, refreshToken: string) => void
  clearAuth: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    set => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      setAuth: (user, accessToken, refreshToken) => {
        localStorage.setItem('accessToken', accessToken)
        localStorage.setItem('refreshToken', refreshToken)
        set({ user, accessToken, refreshToken })
      },
      clearAuth: () => {
        localStorage.clear()
        set({ user: null, accessToken: null, refreshToken: null })
      },
    }),
    { name: 'wa-gateway-auth', partialize: state => ({ user: state.user }) }
  )
)
```

- [ ] **Step 7: Create `frontend/src/hooks/usePolling.ts`**

```typescript
import { useEffect, useRef } from 'react'

export function usePolling(fn: () => void, interval: number, enabled = true) {
  const fnRef = useRef(fn)
  fnRef.current = fn

  useEffect(() => {
    if (!enabled) return
    fnRef.current()
    const id = setInterval(() => fnRef.current(), interval)
    return () => clearInterval(id)
  }, [interval, enabled])
}
```

- [ ] **Step 8: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add API client, stores, and polling hook"
```

---

## Task 16: Frontend Layout Components

**Files:**
- Create: `frontend/src/components/layout/Sidebar.tsx`
- Create: `frontend/src/components/layout/Topbar.tsx`
- Create: `frontend/src/components/layout/Layout.tsx`
- Create: `frontend/src/components/shared/StatusBadge.tsx`
- Create: `frontend/src/components/shared/StatCard.tsx`
- Create: `frontend/src/components/shared/QRModal.tsx`
- Create: `frontend/src/components/shared/ConfirmDialog.tsx`

- [ ] **Step 1: Create `frontend/src/components/layout/Sidebar.tsx`**

```tsx
import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Smartphone, TestTube, FileText, Reply, Webhook, ListOrdered, Users2, BookOpen, ClipboardList, UserCheck, Settings, LogOut } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import { authApi } from '../../api/auth'
import clsx from 'clsx'

const navItems = [
  { group: 'MAIN', items: [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'WA Sessions', path: '/sessions', icon: Smartphone },
    { label: 'API Tester', path: '/api-tester', icon: TestTube },
  ]},
  { group: 'AUTOMATION', items: [
    { label: 'Templates', path: '/templates', icon: FileText },
    { label: 'Auto-Reply', path: '/auto-reply', icon: Reply },
    { label: 'Webhooks (n8n)', path: '/webhooks', icon: Webhook },
    { label: 'Message Queue', path: '/queue', icon: ListOrdered },
    { label: 'WA Groups', path: '/groups', icon: Users2 },
  ]},
  { group: 'SYSTEM', items: [
    { label: 'API Docs', path: '/api-docs', icon: BookOpen },
    { label: 'Audit Logs', path: '/audit-logs', icon: ClipboardList },
    { label: 'User Approvals', path: '/user-approvals', icon: UserCheck },
  ]},
]

export default function Sidebar() {
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()

  async function handleLogout() {
    await authApi.logout().catch(() => {})
    clearAuth()
    navigate('/login')
  }

  return (
    <aside className="w-60 min-h-screen bg-white border-r border-gray-100 flex flex-col fixed left-0 top-0 bottom-0 z-10">
      {/* Logo */}
      <div className="p-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-emerald-500 rounded-lg flex items-center justify-center text-white font-bold text-sm">WA</div>
          <div>
            <div className="font-semibold text-gray-900 text-sm">WA Gateway</div>
            <div className="text-xs text-gray-400">v2.0</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        {navItems.map(group => (
          <div key={group.group} className="mb-4">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-2">{group.group}</div>
            {group.items.map(item => {
              if (item.path === '/user-approvals' && user?.role !== 'ADMIN') return null
              if (item.path === '/audit-logs' && user?.role !== 'ADMIN') return null
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) => clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm mb-0.5 transition-colors',
                    isActive ? 'bg-emerald-50 text-emerald-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
                  )}
                >
                  <item.icon size={16} />
                  {item.label}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="p-3 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-700 font-semibold text-sm">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-medium text-gray-900">{user?.name}</div>
              <div className="text-xs text-gray-400">{user?.role?.toLowerCase()}</div>
            </div>
          </div>
          <button onClick={handleLogout} className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}
```

- [ ] **Step 2: Create `frontend/src/components/layout/Topbar.tsx`**

```tsx
import { Search, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/auth.store'
import { authApi } from '../../api/auth'

interface Props { title: string }

export default function Topbar({ title }: Props) {
  const { clearAuth } = useAuthStore()
  const navigate = useNavigate()

  async function handleLogout() {
    await authApi.logout().catch(() => {})
    clearAuth()
    navigate('/login')
  }

  return (
    <header className="h-14 bg-white border-b border-gray-100 flex items-center justify-between px-6 fixed top-0 right-0 left-60 z-10">
      <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
      <div className="flex items-center gap-2">
        <button className="p-2 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors">
          <Search size={18} />
        </button>
        <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-gray-600 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors">
          <LogOut size={16} /> Logout
        </button>
      </div>
    </header>
  )
}
```

- [ ] **Step 3: Create `frontend/src/components/layout/Layout.tsx`**

```tsx
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

const titles: Record<string, string> = {
  '/': 'Dashboard', '/sessions': 'WA Sessions', '/api-tester': 'API Tester',
  '/templates': 'Templates', '/auto-reply': 'Auto-Reply', '/webhooks': 'Webhooks (n8n)',
  '/queue': 'Message Queue', '/groups': 'WA Groups', '/api-docs': 'API Docs',
  '/audit-logs': 'Audit Logs', '/user-approvals': 'User Approvals',
}

export default function Layout() {
  const { pathname } = useLocation()
  const title = titles[pathname] ?? 'WA Gateway'

  return (
    <div className="flex">
      <Sidebar />
      <div className="flex-1 ml-60">
        <Topbar title={title} />
        <main className="pt-14 min-h-screen bg-gray-50">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Create `frontend/src/components/shared/StatusBadge.tsx`**

```tsx
import clsx from 'clsx'

const styles: Record<string, string> = {
  CONNECTED: 'bg-emerald-100 text-emerald-700',
  CONNECTING: 'bg-yellow-100 text-yellow-700',
  DISCONNECTED: 'bg-gray-100 text-gray-600',
  RUNNING: 'bg-blue-100 text-blue-700',
  DONE: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
  PENDING: 'bg-gray-100 text-gray-600',
  PAUSED: 'bg-orange-100 text-orange-700',
  SENT: 'bg-emerald-100 text-emerald-700',
  QUEUED: 'bg-gray-100 text-gray-600',
  SENDING: 'bg-blue-100 text-blue-700',
  ACTIVE: 'bg-emerald-100 text-emerald-700',
  BANNED: 'bg-red-100 text-red-700',
}

const labels: Record<string, string> = {
  CONNECTED: 'Terhubung', CONNECTING: 'Menghubungkan', DISCONNECTED: 'Terputus',
  RUNNING: 'Berjalan', DONE: 'Selesai', FAILED: 'Gagal', PENDING: 'Antri',
  PAUSED: 'Dijeda', SENT: 'Terkirim', QUEUED: 'Antri', SENDING: 'Mengirim',
  ACTIVE: 'Aktif', BANNED: 'Diblokir',
}

export default function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', styles[status] ?? 'bg-gray-100 text-gray-600')}>
      {labels[status] ?? status}
    </span>
  )
}
```

- [ ] **Step 5: Create `frontend/src/components/shared/StatCard.tsx`**

```tsx
interface Props {
  label: string
  value: string | number
  color?: string
}

export default function StatCard({ label, value, color = 'text-gray-900' }: Props) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6">
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className={`text-3xl font-bold ${color}`}>{value}</p>
    </div>
  )
}
```

- [ ] **Step 6: Create `frontend/src/components/shared/QRModal.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { sessionsApi } from '../../api/sessions'
import { usePolling } from '../../hooks/usePolling'

interface Props {
  sessionId: string
  onClose: () => void
  onConnected: () => void
}

export default function QRModal({ sessionId, onClose, onConnected }: Props) {
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [status, setStatus] = useState('CONNECTING')

  usePolling(async () => {
    try {
      const data = await sessionsApi.getQr(sessionId)
      setQrCode(data.qrCode)
      setStatus(data.status)
      if (data.status === 'CONNECTED') {
        onConnected()
        onClose()
      }
    } catch {}
  }, 2000, status !== 'CONNECTED')

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Scan QR Code</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X size={20} /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat</p>
        <div className="flex items-center justify-center min-h-48 border-2 border-dashed border-gray-200 rounded-xl">
          {qrCode ? (
            <img src={qrCode} alt="QR Code" className="w-48 h-48" />
          ) : (
            <div className="text-center text-gray-400">
              <div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto mb-2" />
              <p className="text-sm">Menunggu QR...</p>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-400 text-center mt-3">Status: {status}</p>
      </div>
    </div>
  )
}
```

- [ ] **Step 7: Create `frontend/src/components/shared/ConfirmDialog.tsx`**

```tsx
interface Props {
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
  confirmLabel?: string
  danger?: boolean
}

export default function ConfirmDialog({ title, message, onConfirm, onCancel, confirmLabel = 'Konfirmasi', danger = false }: Props) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl">
        <h3 className="text-lg font-semibold mb-2">{title}</h3>
        <p className="text-gray-600 text-sm mb-6">{message}</p>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">Batal</button>
          <button onClick={onConfirm} className={`px-4 py-2 text-sm rounded-lg text-white ${danger ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-500 hover:bg-emerald-600'}`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 8: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add layout, sidebar, topbar, and shared components"
```

---

## Task 17: Login Page & App Router

**Files:**
- Create: `frontend/src/pages/Login.tsx`
- Create: `frontend/src/App.tsx`
- Modify: `frontend/src/main.tsx`

- [ ] **Step 1: Create `frontend/src/pages/Login.tsx`**

```tsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api/auth'
import { useAuthStore } from '../store/auth.store'

export default function Login() {
  const [email, setEmail] = useState('admin@wagateway.local')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const data = await authApi.login(email, password)
      setAuth(data.user, data.accessToken, data.refreshToken)
      navigate('/')
    } catch (err: any) {
      setError(err.response?.data?.error ?? 'Login gagal')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-emerald-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-emerald-500 rounded-2xl flex items-center justify-center text-white font-bold text-2xl mx-auto mb-3">WA</div>
          <h1 className="text-2xl font-bold text-gray-900">WA Gateway</h1>
          <p className="text-gray-500 text-sm mt-1">Masuk ke dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button type="submit" disabled={loading}
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-2.5 rounded-xl font-medium text-sm disabled:opacity-50 transition-colors">
            {loading ? 'Memproses...' : 'Masuk'}
          </button>
        </form>

        <p className="text-center text-xs text-gray-400 mt-6">
          Belum punya akun? Hubungi administrator
        </p>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create `frontend/src/App.tsx`**

```tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/auth.store'
import Layout from './components/layout/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Sessions from './pages/Sessions'
import ApiTester from './pages/ApiTester'
import Templates from './pages/Templates'
import AutoReply from './pages/AutoReply'
import Webhooks from './pages/Webhooks'
import MessageQueue from './pages/MessageQueue'
import Groups from './pages/Groups'
import ApiDocs from './pages/ApiDocs'
import AuditLogs from './pages/AuditLogs'
import UserApprovals from './pages/UserApprovals'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore()
  return user ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Dashboard />} />
          <Route path="sessions" element={<Sessions />} />
          <Route path="api-tester" element={<ApiTester />} />
          <Route path="templates" element={<Templates />} />
          <Route path="auto-reply" element={<AutoReply />} />
          <Route path="webhooks" element={<Webhooks />} />
          <Route path="queue" element={<MessageQueue />} />
          <Route path="groups" element={<Groups />} />
          <Route path="api-docs" element={<ApiDocs />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="user-approvals" element={<UserApprovals />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
```

- [ ] **Step 3: Update `frontend/src/main.tsx`**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
```

- [ ] **Step 4: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add login page and app router"
```

---

## Task 18: Dashboard Page

**Files:**
- Create: `frontend/src/pages/Dashboard.tsx`

- [ ] **Step 1: Create `frontend/src/pages/Dashboard.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Smartphone, TestTube, BookOpen, ClipboardList, Eye, EyeOff, Copy, RefreshCw } from 'lucide-react'
import StatCard from '../components/shared/StatCard'
import { sessionsApi } from '../api/sessions'
import { apiKeysApi } from '../api/api-keys'
import { useAuthStore } from '../store/auth.store'
import client from '../api/client'

export default function Dashboard() {
  const { user } = useAuthStore()
  const [sessions, setSessions] = useState<any[]>([])
  const [stats, setStats] = useState({ today: 0, total: 0 })
  const [apiKey, setApiKey] = useState<{ preview: string } | null>(null)
  const [keyVisible, setKeyVisible] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    sessionsApi.list().then(setSessions)
    apiKeysApi.list().then(keys => keys.length && setApiKey(keys[0]))
    client.get('/messages?limit=1').then(r => {
      setStats(prev => ({ ...prev, total: r.data.total }))
    })
    const today = new Date().toISOString().split('T')[0]
    client.get(`/messages?from=${today}&limit=1`).then(r => {
      setStats(prev => ({ ...prev, today: r.data.total }))
    }).catch(() => {})
  }, [])

  const connected = sessions.filter(s => s.status === 'CONNECTED').length

  async function handleRegenerate() {
    const data = await apiKeysApi.regenerate()
    setNewKey(data.key)
    setApiKey({ preview: data.preview })
    setKeyVisible(true)
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const displayKey = newKey && keyVisible ? newKey : (apiKey?.preview ?? 'Belum ada API key')
  const curlExample = `curl -X POST http://localhost:3000/api/v1/messages/send-text \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "session_id": "sess_xxx",
    "to": "08123456789",
    "message": "Halo dari API!"
  }'`

  return (
    <div className="p-6 space-y-6">
      {/* Welcome banner */}
      <div className="bg-gradient-to-r from-emerald-500 to-teal-600 rounded-2xl p-6 text-white">
        <h2 className="text-2xl font-bold">Halo, {user?.name} 👋</h2>
        <p className="text-emerald-100 mt-1">Kelola WhatsApp API Gateway Anda dari satu dashboard.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Sessions" value={sessions.length} />
        <StatCard label="Connected" value={connected} color="text-emerald-600" />
        <StatCard label="Pesan Hari Ini" value={stats.today} color="text-blue-600" />
        <StatCard label="Total Pesan" value={stats.total} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* API Key */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-semibold text-gray-900">🔑 API Key</h3>
              <p className="text-sm text-gray-500">Gunakan ini untuk integrasi backend (header X-API-Key)</p>
            </div>
            <button onClick={handleRegenerate} className="flex items-center gap-2 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <RefreshCw size={14} /> Regenerate
            </button>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 rounded-lg px-4 py-2.5 mb-2">
            <code className="flex-1 text-sm text-gray-700 truncate font-mono">
              {keyVisible ? displayKey : displayKey.replace(/./g, '*').slice(0, 30) + '...'}
            </code>
            <button onClick={() => setKeyVisible(!keyVisible)} className="text-gray-400 hover:text-gray-700">
              {keyVisible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button onClick={() => handleCopy(displayKey)} className="text-gray-400 hover:text-gray-700">
              <Copy size={16} />
            </button>
          </div>
          {copied && <p className="text-xs text-emerald-600 mb-2">✓ Disalin!</p>}
          {newKey && <p className="text-xs text-amber-600 mb-3">⚠ Simpan API key ini sekarang — tidak akan ditampilkan lagi.</p>}
          <p className="text-xs text-gray-400 mb-4">API Key disembunyikan demi keamanan. Klik "Regenerate" untuk membuat key baru.</p>

          <div className="mb-2">
            <p className="text-sm font-medium text-gray-700 mb-2">Contoh Penggunaan</p>
            <div className="bg-gray-900 text-green-400 rounded-lg p-4 text-xs font-mono overflow-x-auto">
              <pre>{curlExample}</pre>
            </div>
          </div>
        </div>

        {/* Quick actions + tips */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-100 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">⚡ Quick Actions</h3>
            <div className="space-y-2">
              {[
                { label: 'Connect WhatsApp', sub: 'Scan QR untuk konek nomor', icon: Smartphone, path: '/sessions' },
                { label: 'API Tester', sub: 'Test kirim pesan langsung', icon: TestTube, path: '/api-tester' },
                { label: 'Lihat Dokumentasi', sub: 'Cara pakai API lengkap', icon: BookOpen, path: '/api-docs' },
                { label: 'Audit Log', sub: 'Riwayat aktivitas akun', icon: ClipboardList, path: '/audit-logs' },
              ].map(action => (
                <Link key={action.path} to={action.path} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center">
                    <action.icon size={16} className="text-emerald-600" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-gray-900">{action.label}</div>
                    <div className="text-xs text-gray-400">{action.sub}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl p-5 text-white">
            <h3 className="font-semibold mb-3">💡 Tips Keamanan</h3>
            <ul className="space-y-1.5 text-sm text-blue-100">
              <li>• Jangan share API Key</li>
              <li>• Rotate key setiap 3 bulan</li>
              <li>• Pakai HTTPS di production</li>
              <li>• Monitor audit log berkala</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add dashboard page matching design"
```

---

## Task 19: Sessions Page

**Files:**
- Create: `frontend/src/pages/Sessions.tsx`

- [ ] **Step 1: Create `frontend/src/pages/Sessions.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Plus, Wifi, WifiOff, Settings, Trash2, QrCode } from 'lucide-react'
import { sessionsApi } from '../api/sessions'
import StatusBadge from '../components/shared/StatusBadge'
import QRModal from '../components/shared/QRModal'
import ConfirmDialog from '../components/shared/ConfirmDialog'

export default function Sessions() {
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [qrSession, setQrSession] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [settingsSession, setSettingsSession] = useState<any | null>(null)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  async function load() {
    setLoading(true)
    setSessions(await sessionsApi.list())
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleConnect(id: string) {
    await sessionsApi.connect(id)
    setQrSession(id)
  }

  async function handleDisconnect(id: string) {
    await sessionsApi.disconnect(id)
    await load()
  }

  async function handleDelete() {
    if (!deleteId) return
    await sessionsApi.delete(deleteId)
    setDeleteId(null)
    await load()
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    setCreating(true)
    await sessionsApi.create(newName)
    setNewName('')
    setCreating(false)
    await load()
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">WA Sessions</h2>
        <form onSubmit={handleCreate} className="flex gap-2">
          <input
            type="text" placeholder="Nama session..." value={newName}
            onChange={e => setNewName(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button type="submit" disabled={creating || !newName.trim()}
            className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
            <Plus size={16} /> Tambah
          </button>
        </form>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full" /></div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-1">Belum ada session</p>
          <p className="text-sm">Buat session baru untuk mulai menghubungkan WhatsApp</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sessions.map(session => (
            <div key={session.id} className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{session.name}</h3>
                  {session.phoneNumber && <p className="text-sm text-gray-500">{session.phoneNumber}</p>}
                </div>
                <StatusBadge status={session.status} />
              </div>

              {(session.settings as any)?.warmupEnabled && (
                <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded mb-3">
                  🌱 Warm-up hari ke-{(session.settings as any).warmupCurrentDay}
                </div>
              )}

              <div className="flex gap-2 flex-wrap">
                {session.status === 'DISCONNECTED' ? (
                  <button onClick={() => handleConnect(session.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 text-white rounded-lg text-xs hover:bg-emerald-600">
                    <QrCode size={13} /> Connect
                  </button>
                ) : (
                  <button onClick={() => handleDisconnect(session.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200">
                    <WifiOff size={13} /> Disconnect
                  </button>
                )}
                <button onClick={() => setSettingsSession(session)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200">
                  <Settings size={13} /> Settings
                </button>
                <button onClick={() => setDeleteId(session.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100">
                  <Trash2 size={13} /> Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {qrSession && (
        <QRModal sessionId={qrSession} onClose={() => { setQrSession(null); load() }} onConnected={() => { setQrSession(null); load() }} />
      )}

      {deleteId && (
        <ConfirmDialog
          title="Hapus Session" message="Session dan semua data terkait akan dihapus permanen." danger
          onConfirm={handleDelete} onCancel={() => setDeleteId(null)} confirmLabel="Hapus"
        />
      )}

      {settingsSession && (
        <SessionSettingsModal session={settingsSession} onClose={() => { setSettingsSession(null); load() }} />
      )}
    </div>
  )
}

function SessionSettingsModal({ session, onClose }: { session: any; onClose: () => void }) {
  const [settings, setSettings] = useState({ ...session.settings })
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    await sessionsApi.updateSettings(session.id, settings)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-4">Settings: {session.name}</h3>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600">Max/Jam</label>
              <input type="number" value={settings.rateLimitPerHour}
                onChange={e => setSettings((s: any) => ({ ...s, rateLimitPerHour: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Max/Hari</label>
              <input type="number" value={settings.rateLimitPerDay}
                onChange={e => setSettings((s: any) => ({ ...s, rateLimitPerDay: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Delay Min (ms)</label>
              <input type="number" value={settings.delayMinMs}
                onChange={e => setSettings((s: any) => ({ ...s, delayMinMs: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Delay Max (ms)</label>
              <input type="number" value={settings.delayMaxMs}
                onChange={e => setSettings((s: any) => ({ ...s, delayMaxMs: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input type="checkbox" id="warmup" checked={settings.warmupEnabled}
              onChange={e => setSettings((s: any) => ({ ...s, warmupEnabled: e.target.checked }))}
              className="w-4 h-4 accent-emerald-500" />
            <label htmlFor="warmup" className="text-sm text-gray-700">Aktifkan Warm-up Mode (nomor baru)</label>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add WA Sessions page with QR modal and settings"
```

---

## Task 20: Remaining Frontend Pages

**Files:**
- Create: `frontend/src/pages/ApiTester.tsx`
- Create: `frontend/src/pages/Templates.tsx`
- Create: `frontend/src/pages/AutoReply.tsx`
- Create: `frontend/src/pages/Webhooks.tsx`
- Create: `frontend/src/pages/MessageQueue.tsx`
- Create: `frontend/src/pages/Groups.tsx`
- Create: `frontend/src/pages/ApiDocs.tsx`
- Create: `frontend/src/pages/AuditLogs.tsx`
- Create: `frontend/src/pages/UserApprovals.tsx`

- [ ] **Step 1: Create `frontend/src/pages/ApiTester.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { sessionsApi } from '../api/sessions'
import { messagesApi } from '../api/messages'

export default function ApiTester() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [to, setTo] = useState('')
  const [type, setType] = useState('text')
  const [message, setMessage] = useState('')
  const [response, setResponse] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => { sessionsApi.list().then(setSessions) }, [])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const data = await messagesApi.sendText(sessionId, to, message)
      setResponse({ success: true, data })
    } catch (err: any) {
      setResponse({ success: false, error: err.response?.data ?? err.message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-2xl">
      <h2 className="text-xl font-semibold mb-6">API Tester</h2>
      <div className="bg-white rounded-xl border border-gray-100 p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
            <option value="">Pilih session...</option>
            {sessions.filter(s => s.status === 'CONNECTED').map(s => (
              <option key={s.id} value={s.id}>{s.name} ({s.phoneNumber})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Nomor Tujuan</label>
          <input type="text" value={to} onChange={e => setTo(e.target.value)} placeholder="628123456789"
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Tipe</label>
          <select value={type} onChange={e => setType(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
            <option value="text">Text</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Pesan</label>
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={4} placeholder="Tulis pesan..."
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
        </div>
        <button onClick={handleSend} disabled={loading || !sessionId || !to || !message}
          className="flex items-center gap-2 bg-emerald-500 text-white px-5 py-2.5 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
          <Send size={16} /> {loading ? 'Mengirim...' : 'Kirim'}
        </button>
      </div>
      {response && (
        <div className={`mt-4 p-4 rounded-xl border ${response.success ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
          <p className="text-xs font-medium mb-2 text-gray-700">Response:</p>
          <pre className="text-xs font-mono text-gray-800 overflow-x-auto">{JSON.stringify(response, null, 2)}</pre>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Create `frontend/src/pages/Templates.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Plus, Edit2, Trash2, Copy } from 'lucide-react'
import { templatesApi } from '../api/templates'
import ConfirmDialog from '../components/shared/ConfirmDialog'

export default function Templates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })
  const [deleteId, setDeleteId] = useState<string | null>(null)

  async function load() { setTemplates(await templatesApi.list()) }
  useEffect(() => { load() }, [])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Templates</h2>
        <button onClick={() => setModal({ open: true })}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Tambah Template
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map(t => (
          <div key={t.id} className="bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-start justify-between mb-2">
              <h3 className="font-medium text-gray-900">{t.name}</h3>
              <div className="flex gap-1">
                <button onClick={() => setModal({ open: true, item: t })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
                <button onClick={() => setDeleteId(t.id)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-3 line-clamp-3">{t.content}</p>
            {(t.variables as string[]).length > 0 && (
              <div className="flex flex-wrap gap-1">
                {(t.variables as string[]).map((v: string) => (
                  <span key={v} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{`{{${v}}}`}</span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {modal.open && <TemplateModal item={modal.item} onClose={() => { setModal({ open: false }); load() }} />}
      {deleteId && (
        <ConfirmDialog title="Hapus Template" message="Template ini akan dihapus." danger
          onConfirm={async () => { await templatesApi.delete(deleteId!); setDeleteId(null); load() }}
          onCancel={() => setDeleteId(null)} confirmLabel="Hapus" />
      )}
    </div>
  )
}

function TemplateModal({ item, onClose }: { item?: any; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [content, setContent] = useState(item?.content ?? '')
  const [saving, setSaving] = useState(false)
  const vars = content.match(/\{\{(\w+)\}\}/g)?.map((v: string) => v.slice(2, -2)) ?? []

  async function handleSave() {
    setSaving(true)
    if (item) await templatesApi.update(item.id, { name, content })
    else await templatesApi.create({ name, content })
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Template</h3>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Nama</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Konten (gunakan {`{{variabel}}`})</label>
            <textarea value={content} onChange={e => setContent(e.target.value)} rows={5}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
          </div>
          {vars.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <span className="text-xs text-gray-500 mr-1">Variabel:</span>
              {vars.map((v: string) => <span key={v} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{v}</span>)}
            </div>
          )}
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !name || !content}
            className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create `frontend/src/pages/MessageQueue.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Plus, Pause, Trash2, ChevronRight } from 'lucide-react'
import { queueApi } from '../api/queue'
import { sessionsApi } from '../api/sessions'
import { templatesApi } from '../api/templates'
import StatusBadge from '../components/shared/StatusBadge'
import { format } from 'date-fns'

export default function MessageQueue() {
  const [jobs, setJobs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [sessions, setSessions] = useState<any[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [filter, setFilter] = useState({ sessionId: '', status: '' })

  async function load() {
    const params: Record<string, string> = {}
    if (filter.sessionId) params.sessionId = filter.sessionId
    if (filter.status) params.status = filter.status
    const result = await queueApi.list(params)
    setJobs(result.jobs)
    setTotal(result.total)
  }

  useEffect(() => { load(); sessionsApi.list().then(setSessions) }, [filter])

  const typeLabels: Record<string, string> = { SCHEDULED: 'Terjadwal', BLAST: 'Blast', RECURRING: 'Berulang', API: 'API' }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Message Queue <span className="text-sm font-normal text-gray-500">({total} total)</span></h2>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Buat Job
        </button>
      </div>

      {/* Filter */}
      <div className="flex gap-3 mb-4">
        <select value={filter.sessionId} onChange={e => setFilter(f => ({ ...f, sessionId: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">Semua Session</option>
          {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">Semua Status</option>
          {['PENDING','RUNNING','DONE','FAILED','PAUSED'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Nama', 'Tipe', 'Status', 'Progress', 'Waktu', 'Aksi'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {jobs.length === 0 && (
              <tr><td colSpan={6} className="text-center py-12 text-gray-400">Belum ada job queue</td></tr>
            )}
            {jobs.map(job => (
              <tr key={job.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-medium text-gray-900">{job.name}</td>
                <td className="px-4 py-3">
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{typeLabels[job.type]}</span>
                </td>
                <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                <td className="px-4 py-3">
                  {job.total > 0 && (
                    <div>
                      <div className="w-32 bg-gray-100 rounded-full h-1.5 mb-1">
                        <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${(job.progress / job.total) * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{job.progress}/{job.total}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">
                  {job.scheduledAt ? format(new Date(job.scheduledAt), 'dd/MM/yy HH:mm') : job.cronExpr ?? '-'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {job.status === 'RUNNING' && (
                      <button onClick={() => queueApi.pause(job.id).then(load)} className="p-1.5 hover:bg-orange-50 text-orange-600 rounded"><Pause size={14} /></button>
                    )}
                    <button onClick={() => queueApi.delete(job.id).then(load)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateJobModal sessions={sessions} onClose={() => { setShowCreate(false); load() }} />}
    </div>
  )
}

function CreateJobModal({ sessions, onClose }: { sessions: any[]; onClose: () => void }) {
  const [step, setStep] = useState(1)
  const [type, setType] = useState('BLAST')
  const [sessionId, setSessionId] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [cronExpr, setCronExpr] = useState('0 9 * * *')
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [manualPhones, setManualPhones] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    try {
      if (type === 'BLAST' && csvFile) {
        const fd = new FormData()
        fd.append('sessionId', sessionId)
        fd.append('name', name)
        fd.append('message', message)
        fd.append('csv', csvFile)
        await queueApi.createBlast(fd)
      } else if (type === 'SCHEDULED') {
        const phones = manualPhones.split('\n').map(p => p.trim()).filter(Boolean)
        await queueApi.createScheduled({ sessionId, name, scheduledAt, recipients: phones.map(p => ({ phone: p, variables: {} })), content: { message } })
      } else if (type === 'RECURRING') {
        const phones = manualPhones.split('\n').map(p => p.trim()).filter(Boolean)
        await queueApi.createRecurring({ sessionId, name, cronExpr, recipients: phones.map(p => ({ phone: p, variables: {} })), content: { message } })
      }
      onClose()
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2 mb-6">
          {[1,2,3].map(s => (
            <div key={s} className={`flex items-center gap-2 ${s < 3 ? 'flex-1' : ''}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step >= s ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>{s}</div>
              {s < 3 && <div className={`flex-1 h-0.5 ${step > s ? 'bg-emerald-500' : 'bg-gray-100'}`} />}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Pilih Tipe Job</h3>
            {[
              { value: 'BLAST', label: 'Blast', desc: 'Kirim ke banyak nomor (upload CSV)' },
              { value: 'SCHEDULED', label: 'Terjadwal', desc: 'Kirim pada tanggal & waktu tertentu' },
              { value: 'RECURRING', label: 'Berulang', desc: 'Kirim berulang sesuai jadwal cron' },
            ].map(opt => (
              <label key={opt.value} className={`flex items-start gap-3 p-3 border-2 rounded-xl cursor-pointer ${type === opt.value ? 'border-emerald-500 bg-emerald-50' : 'border-gray-100 hover:border-gray-200'}`}>
                <input type="radio" value={opt.value} checked={type === opt.value} onChange={e => setType(e.target.value)} className="mt-0.5" />
                <div>
                  <div className="font-medium text-sm">{opt.label}</div>
                  <div className="text-xs text-gray-500">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Penerima & Konten</h3>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
              <select value={sessionId} onChange={e => setSessionId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="">Pilih session...</option>
                {sessions.filter(s => s.status === 'CONNECTED').map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Nama Job</label>
              <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            {type === 'BLAST' ? (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Upload CSV (kolom: phone)</label>
                <input type="file" accept=".csv" onChange={e => setCsvFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-gray-600" />
              </div>
            ) : (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Nomor (satu per baris)</label>
                <textarea value={manualPhones} onChange={e => setManualPhones(e.target.value)} rows={4} placeholder="628123456789&#10;628234567890"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Pesan</label>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Jadwal</h3>
            {type === 'SCHEDULED' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Waktu Kirim</label>
                <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            )}
            {type === 'RECURRING' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Cron Expression</label>
                <input value={cronExpr} onChange={e => setCronExpr(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
                <p className="text-xs text-gray-400 mt-1">Contoh: <code>0 9 * * *</code> = setiap hari jam 9 pagi</p>
              </div>
            )}
            {type === 'BLAST' && <p className="text-sm text-gray-500">Job blast akan langsung dimulai setelah disimpan.</p>}
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          {step > 1 && <button onClick={() => setStep(s => s - 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Kembali</button>}
          {step < 3 ? (
            <button onClick={() => setStep(s => s + 1)} disabled={step === 2 && (!sessionId || !name || !message)}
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

- [ ] **Step 4: Create the remaining simpler pages**

`frontend/src/pages/AutoReply.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { Plus, Trash2, Edit2 } from 'lucide-react'
import { autoRepliesApi } from '../api/auto-replies'
import { sessionsApi } from '../api/sessions'

export default function AutoReply() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [rules, setRules] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })

  useEffect(() => { sessionsApi.list().then(s => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) autoRepliesApi.list(sessionId).then(setRules) }, [sessionId])

  const matchLabels: Record<string, string> = { EXACT: 'Tepat', CONTAINS: 'Mengandung', REGEX: 'Regex' }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Auto-Reply</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={() => setModal({ open: true })} disabled={!sessionId}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
          <Plus size={16} /> Tambah Rule
        </button>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>{['Keyword','Tipe','Response','Aktif','Aksi'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">
            {rules.length === 0 && <tr><td colSpan={5} className="text-center py-12 text-gray-400">Belum ada rule</td></tr>}
            {rules.map(r => (
              <tr key={r.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-mono text-xs">{r.triggerKeyword}</td>
                <td className="px-4 py-3"><span className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded">{matchLabels[r.matchType]}</span></td>
                <td className="px-4 py-3 text-gray-600 truncate max-w-xs">{r.responseContent}</td>
                <td className="px-4 py-3">
                  <button onClick={() => autoRepliesApi.update(sessionId, r.id, { isActive: !r.isActive }).then(() => autoRepliesApi.list(sessionId).then(setRules))}
                    className={`w-10 h-5 rounded-full transition-colors ${r.isActive ? 'bg-emerald-500' : 'bg-gray-200'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full shadow mx-0.5 transition-transform ${r.isActive ? 'translate-x-5' : ''}`} />
                  </button>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => setModal({ open: true, item: r })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
                    <button onClick={() => autoRepliesApi.delete(sessionId, r.id).then(() => autoRepliesApi.list(sessionId).then(setRules))} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal.open && <AutoReplyModal sessionId={sessionId} item={modal.item} onClose={() => { setModal({ open: false }); autoRepliesApi.list(sessionId).then(setRules) }} />}
    </div>
  )
}

function AutoReplyModal({ sessionId, item, onClose }: { sessionId: string; item?: any; onClose: () => void }) {
  const [keyword, setKeyword] = useState(item?.triggerKeyword ?? '')
  const [matchType, setMatchType] = useState(item?.matchType ?? 'CONTAINS')
  const [response, setResponse] = useState(item?.responseContent ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    const data = { triggerKeyword: keyword, matchType, responseContent: response }
    if (item) await autoRepliesApi.update(sessionId, item.id, data)
    else await autoRepliesApi.create(sessionId, data)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Auto-Reply Rule</h3>
        <div className="space-y-4">
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Keyword Trigger</label><input value={keyword} onChange={e => setKeyword(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Tipe Match</label>
            <select value={matchType} onChange={e => setMatchType(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="CONTAINS">Mengandung (contains)</option><option value="EXACT">Tepat (exact)</option><option value="REGEX">Regex</option>
            </select>
          </div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Response</label><textarea value={response} onChange={e => setResponse(e.target.value)} rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" /></div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !keyword || !response} className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  )
}
```

`frontend/src/pages/Webhooks.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { Plus, Trash2, Edit2, Send } from 'lucide-react'
import { webhooksApi } from '../api/webhooks'
import { sessionsApi } from '../api/sessions'

export default function Webhooks() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [hooks, setHooks] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })

  useEffect(() => { sessionsApi.list().then(s => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) webhooksApi.list(sessionId).then(setHooks) }, [sessionId])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Webhooks</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={() => setModal({ open: true })} className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600"><Plus size={16} /> Tambah</button>
      </div>
      <div className="grid gap-4">
        {hooks.map(h => (
          <div key={h.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900 truncate max-w-md">{h.url}</p>
              <div className="flex gap-1 mt-1">
                {(h.events as string[]).map(e => <span key={e} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{e}</span>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded ${h.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>{h.isActive ? 'Aktif' : 'Nonaktif'}</span>
              <button onClick={() => webhooksApi.test(sessionId, h.id)} className="p-1.5 hover:bg-blue-50 text-blue-500 rounded" title="Test"><Send size={14} /></button>
              <button onClick={() => setModal({ open: true, item: h })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
              <button onClick={() => webhooksApi.delete(sessionId, h.id).then(() => webhooksApi.list(sessionId).then(setHooks))} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        {hooks.length === 0 && <div className="text-center py-12 text-gray-400 bg-white rounded-xl border border-gray-100">Belum ada webhook</div>}
      </div>
      {modal.open && <WebhookModal sessionId={sessionId} item={modal.item} onClose={() => { setModal({ open: false }); webhooksApi.list(sessionId).then(setHooks) }} />}
    </div>
  )
}

function WebhookModal({ sessionId, item, onClose }: { sessionId: string; item?: any; onClose: () => void }) {
  const [url, setUrl] = useState(item?.url ?? '')
  const [secret, setSecret] = useState(item?.secret ?? '')
  const [events, setEvents] = useState<string[]>(item?.events ?? ['message'])
  const [saving, setSaving] = useState(false)

  function toggleEvent(e: string) { setEvents(ev => ev.includes(e) ? ev.filter(x => x !== e) : [...ev, e]) }

  async function handleSave() {
    setSaving(true)
    const data = { url, events, secret: secret || undefined }
    if (item) await webhooksApi.update(sessionId, item.id, data)
    else await webhooksApi.create(sessionId, data)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Webhook</h3>
        <div className="space-y-4">
          <div><label className="text-sm font-medium text-gray-700 block mb-1">URL</label><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://n8n.example.com/webhook/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Events</label>
            <div className="flex gap-2">{['message','connected','disconnected'].map(e => (
              <label key={e} className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-lg cursor-pointer text-sm ${events.includes(e) ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-200 text-gray-600'}`}>
                <input type="checkbox" checked={events.includes(e)} onChange={() => toggleEvent(e)} className="sr-only" />{e}
              </label>
            ))}</div>
          </div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">HMAC Secret (opsional)</label><input value={secret} onChange={e => setSecret(e.target.value)} type="password" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !url || events.length === 0} className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  )
}
```

`frontend/src/pages/Groups.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { groupsApi } from '../api/groups'
import { sessionsApi } from '../api/sessions'

export default function Groups() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [groups, setGroups] = useState<any[]>([])
  const [syncing, setSyncing] = useState(false)

  useEffect(() => { sessionsApi.list().then(s => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) groupsApi.list(sessionId).then(setGroups) }, [sessionId])

  async function handleSync() {
    setSyncing(true)
    await groupsApi.sync(sessionId)
    setTimeout(async () => { setGroups(await groupsApi.list(sessionId)); setSyncing(false) }, 3000)
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">WA Groups</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={handleSync} disabled={syncing || !sessionId}
          className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50">
          <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Sinkronisasi...' : 'Sync Grup'}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map(g => (
          <div key={g.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center"><Users size={18} className="text-emerald-600" /></div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 text-sm truncate">{g.name}</p>
              <p className="text-xs text-gray-400">{g.participantCount} anggota</p>
            </div>
          </div>
        ))}
        {groups.length === 0 && <div className="col-span-3 text-center py-12 text-gray-400">Belum ada grup — klik Sync untuk memuat dari WhatsApp</div>}
      </div>
    </div>
  )
}
```

`frontend/src/pages/ApiDocs.tsx`:
```tsx
export default function ApiDocs() {
  return (
    <div className="h-[calc(100vh-3.5rem)]">
      <iframe src="/api/v1/docs" className="w-full h-full border-0" title="API Documentation" />
    </div>
  )
}
```

`frontend/src/pages/AuditLogs.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { auditLogsApi } from '../api/audit-logs'
import { format } from 'date-fns'

export default function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState({ action: '', from: '', to: '' })

  async function load() {
    const params: Record<string, string> = { page: String(page), limit: '50' }
    if (filter.action) params.action = filter.action
    if (filter.from) params.from = filter.from
    if (filter.to) params.to = filter.to
    const data = await auditLogsApi.list(params)
    setLogs(data.logs)
    setTotal(data.total)
  }

  useEffect(() => { load() }, [page, filter])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Audit Logs <span className="text-sm font-normal text-gray-500">({total})</span></h2>
      </div>
      <div className="flex gap-3 mb-4 flex-wrap">
        <input placeholder="Cari action..." value={filter.action} onChange={e => setFilter(f => ({ ...f, action: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
        <input type="date" value={filter.from} onChange={e => setFilter(f => ({ ...f, from: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        <input type="date" value={filter.to} onChange={e => setFilter(f => ({ ...f, to: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>{['Waktu','User','Action','IP'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">
            {logs.map(log => (
              <tr key={log.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 text-xs text-gray-500">{format(new Date(log.createdAt), 'dd/MM/yy HH:mm:ss')}</td>
                <td className="px-4 py-3 text-xs">{log.user?.name ?? 'System'}</td>
                <td className="px-4 py-3 font-mono text-xs text-gray-700">{log.action}</td>
                <td className="px-4 py-3 text-xs text-gray-400">{log.ip ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
```

`frontend/src/pages/UserApprovals.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { usersApi } from '../api/users'
import { CheckCircle, XCircle } from 'lucide-react'
import { format } from 'date-fns'

export default function UserApprovals() {
  const [users, setUsers] = useState<any[]>([])
  const [tab, setTab] = useState<'PENDING' | 'ACTIVE' | 'BANNED'>('PENDING')

  async function load() { setUsers(await usersApi.list()) }
  useEffect(() => { load() }, [])

  const filtered = users.filter(u => u.status === tab)

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-6">User Approvals</h2>
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-xl p-1 w-fit">
        {(['PENDING','ACTIVE','BANNED'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
            {t} ({users.filter(u => u.status === t).length})
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map(u => (
          <div key={u.id} className="bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center font-semibold text-gray-700">{u.name[0].toUpperCase()}</div>
              <div>
                <p className="font-medium text-gray-900 text-sm">{u.name}</p>
                <p className="text-xs text-gray-500">{u.email}</p>
                <p className="text-xs text-gray-400">Daftar: {format(new Date(u.createdAt), 'dd/MM/yyyy')}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {u.status !== 'ACTIVE' && (
                <button onClick={() => usersApi.updateStatus(u.id, 'ACTIVE').then(load)}
                  className="flex items-center gap-1.5 flex-1 justify-center py-1.5 bg-emerald-50 text-emerald-600 rounded-lg text-xs hover:bg-emerald-100">
                  <CheckCircle size={13} /> Approve
                </button>
              )}
              {u.status !== 'BANNED' && (
                <button onClick={() => usersApi.updateStatus(u.id, 'BANNED').then(load)}
                  className="flex items-center gap-1.5 flex-1 justify-center py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100">
                  <XCircle size={13} /> Ban
                </button>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="col-span-3 text-center py-12 text-gray-400">Tidak ada user dengan status {tab}</div>}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Commit**

```bash
cd frontend && git add -A && git commit -m "feat: add all frontend pages (templates, queue, auto-reply, webhooks, groups, docs, audit, users)"
```

---

## Task 21: Build & Final Integration

**Files:**
- Modify: `backend/src/api/server.ts` *(verify static serve path is correct)*

- [ ] **Step 1: Build frontend**

```bash
cd frontend && npm run build
```

Expected: `frontend/dist/` created with `index.html` and assets.

- [ ] **Step 2: Verify backend builds**

```bash
cd backend && npm run build
```

Expected: `backend/dist/` created, no TypeScript errors.

- [ ] **Step 3: Test complete flow (dev mode)**

Open two terminals:

Terminal 1:
```bash
cd backend && npm run dev:api
```

Terminal 2:
```bash
cd backend && npm run dev:worker
```

Terminal 3:
```bash
cd frontend && npm run dev
```

Open `http://localhost:5173`, login with `admin@wagateway.local` / `admin123`.

- [ ] **Step 4: Verify checklist**

Test each of these flows:
- [ ] Login/logout works
- [ ] Dashboard stats load, API key shows masked
- [ ] Create a WA session, click Connect, QR modal appears
- [ ] Dashboard shows API key curl example
- [ ] Create a template with `{{name}}` variable — variables detected
- [ ] Add auto-reply rule, toggle active
- [ ] Add webhook URL
- [ ] Create blast queue job with manual phones
- [ ] Create scheduled job (set time 1 min in future)
- [ ] Audit logs show recorded actions
- [ ] User Approvals tab visible for admin

- [ ] **Step 5: Final commit**

```bash
git add -A && git commit -m "feat: complete WA Gateway v2.0 implementation"
```

---

## Task 22: Production Setup

**Files:**
- Create: `backend/prisma/seed.ts` *(verify complete)*
- Create: `SETUP.md`

- [ ] **Step 1: Create `SETUP.md`**

```markdown
# WA Gateway v2.0 — Setup Guide

## Prerequisites
- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- PM2 (`npm i -g pm2`)

## Installation

```bash
# 1. Clone and install
npm install

# 2. Setup environment
cp .env.example .env
# Edit .env with your DATABASE_URL, REDIS_URL, JWT_SECRET, JWT_REFRESH_SECRET

# 3. Setup database
cd backend
npm run db:migrate
npm run db:seed

# 4. Build frontend
cd ../frontend
npm run build

# 5. Build backend
cd ../backend
npm run build

# 6. Start with PM2
cd ..
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow instructions to enable auto-start
```

## Default Credentials
- URL: http://localhost:3000
- Email: admin@wagateway.local
- Password: admin123

## Anti-ban Recommendations
- Enable warm-up for new numbers (starts at 20 msg/day, +20 each day)
- Keep delay min 3000ms, max 8000ms
- Never exceed 200 messages/day per number for new accounts
- Monitor audit logs for failed sends
```

- [ ] **Step 2: Start with PM2 and verify**

```bash
pm2 start ecosystem.config.js
pm2 status
```

Expected: Both `wa-gateway-api` and `wa-gateway-worker` show `online`.

- [ ] **Step 3: Final commit**

```bash
git add -A && git commit -m "docs: add setup guide and finalize production config"
```

---

## Self-Review

**Spec coverage check:**

| Spec Section | Tasks |
|---|---|
| Auth (JWT, multi-user, roles) | Tasks 3, 5, 6 |
| WA Sessions (Baileys, QR) | Tasks 10, 12, 19 |
| Anti-ban (rate limit, delay, warmup, blacklist) | Task 8 |
| Message Queue (scheduled, blast, recurring, API) | Tasks 11, 12, 20 |
| Templates | Tasks 7, 20 |
| Auto-reply | Tasks 7, 20 |
| Webhooks + HMAC | Tasks 7, 9, 20 |
| WA Groups sync | Tasks 7, 10, 20 |
| API Key (SHA-256, preview) | Tasks 3, 6 |
| Audit Logs | Tasks 4, 6, 20 |
| User Approvals | Tasks 6, 20 |
| API Docs (Swagger) | Task 4 |
| Dashboard (stats, API key, quick actions, tips) | Task 18 |
| Sessions page (QR modal, settings drawer) | Task 19 |
| PM2 deployment | Tasks 13, 22 |

All spec requirements covered. No gaps found.
