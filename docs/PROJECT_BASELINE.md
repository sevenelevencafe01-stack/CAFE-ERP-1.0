# Project Baseline — 7/11 Café Digital ERP 1.0

- **Baseline Date:** 2026-12-08
- **Phase:** PROMPT 002 — Specialist Agent Configuration, Project Protection & Development Control
- **Brand:** `7/11 Café — Seven Eleven` (Seven Eleven Café & Chinese, Baner, Pune – 411045)
- **Verified Contact:** `+91 9322783432` | Instagram: `@sevenelevencafeandchinese`
- **Owner Account:** `navgenaiconsultancy@gmail.com`

## 1. Existing Verified Application Baseline

| Dimension | Verified Baseline State | Source / Location |
| --- | --- | --- |
| **Frontend Runtime** | React 19.0.1 + TypeScript 5/Vite 8.3 + Tailwind CSS v4.3 | `package.json`, `src/App.tsx`, `src/index.css` |
| **Backend Runtime** | Node.js + Express 4.21 + WebSockets (`ws`) via `tsx server.ts` on port `3000` | `server.ts`, `src/server/*` |
| **Database** | Google Cloud SQL PostgreSQL (`ai-studio-dd5a4755`, `asia-southeast1`), **66 normalized tables** via Drizzle ORM | `src/db/schema.ts`, `src/db/index.ts`, `DATABASE_SCHEMA.md` |
| **Authentication & RBAC** | Firebase Google Sign-In + server-side `firebase-admin` verification + 8-role PostgreSQL RBAC | `src/middleware/auth.ts`, `src/server/rbac.ts`, `src/context/AuthContext.tsx` |
| **Authoritative Menu Catalog** | **22 categories**, **154 products**, **82 variants**, **18 combos** imported idempotently in INR (`paise`) | `src/db/seed.ts`, `MENU_DATA_AUDIT.md`, `public/assets/documents/cafe-menu.pdf` |
| **Preserved Brand & Media** | Original logo (`/assets/images/brand/logo.webp`), 5 hero WebPs (`/assets/images/hero/hero-1..5.webp`), 13 food category WebPs (`/assets/images/food/*.webp`), menu QR (`/assets/qr/digital-menu-qr.png`), menu PDF | `public/assets/*`, `WEBSITE_AUDIT.md` |
| **Customer Routes** | `/`, `/menu/`, `/menu/cafe/`, `/menu/breakfast/`, `/menu/chinese/`, `/menu/biryani/`, `/menu/combos/`, `/cart/`, `/checkout/`, `/order-confirmation/`, `/track-order/`, `/about/`, `/gallery/`, `/contact/`, `/privacy-policy/`, `/kiosk/` | `src/App.tsx`, `src/customer/*` |
| **Admin ERP Modules** | `/admin-panel/` with Dashboard, POS Billing, Live Orders & Manual Payments, 4-Column KDS, Product Master (with 3-image Multer upload), Categories/Offers/Combos, Inventory/GRN/Recipes, Channels/Tables/Delivery Zones, Reports & Expenses, Website CMS & Hero, Users/Settings/Audit | `src/admin/*` |
| **Owner Policy Defaults** | Tax `0%` (`rateBps: 0`), Delivery `OFF`, Online Payment Gateway `OFF` (Cash & Counter UPI / COD only) | `src/server/routes/publicRoutes.ts`, `PROJECT_STATUS.md` |
| **Existing Architecture Docs** | `docs/01-SCOPE-OF-WORK.md` through `docs/12-ACCEPTANCE-CRITERIA.md`, `docs/README.md`, `PROJECT_STATUS.md`, `WEBSITE_AUDIT.md`, `MENU_DATA_AUDIT.md`, `QA_REPORT.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `DEPLOYMENT.md` | `/`, `/docs/` |

## 2. Pre-Phase 002 Repository & Git State
- Prior to Phase 002, `.git` was **not initialized** inside `/app/applet` (`git status` returned `not a git repository`).
- Git binary `2.34.1` is installed locally, and `.gitignore` already excludes `node_modules/`, `build/`, `dist/`, `coverage/`, `.DS_Store`, `*.log`, and `.env*` (preserving `.env.example`).
- Phase 002 initializes local Git tracking cleanly (no external push, no secret files tracked) and creates the safe local recovery checkpoint `711-cafe-erp-phase-02-foundation`.

## 3. Known Baseline Gaps (Tracked Transparently — Not Hidden)
1. **Tech Stack Delta:** Currently running on Node.js/Express + Vite React SPA + Drizzle ORM + Cloud SQL; long-term commercial target is Next.js + Django REST Framework + Channels + Redis/Celery + Flutter + Docker/Nginx on VPS (`docs/MIGRATION_PLAN.md`).
2. **Design Token Delta:** Current `/src/index.css` uses Roasted Espresso/Caramel tokens (`#2B1408`, `#6B2D0E`, `#9C5121`, `#FAF0E1`, `#FFFBF3`) applied from the 9 visual mockups; Phase 002 locks the canonical Phase 003 upgrade tokens (`#321508`, `#652900`, `#A65B26`, `#D99A58`, `#F5DCC0`, `#FFF5E9`, `#FFFFFF`) in `design-tokens/tokens.json` and `docs/DESIGN_SYSTEM.md` for controlled Phase 003 rollout.
3. **Modules Not Yet Built / Partial:** Dedicated Token Display board, full Double-Entry Accounting (Trial Balance/P&L/Balance Sheet), Customer Loyalty Points Ledger, Automated Marketing Campaigns, Native Flutter Mobile Apps, Full HRMS (Attendance/Payroll), Multi-Branch/Franchise `branch_id` isolation, and automated unit test runner (Vitest/Playwright) are explicitly tracked in `docs/FEATURE_STATUS_MATRIX.md` and `docs/DEVELOPMENT_STATUS.md`.
