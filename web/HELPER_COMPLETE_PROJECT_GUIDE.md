# THE HELPER — Complete Project Audit, User Accounts, Login Credentials & End-to-End Workflow Documentation

> **Audit Scope & Verification Basis**  
> This document is a strictly read-only technical audit of the **THE HELPER** workspace (`C:\Work\Helper`) conducted against the live source code (`backend/`, `web/`), `backend/prisma/schema.prisma`, `backend/prisma/seed.js`, non-secret configuration keys, and read-only queries against the live PostgreSQL database **`helpers`**.  
> **Security Note:** Password hashes, JWT secrets, OTP signing keys, API credentials, and database passwords are intentionally omitted. Only intentionally configured development/seed passwords from `backend/prisma/seed.js` are listed.

---

## PART 1 – Complete Project Overview

### 1. What THE HELPER Does
**THE HELPER** is a hyperlocal, Panchayat-level on-demand service aggregator and franchise management web platform designed for **Kerala, India**. It connects residential and commercial **Customers** with background-verified **Service Providers (Workers)** across Kerala's local self-government geography (**Districts → Grama Panchayats / Municipalities / Corporations → Wards**) through exclusive local **Franchise Hubs** modeled after Akshaya Centres.

### 2. What Problem It Solves
Unorganized local labor and home services in Kerala often suffer from:
- Lack of hyperlocal ward-level discovery and service standardization.
- Unverified workers with no KYC document review trail or structured pricing.
- No local accountability hub between customers and technicians when scheduling, reassigning, or resolving disputes.
- Fragmented manual cash accounting without automated revenue splitting across the worker, local franchise partner, and central platform.

THE HELPER solves this by partitioning each district and local body into **exclusive territories**, assigning each active territory to one verified **Franchise**, onboarding verified **Workers** inside that territory, enforcing **eligibility checks** (active status, KYC approval, service assignment, schedule availability, and slot conflict locking), and splitting collected revenue through auditable commission rules.

### 3. How the Application Works
1. **Geography & Exclusive Territories:** Super Admin manages Kerala districts, local bodies (Grama Panchayats, Municipalities, Corporations), and wards, grouping them into non-overlapping **Territories** (`Panchayat` = entire local body; `Municipality`/`Corporation` = specific wards or whole body).
2. **Franchise Allocation:** Super Admin grants each active Territory to a single exclusive **Franchise** (`FRANCHISE_ADMIN` owner + optional `FRANCHISE_STAFF` operators).
3. **Worker Onboarding & KYC:** Franchise/Admin registers local **Workers** into the franchise's territory, uploads KYC documents (Aadhaar, PAN, Police Clearance, etc.), reviews and approves/rejects documents, and sets the worker's `APPROVED` verification status. Workers manage their offered services (with optional custom pricing) and weekly schedules.
4. **Customer Discovery & Booking:** Customers log in with Mobile OTP, browse active Kerala services, select `District → Local Body → Ward`, enter address and schedule, and create a booking (`PENDING` or immediately `ASSIGNED` if requesting a specific worker).
5. **Dispatch & Execution:** The Franchise Hub (or Super Admin) inspects eligible workers in that territory/service/slot and assigns an `OFFERED` job request. The Worker accepts (or rejects back to `PENDING`), updates live status (`ON_THE_WAY` → `IN_PROGRESS` → `COMPLETED`), and optionally sets `finalAmount`.
6. **Payment & Automated Split:** Once `COMPLETED` (or `PAYMENT_PENDING`), the Customer completes payment via the **Demo Payment Gateway** (in development) or backend payment recording. Capturing a payment triggers backend commission calculation (e.g., default **75% Worker / 15% Franchise / 10% Platform**), creating an auditable `CommissionTransaction` later aggregated into **Franchise Settlements** and **Worker Payouts**.

### 4. Frontend & Backend Architecture
The repository is a plain **JavaScript** monorepo managed via `npm` workspaces (`backend`, `web`, and a declared `mobile` workspace whose directory does not exist yet). **Zero TypeScript** files exist anywhere in the project.

```text
C:\Work\Helper
├── package.json                  # npm workspaces root (backend, web, mobile)
├── .env.example
├── docs/                         # Production deployment & DB guides
├── backend/                      # Express 4.21 + Prisma 6.3 + PostgreSQL API (Port 5000)
│   ├── prisma/
│   │   ├── schema.prisma         # 34 PostgreSQL models & 16 enums
│   │   ├── migrations/           # Prisma migration history
│   │   └── seed.js               # Idempotent Kerala districts/services/test users seed
│   ├── src/
│   │   ├── app.js                # Helmet, CORS, compression/json, request ID, route mounts
│   │   ├── server.js             # Startup checks, HTTP server, graceful shutdown
│   │   ├── config/               # env validation, database client, logger
│   │   ├── middleware/           # authenticate, RBAC, Zod validate, Multer + magic-byte upload, rate limits
│   │   ├── modules/              # Domain modules (auth, territories, franchises, workers, services, bookings, finance, dashboard, users/.gitkeep)
│   │   └── utils/                # JWT, SHA-256 OTP, audit log, storage abstraction (local / S3 / R2 stubs)
│   ├── tests/                    # 14 Vitest + Supertest test files
│   └── uploads/worker-documents/ # Local KYC file storage directory
└── web/                          # React 19 + Vite 6 + Tailwind CSS 3.4 SPA (Port 5173, English-only)
    └── src/
        ├── App.jsx               # React.lazy() route definitions across 4 portals + public + 404
        ├── api/client.js         # Axios instance + Bearer token + 401 refresh subscriber queue
        ├── api/services.js       # 8 domain API wrappers matching backend /api/v1/*
        ├── context/AuthContext.jsx
        ├── components/           # layout/AppShell, Navbar, routing/ProtectedRoute, common design system
        ├── utils/documentDownload.js
        └── pages/                # Home, Login, Dashboard redirect, NotFound, admin/*, franchise/*, worker/*, customer/*
```

**Core Technology Stack (Verified from `package.json` files):**
- **Frontend (`web/`):** React `19.0.0`, Vite `6.1.0`, Tailwind CSS `3.4.17`, React Router DOM `7.1.5`, Axios `1.7.9`, Lucide React `0.475.0`. UI copy is **English-only** (Malayalam UI toggle was removed in Frontend Phase 10, while backend/DB retain `nameMl`/`preferredLanguage` fields).
- **Backend (`backend/`):** Node.js, Express `4.21.2`, Prisma Client `6.3.1`, PostgreSQL (`helpers`), Zod `3.24.2`, bcryptjs `2.4.3`, jsonwebtoken `9.0.2`, Helmet `8.0.0`, Express Rate Limit `7.5.0`, Multer `1.4.5-lts.1`, Morgan `1.10.0`.
- **Testing:** Vitest `3.0.5` + Supertest `7.0.0`.
- **Mobile (`mobile/`):** Listed in root `package.json` `"workspaces"`, **directory `C:\Work\Helper\mobile` does not exist yet**.

### 5. Database Architecture
THE HELPER runs on a single PostgreSQL database named **`helpers`** managed via Prisma (`backend/prisma/schema.prisma`), containing **34 models/tables** and **16 enums**:
- **RBAC & Auth:** `Role`, `Permission`, `RolePermission`, `User`, `OtpVerification`, `RefreshToken`, `AuditLog`
- **Geography & Franchises:** `District`, `LocalBody`, `Territory`, `Ward`, `Franchise`, `FranchiseStaff`
- **Profiles & KYC:** `Customer`, `Worker`, `WorkerDocument`, `WorkerService`, `WorkerAvailability`
- **Catalog & Operations:** `ServiceCategory`, `Service`, `Booking`, `BookingAssignment`, `BookingStatusHistory`, `Notification`
- **Finance:** `Payment`, `CommissionConfig`, `CommissionTransaction`, `FranchiseSettlement`, `WorkerPayout`
- **Future/Schema-Only Modules:** `SubscriptionPlan`, `Subscription`, `Advertisement`, `Complaint`, `Review`, `PlatformSetting`

### 6. How Frontend Communicates with Backend
- **Development Proxy & Base URL:** `web/vite.config.js` proxies `/api` and `/health` from `http://localhost:5173` directly to `http://localhost:5000`. In production, `VITE_API_BASE_URL` configures the API host in `web/src/api/client.js`.
- **API Prefix & Envelope:** All REST endpoints live under `/api/v1/*` (except `/health`, `/health/live`, `/health/ready`). Responses follow `{ success: boolean, message: string, data: ..., meta?: { page, limit, total, totalPages } }`.
- **Authentication & Auto-Refresh:** `AuthContext.jsx` stores `helper_access_token` (`15m` default) and `helper_refresh_token` (`7d` default) in `localStorage`. `apiClient` injects `Authorization: Bearer <token>` on every request. On HTTP `401`, it intercepts once, queues concurrent failed requests via `refreshSubscribers`, calls `POST /api/v1/auth/refresh`, rotates both tokens, and retries queued requests—or dispatches `helper:auth-expired` to clear session state.
- **Document Streams:** Protected worker KYC documents are downloaded via authenticated `Axios` Blob requests (`responseType: 'blob'`) to `GET /api/v1/workers/:id/documents/:docId/file`, never exposed as public static URLs.

### 7. Complete Module List

#### Backend Modules (`backend/src/modules/`)
| Module | Mount Path | Status | Summary |
|---|---|---|---|
| `auth` | `/api/v1/auth` | Implemented | OTP request/verify, email/phone password login, JWT refresh/logout, `/me` profile |
| `territories` | `/api/v1/territories` | Implemented | Districts, local bodies, ward creation/listing, territories CRUD & allocation rules |
| `franchises` | `/api/v1/franchises` | Implemented | Exclusive franchise CRUD, verification/status updates, staff assignment |
| `workers` | `/api/v1/workers` | Implemented | Worker profiles, KYC file upload/download/review/delete, service mapping, weekly schedule |
| `services` | `/api/v1/services` | Implemented | Categories CRUD/toggle, services CRUD/pricing/toggle |
| `bookings` | `/api/v1/bookings` | Implemented | Customer booking, eligible worker lookup, assignment, accept/reject, job progress, history |
| `finance` | `/api/v1/finance` | Implemented | Payments, demo gateway initiate/confirm, commissions, franchise settlements, worker payouts |
| `dashboard` | `/api/v1/dashboard` | Implemented | Role-scoped analytics for Super Admin, Franchise, Worker, and Customer |
| `users` | *(not mounted)* | Placeholder only | Directory contains only `.gitkeep`; user queries happen inside auth/franchise/worker modules |
| Health | `/health`, `/health/live`, `/health/ready` | Implemented | Live API + DB connectivity + storage readiness checks |

