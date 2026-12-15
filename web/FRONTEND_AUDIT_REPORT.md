# THE HELPER — Frontend Audit & Design System Report

## 1. Existing Frontend Architecture
- **Root**: `C:\Work\Helper\web`
- **Stack**: React 19, Vite 6 (`vite.config.js` with `/api` and `/health` dev proxy to `http://localhost:5000`), JavaScript (`.js`/`.jsx` only, zero TypeScript), Tailwind CSS 3 (`tailwind.config.js` with `brand` palette `#eff6ff`–`#1e3a8a`), React Router 7, Axios (`1.7.9`), `lucide-react`.
- **Core Layers**:
  - `src/api/client.js`: Centralized Axios client (`VITE_API_BASE_URL` support, Bearer token injection, single-flight refresh token queue, `helper:auth-expired` event, `extractApiError` normalizer).
  - `src/api/services.js`: Domain API modules (`authApi`, `territoryApi`, `franchiseApi`, `workerApi`, `serviceApi`, `bookingApi`, `financeApi`, `dashboardApi`).
  - `src/context/AuthContext.jsx`: Auth session state, `EN`/`ML` language toggle (`helper_lang`), OTP & password login, logout, profile refresh.
  - `src/components/routing/ProtectedRoute.jsx`: Session check, `allowedRoles` enforcement, and `getRoleHomePath(role)` redirection.
  - `src/components/layout/AppShell.jsx`: Shared authenticated shell (desktop sidebar, mobile slide-over drawer, sticky header, language toggle, profile dropdown).
  - `src/components/common/`: `StatCard`, `StatusBadge`, `DataTable`, `Pagination`, `Modal`, `ConfirmDialog`, `EmptyState`, `LoadingSpinner`, `AlertBanner`.

---

## 2. Routes and Pages Inventory
- **Public & Shared**:
  - `/` → `HomePage.jsx` (Public landing page + `/health` check)
  - `/login` → `LoginPage.jsx` (Mobile OTP + Admin/Franchise password login)
  - `/dashboard` → `DashboardPage.jsx` (Role redirector + fallback view)
- **Super Admin (`/admin/*`, `SUPER_ADMIN`)**:
  - `/admin` → `AdminDashboardPage.jsx`
  - `/admin/territories` → `AdminTerritoriesPage.jsx`
  - `/admin/franchises` → `AdminFranchisesPage.jsx`
  - `/admin/workers` → `AdminWorkersPage.jsx`
  - `/admin/services` → `AdminServicesPage.jsx`
  - `/admin/bookings` → `AdminBookingsPage.jsx`
  - `/admin/finance` → `AdminFinancePage.jsx`
- **Franchise (`/franchise/*`, `FRANCHISE_ADMIN`, `FRANCHISE_STAFF`)**:
  - `/franchise` → `FranchiseDashboardPage.jsx`
  - `/franchise/workers` → `FranchiseWorkersPage.jsx`
  - `/franchise/bookings` → `FranchiseBookingsPage.jsx`
  - `/franchise/finance` → `FranchiseFinancePage.jsx`
- **Worker (`/worker/*`, `WORKER`)**:
  - `/worker` → `WorkerDashboardPage.jsx`
  - `/worker/profile` → `WorkerProfilePage.jsx`
  - `/worker/services` → `WorkerServicesPage.jsx`
  - `/worker/availability` → `WorkerAvailabilityPage.jsx`
  - `/worker/bookings` → `WorkerBookingsPage.jsx`
  - `/worker/earnings` → `WorkerEarningsPage.jsx`
- **Customer (`/customer/*`, `CUSTOMER`)**:
  - `/customer` → `CustomerDashboardPage.jsx`
  - `/customer/services` → `CustomerServicesPage.jsx`
  - `/customer/bookings` → `CustomerBookingsPage.jsx`
  - `/customer/bookings/new` → `CreateBookingPage.jsx`
  - `/customer/bookings/:id` → `CustomerBookingDetailsPage.jsx`
  - `/customer/payments` → `CustomerPaymentsPage.jsx`

---

## 3. Portal-Wise Completion Status
| Portal | Pages Implemented | Status | Notes |
| :--- | :---: | :--- | :--- |
| **Super Admin** | 7 / 7 | Functional | Full CRUD, territory/franchise/worker/service/booking/finance management wired to `/api/v1/*`. |
| **Franchise** | 4 / 4 | Functional | Territory-scoped dashboard, worker review, booking assignment, and settlements. |
| **Worker** | 6 / 6 | Functional | Dashboard, profile/KYC upload, services, weekly availability, bookings, and earnings. |
| **Customer** | 6 / 6 | Functional | Dashboard, bilingual service catalogue, booking creation, history, details, and demo payments. |

---

