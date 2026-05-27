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

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| DATABASE_URL | PostgreSQL connection string | postgresql://user:pass@localhost:5432/wagateway |
| REDIS_URL | Redis connection string | redis://localhost:6379 |
| JWT_SECRET | Secret for access tokens (min 32 chars) | use `openssl rand -hex 32` |
| JWT_REFRESH_SECRET | Secret for refresh tokens (min 32 chars) | use `openssl rand -hex 32` |
| PORT | API server port | 3000 |
| SESSION_DIR | Directory for WA session auth files | ./sessions |
| UPLOAD_DIR | Directory for uploaded files | ./uploads |
| CORS_ORIGINS | Comma-separated allowed origins | http://localhost:5173 |

## Anti-ban Recommendations
- Enable warm-up for new numbers (starts at 20 msg/day, +20 each day)
- Keep delay min 3000ms, max 8000ms
- Never exceed 200 messages/day per number for new accounts
- Monitor audit logs for failed sends

## PM2 Commands
```bash
pm2 status                    # Check process status
pm2 logs wa-gateway-api       # API server logs
pm2 logs wa-gateway-worker    # Worker logs
pm2 restart wa-gateway-api    # Restart API
pm2 restart wa-gateway-worker # Restart worker
```

## Database Migration
```bash
cd backend
npx prisma migrate dev --name <migration-name>  # Development
npx prisma migrate deploy                        # Production
```