#### Frontend Modules (`web/src/pages/`)
- **Public & Shared:** `HomePage` (`/`), `LoginPage` (`/login`), `DashboardPage` (`/dashboard`), `NotFoundPage` (`*`)
- **Super Admin Portal (`/admin/*`):** Dashboard, Territories, Franchises, Workers, Services, Bookings, Finance
- **Franchise Portal (`/franchise/*`):** Dashboard, Workers, Bookings, Finance (supports both `FRANCHISE_ADMIN` and `FRANCHISE_STAFF`)
- **Worker Portal (`/worker/*`):** Dashboard, Bookings, Services, Availability, Profile & Docs, Earnings
- **Customer Portal (`/customer/*`):** Dashboard, Services, Bookings, New Booking, Booking Details (+ Demo Payment), Payments

### 8. Features Implemented
- OTP-based registration & login (`CUSTOMER` and `WORKER`) + password login (`SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`)
- Short-lived JWT access tokens + rotating persisted refresh tokens + RBAC & territory/franchise/user isolation middleware
- Kerala District → Local Body → Ward → Territory management with strict Panchayat vs Municipality/Corporation ward non-overlap validation
- Exclusive territory-to-franchise binding + franchise staff management
- Worker onboarding, Multer `5 MB` + magic-byte KYC upload/download/review/delete, custom worker pricing, and weekly availability windows
- Booking lifecycle (`PENDING` → `ASSIGNED` → `ACCEPTED` → `ON_THE_WAY` → `IN_PROGRESS` → `COMPLETED` / `CANCELLED`) with `FOR UPDATE` transactional slot conflict protection and immutable `BookingStatusHistory`
- Demo Payment Gateway (`UPI_DEMO`, `CARD_DEMO`, `CASH`) in non-production environments generating `DEMO-ORD-...` / `DEMO-PAY-...` references, automatically blocked in production (`HTTP 403 DEMO_PAYMENTS_DISABLED`)
- `Prisma.Decimal` (`ROUND_HALF_UP`) commission splitting (`Worker` / `Franchise` / `Platform`), Super Admin Settlement generation (`PENDING` → `APPROVED` → `SETTLED`), and Payout status management
- Structured logging, request ID correlation, Helmet security headers, rate limiting on auth/OTP, and 27 responsive React pages with route-level `React.lazy()` code splitting

### 9. Features Incomplete or Not Implemented
1. **Mobile Application (`mobile/`):** Listed in root workspace config, but no source folder or app exists yet.
2. **Notifications Retrieval & UI:** Backend inserts `IN_APP` rows into `notifications` on booking events, **but there is no API endpoint (`GET /notifications`, `PATCH /notifications/:id/read`) and no notification bell/inbox in the frontend**.
3. **Real Payment Gateway Integration:** No Razorpay, Stripe, Cashfree, or bank payout transfer gateway exists; online payments are strictly Demo Mode (`NODE_ENV !== 'production'`).
4. **Live SMS OTP Provider:** `OTP_PROVIDER=mock` is active in dev (and startup safely rejects `mock` in production), but no Twilio/MSG91 transport is wired yet.
5. **Cloud File Storage SDK (`r2` / `s3`):** Architectural abstraction exists in `backend/src/utils/storage.js`, while `STORAGE_PROVIDER=local` is the working adapter; cloud upload/stream/delete require wiring an `@aws-sdk/client-s3` compatible client.
6. **Schema-Defined Marketplace Modules with Zero Backend/UI:** `Complaint` (support/disputes), `Review` (ratings/reviews), `Subscription` / `SubscriptionPlan` (seeded only), `Advertisement`, and `PlatformSetting` have Prisma models but **no API routes or UI pages**.
7. **Missing UI Actions on Existing Backend APIs:**
   - **Customer Profile Edit:** No customer profile page/form to update district/territory/ward or name (`Customer` table).
   - **Worker Self-Onboarding Form:** New OTP users registering with role `WORKER` get a `User` row only; `WorkerProfilePage` shows *"No Worker Profile Found"* until Franchise Admin/Staff/Super Admin registers their `Worker` profile on `/franchise/workers` (or calls `POST /api/v1/workers`).
   - **Create Worker Payout Button:** `POST /api/v1/finance/payouts` works in the backend, but neither `AdminFinancePage` nor `FranchiseFinancePage` provides a button/modal to generate a new `WorkerPayout` batch (Admin UI only marks already-created payouts as `PAID`; Franchise Finance UI has no Payouts tab at all).
   - **Manual/Cash Payment Form for Staff/Admin:** `POST /api/v1/finance/payments` exists on the backend for manual recording, but no UI modal triggers it outside the Customer Booking Details Demo Payment box.
   - **Malayalam UI Toggle:** Intentionally removed in Frontend Phase 10 (frontend displays English only).

---

## PART 2 – All User Roles & Permission Comparison

All **5** roles in the Prisma `RoleName` enum (`SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`, `WORKER`, `CUSTOMER`) are actively enforced across `backend/src/middleware/auth.js`, module route guards, service-level tenant isolation checks, and `web/src/components/routing/ProtectedRoute.jsx`.

### 1. `SUPER_ADMIN`
- **Responsibilities:** Platform-wide governance across Kerala — manages districts, local bodies, wards, territories, exclusive franchises, verification approvals, service categories & base pricing, all bookings, commission configs, franchise settlements, worker payouts, and audit oversight.
- **Dashboard URL:** `/admin`
- **Accessible Pages:** `/admin`, `/admin/territories`, `/admin/franchises`, `/admin/workers`, `/admin/services`, `/admin/bookings`, `/admin/finance` (plus `/dashboard` redirect, `/`, `/login`).
- **Available Actions:** Full CRUD on local bodies/territories/franchises/staff/services/categories/commission configs; toggle entity active status; review/approve/delete any worker & KYC doc; reassign worker franchise; assign eligible workers to bookings; generate franchise settlements & update settlement status (`APPROVED`, `SETTLED`); mark worker payouts `PAID`.
- **Data Viewed:** Platform-wide counts, revenue, commissions, settlements, payouts, recent bookings, audit activity logs, all territories, franchises, workers, services, and bookings.
- **Restrictions:** Bypasses `requirePermissions` and `requireTerritoryScope` checks (`SUPER_ADMIN` short-circuit in `auth.js`). Cannot submit customer booking creation (`POST /api/v1/bookings` requires `CUSTOMER`) or worker job acceptance/progress updates (`WORKER` only).
- **Interactions:** Allocates territories to `FRANCHISE_ADMIN`, approves franchises/workers, configures commissions paid out to `FRANCHISE_ADMIN` and `WORKER`.

### 2. `FRANCHISE_ADMIN`
- **Responsibilities:** Exclusive local territory operator for one assigned Panchayat/Municipal territory — registers and verifies local workers, reviews KYC documents, assigns local bookings to eligible workers, adds/manages franchise staff, and monitors local finance/settlements.
- **Dashboard URL:** `/franchise`
- **Accessible Pages:** `/franchise`, `/franchise/workers`, `/franchise/bookings`, `/franchise/finance`.
- **Available Actions:** Register workers in own franchise, update worker profiles/active status/verification status, view/Blob-download/delete/review (`APPROVED`/`REJECTED`) worker KYC docs (plus upload via backend API), view territory bookings & eligible workers, assign/reassign workers to bookings, cancel/update territory bookings (`PATCH/POST`), manage franchise staff (backend API; no dedicated Franchise Staff UI in `/franchise/*` portal — staff management UI lives in Super Admin `/admin/franchises`).
- **Data Viewed:** Scoped strictly to `req.user.franchiseId` and `req.user.territoryId` (territory details, own franchise workers, own territory bookings, payments/commissions/settlements belonging to own franchise).
- **Restrictions:** **Strict multi-tenant isolation** via `requireOwnFranchise` / `requireTerritoryScope` and service-layer `actor.franchiseId` filters. Cannot create/modify territories, franchises, service categories/prices, commission rules, or settlements (`SUPER_ADMIN` only). Cannot create bookings in UI (`POST /api/v1/bookings` is `CUSTOMER`-only).
- **Interactions:** Onboards & verifies `WORKER`s; receives notifications & dispatches jobs booked by `CUSTOMER`s; receives settlements from `SUPER_ADMIN`.

### 3. `FRANCHISE_STAFF`
- **Responsibilities:** Operational staff assigned to a specific Franchise Hub by `FRANCHISE_ADMIN` or `SUPER_ADMIN` to handle day-to-day worker verification and booking dispatch inside that franchise's territory.
- **Dashboard URL:** `/franchise` (shares `/franchise/*` portal with `FRANCHISE_ADMIN`).
- **Accessible Pages:** `/franchise`, `/franchise/workers`, `/franchise/bookings`, `/franchise/finance`.
- **Available Actions:** View franchise dashboard, register/view/update/verify workers & KYC documents in own franchise, view territory bookings, find eligible workers, assign/reassign workers, view finance records & calculate commission via API.
- **Data Viewed:** Same franchise-scoped operational data as `FRANCHISE_ADMIN`.
- **Restrictions:** Unlike `FRANCHISE_ADMIN`, `FRANCHISE_STAFF` lacks the `finance:view` permission in DB seed (note: franchise/finance routes check `requireRoles(...STAFF_AND_ADMIN)` which includes `FRANCHISE_STAFF`, except `PATCH /franchises/:id`, `POST /franchises/:id/staff`, and `PATCH /franchises/:id/staff/:staffId` explicitly forbid `FRANCHISE_STAFF`). **0 accounts with role `FRANCHISE_STAFF` currently exist in the database.**
- **Interactions:** Assists `FRANCHISE_ADMIN` in verifying `WORKER`s and assigning jobs for `CUSTOMER`s.

### 4. `WORKER` (Service Provider)
- **Responsibilities:** Verified field technician / service provider delivering booked services inside their assigned franchise & territory.
- **Dashboard URL:** `/worker`
- **Accessible Pages:** `/worker`, `/worker/bookings`, `/worker/services`, `/worker/availability`, `/worker/profile`, `/worker/earnings`.
- **Available Actions:** Accept or reject `OFFERED` job assignments, advance job progress (`ON_THE_WAY` → `IN_PROGRESS` → `COMPLETED` with optional `finalAmount` & note), update own profile (`bio`, experience, address, radius, WhatsApp, `isAvailableNow`, bank/UPI details), upload/download/delete own KYC documents, attach/toggle/customize price on active services, set weekly `MONDAY–SUNDAY` availability schedules, view own commissions & payouts.
- **Data Viewed:** Strictly own worker profile, own offered/assigned bookings, own commissions and payouts.
- **Restrictions:** Ownership check (`worker.userId === actor.id`) prevents reading/modifying other workers or unassigned bookings. **Cannot self-approve verification status**, **cannot approve/reject own KYC documents**, **cannot change assigned franchise/territory**, and **cannot view unassigned territory bookings**.
- **Interactions:** Onboarded & approved by `FRANCHISE_ADMIN` / `SUPER_ADMIN`; receives job offers from Franchise/Customer; updates status for `CUSTOMER`; earns commission share calculated after `CUSTOMER` payment capture.