## 4. UI/UX Issues Identified
1. **Missing 404 Catch-All Route**: `src/App.jsx` has no `<Route path="*" ... />`, so unknown URLs render a blank screen.
2. **Incomplete `EN`/`ML` Localization**: `Navbar`, `HomePage`, `AppShell` navigation, and `CustomerServicesPage` respect `language === 'ML'`, while `LoginPage` and 22 other portal pages are English-only.
3. **Repeated Inline Form/Button Styling**: Buttons (`rounded-xl` vs `rounded-lg`), form inputs, and section cards are styled inline per page rather than through shared UI primitives (`Button`, `Input`, `Select`, `Card`).
4. **Profile Dropdown Dismissal (`AppShell.jsx`)**: The header profile dropdown (`profileOpen`) does not close on outside click or `Escape` key.
5. **Legacy Fallback Text (`DashboardPage.jsx`)**: Still shows `"Phase 1 Authentication Active"` placeholder copy for unrecognized roles.
6. **Hardcoded Landing Categories (`HomePage.jsx`)**: Displays a static `SERVICE_CATEGORIES` array instead of live `/api/v1/services/categories` data.

---

## 5. API Integration Issues Identified
1. **Authenticated Document Download/Delete Missing in `services.js`**: Backend Phase 11 Stage 4 moved worker documents to private authenticated streaming (`GET /api/v1/workers/:id/documents/:docId/file`) and added `DELETE /api/v1/workers/:id/documents/:docId`. `workerApi` in `src/api/services.js` does not yet expose `getDocumentFile` (authenticated Blob download) or `deleteDocument`, and `AdminWorkersPage.jsx` / `FranchiseWorkersPage.jsx` currently render `doc.fileUrl` as plain text.
2. **Inconsistent Error Extraction on Login (`LoginPage.jsx`)**: Uses raw `err.response?.data?.message` instead of the shared `extractApiError` helper used across all 23 portal pages.

---

## 6. Responsive Design Issues (1440px → 360px)
- **AppShell & Tables**: `AppShell` correctly uses `overflow-x-hidden` and `min-w-0 flex-1`, and `DataTable` wraps tables in `overflow-x-auto`, preventing page-level horizontal overflow at `360px`/`390px`.
- **Areas to Improve**:
  - Wide multi-column filter bars and action button groups on dense admin/franchise tables can wrap tightly at `360px`–`768px` and benefit from consistent `flex-col sm:flex-row` stacking and `min-h-[44px]` touch targets.
  - `Modal.jsx` uses `p-4` and `max-h-[80vh]`, which is safe, though long forms at `360px` benefit from tighter mobile padding (`p-4 sm:p-6`).

---

## 7. Duplicate or Unused Components & CSS
- **`src/index.css`**: Minimal 3-line Tailwind entry (`@tailwind base/components/utilities`); **no duplicate CSS files** (`App.css` does not exist).
- **`src/components/Navbar.jsx` vs `AppShell.jsx`**: `Navbar` is used only on public routes (`/` and `/login`), while `AppShell` is used on authenticated routes—clean separation, though brand logo/language toggle markup is duplicated between them.
- **No raw `<table>` tags** found in `src/pages/`; all tables consistently reuse `DataTable`.

---

## 8. Recommended Design System
- **Colors**:
  - Primary: `brand-600` (`#1d4ed8`), hover `brand-700` (`#1e40af`), soft tint `brand-50` (`#eff6ff`).
  - Secondary / Neutral: `slate-900` (headings), `slate-700` (body), `slate-500` (muted), `slate-200` (borders), `slate-50` (app canvas), `white` (surfaces).
  - Semantic: `emerald` (success/approved/paid), `amber` (pending/review), `blue`/`indigo` (assigned/in-progress), `red` (error/cancelled/rejected).
- **Typography & Hierarchy**: System sans stack; Page Title `text-base sm:text-lg font-semibold`, Section Heading `text-base font-semibold text-slate-900`, Card KPI `text-2xl font-bold`, Table Header `text-xs font-semibold uppercase tracking-wide text-slate-500`.
- **Spacing, Radius & Shadows**: `4px` base scale; `rounded-2xl` for cards/tables/modals, `rounded-xl` for buttons/inputs/nav items, `rounded-full` for `StatusBadge`; `shadow-sm` for cards and `shadow-xl` for modals/drawers.
- **Shared Primitives to Standardize**: `Button` (primary, secondary, danger, ghost + loading state), `FormField` / `Input` / `Select`, `Card`, `DataTable`, `Modal`, `ConfirmDialog`, `StatusBadge`, `AlertBanner`, `EmptyState`, `LoadingSpinner`.

---

## 9. Prioritized Frontend Improvement Plan
1. **Priority 1 (Routing & Integration Fixes)**:
   - Add a clean 404 fallback route (`*`) in `src/App.jsx`.
   - Add `getDocumentFile` (Blob download with JWT) and `deleteDocument` to `workerApi` in `src/api/services.js`, and wire document view/download buttons in `WorkerProfilePage`, `AdminWorkersPage`, and `FranchiseWorkersPage`.
   - Switch `LoginPage.jsx` to `extractApiError` and fix `AppShell.jsx` profile menu outside-click/`Escape` dismissal.
2. **Priority 2 (Design System Primitives & Polish)**:
   - Introduce shared `Button`, `Card`, and form input primitives under `src/components/common/` to unify spacing, focus rings, disabled/loading states, and mobile touch targets across all 4 portals.
3. **Priority 3 (Bilingual `EN`/`ML` Coverage & Public Home Polish)**:
   - Expand `EN`/`ML` translation coverage across `LoginPage` and portal headers/actions, and clean up `DashboardPage.jsx` fallback copy and `HomePage.jsx` category loading.
