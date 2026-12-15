# THE HELPER — Production Readiness Audit Report

**Audit Date:** 2026-12-09  
**Scope:** Backend (`C:\Work\Helper\backend`), Frontend (`C:\Work\Helper\web`), Mobile (`C:\Work\Helper\mobile`), and PostgreSQL (`helpers`)  
**Mode:** Read-only audit (no source code, schema, or database records were modified)

---

## 1. Executive Summary

THE HELPER has a solid, modular **JavaScript** (Node.js + Express + Prisma + PostgreSQL) backend and a responsive **React 19 + Vite 6 + Tailwind CSS 3** web frontend across all four portals (**Super Admin**, **Franchise**, **Worker**, and **Customer**). Core security fundamentals—JWT access/refresh rotation, bcryptjs password hashing, OTP attempt limits, Zod validation, Helmet, CORS, rate limiting, `Prisma.Decimal` financial arithmetic, `FOR UPDATE` booking concurrency locks, and `AuditLog` tracking—are **READY** and verified by 10 passing backend test suites (22/22 tests).

However, the platform is **NOT YET READY for live public production** due to **3 CRITICAL blockers** (mock SMS OTP, simulated demo payments without a production gate, and missing Razorpay live gateway) and **2 HIGH operational gaps** (ephemeral local disk file storage and unimplemented React Native mobile app).

---

## 2. Current Architecture

- **Backend (`C:\Work\Helper\backend`)**: Node.js `v20.19.5`, Express `^4.21.2`, Prisma `^6.3.1` (`@prisma/client`), PostgreSQL (`helpers`, 39 tables). Modules under `src/modules/`: `auth`, `territories`, `franchises`, `workers`, `services`, `bookings`, `finance`, `dashboard`.
- **Frontend (`C:\Work\Helper\web`)**: React `^19.0.0`, Vite `^6.1.0`, Tailwind CSS `^3.4.17`, React Router `^7.1.5`, Axios `^1.7.9`, Lucide React `^0.475.0`. Configured via `VITE_API_BASE_URL` and Vite dev proxy (`/api`, `/health` → `http://localhost:5000`).
- **Mobile (`C:\Work\Helper\mobile`)**: Directory does not exist yet (`NOT IMPLEMENTED`).

---

## 3. Security Findings

| Severity | Component / File | Finding & Recommended Correction |
| :--- | :--- | :--- |
| **CRITICAL** | `backend/src/utils/otp.js` & `backend/src/config/env.js` | `OTP_PROVIDER` defaults to `'mock'` (logs OTP codes to stdout) and `'msg91'`/`'twilio'` throws `not configured yet`. **Fix:** Implement MSG91/Twilio HTTP client in `otp.js` and reject `OTP_PROVIDER === 'mock'` in `env.js` when `NODE_ENV === 'production'`. |
| **CRITICAL** | `backend/src/modules/finance/finance.routes.js` & `finance.service.js` | `POST /api/v1/finance/payments/demo/initiate` and `/demo/confirm` allow customers to mark payments `CAPTURED` without real money. **Fix:** Disable demo endpoints in `NODE_ENV === 'production'` (require `NODE_ENV !== 'production'` or explicit `ALLOW_DEMO_PAYMENTS=true` only in staging). |
| **CRITICAL** | `backend/src/modules/finance/` | Razorpay live order creation, HMAC-SHA256 signature verification, and webhook handler are not implemented. **Fix:** Add Razorpay integration before accepting online payments in production. |
| **HIGH** | `backend/src/middleware/upload.js` & `worker.routes.js` | Worker documents are stored on local disk (`./uploads/worker-documents`), which is lost on container restarts/scaling; also there is no authenticated file-streaming route to view uploaded documents. **Fix:** Migrate storage to S3/Cloudflare R2 with presigned URLs or an authorized `GET /workers/:id/documents/:docId/file` endpoint. |
| **MEDIUM** | `backend/src/middleware/auth.js` | `requireTerritoryScope` checks `req.user.territoryId`, and franchise/worker/customer services enforce ownership in service functions. Keep adding explicit integration tests for any future modules. |
| **LOW** | `backend/src/server.js` | Graceful `SIGINT`/`SIGTERM` shutdown is implemented, but `process.on('unhandledRejection')` and `process.on('uncaughtException')` handlers are not explicitly registered. **Fix:** Add process-level error handlers with structured logging. |
| **READY** | `backend/src/config/env.js` | Enforces `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` >= 32 chars, rejects dev defaults, and rejects wildcard `CORS_ORIGIN=*` when `NODE_ENV=production`. |
| **READY** | `backend/src/app.js` & `auth.routes.js` | `helmet()`, `trust proxy`, `express.json({ limit: '2mb' })`, global `/api` limiter (300/15m), `otpLimiter` (10/10m), `authAttemptLimiter` (25/15m). |
| **READY** | `backend/src/middleware/errorHandler.js` | Hides internal error messages in `production`, handles `ZodError`, `PrismaClientKnownRequestError` (`P2002`, `P2025`), and `MulterError`. |
| **READY** | `backend/src/modules/auth/auth.service.js` | `bcryptjs` password hashing, SHA-256 hashed OTPs with 5-minute expiry and 5-attempt lockout, SHA-256 hashed refresh tokens with rotation and revocation. |
| **READY** | `web/src/` | Zero hardcoded secrets or `localhost` URLs in frontend source; `ProtectedRoute` + refresh-token queue prevent unauthorized views and infinite retry loops. |