### 5. `CUSTOMER`
- **Responsibilities:** End user booking local verified services across Kerala and paying upon completion.
- **Dashboard URL:** `/customer`
- **Accessible Pages:** `/customer`, `/customer/services`, `/customer/bookings`, `/customer/bookings/new`, `/customer/bookings/:id`, `/customer/payments`.
- **Available Actions:** Browse active service categories and services, filter locations (`District → Local Body → Ward`), create immediate or scheduled bookings, view own bookings & timeline history, cancel own bookings while in `PENDING`, `ASSIGNED`, `ACCEPTED`, or `ON_THE_WAY` status, complete Demo Payment (`UPI_DEMO`, `CARD_DEMO`, `CASH`) once booking reaches `COMPLETED` or `PAYMENT_PENDING`, view payment history.
- **Data Viewed:** Public geography lookups (`districts`, `local-bodies`, `wards`), public active service catalogue, strictly own bookings, booking status history, and own payments.
- **Restrictions:** Service-layer ownership (`booking.customer.userId === actor.id`) prevents accessing any other customer's bookings or payments. Cannot browse private worker/franchise lists, territories admin API, commission configs, or staff portals.
- **Interactions:** Books services fulfilled by `FRANCHISE_ADMIN`/`FRANCHISE_STAFF` dispatch and executed by `WORKER`; triggers platform revenue on payment.

### Role-Permission Comparison Table
| Capability / Permission | `SUPER_ADMIN` | `FRANCHISE_ADMIN` | `FRANCHISE_STAFF` | `WORKER` | `CUSTOMER` |
|---|---|---|---|---|---|
| **Seeded DB Permissions** (`RolePermission`) | All 8 (`territory:manage`, `franchise:manage`, `worker:verify`, `booking:create`, `booking:manage`, `finance:configure`, `finance:view`, `audit:view`) | `worker:verify`, `booking:create`, `booking:manage`, `finance:view` | `worker:verify`, `booking:create`, `booking:manage` | `finance:view` | `booking:create` |
| **Portal Route Prefix** | `/admin/*` | `/franchise/*` | `/franchise/*` | `/worker/*` | `/customer/*` |
| **Territories & Local Bodies CRUD** | Full CRUD + Toggle | Read own territory | Read own territory | None | Public geo lookup only |
| **Franchise & Staff CRUD** | Full CRUD + Toggle | Update own franchise & staff (API) | Read own franchise only | None | None |
| **Services & Pricing CRUD** | Full CRUD + Pricing | Read catalog | Read catalog | Read catalog + set own `customPrice` | Read active catalog |
| **Worker Registration & KYC Review** | All franchises | Own franchise only | Own franchise only | Own profile/docs upload & delete only (no review/approve) | None |
| **Create Booking** | Blocked (`CUSTOMER` role required on `/bookings`) | Blocked in UI/API (`CUSTOMER` role required) | Blocked in UI/API (`CUSTOMER` role required) | Blocked | Yes (`POST /api/v1/bookings`) |
| **Find Eligible Workers & Assign** | All bookings | Own territory bookings | Own territory bookings | None | None |
| **Accept / Reject / Job Progress** | None | None | None | Own assigned bookings only | None |
| **Cancel Booking** | Any cancellable booking | Own territory booking | Own territory booking | None | Own booking only |
| **Demo Payment Confirmation** | Own/managed scope (`STAFF_AND_ADMIN` allowed in API) | Territory bookings (API) | Territory bookings (API) | None | Own `COMPLETED`/`PAYMENT_PENDING` booking (UI) |
| **Commission Rules & Settlements** | Full (`POST`/`PATCH`) | Read own commissions & settlements | Read own commissions & settlements | Read own commissions | None |
| **Worker Payouts** | View & update status (`AdminFinancePage`) | Backend read/create/update (no Franchise UI tab) | Backend read/create/update (no Franchise UI tab) | Read own payouts (`WorkerEarningsPage`) | None |

---

## PART 3 – Existing Login Accounts, Passwords & OTP Configuration

All **8** existing user accounts below were read directly from the live `helpers` PostgreSQL database (`users`, `roles`, `franchises`, `customers`, `workers`). No passwords or hashes are exposed.

### All Existing Accounts in PostgreSQL (`helpers`)

| # | User ID (UUID) | Name | Email | Phone | Role | Active | Phone Verified | Linked Franchise / Profile Status | Login Method | Dashboard Redirect |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `0018b037-2da6-4c5f-9d9b-634dd7909d57` | `THE HELPER Super Admin` | `admin@thehelper.in` | `+919000000001` | `SUPER_ADMIN` | `true` | `true` | Seeded platform admin (`hasPasswordHash: true`) | Email/Phone + Password *(or OTP)* at `/login` | `/admin` |
| 2 | `08fb1561-ad9e-4bcc-98b2-1daa89c0fae7` | `Ramesh Nair (Kumbalanghi Franchise)` | `kumbalanghi@thehelper.in` | `+919000000002` | `FRANCHISE_ADMIN` | `true` | `true` | Owns `FR-KL07-001` (`Kumbalanghi Akshaya Helper Hub`, `APPROVED`, active; territory `KL07-GP-KUMBALANGHI-T1`) | Email/Phone + Password *(or OTP)* at `/login` | `/franchise` |
| 3 | `0642d033-163c-495c-86c3-6588e6bb9be8` | `Lakshmi Menon` | `null` | `+919000000003` | `CUSTOMER` | `true` | `true` | Seeded Customer profile (`c98fd2e1-...`), Territory `KL07-GP-KUMBALANGHI-T1` | Mobile OTP at `/login` | `/customer` |
| 4 | `508116c6-40bd-441a-8e45-80b41d47bce3` | `Anitha Kumari` | `null` | `+919847001122` | `CUSTOMER` | `true` | `true` | Customer profile (`ab06d24a-...`) | Mobile OTP at `/login` | `/customer` |
| 5 | `b20a04f4-c1e9-4b97-93a2-cefc22450fcc` | `Suresh Babu` | `null` | `+919847003344` | `WORKER` | `true` | `true` | **Worker profile: `null`** *(User role is `WORKER`, not yet registered in `workers` table)* | Mobile OTP at `/login` | `/worker` |
| 6 | `b881e9cf-613a-48e9-9626-578b85e01ab1` | `Helper User` | `null` | `+919876543210` | `CUSTOMER` | `true` | `true` | Customer profile (`56c01ba2-...`) | Mobile OTP at `/login` | `/customer` |
| 7 | `bb18d67d-7d31-4c93-a026-f8089a31b9dd` | `Helper User` | `null` | `+919876543211` | `WORKER` | `true` | `true` | **Worker profile: `null`** *(User role is `WORKER`, not yet registered in `workers` table)* | Mobile OTP at `/login` | `/worker` |
| 8 | `25a1cd82-b26b-42b3-adca-7d27fade8eeb` | `fathima nazrin` | `null` | `+917736965032` | `CUSTOMER` | `true` | `true` | Customer profile (`14b5946d-...`; owns bookings `TH-2026-332991` & `TH-2026-695576`) | Mobile OTP at `/login` | `/customer` |

> **Critical Discovery on Existing Worker Accounts (`#5` & `#7`):**  
> Currently, **0 rows exist in the `workers` table**. Accounts `+919847003344` (`Suresh Babu`) and `+919876543211` (`Helper User`) were created via Mobile OTP (`role: WORKER`), which creates a `User` row only. If you log in with either account right now, `/worker/profile` and `/worker/services` display `"No Worker Profile Found — Contact your local Franchise Hub to complete your worker onboarding."` See **Part 10** for how Franchise Admin registers them cleanly.

---

### Password Requirements & Seeded Development Credentials

- **Intentionally Seeded Development Credentials (from `backend/prisma/seed.js`):**
  - **Super Admin:** `admin@thehelper.in` (or `+919000000001`) / Password: **`Admin@1234`**
  - **Franchise Admin (`Kumbalanghi`):** `kumbalanghi@thehelper.in` (or `+919000000002`) / Password: **`Franchise@1234`**
- **One-Way Password Hashing:** All passwords are hashed with `bcryptjs` (cost factor `10`). Plaintext passwords are never stored in PostgreSQL and cannot be recovered from hashes.
- **OTP-Only Accounts:** Customers (`#3`, `#4`, `#6`, `#8`) and Workers (`#5`, `#7`) have `passwordHash = null`. Attempting password login against an OTP-only user returns HTTP `401 Invalid credentials` (`"Password login is not enabled for this account; please use OTP"`).
- **Safe Creation of Additional Password Accounts:** Never manually insert hashes into the DB. Instead:
  - Log in as `SUPER_ADMIN` and create a new Franchise + owner account (with password) in `/admin/franchises` (`POST /api/v1/franchises`), OR
  - Log in as `SUPER_ADMIN` or `FRANCHISE_ADMIN` and add `FRANCHISE_STAFF` with a password in `/admin/franchises` -> **Staff** (`POST /api/v1/franchises/:id/staff`).

### OTP Development Mode & How to Obtain a Test OTP
Verified from `backend/.env` and `backend/src/utils/otp.js`:
- **Active Environment Settings:**
  - `NODE_ENV=development`
  - `OTP_PROVIDER=mock`
  - `OTP_EXPIRY_MINUTES=5`
  - `OTP_LENGTH=6`
- **How Test OTPs Work in Development:**
  1. When `POST /api/v1/auth/otp/request` is called, `auth.service.js` generates a 6-digit OTP, stores its **SHA-256 hash** (`otp_verifications`), invalidates any unverified prior OTPs for that phone/purpose, enforces a **5-attempt limit** and **5-minute expiry**, and is protected by `otpLimiter` (**10 requests per 10 minutes**).
  2. When `OTP_PROVIDER === 'mock'` **and** `NODE_ENV !== 'production'`:
     - The API returns `devOtp` inside the JSON response.
     - **`LoginPage.jsx` displays the 6-digit code directly on screen** inside a blue info banner (`Development OTP: 123456`) immediately after you click **Send OTP**.
     - The backend terminal also logs: `[OTP:mock] To=+91XXXXXXXXXX Purpose=LOGIN Code=123456`.
  3. **No external SMS provider (`twilio` / `msg91`) is connected.** In production (`NODE_ENV=production`), `OTP_PROVIDER=mock` is strictly rejected at server startup to prevent insecure OTP bypass.

---

## PART 4 – Login Instructions

**Unified Login Architecture:**  
All four portals (**Super Admin**, **Franchise Admin / Staff**, **Worker**, **Customer**) share **one single login page** at **`http://localhost:5173/login`** (`web/src/pages/LoginPage.jsx`). There are no separate `/admin/login` or `/worker/login` pages.

The login card presents two tabs:
- **Mobile OTP** (for Customer & Worker registration/sign-in)
- **Admin / Franchise** (for Email or Phone + Password sign-in)

---

### 1. Logging in as Super Admin
1. Open **`http://localhost:5173/login`**.
2. Click the **Admin / Franchise** tab.
3. Enter **Email or Phone**: `admin@thehelper.in` (or `+919000000001`).
4. Enter **Password**: `Admin@1234`.
5. Click **Sign In**.
6. **Expected Redirect:** `/admin` (**Super Admin Dashboard**). *(Verification: already verified & active in DB.)*

