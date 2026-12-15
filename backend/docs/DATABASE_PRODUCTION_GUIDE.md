# THE HELPER — PostgreSQL Production Database Guide

## 1. Current Database Architecture
- **Engine & ORM**: PostgreSQL + Prisma ORM (`prisma` / `@prisma/client` `^6.3.1`), configured in `backend/prisma/schema.prisma` (`provider = "postgresql"`).
- **Schema & Migrations**: 39 tables in `public` schema, managed by 1 migration (`20261208182312_init`) with `migration_lock.toml` (`provider = "postgresql"`).
- **Concurrency & Financial Integrity**:
  - `BookingAssignment` uses `SELECT ... FOR UPDATE` row locking on `Worker` inside `prisma.$transaction`.
  - `Payment`, `CommissionTransaction`, `FranchiseSettlement`, and `WorkerPayout` use `Prisma.Decimal` (`Decimal(12, 2)` / `Decimal(5, 2)`) and atomic `updateMany(..., where: { settlementId: null })` / `workerPayoutId: null` guards.
  - Unique constraints protect `Payment.bookingId`, `CommissionTransaction.bookingId`, `Franchise.territoryId`, `Franchise.ownerUserId`, and `WorkerService(workerId, serviceId)`.
- **Connection & Logging (`backend/src/config/database.js` & `server.js`)**:
  - Production logs only `['error']` (never query payloads).
  - `server.js` calls `prisma.$disconnect()` on `SIGINT`, `SIGTERM`, `unhandledRejection`, and `uncaughtException`.

---

## 2. Hosting Provider Comparison (Estimates)

*Figures below are general estimates based on typical public tiers; verify current provider limits before provisioning.*

| Provider | Free Tier (Estimate) | Pooling | Backups | Production Suitability | Est. Paid Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Neon** | ~0.5 GB storage, auto-suspend | Built-in PgBouncer (`-pooler` host) | Branching / PITR (7–30 days on paid) | High for Node/Prisma PaaS | ~\$19/mo+ (Estimate) |
| **Supabase** | ~500 MB storage, pauses on inactivity | Built-in Supavisor (port `6543`) | Daily backups on Pro | High | ~\$25/mo+ (Estimate) |
| **Railway Postgres** | Trial credits only | Direct / PgBouncer add-on | Volume snapshots | Good for unified PaaS | ~\$5–\$20/mo+ (Estimate) |
| **Render Postgres** | 90-day free expiry | Internal private network | Daily on paid plans | Good with Render API | ~\$7–\$20/mo+ (Estimate) |
| **AWS RDS (PostgreSQL)** | 12-mo micro free tier | RDS Proxy (extra cost) | Automated snapshots + PITR | Best for state-wide scale | ~\$15–\$50+/mo (Estimate) |

---

## 3. Recommended Option & Reasoning
- **Pilot Phase (1–5 Panchayats)**: **Neon** or **Supabase** (built-in connection pooling, TLS by default, low/zero pilot cost, easy migration to dedicated Postgres later). Note: on free tiers that auto-suspend/pause, `GET /health` may briefly experience cold-start latency (~1–3s).
- **Kerala-Wide Scale**: **AWS RDS (ap-south-1 Mumbai)** or dedicated managed PostgreSQL with automated PITR and read replicas.

---

## 4. Connection & Pooling Configuration
- **Standard Persistent Node.js Server**:
  `DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:5432/helpers?schema=public&sslmode=require&connection_limit=10&pool_timeout=15"`
- **Serverless / PgBouncer Pooled Endpoint (Neon `-pooler` or Supabase `:6543`)**:
  - Append `&pgbouncer=true` to `DATABASE_URL` when routing through transaction-mode PgBouncer so Prisma disables incompatible prepared-statement caching.
  - Keep a separate direct (non-pooled) connection URL when running `npx prisma migrate deploy`.

---

## 5. Migration Deployment Procedure
1. **Never** run `prisma migrate dev`, `prisma db push --force-reset`, or `prisma migrate reset` in production.
2. Take a full `pg_dump` backup first.
3. Inspect pending migrations:
   ```bash
   npx prisma migrate status
   ```
4. Apply committed migrations safely:
   ```bash
   npx prisma migrate deploy
   ```
5. Verify health check (`GET /health` returns HTTP `200` and `"database": "connected"`).

---

## 6. Backup & Restore Commands (Placeholders Only)
- **Full Custom-Format Backup**:
  ```bash
  pg_dump -Fc --no-owner --no-acl -h <DB_HOST> -p 5432 -U <DB_USER> -d <DB_NAME> -f backup_helpers_$(date +%Y%m%d_%H%M).dump
  ```
- **Verify Backup Archive**:
  ```bash
  pg_restore --list backup_helpers_YYYYMMDD_HHMM.dump
  ```
- **Restore to Target Database**:
  ```bash
  pg_restore --clean --if-exists --no-owner --no-acl -h <DB_HOST> -p 5432 -U <DB_USER> -d <TARGET_DB_NAME> backup_helpers_YYYYMMDD_HHMM.dump
  ```
- **Retention Recommendation**: Keep daily backups for 7–14 days, weekly backups for 4–8 weeks, and pre-migration snapshots for 30 days.

---

## 7. Security Recommendations
- Use a dedicated least-privilege PostgreSQL role for the application (avoid `postgres` superuser in production; grant `SELECT, INSERT, UPDATE, DELETE` on `public` tables, and use an admin role only during `prisma migrate deploy`).
- Enforce `sslmode=require` (or `verify-full` with provider CA) in production `DATABASE_URL`.
- Restrict database network access via private VPC peering or explicit backend IP allowlisting.
- Store `DATABASE_URL` exclusively in the hosting platform's secret manager; never commit `.env` files.

---

## 8. Remaining Risks
- Free-tier databases often pause after inactivity or have low connection limits (`~20–60` connections); upgrade to an always-on tier before onboarding active franchises.
- Ensure `pg_dump` version matches or exceeds the managed PostgreSQL server major version (`15`/`16`).
