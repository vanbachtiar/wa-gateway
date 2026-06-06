import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import path from 'path'
import Redis from 'ioredis'
import swaggerJsdoc from 'swagger-jsdoc'
import swaggerUi from 'swagger-ui-express'

import { authMiddleware } from './middleware/auth.middleware'
import { auditMiddleware } from './middleware/audit.middleware'
import { inboxEvents } from '../utils/inbox-events'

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
import metabaseBlastRoutes from './routes/metabase-blast.routes'
import inboxRoutes, { inboxSseHandler } from './routes/inbox.routes'
import flowsRoutes from './routes/flows.routes'

// Bridge: Worker publishes new inbox messages to Redis → API forwards to SSE listeners
const redisSub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')
redisSub.subscribe('wa:inbox-message')
redisSub.on('message', (_channel, data) => {
  const { sessionId, message } = JSON.parse(data)
  inboxEvents.emit(sessionId, message)
})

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

// Pre-auth: SSE and media (browsers can't send Authorization headers for these)
app.get('/api/v1/inbox/events', inboxSseHandler)
app.use('/api/v1/inbox/media', express.static(path.resolve('./uploads/inbox')))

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
app.use('/api/v1/metabase-blast', metabaseBlastRoutes)
app.use('/api/v1/inbox', inboxRoutes)
app.use('/api/v1/flows', flowsRoutes)

// Serve React frontend (production)
const FRONTEND_DIST = path.resolve(process.env.FRONTEND_DIST ?? path.join(__dirname, '..', '..', 'frontend', 'dist'))
app.use(express.static(FRONTEND_DIST))
app.get('/{*path}', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIST, 'index.html'))
})

const PORT = Number(process.env.PORT ?? 3000)
app.listen(PORT, () => console.log(`API server running on port ${PORT}`))

export default app