### 2. Logging in as Franchise Admin (or Franchise Staff)
1. Open **`http://localhost:5173/login`**.
2. Click the **Admin / Franchise** tab.
3. Enter **Email or Phone**: `kumbalanghi@thehelper.in` (or `+919000000002`).
4. Enter **Password**: `Franchise@1234`.
5. Click **Sign In**.
6. **Expected Redirect:** `/franchise` (**Franchise Dashboard** for `FR-KL07-001` — `Kumbalanghi Akshaya Helper Hub`). *(Note: `FRANCHISE_STAFF` uses the exact same flow with their assigned staff email/phone and password.)*

### 3. Logging in as Worker
1. Open **`http://localhost:5173/login`**.
2. Stay on the **Mobile OTP** tab.
3. Enter **Mobile Number (10 digits)** (e.g., `9847003344` for existing user `Suresh Babu`, or a new 10-digit number; backend normalizes 10 digits to `+91...`).
4. Leave **Full Name** blank if existing user (or enter a name if creating a new user).
5. Select **Account Type**: **`Service Provider (Worker)`** (`WORKER`).
6. Click **Send OTP**.
7. Read the 6-digit code shown in the blue **`Development OTP: XXXXXX`** banner on the screen (or check the backend terminal).
8. Enter the 6-digit code in **Enter OTP** and click **Verify & Sign In**.
9. **Expected Redirect:** `/worker` (**Worker Dashboard**).  
   *(Important: An existing user account cannot switch role via OTP; using `9847003344` keeps `WORKER`. And the user must have a row in `workers` created by Franchise/Admin to accept jobs or edit worker profile.)*

### 4. Logging in as Customer
1. Open **`http://localhost:5173/login`**.
2. Stay on the **Mobile OTP** tab.
3. Enter **Mobile Number (10 digits)** (e.g., `9000000003` for `Lakshmi Menon` or `7736965032` for `fathima nazrin`, or a brand-new 10-digit Indian mobile number).
4. Optional **Full Name** (used if creating a brand-new customer).
5. Select **Account Type**: **`Customer`** (`CUSTOMER`).
6. Click **Send OTP**.
7. Copy the code from the **`Development OTP: XXXXXX`** alert banner into **Enter OTP** and click **Verify & Sign In**.
8. **Expected Redirect:** `/customer` (**Customer Dashboard**).

### How to Log Out & Switch Roles for Testing
- **Logging Out:** Click your user pill button in the top-right header bar (`AppShell.jsx` or public `Navbar.jsx`) → click **Logout**. This calls `POST /api/v1/auth/logout` with `refreshToken` (marking `revokedAt` in PostgreSQL), clears `helper_access_token` and `helper_refresh_token` from `localStorage`, and navigates to `/login`.
- **Important Token Tip for Role Switching:** Because tokens live in browser `localStorage`, logging into a second role in a regular tab overwrites the first role's session across all normal tabs in the same browser profile. To test two roles side-by-side without logging out every step (e.g., Franchise + Worker or Customer + Franchise), open **Incognito/Private windows** or separate Chrome/Edge browser profiles.

---

## PART 5 – Complete Frontend Page Inventory

Verified directly from `web/src/App.jsx` (all 27 route definitions use `React.lazy()` + `Suspense`).

### Public & Shared Utility Routes
| URL Path | Component File | Access | Purpose & Available Actions |
|---|---|---|---|
| `/` | `HomePage.jsx` | Public | Landing page showing live `/health` API indicator (`Backend API Online`), Kerala service categories showcase, 4 portal overview cards, and **Login / Register** or **Go to Dashboard** links. |
| `/login` | `LoginPage.jsx` | Public | Unified **Mobile OTP** (Customer/Worker) and **Admin / Franchise** (Password) sign-in page with dev OTP hint banner. |
| `/dashboard` | `DashboardPage.jsx` | Any Authenticated User | Smart role redirector forwarding users to `/admin`, `/franchise`, `/worker`, or `/customer` (`getRoleHomePath(user.role)`). |
| `*` | `NotFoundPage.jsx` | Public / Any | Catch-all **404 Page Not Found** fallback returning the user cleanly to `/` or their portal dashboard. |

### Super Admin Portal (`/admin/*` — `SUPER_ADMIN` only)
| URL Path | Page Title (`AppShell`) | Component File | Purpose & Available Actions |
|---|---|---|---|
| `/admin` | Super Admin Dashboard | `AdminDashboardPage.jsx` | Displays KPI counts (customers, active/inactive workers, franchises, territories, services), booking status breakdown, captured revenue, 3-way commissions, pending settlements/payouts, recent bookings, and recent audit activity logs with manual refresh. |
| `/admin/territories` | Territories & Geography | `AdminTerritoriesPage.jsx` | Filter districts/local bodies/territories; create Local Bodies (auto-allocating wards); create Territories (Panchayat full-body or Municipality/Corporation specific wards); inspect ward mappings; activate/deactivate territories. |
| `/admin/franchises` | Franchises & Staff | `AdminFranchisesPage.jsx` | Create exclusive franchises linked to active territories + owner credentials; search/paginate franchises; update verification (`APPROVED`/`REJECTED`) & active status; open **Staff** modal to view/add/toggle `FRANCHISE_STAFF`. |
| `/admin/workers` | Workers & Verification | `AdminWorkersPage.jsx` | Search/filter workers across Kerala; inspect profile/services/availability; view, Blob-download, approve/reject, or delete worker KYC documents; update worker verification & active status; reassign worker to another franchise/territory. |
| `/admin/services` | Services & Categories | `AdminServicesPage.jsx` | Dual tabs (`Services` / `Categories`): create categories & services, update base service pricing & duration, toggle active/inactive status. |
| `/admin/bookings` | Bookings & Assignments | `AdminBookingsPage.jsx` | Platform-wide booking table with status filter; inspect booking details & immutable status timeline; query `/eligible-workers` and assign/reassign approved territory workers. |
| `/admin/finance` | Finance & Settlements | `AdminFinancePage.jsx` | Four tabs (**Payments**, **Commission Rules & Splits**, **Franchise Settlements**, **Worker Payouts**): create/edit default commission rules, generate period settlements for a franchise, approve/mark settlements `SETTLED`, and mark pending worker payouts `PAID`. |

### Franchise Portal (`/franchise/*` — `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`)
| URL Path | Page Title (`AppShell`) | Component File | Purpose & Available Actions |
|---|---|---|---|
| `/franchise` | Franchise Dashboard | `FranchiseDashboardPage.jsx` | Territory-scoped KPI metrics (workers, bookings by status, revenue/commission summary, pending settlements), worker performance summary, and recent bookings. |
| `/franchise/workers` | Territory Workers | `FranchiseWorkersPage.jsx` | Search territory workers; **Register Worker** into own franchise; inspect profile, KYC documents, and assigned services; Blob-download, approve/reject, or delete uploaded KYC docs; update worker active & verification status. |
| `/franchise/bookings` | Territory Bookings | `FranchiseBookingsPage.jsx` | Filter territory bookings by status; open Booking Details modal with status history; run eligible-worker search & assign/reassign worker. |
| `/franchise/finance` | Franchise Finance & Settlements | `FranchiseFinancePage.jsx` | Read-only 3-tab view (**Payments**, **Commissions**, **Settlements**) with settlement detail modal showing linked commission transactions. |

### Worker Portal (`/worker/*` — `WORKER` only)
| URL Path | Page Title (`AppShell`) | Component File | Purpose & Available Actions |
|---|---|---|---|
| `/worker` | Worker Dashboard | `WorkerDashboardPage.jsx` | Shows verification status, assigned/pending/accepted/in-progress/completed/cancelled job counts, total earnings, pending/paid payouts, and recent job activity. |
| `/worker/bookings` | My Assigned Bookings | `WorkerBookingsPage.jsx` | View assigned jobs & status history; **Accept** or **Reject** `ASSIGNED` offers; progress jobs (`On the Way` → `Start Work` → `Complete` with optional `finalAmount` & note). |
| `/worker/services` | My Services | `WorkerServicesPage.jsx` | View assigned services, add active catalog services with optional custom pricing, toggle active status, remove service assignments. |
| `/worker/availability` | Weekly Availability | `WorkerAvailabilityPage.jsx` | Configure `MONDAY`–`SUNDAY` enabled flags and 24-hour `startTime`/`endTime` slots (`HH:MM`). |
| `/worker/profile` | Profile & Docs | `WorkerProfilePage.jsx` | Edit bio, experience years, base address, service radius, WhatsApp number, `isAvailableNow`, bank/UPI payout details; upload KYC files (`AADHAAR`, etc.), download or delete own KYC docs. *(Shows onboarding notice if `Worker` record does not exist yet.)* |
| `/worker/earnings` | Earnings & Payouts | `WorkerEarningsPage.jsx` | Read-only cards for Total Earnings, Pending Payouts, Paid Payouts, plus tables for Commission Transactions and Payout history. |

### Customer Portal (`/customer/*` — `CUSTOMER` only)
| URL Path | Page Title (`AppShell`) | Component File | Purpose & Available Actions |
|---|---|---|---|
| `/customer` | Customer Dashboard | `CustomerDashboardPage.jsx` | Booking summary counts (total, active, upcoming, completed, cancelled), upcoming service summary, recent bookings, quick **Book a Service** action, and payment total. |
| `/customer/services` | Service Catalogue | `CustomerServicesPage.jsx` | Filter active service categories & search services showing descriptions, estimated duration, and base pricing; click **Book Service** to prefill `/customer/bookings/new`. |
| `/customer/bookings` | My Bookings | `CustomerBookingsPage.jsx` | Filter own bookings by status & paginate; open booking details; quick cancel while booking is in cancellable status (`PENDING`, `ASSIGNED`, `ACCEPTED`, `ON_THE_WAY`). |
| `/customer/bookings/new` | Create Booking | `CreateBookingPage.jsx` | Multi-step form: Category & Service selection → `District → Local Body → Ward` cascade resolving `territoryId` → Immediate vs Scheduled date/time → address, landmark, notes → submits booking. |
| `/customer/bookings/:id` | Booking Details | `CustomerBookingDetailsPage.jsx` | View full booking details, assigned worker phone/name, local franchise hub, status timeline, Cancel Booking action, and **Complete Payment (Demo Mode)** checkout card once `COMPLETED`/`PAYMENT_PENDING`. |
| `/customer/payments` | Payment History | `CustomerPaymentsPage.jsx` | View total captured payments summary card, Demo Payment notice, and itemized payment ledger (method, reference, status, date). |

---

## PART 6 – Complete 20-Step Booking Workflow (End-to-End Trace)

Below is the exact implemented lifecycle traced across `web/src`, `backend/src/modules/*`, and `backend/prisma/schema.prisma`.

