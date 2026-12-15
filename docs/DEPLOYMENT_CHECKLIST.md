# THE HELPER — Production Deployment & Operations Checklist

## 1. Build & Start Commands

- **Backend (`backend/`)**:
  - Install dependencies: `npm ci --omit=dev`
  - Generate Prisma Client: `npm run prisma:generate`
  - Deploy database migrations (never `migrate dev` in production): `npm run prisma:deploy`
  - Start API server: `npm start` (`node src/server.js`)
- **Frontend (`web/`)**:
  - Install dependencies: `npm ci`
  - Build static bundle: `npm run build` (`vite build` → `web/dist/`)

## 2. Required Environment Variables (Names Only)

### Backend (`backend/.env` or hosting secret manager)
- `NODE_ENV` (`production`)
- `PORT` (e.g., `5000`)
- `APP_NAME` (`THE HELPER`)
- `CORS_ORIGIN` (explicit comma-separated frontend origins; wildcard `*` is rejected in production)
- `DATABASE_URL` (PostgreSQL connection string with `?sslmode=require` on managed hosts and connection pooling parameters if using PgBouncer)
- `JWT_ACCESS_SECRET` (minimum 32 random characters; dev defaults are rejected in production)
- `JWT_REFRESH_SECRET` (minimum 32 random characters; dev defaults are rejected in production)
- `JWT_ACCESS_EXPIRES_IN` (e.g., `15m`)
- `JWT_REFRESH_EXPIRES_IN` (e.g., `7d`)
- `OTP_PROVIDER` (`msg91` or `twilio` in production)
- `OTP_EXPIRY_MINUTES` (`5`)
- `OTP_LENGTH` (`6`)
- `LOCAL_UPLOAD_DIR` (persistent volume path or future S3/R2 object storage)

### Frontend (`web/.env.production`)
- `VITE_API_BASE_URL` (e.g., `https://api.thehelper.in`; leave empty only if served behind a same-origin reverse proxy)

## 3. Health Check Verification
- Endpoint: `GET /health`
- Executes `SELECT 1` against PostgreSQL via Prisma:
  - Returns `200 OK` (`{ success: true, database: "connected" }`) when healthy.
  - Returns `503 Service Unavailable` (`{ success: false, database: "disconnected" }`) if PostgreSQL is unreachable.

## 4. Database Backup & Restoration Checklist
1. Take a pre-deployment snapshot before running `prisma migrate deploy`:
   `pg_dump -Fc -h <host> -U <user> -d <db> -f backup_pre_deploy.dump`
2. Enable automated daily backups and Point-in-Time Recovery (PITR) on your managed PostgreSQL provider.
3. Test restore periodically into a staging database using `pg_restore`.

## 5. Rollback Plan
1. Route traffic back to the previous backend container/release and previous `web/dist` static bundle.
2. If a migration caused issues, restore the pre-deployment `pg_dump` snapshot or apply a forward-fix SQL migration (never run `prisma migrate reset` in production).