---

## 4. Infrastructure Requirements

- **Backend Hosting**: Node.js 20 LTS container/PaaS (Render, Railway, Fly.io, or AWS EC2/ECS) with `npm ci --omit=dev`, `npx prisma migrate deploy`, and `npm start` (`node src/server.js`).
- **Frontend Hosting**: Static CDN hosting (Vercel, Cloudflare Pages, or Netlify) serving `web/dist/` built via `npm run build` with `VITE_API_BASE_URL` pointing to the HTTPS API domain.
- **Database Hosting**: Managed PostgreSQL 15/16 (Neon, Supabase, RDS, or Render Postgres) with `?sslmode=require`, connection pooling (PgBouncer/Prisma Accelerate if serverless), automated daily backups, and Point-in-Time Recovery (PITR).
- **Persistent File Storage**: Cloudflare R2 or AWS S3 private bucket for `WorkerDocument` files (replacing local `./uploads`).
- **Domain, HTTPS & Monitoring**: Custom domain with TLS termination, uptime monitoring polling `GET /health` (expects HTTP `200` and `database: "connected"`), and centralized log aggregation.

---

## 5. External Integration Status

| Integration | Status | Evidence in Codebase |
| :--- | :--- | :--- |
| **SMS OTP (MSG91 / Twilio)** | **Mock / Demo Only** | `backend/src/utils/otp.js` logs OTP when `OTP_PROVIDER=mock`; throws error for `msg91`/`twilio`. |
| **Razorpay Payment Gateway** | **Mock / Demo Only** | `finance.service.js` implements `DEMO-ORD-*` / `DEMO-PAY-*` simulation; no Razorpay SDK or webhook verification. |
| **Cloud File Storage (S3 / R2)** | **Not Implemented** | `backend/src/middleware/upload.js` uses `multer.diskStorage` (`LOCAL_UPLOAD_DIR`). |
| **Push Notifications (FCM)** | **Not Implemented** | `Notification` table stores `IN_APP` notifications only; no `firebase-admin` dependency. |
| **WhatsApp Business API** | **Not Implemented** | `.env.example` lists placeholders only; no WhatsApp client in `backend/src/`. |
| **Maps & Geocoding** | **Not Implemented** | `latitude`/`longitude` columns exist in Prisma; no Mapbox/Google Maps SDK in `web/` or `backend/`. |
| **Mobile App (`mobile/`)** | **Not Implemented** | `C:\Work\Helper\mobile` directory does not exist. |

---

## 6. Database Readiness