| Step | Action | Responsible Role | Frontend Page / Note | Backend API Endpoint | Database Tables Involved | Status Change | Notifications & Audit Logs |
|---|---|---|---|---|---|---|---|
| **1** | Customer registration / OTP login | `CUSTOMER` | `/login` (Mobile OTP tab) | `POST /api/v1/auth/otp/request` → `POST /api/v1/auth/otp/verify` | `users`, `otp_verifications`, `customers`, `refresh_tokens` | `User.isPhoneVerified = true` | `AuditLog`: `AUTH_OTP_LOGIN` (or `AUTH_USER_REGISTERED_OTP`) |
| **2** | Browse service categories & services | `CUSTOMER` | `/customer/services` | `GET /api/v1/services/categories?isActive=true` & `GET /api/v1/services?isActive=true` | `service_categories`, `services` | None | None |
| **3** | Select service | `CUSTOMER` | `/customer/services` → navigates with `?serviceId=` to `/customer/bookings/new` | `GET /api/v1/services/:id` *(loaded from list in UI)* | `services` | None | None |
| **4** | Select district | `CUSTOMER` | `/customer/bookings/new` | `GET /api/v1/territories/districts?isActive=true&limit=50` | `districts` | None | None |
| **5** | Select local body | `CUSTOMER` | `/customer/bookings/new` | `GET /api/v1/territories/local-bodies?districtId=...&isActive=true&limit=100` | `local_bodies` | None | None |
| **6** | Select ward (resolves active `territoryId`) | `CUSTOMER` | `/customer/bookings/new` *(Frontend stops if selected ward has no active `territoryId`)* | `GET /api/v1/territories/local-bodies/:id/wards` | `wards`, `territories`, `franchises` | None | None |
| **7** | Choose immediate or scheduled date & time | `CUSTOMER` | `/customer/bookings/new` (`isImmediate` checkbox + `scheduledStart` datetime input; backend computes `scheduledEnd` = `+estimatedMins` if omitted) | Client state submitted in step 9 | — | None | None |
| **8** | Enter address, landmark & requirement notes | `CUSTOMER` | `/customer/bookings/new` | Client state validated by Zod on submit | — | None | None |
| **9** | Submit booking | `CUSTOMER` | `/customer/bookings/new` → redirects to `/customer/bookings/:id` | `POST /api/v1/bookings` | `bookings`, `booking_status_history`, `notifications`, `audit_logs` | `Booking.status = PENDING` *(or `ASSIGNED` if `workerId` sent via API)* | `Notification` (`IN_APP`) → **Franchise Owner** (`"New Booking Received"`). `AuditLog`: `BOOKING_CREATED`. |
| **10** | Franchise receives & views booking | `FRANCHISE_ADMIN` / `FRANCHISE_STAFF` | `/franchise/bookings` | `GET /api/v1/bookings` & `GET /api/v1/bookings/:id` | `bookings`, `booking_status_history`, `customers`, `services` | Remains `PENDING` | None *(Note: Franchise has no Notification UI yet — discovers via Bookings list/dashboard)* |
| **11** | Run worker eligibility checks | `FRANCHISE_ADMIN` / `FRANCHISE_STAFF` / `SUPER_ADMIN` | `/franchise/bookings` or `/admin/bookings` (**Assign** modal) | `GET /api/v1/bookings/:id/eligible-workers` | `workers`, `users`, `worker_services`, `worker_availability`, `bookings` | None | Read-only check |
| **12** | Assign worker to booking (row-locked `FOR UPDATE` check) | `FRANCHISE_ADMIN` / `FRANCHISE_STAFF` / `SUPER_ADMIN` | **Assign Worker** modal on `/franchise/bookings` or `/admin/bookings` | `POST /api/v1/bookings/:id/assign` | `bookings`, `booking_assignments`, `booking_status_history`, `notifications`, `audit_logs` | `BookingAssignment`: `OFFERED`; `Booking`: `PENDING`/`REJECTED`/`ASSIGNED` → `ASSIGNED` *(prior `OFFERED`/`ACCEPTED` offers set `CANCELLED`)* | `Notification` (`IN_APP`) → **Assigned Worker** (`"New Job Assigned"`). `AuditLog`: `BOOKING_WORKER_ASSIGNED`. |
| **13** | Worker accepts or rejects job offer | `WORKER` | `/worker/bookings` (**Accept** / **Reject** buttons) | `POST /api/v1/bookings/:id/assignment/respond` (`ACCEPT` \| `REJECT`) | `booking_assignments`, `bookings`, `booking_status_history`, `notifications`, `audit_logs` | If **ACCEPT**: Assignment `ACCEPTED`, Booking `ACCEPTED`. If **REJECT**: Assignment `REJECTED`, History records `REJECTED` then auto-resets Booking to `PENDING` (`assignedWorkerId = null`). | **ACCEPT:** `Notification` → **Customer** (`"Booking Confirmed"`). **REJECT:** `Notification` → **Franchise Owner** (`"Worker Rejected Assignment"`). `AuditLog`: `BOOKING_ASSIGNMENT_ACCEPT/REJECT`. |
| **14** | Worker updates live job progress | `WORKER` | `/worker/bookings` (**On the Way**, **Start Work** buttons) | `PATCH /api/v1/bookings/:id/progress` | `bookings`, `booking_status_history`, `notifications`, `audit_logs` | Valid transitions: `ACCEPTED` → `ON_THE_WAY` or `IN_PROGRESS`; `ON_THE_WAY` → `IN_PROGRESS` | `Notification` → **Customer** (`"Booking Status Updated"`). `AuditLog`: `BOOKING_PROGRESS_UPDATED`. |
| **15** | Service completion | `WORKER` | `/worker/bookings` (**Complete** modal with `finalAmount` defaulting to `quotedAmount`) | `PATCH /api/v1/bookings/:id/progress` (`status: COMPLETED`) | `bookings`, `workers` (`completedJobs + 1`), `booking_status_history`, `notifications`, `audit_logs` | `IN_PROGRESS` → `COMPLETED` (`completedAt` set, `finalAmount` locked) | `Notification` → **Customer** (`"Booking Status Updated"`). `AuditLog`: `BOOKING_PROGRESS_UPDATED`. |
| **16** | Payment recording (Demo Checkout in dev) | `CUSTOMER` *(or `STAFF_AND_ADMIN` via API)* | `/customer/bookings/:id` (**Complete Payment (Demo Mode)** card → `Confirm Demo Payment`) | `POST /api/v1/finance/payments/demo/initiate` → `POST /api/v1/finance/payments/demo/confirm` *(or `POST /api/v1/finance/payments` API)* | `payments`, `bookings`, `audit_logs` | `Payment`: `INITIATED` → `CAPTURED` (with `DEMO-ORD-...` / `DEMO-PAY-...`) | `AuditLog`: `DEMO_PAYMENT_INITIATED`, `DEMO_PAYMENT_CAPTURED` |
| **17** | Commission calculation | System-triggered on payment capture *(or `STAFF_AND_ADMIN` manual API)* | Automatic inside `confirmDemoPayment` (or Admin/Franchise UI displays result on Finance pages) | Triggered inside service *(manual API: `POST /api/v1/finance/commissions/calculate`)* | `commission_configs`, `commission_transactions`, `audit_logs` | Creates `CommissionTransaction` (`settledToFranchise: false`, `settledToWorker: false`) | `AuditLog`: `COMMISSION_CALCULATED` |
| **18** | Worker views earnings | `WORKER` | `/worker` & `/worker/earnings` | `GET /api/v1/dashboard/worker`, `GET /api/v1/finance/commissions/transactions`, `GET /api/v1/finance/payouts` | `commission_transactions`, `worker_payouts` | None (or `WorkerPayout` later `PENDING` → `PROCESSING` → `PAID`) | None *(Note: Admin creates payouts via API; Admin UI marks `PAID`)* |
| **19** | Franchise settlement | `SUPER_ADMIN` creates/settles; `FRANCHISE_ADMIN` views | `/admin/finance` (**Settlements** tab → **Generate Franchise Settlement**) & `/franchise/finance` | `POST /api/v1/finance/settlements` → `PATCH /api/v1/finance/settlements/:id/status` | `franchise_settlements`, `commission_transactions`, `audit_logs` | Settlement `PENDING` → `APPROVED` → `SETTLED` (marks linked transactions `settledToFranchise = true`) | `AuditLog`: `FRANCHISE_SETTLEMENT_CREATED`, `FRANCHISE_SETTLEMENT_STATUS_UPDATED` |
| **20** | Super Admin platform monitoring | `SUPER_ADMIN` | `/admin`, `/admin/bookings`, `/admin/finance` | `GET /api/v1/dashboard/super-admin`, `GET /api/v1/bookings`, `GET /api/v1/finance/*` | `bookings`, `payments`, `commission_transactions`, `franchise_settlements`, `worker_payouts`, `audit_logs` | Read-only monitoring | Reads `audit_logs` on `/admin` recent activity feed |

### Enforced Worker Eligibility Checks (`findEligibleWorkers` & `assertWorkerEligibility`)
When finding eligible workers or committing `POST /api/v1/bookings/:id/assign`, `booking.service.js` locks the worker row with PostgreSQL `SELECT ... FOR UPDATE` inside a transaction and verifies all 4 conditions:
1. **Active & KYC Approved:** `worker.user.isActive === true` and `worker.verificationStatus === 'APPROVED'`.
2. **Territory & Franchise Match:** `worker.franchiseId === booking.franchiseId` and `worker.territoryId === booking.territoryId`.
3. **Active Service Skill:** Worker has an active `WorkerService` row matching `booking.serviceId` (`isActive: true`).
4. **Schedule & Conflict Check:**
   - **Availability Window (if configured):** If the worker has `WorkerAvailability` rows, the booking's **UTC day of week** must have `isEnabled: true`, and booking **UTC `HH:MM` start/end** (`formatTimeHHMM`) must fall within `slot.startTime..slot.endTime`. *(If the worker has 0 availability rows configured yet, schedule restriction is skipped.)*
   - **No Time Overlap:** Worker must have zero overlapping bookings in statuses `['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS']`.

---

## PART 7 – Finance & Payment Workflow

