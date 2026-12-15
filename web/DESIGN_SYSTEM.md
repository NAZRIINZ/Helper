# THE HELPER — Frontend Design System

## 1. Design Tokens (`src/index.css`)
All four portals (Super Admin, Franchise, Worker, Customer) share one unified token set defined on `:root` in `src/index.css` alongside Tailwind's `brand` palette (`tailwind.config.js`):

- **Brand & Accent**:
  - `--color-primary`: `#1d4ed8` (`brand-600`)
  - `--color-primary-hover`: `#1e40af` (`brand-700`)
  - `--color-primary-soft`: `#eff6ff` (`brand-50`)
  - `--color-secondary`: `#0f172a` (`slate-900`)
  - `--color-accent`: `#0284c7`
- **Surfaces & Text**:
  - `--color-bg-page`: `#f8fafc` (`slate-50`)
  - `--color-bg-surface`: `#ffffff`
  - `--color-bg-subtle`: `#f1f5f9` (`slate-100`)
  - `--color-text-primary`: `#0f172a`
  - `--color-text-secondary`: `#475569`
  - `--color-text-muted`: `#64748b`
  - `--color-border`: `#e2e8f0`
- **Semantic**:
  - `--color-success`: `#059669`, `--color-warning`: `#d97706`, `--color-danger`: `#dc2626`, `--color-info`: `#2563eb`
- **Typography Scale**: System sans stack (`--font-sans`), `--text-xs` (`0.75rem`) through `--text-2xl` (`1.5rem`).
- **Spacing, Radii, Shadows & Motion**: `--space-1` (`0.25rem`)–`--space-8` (`2rem`), `--radius-sm` (`0.5rem`), `--radius-md` (`0.75rem`), `--radius-lg` (`1rem`), `--radius-full` (`9999px`), `--shadow-sm` / `--shadow-md` / `--shadow-lg`, `--transition-fast` (`150ms`), `--transition-normal` (`200ms`).

---

## 2. Reusable Components (`src/components/common/`)
Import from `src/components/common`:

- **`Button`**: Variants `primary`, `secondary`, `danger`, `success`, `outline`, `ghost`; sizes `sm` (`min-h-[34px]`), `md` (`min-h-[40px]`), `lg` (`min-h-[44px]`); supports `loading`, `disabled`, `icon`, `fullWidth`.
- **`Card`**: Standardized surface (`rounded-2xl`, `border-[var(--color-border)]`, `shadow-sm`) with optional `title`, `subtitle`, and `actions` header.
- **`FormField`, `Input`, `Select`, `Textarea`**: Consistent `rounded-xl` controls with focus rings, `aria-invalid`, required markers, hints, and `role="alert"` error messages.
- **`PageHeader`**: Responsive header (`flex-col sm:flex-row`) with title, subtitle, and `actions` slot.
- **`AlertBanner`**: `info`, `success`, `warning`, and `error` banners with `role="alert"` and optional dismiss button.
- **`StatusBadge`**, **`StatCard`**, **`DataTable`**, **`Pagination`**, **`Modal`**, **`ConfirmDialog`**, **`EmptyState`**, **`LoadingSpinner`**.

---

## 3. Responsive & Accessibility Rules
- **Breakpoints**: Audited for `360px`, `390px`, `768px`, `1024px`, `1366px`, and `1440px`.
  - `AppShell` uses `overflow-x-hidden`, `min-w-0 flex-1`, a `lg:hidden` slide-over mobile drawer, and responsive `p-4 sm:p-6 lg:p-8` main padding.
  - `DataTable` wraps tables in `overflow-x-auto` to prevent page-level horizontal overflow.
  - `Modal` uses `p-4` outer spacing and `p-4 sm:p-6` body padding with `max-h-[80vh] overflow-y-auto`.
- **Accessibility**:
  - Global `:focus-visible` outline (`2px solid var(--color-primary)`).
  - Semantic landmarks (`<header>`, `<aside>`, `<main>`, `<nav aria-label="...">`), `role="dialog"` + `aria-modal="true"` + `Escape` close on modals, `aria-expanded` / `aria-haspopup="menu"` on dropdowns, and `role="status"` on `LoadingSpinner`.