- **Status**: **READY** for current schema.
- **Verification**: `npx prisma migrate status` confirms 1 migration (`20261208182312_init`) applied and `Database schema is up to date!` across all 39 tables in `helpers`.
- **Strengths**: Foreign keys, unique constraints (`bookingId` on `Payment` & `CommissionTransaction`, `territoryId` on `Franchise`, `[workerId, serviceId]` on `WorkerService`), and composite indexes are in place.
- **Production Note**: Use `npx prisma migrate deploy` (never `migrate dev` or `migrate reset`) and take a `pg_dump` snapshot prior to any migration.

---

## 7. Performance & Reliability Findings

- **MEDIUM (`web/vite.config.js` / `web/src/App.jsx`)**: Production bundle `index-*.js` is `543.84 kB` (triggers Vite's >500 kB chunk warning). **Fix:** Use `React.lazy()` + `Suspense` for role portals (`admin`, `franchise`, `worker`, `customer`).
- **READY (Transactions & Concurrency)**: Booking assignment uses `SELECT ... FOR UPDATE` row locking on `Worker`; settlement and payout creation use atomic `updateMany(..., where: { settlementId: null })` / `workerPayoutId: null` count checks; financial math uses `Prisma.Decimal`.
- **READY (Queries & Pagination)**: Dashboard analytics use parallel `Promise.all` with `count`, `groupBy`, `aggregate`, and paginated `findMany` (`parsePagination` caps `limit` at `100`).
- **READY (Frontend States)**: All 21 portal pages implement loading spinners, `AlertBanner` error handling, `EmptyState` views, and duplicate-submit button locks.

---

## 8. Deployment Risks

1. **Simulated Payments Exposed in Production**: Without disabling `/payments/demo/*` in `NODE_ENV=production`, users could mark bookings paid without real payment.
2. **Mock OTP in Production**: Without enforcing `OTP_PROVIDER !== 'mock'` in production, users cannot receive real SMS OTPs.
3. **Ephemeral File Uploads**: Deploying to stateless containers without S3/R2 or a persistent volume will lose uploaded worker KYC documents on redeploy.

---

## 9. Estimated Recurring Costs (Pilot Scale: 1–5 Kerala Panchayats)

*Note: Figures below are **estimates** based on typical public starter tiers; no cloud accounts or plans were purchased or verified.*

| Component | Recommended Tier | Estimated Monthly Cost (Estimate) |
| :--- | :--- | :--- |
| **Frontend Hosting** (Vercel / Cloudflare Pages) | Free Tier | \$0 / month (Estimate) |
| **Backend Hosting** (Render / Railway Starter) | Starter / Always-On | \$0 – \$7 / month (Estimate; free tiers may sleep) |
| **PostgreSQL** (Neon / Supabase Free or Starter) | Free / Starter | \$0 – \$25 / month (Estimate) |
| **Object Storage** (Cloudflare R2, <10 GB) | Free Tier | \$0 / month (Estimate) |
| **SMS OTP** (MSG91 India DLT + SMS) | Pay-as-you-go | ~₹0.15–₹0.25 per SMS + DLT registration (~₹500–₹1,500/mo estimate) |
| **Razorpay** | Standard India MDR | 0% setup; ~2% + GST per online transaction (Estimate) |
| **Custom Domain** (`.in` / `.com`) | Annual registrar | ~\$10–\$15 / year (Estimate) |

---

## 10. Prioritized Recommendations

1. **[CRITICAL]** Gate `/api/v1/finance/payments/demo/*` behind `NODE_ENV !== 'production'` (or `ALLOW_DEMO_PAYMENTS=true`) and reject `OTP_PROVIDER === 'mock'` in `env.js` when `NODE_ENV === 'production'`.
2. **[CRITICAL]** Implement live SMS OTP provider (`MSG91` with India DLT template IDs) in `backend/src/utils/otp.js`.
3. **[CRITICAL]** Implement Razorpay order creation, signature verification, and webhook handling in `backend/src/modules/finance/`.
4. **[HIGH]** Replace local disk uploads in `backend/src/middleware/upload.js` with S3/Cloudflare R2 and add an authorized document-download endpoint.
5. **[MEDIUM]** Add route-level `React.lazy()` code-splitting in `web/src/App.jsx` to reduce initial JS bundle size below 500 kB.
6. **[LOW]** Add `unhandledRejection` / `uncaughtException` handlers in `backend/src/server.js`.