### Payment Methods & Channels Implemented
- **Schema `PaymentMethod` Enum:** `CASH`, `UPI`, `CARD`, `NETBANKING`, `WALLET`
- **Schema `PaymentStatus` Enum:** `INITIATED`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`
- **Customer UI Channels (`DEMO_METHODS` in `CustomerBookingDetailsPage.jsx`):**
  1. `UPI_DEMO` (**UPI (Demo)** — maps to `PaymentMethod.UPI`)
  2. `CARD_DEMO` (**Card (Demo)** — maps to `PaymentMethod.CARD`)
  3. `CASH` (**Cash** — maps to `PaymentMethod.CASH`)

### Demo Gateway vs Real Payment Integration
- **Demo Mode (`NODE_ENV !== 'production'`):** Customer clicks **Confirm Demo Payment** once a booking is in `COMPLETED` or `PAYMENT_PENDING`. The frontend triggers two sequential calls:
  1. `POST /api/v1/finance/payments/demo/initiate` — backend validates booking ownership, checks eligibility (`COMPLETED` or `PAYMENT_PENDING`), rejects duplicate `CAPTURED` payments, computes `grossAmount = booking.finalAmount ?? booking.quotedAmount` strictly on the server, and creates/reuses an `INITIATED` `Payment` with `gatewayOrderId: 'DEMO-ORD-...'`.
  2. `POST /api/v1/finance/payments/demo/confirm` — simulates confirmation (`outcome: 'SUCCESS'` or `'FAIL'`), assigns `gatewayPaymentId: 'DEMO-PAY-...'`, sets `status = 'CAPTURED'` (and `paidAt`), and **automatically runs commission calculation** inside the same transaction if `assignedWorkerId` is present.
- **Production Safety Block:** Both demo endpoints attach `blockDemoInProduction` middleware (`backend/src/modules/finance/finance.routes.js`), returning **HTTP `403` (`DEMO_PAYMENTS_DISABLED`)** whenever `NODE_ENV=production`.
- **No Real Payment Gateway:** Neither Razorpay nor any live UPI/card gateway is integrated. Real card numbers, CVVs, or UPI PINs are never collected or stored.

### Cash Payment vs Online Demo Workflow
- **Online Demo (`UPI_DEMO` / `CARD_DEMO`):** Customer selects UPI (Demo) or Card (Demo) on `/customer/bookings/:id` and clicks **Confirm Demo Payment** → instant simulated `CAPTURED` status with `DEMO-PAY-...` reference.
- **Cash Workflow:**
  - **In UI:** Selecting **Cash** in `CustomerBookingDetailsPage.jsx` calls the same Demo Payment initiate/confirm endpoints using `PaymentMethod.CASH` with a `DEMO-` reference in dev mode.
  - **Via Backend API (Manual Collection):** `POST /api/v1/finance/payments` (accessible to `CUSTOMER`, `SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`) allows recording a manual `CASH` payment directly (`markCaptured: true/false`), updating statuses via `PATCH /api/v1/finance/payments/:id/status` (`INITIATED` → `CAPTURED` | `FAILED` | `REFUNDED`). *(No admin/franchise UI form triggers this manual route directly.)*

### Commission Calculation & Formula
Verified in `finance.service.js` (`calculateCommissionForBooking`) and seeded `Kerala Standard Commission`:
- **Active Default Rule in DB:**
  - `name`: `Kerala Standard Commission`
  - `workerPercent`: **`75.00%`**
  - `franchisePercent`: **`15.00%`**
  - `platformPercent`: **`10.00%`**
  - `taxPercent`: `0.00%`, `gatewayFeePercent`: `0.00%`, `isDefault: true`, `isActive: true`
- **Calculation Rules:** Uses `Prisma.Decimal` with `ROUND_HALF_UP` rounding. Requires a `CAPTURED` payment and an `assignedWorkerId`, prevents duplicate commission rows per booking (`bookingId` is `@unique` on `commission_transactions`), and calculates platform, franchise, and worker shares from `grossAmount` minus tax/gateway deductions.
- **Example for `₹150.00` booking (`TH-2026-695576`):** Worker = `₹112.50`, Franchise = `₹22.50`, Platform = `₹15.00`.

### Franchise Settlements (`FranchiseSettlement`)
- **Statuses:** `PENDING` → `APPROVED` → `SETTLED` (created & updated exclusively by `SUPER_ADMIN`).
- **Workflow:** On `/admin/finance` (**Settlements** tab), Super Admin clicks **Generate Settlement**, selects a Franchise + `periodStart` + `periodEnd`, and submits (`POST /api/v1/finance/settlements`). Backend aggregates all unsettled `CommissionTransaction`s (`settledToFranchise: false`) in that period, creates a `FranchiseSettlement`, and sets `franchiseSettlementId` on those rows. When Super Admin clicks **Approve** and then **Mark Settled** (`PATCH /api/v1/finance/settlements/:id/status` with optional `referenceNo`), linked transactions are marked `settledToFranchise: true`.

### Worker Payouts (`WorkerPayout`)
- **Statuses:** `PENDING` → `PROCESSING` → `PAID` | `FAILED` (`SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF` in backend API).
- **Workflow:** `POST /api/v1/finance/payouts` (`{ workerId, note }`) aggregates all eligible unsettled `CommissionTransaction`s for that worker (`settledToWorker: false`, `workerPayoutId: null`) into a `WorkerPayout` batch. Updating payout status to `PAID` (`PATCH /api/v1/finance/payouts/:id/status`) sets `paidAt` and flips all linked transactions to `settledToWorker: true`.
- **UI Note:** `AdminFinancePage.jsx` displays payouts and includes a **Mark Paid** button, and `WorkerEarningsPage.jsx` displays payout history read-only, **but there is no "Create Payout" UI modal** in either Admin or Franchise portals yet (`POST /api/v1/finance/payouts` must be called via API).

### Finance Pages Available Per Role
| Role | Page Path | Capabilities |
|---|---|---|
| `SUPER_ADMIN` | `/admin/finance` | View Payments, Create/View Commission Rules & Commission Transactions, Generate/Approve/Settle Franchise Settlements, View & Mark Worker Payouts `PAID` |
| `FRANCHISE_ADMIN` / `FRANCHISE_STAFF` | `/franchise/finance` | Read-only view of territory Payments, Franchise Commission Transactions, and Franchise Settlement batches (with transaction detail modal) |
| `WORKER` | `/worker/earnings` | Read-only KPI totals + Commission Transactions table + Payout History table |
| `CUSTOMER` | `/customer/payments` & `/customer/bookings/:id` | Initiate/confirm Demo Payment on completed bookings + view own Payment History & total captured payments |

---

## PART 8 – Notifications & Document Management

### Notifications System (`Notification` model)
- **Supported Channels in Schema:** `IN_APP`, `SMS`, `WHATSAPP`, `EMAIL` (currently only `IN_APP` is created in code).
- **Which Events Generate Notifications & Who Receives Them (`booking.service.js`):**
  1. **Customer creates booking without pre-selected worker:** Sent to `territory.franchise.ownerUserId` (`"New Booking Received"`).
  2. **Customer creates booking with `workerId` (API):** Sent to `eligibleWorker.userId` (`"New Job Request"`) AND `territory.franchise.ownerUserId` (`"New Booking Received"`).
  3. **Booking cancelled:** Sent to `existing.assignedWorker.userId` if a worker was assigned (`"Booking Cancelled"`).
  4. **Admin/Franchise assigns worker:** Sent to `worker.userId` (`"New Job Assigned"`).
  5. **Worker accepts assignment:** Sent to `existing.customer.userId` (`"Booking Confirmed"`).
  6. **Worker rejects assignment:** Sent to `existing.franchise.ownerUserId` (`"Worker Rejected Assignment"`).
  7. **Worker updates progress or completes job:** Sent to `existing.customer.userId` (`"Booking Status Updated"`).
- **How Notifications Are Read:** **Not implemented yet.** There are currently **347** rows recorded in `notifications`, **no backend REST endpoint (`GET /notifications`, `PATCH /notifications/:id/read`)**, and **no notification bell or inbox component** in `web/src`. (Finance and worker-KYC events write `AuditLog` entries rather than `Notification` rows.)

### Worker Document Management (`WorkerDocument` model)
- **Allowed Document Types:** `AADHAAR`, `PAN`, `DRIVING_LICENSE`, `VOTER_ID`, `POLICE_CLEARANCE`, `TRADE_CERTIFICATE`, `PROFILE_PHOTO`.
- **Verification Statuses:** `PENDING` → `APPROVED` | `REJECTED` (plus `RESUBMISSION_REQUIRED` in enum).
- **Role & Permission Matrix:**
  - **Upload (`POST /api/v1/workers/:id/documents`):** `SUPER_ADMIN`, `FRANCHISE_ADMIN`/`FRANCHISE_STAFF` (for workers in their own franchise), and owning `WORKER` (`worker.userId === req.user.id`).
  - **View Metadata / List (`GET /api/v1/workers/:id/documents` & `/:docId`):** Same authorized actors (strictly scoped by franchise/ownership).
  - **Download File Stream (`GET /api/v1/workers/:id/documents/:docId/file`):** Authenticated Blob stream only for the same authorized actors (`Content-Disposition: inline`, proper `Content-Type`). **Files are NOT publicly exposed via static Express routes.**
  - **Delete (`DELETE /api/v1/workers/:id/documents/:docId`):** Authorized worker (own docs), Franchise Admin/Staff (own franchise workers), or Super Admin — deletes both PostgreSQL row and stored file inside a transaction.
  - **Approve / Reject (`PATCH /api/v1/workers/:id/documents/:docId/review`):** Strictly `SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF` (**Workers CANNOT review or approve their own documents**).
- **Upload Validation & Restrictions (`backend/src/middleware/upload.js`):**
  - Multer memory buffer limit: **5 MB** (`5 * 1024 * 1024` bytes).
  - Allowed MIME types: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`.
  - **Magic-Byte Signature Check (`validateWorkerDocSignature`):** Validates actual file header bytes (`%PDF-`, `FF D8 FF`, PNG 8-byte header, `RIFF....WEBP`) so spoofed extensions/MIME types are rejected.
  - Failure cleanup: If upload succeeds in storage but DB insert throws, `worker.routes.js` immediately deletes the uploaded file.
- **File Storage Location & Current State:**
  - Controlled by `STORAGE_PROVIDER` (`local` active; `r2` / `s3` throw `500`/startup fail unless cloud client adapter is configured).
  - Local files write to `backend/uploads/worker-documents/<uuid>.<ext>` and save `fileUrl: /uploads/worker-documents/...` in DB.
  - Currently **0 rows** exist in PostgreSQL `worker_documents`, while **3 sample/remnant PDFs** exist on disk under `backend/uploads/worker-documents/` (`c69f01f5-...pdf`, `fe5d7fa5-...pdf`, `legacy-190528.pdf`).

---

## PART 9 – Database Overview (`helpers` PostgreSQL)

All **34** Prisma tables/models were inspected read-only against PostgreSQL database **`helpers`**.

### Complete Table Inventory & Live Record Counts

