# THE HELPER — Production Deployment & Security Checklist

## 1. Build & Start Commands

- **Backend (`backend/`)**:
  - Install dependencies: `npm ci --omit=dev`
  - Generate Prisma Client: `npm run prisma:generate`
  - Deploy database migrations (never `migrate dev` in production): `npm run prisma:deploy`
  - Start API server: `npm start` (`node src/server.js`)
- **Frontend (`web/`)**:
  - Install dependencies: `npm ci`
  - Build static bundle: `npm run build` (`vite build` → `web/dist/`)

## 2. Production Safeguards Enforced at Runtime

- `OTP_PROVIDER=mock` is rejected at startup when `NODE_ENV=production`.
- `POST /api/v1/finance/payments/demo/initiate` and `POST /api/v1/finance/payments/demo/confirm` (plus their service functions) return `403 DEMO_PAYMENTS_DISABLED` when `NODE_ENV=production`.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` must be distinct, >= 32 characters, and not equal to development defaults.
- `CORS_ORIGIN` must be explicitly configured without wildcards (`*`).
- `unhandledRejection` and `uncaughtException` trigger graceful server/Prisma shutdown.

## 3. Required Environment Variables (Names Only)

### Backend (`backend/.env` or hosting secret manager)
- `NODE_ENV` (`production`)
- `PORT` (e.g., `5000`)
- `APP_NAME` (`THE HELPER`)
- `CORS_ORIGIN` (explicit comma-separated HTTPS origins; no `*`)
- `DATABASE_URL` (PostgreSQL connection string with `?sslmode=require` on managed hosts)
- `JWT_ACCESS_SECRET` (>= 32 random chars)
- `JWT_REFRESH_SECRET` (>= 32 random chars, distinct from access secret)
- `JWT_ACCESS_EXPIRES_IN` (e.g., `15m`)
- `JWT_REFRESH_EXPIRES_IN` (e.g., `7d`)
- `OTP_PROVIDER` (`msg91` or `twilio` in production; `mock` is rejected)
- `OTP_EXPIRY_MINUTES` (`5`)
- `OTP_LENGTH` (`6`)
- `LOCAL_UPLOAD_DIR` (persistent volume path or future S3/R2 bucket)

### Frontend (`web/.env.production`)
- `VITE_API_BASE_URL` (HTTPS API origin, e.g., `https://api.thehelper.in`)

## 4. Health Check, Backup & Rollback
- Health check: `GET /health` executes `SELECT 1` via Prisma (`200` connected / `503` disconnected).
- Backup before `prisma migrate deploy`: `pg_dump -Fc -h <host> -U <user> -d <db> -f backup_pre_deploy.dump`.
- Rollback: switch traffic to previous release + `web/dist` and restore `pg_dump` snapshot if required.