| Domain | Prisma Model | Table Name | Live Rows | Key Columns / Purpose |
|---|---|---|---|---|
| **Auth & RBAC** | `Role` | `roles` | **5** | `SUPER_ADMIN`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`, `WORKER`, `CUSTOMER` |
| Auth & RBAC | `Permission` | `permissions` | **8** | `territory:manage`, `franchise:manage`, `worker:verify`, `booking:create`, `booking:manage`, `finance:configure`, `finance:view`, `audit:view` |
| Auth & RBAC | `RolePermission` | `role_permissions` | *(join)* | Role-to-permission mappings |
| Auth & RBAC | `User` | `users` | **8** | `phone` (unique), `email` (unique), `passwordHash`, `roleId`, `isActive`, `isPhoneVerified` |
| Auth & RBAC | `OtpVerification` | `otp_verifications` | **355** | SHA-256 hashed OTPs, `expiresAt`, `attempts`, `maxAttempts`, `verifiedAt` |
| Auth & RBAC | `RefreshToken` | `refresh_tokens` | **505** | SHA-256 hashed rotating JWT refresh tokens, `expiresAt`, `revokedAt` |
| Auth & RBAC | `AuditLog` | `audit_logs` | **1,707** | Immutable operational audit trail (`userId`, `action`, `entityType`, `entityId`) |
| **Geography** | `District` | `districts` | **14** | All 14 Kerala districts (`KL-01` .. `KL-14`) |
| Geography | `LocalBody` | `local_bodies` | **1** | `Kumbalanghi` (`KL07-GP-KUMBALANGHI`, `GRAMA_PANCHAYAT`) |
| Geography | `Territory` | `territories` | **1** | `Kumbalanghi Grama Panchayat Territory` (`KL07-GP-KUMBALANGHI-T1`) |
| Geography | `Ward` | `wards` | **5** | Wards 1–5 mapped to `KL07-GP-KUMBALANGHI-T1` |
| **Franchise** | `Franchise` | `franchises` | **1** | `FR-KL07-001` (`Kumbalanghi Akshaya Helper Hub`), exclusive 1:1 `territoryId` |
| Franchise | `FranchiseStaff` | `franchise_staff` | **0** | Links staff `User`s to a `Franchise` (`designation`, `isActive`) |
| **Actors** | `Customer` | `customers` | **4** | Customer `User` extension (`districtId`, `territoryId`, `wardId`, `defaultAddress`) |
| Actors | `Worker` | `workers` | **0** | Worker profile (`franchiseId`, `territoryId`, `verificationStatus`, `completedJobs`, bank/UPI) |
| Actors | `WorkerDocument` | `worker_documents` | **0** | KYC metadata + storage `fileUrl` (`PENDING`/`APPROVED`/`REJECTED`) |
| Actors | `WorkerService` | `worker_services` | **0** | Maps `Worker` ↔ `Service` with optional `customPrice` |
| Actors | `WorkerAvailability` | `worker_availability` | **0** | Weekly `DayOfWeek` (`MONDAY`–`SUNDAY`) + `startTime`/`endTime` |
| **Services** | `ServiceCategory` | `service_categories` | **16** | 16 Kerala local service categories (Coconut Climbers, Plumbers, Electricians, etc.) |
| Services | `Service` | `services` | **16** | 1 standard service per category (`basePrice`, `estimatedMins`, `isActive`) |
| **Bookings** | `Booking` | `bookings` | **2** | Core booking (`bookingNumber`, `status`, `quotedAmount`, `finalAmount`, geo/schedule FKs) |
| Bookings | `BookingAssignment` | `booking_assignments` | **0** | Worker offers (`OFFERED`, `ACCEPTED`, `REJECTED`, `CANCELLED`) |
| Bookings | `BookingStatusHistory` | `booking_status_history` | **3** | Append-only state change audit trail |
| Bookings | `Notification` | `notifications` | **347** | Stored `IN_APP` alerts (`isRead`, `title`, `body`, `data`) |
| **Finance** | `Payment` | `payments` | **0** | Payment ledger (`bookingId`, `method`, `status`, `grossAmount`, `gatewayOrderId/PaymentId`) |
| Finance | `CommissionConfig` | `commission_configs` | **1** | `Kerala Standard Commission` (`75% / 15% / 10%`, `isDefault: true`) |
| Finance | `CommissionTransaction` | `commission_transactions` | **0** | Per-booking revenue splits (`platformEarning`, `franchiseEarning`, `workerEarning`) |
| Finance | `FranchiseSettlement` | `franchise_settlements` | **0** | Periodic franchise payout batches |
| Finance | `WorkerPayout` | `worker_payouts` | **0** | Worker payout disbursement batches |
| **Planned** | `SubscriptionPlan` | `subscription_plans` | **3** | Seeded (`FREE`, `BASIC`, `PREMIUM`), no API/UI |
| Planned | `Subscription` | `subscriptions` | **0** | Schema-only |
| Planned | `Advertisement` | `advertisements` | **0** | Schema-only |
| Planned | `Complaint` | `complaints` | **0** | Schema-only |
| Planned | `Review` | `reviews` | **0** | Schema-only |
| Planned | `PlatformSetting` | `platform_settings` | **0** | Schema-only |

### Core Entity Relationships
- **`User` → `Role`:** Many-to-One (`User.roleId` → `Role.id`); `Role` connects to `Permission` through `RolePermission`.
- **`User` → `Franchise`:** Two paths: (1) Owner (`Franchise.ownerUserId` unique → `User.id`), or (2) Staff (`FranchiseStaff.userId` → `User.id` + `Franchise.id`). `authenticate` middleware attaches `req.user.franchiseId` and `req.user.territoryId` from whichever exists.
- **`User` → `Worker` / `Customer`:** Optional One-to-One (`Worker.userId` unique, `Customer.userId` unique). Note a `User` with role `WORKER` can log in before a `Worker` record exists, though worker portal features require the `Worker` row.
- **`Territory` ↔ `Franchise`:** Exclusive 1:1 (`Franchise.territoryId` is `@unique`), ensuring only one active franchise serves a Panchayat/Territory.
- **`Booking` Graph:** References `Customer`, `Territory`, `Franchise`, optional `Ward`, `Service`, and optional `assignedWorker`; owns many `BookingAssignment`, `BookingStatusHistory`, and `Payment` rows, plus at most one `CommissionTransaction` (`bookingId` unique).
- **`CommissionTransaction` → Financial Batches:** Links `Payment` (unique), `CommissionConfig`, `Franchise`, `Worker`, optional `FranchiseSettlement`, and optional `WorkerPayout`.

### Existing Live Records Snapshot (Verified Read-Only)
1. **Booking `TH-2026-332991`** (`id: 1af81118-44f1-4aeb-bbe0-3ae78252e704`) — Customer `fathima nazrin` (`+917736965032`), `Coconut Climbers — Standard Service`, quoted `₹500.00`, Status: **`CANCELLED`** (`cancellationReason: "vssss"`), Payment: `null`.
2. **Booking `TH-2026-695576`** (`id: 382734b7-78a4-4b60-95c6-3f97cc6c1f17`) — Customer `fathima nazrin` (`+917736965032`), `Auto Drivers — Standard Service`, quoted `₹150.00`, Status: **`PENDING`**, `assignedWorkerId: null`, Territory `KL07-GP-KUMBALANGHI-T1`, Franchise `FR-KL07-001`, Payment: `null`.

---

## PART 10 – Step-by-Step Manual Testing Guide

Follow this sequence to manually test the entire system across all four portals using real accounts and continuing the **existing `PENDING` test booking `TH-2026-695576`** (`Auto Drivers — Standard Service`, `₹150`, Kumbalanghi) all the way through completion, payment, commission split, and settlement.

### Pre-Requisite Check (Servers & Current DB Gap)
1. Ensure backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) are running, and open `http://localhost:5173` (confirm badge reads **`Backend API Online`**).
2. **Why We Need a Worker Profile First:** There are currently **`0` rows in `workers`**, while `Suresh Babu` (`+919847003344`) exists as a `WORKER` user account. Step 2 below registers `Suresh Babu` inside `FR-KL07-001` so we can fulfill `TH-2026-695576` without leaving orphan users.
3. **Important Timezone Check for Testing Availability:** Worker availability (`HH:MM` and weekday) is compared against **`scheduledStart`/`scheduledEnd` in UTC** inside `booking.service.js`. When configuring `/worker/availability` in Step 3, either leave all days **disabled/unconfigured** (initial state skips window checks) OR ensure the **UTC** day and UTC hour range covers `TH-2026-695576`'s `scheduledStart` (shown in UTC/local on the Booking Details modal).

---

### Stage 1: Super Admin Portal Audit (`/admin`)
1. Go to `http://localhost:5173/login` → **Admin / Franchise** tab.
2. Sign in with `admin@thehelper.in` / `Admin@1234` → lands on `/admin`.
3. **What to check:**
   - `/admin`: Verify live stats (`Customers: 4`, `Workers: 0`, `Franchises: 1`, `Territories: 1`, `Services: 16`, `Total Bookings: 2`).
   - `/admin/territories`: Confirm `Kumbalanghi Grama Panchayat Territory` (`KL07-GP-KUMBALANGHI-T1`) and click **View** to see Wards 1–5.
   - `/admin/franchises`: Confirm `Kumbalanghi Akshaya Helper Hub` (`FR-KL07-001`, `APPROVED`, Active).
   - `/admin/services`: Confirm 16 active services including `Auto Drivers — Standard Service` (`₹150`).
   - `/admin/bookings`: Locate **`TH-2026-695576`** (`PENDING`, `fathima nazrin`, `Auto Drivers — Standard Service`). Clicking **Assign** right now shows *0 eligible workers* (expected until Step 2/3!).
   - `/admin/finance`: Switch to **Commission Rules & Splits** tab and confirm **`Kerala Standard Commission`** (`75% / 15% / 10%`, `Default`).
4. Click top-right user menu → **Logout**.

---

### Stage 2: Franchise Admin — Onboard & Approve Worker (`/franchise`)
1. On `/login` → **Admin / Franchise** tab, sign in with `kumbalanghi@thehelper.in` / `Franchise@1234` → lands on `/franchise`.
2. Navigate to **`Workers`** (`/franchise/workers`).
3. Click **`Register Worker`**:
   - Enter **Worker Full Name**: `Suresh Babu`, **Mobile (10 digits)**: `9847003344` *(reuses existing `WORKER` user `Suresh Babu`)*, **Experience (Years)**: `5`, **Base Address / Ward**: `Ward 2, Kumbalanghi`, **Bio / Skills summary**: `Experienced local auto driver`.
   - Click **Register** → creates `Suresh Babu` in `workers` (`PENDING` verification, linked to `FR-KL07-001`).
4. **Update Worker Status:** Click the status action button on `Suresh Babu`'s row → set Verification Status to **`APPROVED`** and **Active** checked → Save. *(Note: KYC file upload UI is in the Worker Portal `/worker/profile`; see Step 3 below to upload a document as the worker, then return to `/franchise/workers` to **Download** and **Approve** it.)*
5. Click top-right user menu → **Logout**.

---

### Stage 3: Worker Portal — Configure Service (`Auto Drivers`) & Upload KYC (`/worker`)
1. On `/login` → **Mobile OTP** tab:
   - Mobile Number: `9847003344`
   - Account Type: **`Service Provider (Worker)`**
   - Click **Send OTP** → copy 6-digit code from **`Development OTP: ...`** banner → **Verify & Sign In** → lands on `/worker`.
2. Navigate to **`My Services`** (`/worker/services`):
   - Click **`Add Service`** → select **`Auto Drivers — Standard Service`** → save (`isActive: true`). *(This satisfies eligibility check #3 for `TH-2026-695576`!)*
3. *(Optional KYC test)* Navigate to **`Profile & Docs`** (`/worker/profile`): click **`Upload Document`** and upload a real PDF/JPEG/PNG/WebP (`< 5 MB`) as `AADHAAR` (magic bytes are validated), toggle **Available Now** (`isAvailableNow`), or add UPI ID/bank info and save. *(When you log back in as Franchise Admin in Stage 4, you can open `Suresh Babu`'s details in `/franchise/workers` to **Download** and **Approve** this document.)*
4. *(Caution)* Navigate to **`Availability`** (`/worker/availability`): if you want to test availability enforcement, enable the day & UTC time window matching `TH-2026-695576`'s scheduled UTC window (otherwise leave availability unconfigured so assignment doesn't reject on hour mismatch).
5. Click top-right user menu → **Logout**.

---

### Stage 4: Franchise Admin — Assign Booking `TH-2026-695576` (`/franchise/bookings`)
1. Log back in as `kumbalanghi@thehelper.in` / `Franchise@1234`.
2. Open **`Bookings`** (`/franchise/bookings`).
3. Locate **`TH-2026-695576`** (`PENDING`) and click **Assign** (`UserPlus` icon).
4. **Expected Result:** `Suresh Babu` now appears in the **Eligible Workers** dropdown! Select `Suresh Babu` and click **Assign Worker**.
5. Booking status transitions **`PENDING` → `ASSIGNED`**. *(Database creates `BookingAssignment` = `OFFERED` and a `Notification` for Suresh Babu.)*
6. Log out (`Logout`).

---

### Stage 5: Worker Portal — Accept & Complete Job (`/worker/bookings`)
1. Log in as Worker (`9847003344` via Mobile OTP).
2. Open **`My Bookings`** (`/worker/bookings`):
   - Confirm **`TH-2026-695576`** appears with status **`ASSIGNED`**.
   - Click **Accept** → confirm → status transitions **`ASSIGNED` → `ACCEPTED`**.
   - Click **On the Way** → confirm → status transitions **`ACCEPTED` → `ON_THE_WAY`**.
   - Click **Start Work** → confirm → status transitions **`ON_THE_WAY` → `IN_PROGRESS`**.
   - Click **Complete** → confirm final amount (`150`) and add a note (e.g., `"Service completed cleanly"`) → submit → status transitions **`IN_PROGRESS` → `COMPLETED`**.
3. Log out (`Logout`).

---

### Stage 6: Customer Portal — Verify Completion & Complete Demo Payment (`/customer`)
> **Note:** To continue `TH-2026-695576`, log in as its owner (`fathima nazrin`, `7736965032`). Or, if you prefer not to alter `TH-2026-695576` and instead test with a **new booking**, log in as seeded customer `Lakshmi Menon` (`9000000003` via OTP), book `Auto Drivers — Standard Service` in `Ernakulam → Kumbalanghi → Ward 1` via `/customer/services` → `/customer/bookings/new`, and repeat Stages 4–5 on the new booking!

1. Log in on `/login` → **Mobile OTP** tab with `7736965032` (`Customer`) using the on-screen **`Development OTP`**.
2. Open **`My Bookings`** (`/customer/bookings`) → open details for **`TH-2026-695576`**.
3. **Verify Timeline:** Confirm status badge shows **`COMPLETED`** and status history records every transition (`PENDING` → `ASSIGNED` → `ACCEPTED` → `ON_THE_WAY` → `IN_PROGRESS` → `COMPLETED`).
4. Scroll to **`Complete Payment (Demo Mode)`**:
   - Choose **`UPI (Demo)`**, **`Card (Demo)`**, or **`Cash`**.
   - Confirm payable amount reads **`₹150`**.
   - Click **`Confirm Demo Payment`**.
5. **Expected Result:**
   - Success banner shows Payment **`CAPTURED`**, demo reference `DEMO-PAY-...`, and **`₹150`**.
   - Navigate to **`Payments`** (`/customer/payments`) → confirm `Total Captured Payments` includes `₹150.00` and row appears in history.
6. Log out (`Logout`).

---

### Stage 7: Verify Commissions & Settlements Across Worker, Franchise & Super Admin
1. **Worker Verification (`/worker/earnings`):**
   - Log in as `9847003344` (OTP) → open `/worker/earnings`.
   - Confirm **`Total Earnings`** shows **`₹112.50`** (`75%` of `₹150`) and the `CommissionTransaction` row links to `TH-2026-695576` (`Worker: ₹112.50`). Log out.
2. **Franchise Verification (`/franchise/finance`):**
   - Log in as `kumbalanghi@thehelper.in` / `Franchise@1234` → open `/franchise/finance`.
   - Check **`Payments`** tab (`₹150.00`, `CAPTURED`, `DEMO-PAY-...`) and **`Commissions`** tab (`Franchise Earning: ₹22.50`, `Worker Earning: ₹112.50`, `Platform Earning: ₹15.00`). Log out.
3. **Super Admin Settlement Verification (`/admin/finance`):**
   - Log in as `admin@thehelper.in` / `Admin@1234` → open `/admin/finance`.
   - Confirm `/admin` Dashboard KPIs now reflect captured revenue (`₹150.00`) and commission totals (`₹15.00` Platform / `₹22.50` Franchise / `₹112.50` Worker).
   - Under **`Franchise Settlements`** tab → click **`Generate Franchise Settlement`** → pick `Kumbalanghi Akshaya Helper Hub` and a UTC date/time range covering today → click **`Generate`**.
   - Click **Approve** → then click **Mark Settled** → enter any reference (e.g., `SETTLE-TEST-001`) → confirm status **`SETTLED`**.
   - *(Note on Worker Payouts: `POST /api/v1/finance/payouts` must be called via Postman/`curl` using the Worker UUID if you want to generate a payout batch and test the **Mark Paid** button under `Worker Payouts`.)*

---

## PART 11 – Final Project Status

### Module Classification

| Module / Capability | Classification | Notes & Evidence |
|---|---|---|
| Authentication & JWT RBAC (`auth`) | **Completed and verified** | OTP request/verify, password login, token rotation, logout revocation, 5-attempt lockout, rate limiting |
| Territory & Kerala Geography (`territories`) | **Completed and verified** | Districts, local bodies, wards, Panchayat/Municipal non-overlap rules, Super Admin UI complete |
| Franchise & Staff Management (`franchises`) | **Completed and verified** | 1:1 territory exclusivity, approval/toggle, staff management in API + Admin UI |
| Worker Profiles, KYC, Services & Schedule (`workers`) | **Completed and verified** | Profile CRUD, Multer 5 MB + magic-byte KYC Blob streaming/deletion/review, custom pricing, availability |
| Service Categories & Pricing (`services`) | **Completed and verified** | 16 Kerala categories/services, pricing updates, active toggles, customer catalog |
| Booking & Dispatch Lifecycle (`bookings`) | **Completed and verified** | Booking create/cancel/edit, `FOR UPDATE` 4-step worker eligibility, accept/reject, progress transitions |
| Dashboards & Analytics (`dashboard`) | **Completed and verified** | All 4 role dashboards reading real payment & commission records; Super Admin activity logs |
| Demo Payments & Commission Splits (`finance`) | **Completed and verified (Dev/Demo)** | Server-derived amounts, `DEMO-` payment flow, `ROUND_HALF_UP` decimal splits, production 403 block |
| Worker Payout UI Creation | **Partially implemented** | Backend `POST /api/v1/finance/payouts` & status update complete; UI lacks "Create Payout" button/modal (`Mark Paid` exists in Admin UI only; no Franchise Finance Payout tab) |
| Manual Non-Demo Payment UI (`POST /payments`) | **Partially implemented** | Backend API exists for `STAFF_AND_ADMIN`/`CUSTOMER`; UI only exposes Demo Payment flow on Customer Booking Details |
| In-App Notifications (`notifications`) | **Partially implemented** | Backend writes 347 rows across 7 booking events; **no GET/mark-read API endpoints and no frontend UI** |
| Cloud Storage (`r2` / `s3`) | **Partially implemented** | Local adapter (`STORAGE_PROVIDER=local`) verified working; `r2`/`s3` require cloud SDK client wiring in `storage.js` |
| Worker Self-Onboarding UI & Customer Profile Edit | **Partially implemented** | OTP signup as `WORKER` creates `User` only (requires Franchise Admin to register `Worker` row); no Customer profile edit screen |
| Ratings & Reviews (`Review`) | **Not implemented** | Prisma schema model only; no routes/UI |
| Complaints & Support (`Complaint`) | **Not implemented** | Prisma schema model only; no routes/UI |
| Subscriptions (`SubscriptionPlan`, `Subscription`) | **Not implemented** | 3 plans seeded in DB (`FREE`, `BASIC`, `PREMIUM`); no API routes or UI |
| Advertisements & Settings (`Advertisement`, `PlatformSetting`) | **Not implemented** | Prisma schema models only; no routes/UI |
| Mobile App (`mobile/`) | **Not implemented** | Workspace listed in root `package.json`; folder does not exist |

### Confirmed Quirks, UI Gaps & Production Readiness Gaps
1. **Zero Active Worker Profiles in DB vs Orphaned Worker Users:** Two existing OTP users (`+919847003344`, `+919876543211`) hold role `WORKER` without a matching `workers` table record; logging into `/worker` shows *"No Worker Profile Found"* until Franchise Admin/Super Admin registers them.
2. **Orphaned Files in Local Upload Folder:** `backend/uploads/worker-documents/` currently holds **3 PDF files** while PostgreSQL `worker_documents` has **0 rows** (artifacts from prior/deleted test runs).
3. **Worker Availability UTC Comparison Quirk:** `booking.service.js` validates `WorkerAvailability` (`HH:MM` and `dayOfWeek`) using **UTC** (`getUTCDay()`, `getUTCHours()`) while `WorkerAvailabilityPage.jsx` does not explicitly specify UTC vs IST (`+05:30`), which can cause an unexpected eligibility mismatch if a worker configures strict IST daytime hours (e.g., `09:00–17:00` vs UTC `03:30–11:30`).
4. **No Notification Read Endpoints or UI:** Users cannot read or dismiss generated booking alerts in the web UI yet.
5. **Production Blockers Before Live Launch** *(see also `backend/docs/PRODUCTION_READINESS_AUDIT.md` & `DEPLOYMENT_CHECKLIST.md`)*:
   - Real SMS OTP provider integration (`MSG91` or `Twilio`) required because `OTP_PROVIDER=mock` is blocked when `NODE_ENV=production`.
   - Real payment gateway integration (e.g., Razorpay + webhook signature verification) required because demo payments return HTTP `403` in production.
   - Cloud object storage SDK wiring (`Cloudflare R2` / `AWS S3` adapter in `storage.js`) required for multi-instance / ephemeral cloud hosting.
   - Missing customer-facing modules from initial product scope: Reviews/Ratings UI, Complaints/Support UI, Worker Subscriptions billing, WhatsApp deep-links, and the React Native `mobile` app.
