# Central Development Status Monitor — 7/11 Café Digital ERP 1.0

> Maintained by **A03 (Master Development Monitor & Quality Controller)**.
> **Reporting Date**: `2026-12-08` (**Phase 004 — Central Menu Master, Product Management, Excel Import, Recipe BOM, Food Costing & SOP System**)
> **Strict Honesty Rule**: Every percentage below is computed strictly via `(Verified applicable criteria / Total applicable criteria) × 100` sourced from `docs/ACCEPTANCE_CRITERIA.md` and `docs/MENU_DATA_AUDIT.md`, backed by real executed evidence in `docs/TEST_RESULTS.md`. Any unmeasured metric is explicitly marked **`NOT MEASURED`**.

---

## 1. The 11 Independent Development Indicators

| # | Indicator | Previous (Phase 003) | Current (Phase 004) | Basis / Evidence |
| --- | --- | --- | --- | --- |
| 1 | **Overall Functional Completion** | `43.75%` (`42 / 96`) | **`46.88%`** (`45 / 96` verified criteria) | Advanced Product Master (`4/4`), Recipe/BOM/Costing/SOP (`3/4`), Security (`3/4`), and closed `DEF-001` with zero regressions |
| 2 | **UI/UX Completion** | `83.3%` (`10 / 12`) | **`83.3%`** (`10 / 12` UI/UX design & platform criteria) | Upgraded Admin Menu ERP (7 sub-tabs + 10-tab Product Modal), Recipes/Costing/SOPs (6 sub-tabs), KDS Approved SOP Modal, and Cart/Checkout live price-change banner; `/token-display/` & Flutter remain future phases |
| 3 | **Backend Completion** | `55.0%` (`11 / 20`) | **`70.0%`** (`14 / 20` transitional Express route domains) | Added `costingEngine.ts`, `catalogSyncService.ts`, `excelMenuService.ts`, `adminMenuErpRoutes.ts`, 6-tier branch pricing in `orderEngine.ts`, and `DEF-001` fix in `publicRoutes.ts` |
| 4 | **Database Readiness** | `65.0%` (`66` tables) | **`75.0%`** (`76` PostgreSQL tables live & verified) | Added 10 non-destructive Phase 004 tables (`menu_sections`, `branch_prices`, `branch_product_availability`, `ingredients`, `product_ingredients`, `preparation_sops`, `sop_versions`, `sop_steps`, `import_batches`, `import_validation_errors`); zero data loss (`5` sections, `22` cats, `154` products, `82` variants, `18` combos, `8` units, `6` orders) |
| 5 | **API Integration** | `66.7%` | **`75.0%`** | All Central Menu Master, Excel Import/Export, Branch Pricing, Recipe BOM, Automated Food Costing, SOP, KDS SOP, and WebSocket `catalog:updated` flows wired end-to-end |
| 6 | **Test Execution Coverage** | `NOT MEASURED` | **`NOT MEASURED` (code coverage %); `14 / 14` Phase 004 automated tsx service & live HTTP checks `PASS`** | Executed 14-point automated assertion script via `npx tsx` covering costing, UOM, cycle detection, 5-class dedup, 16-sheet Excel, 6-tier pricing, formula safety, 18 routes, 10 admin 401s, 154 public cost-leak checks & `DEF-001`; Vitest/Playwright coverage binary still absent |
| 7 | **Security Verification** | `50.0%` (`2 / 4`) | **`75.0%`** (`3 / 4` verified) | `10/10` new Admin endpoints return HTTP `401` unauth; `154/154` public products verified `0` cost leaks; OWASP Excel formula-injection defense verified; KDS SOPs zero-cost/zero-PII; `npm audit` returned `ENOLOCK` (no `package-lock.json`; uses `bun.lock`) |
| 8 | **Commercial Readiness** | `37.5%` | **`45.8%`** (Single-outlet Baner Dine-In/Takeaway + Central Catalog/BOM/Costing/SOP ERP ready; accounting & multi-branch pending) | Still gated on owner/chef entry of real dish recipes & raw-material costs, accountant GST rules (`tax.rateBps = 0`), Baner delivery coordinates/zones, and VPS deployment |
| 9 | **Open Defects** | `1` open (`DEF-001`) + `1` follow-up (`DEF-002`) | **`0` Phase 004 regressions / `0` high-severity defects / `1` backend follow-up (`DEF-002`)** | Closed `DEF-001` (`GET /api/v1/public/service-channels` now returns `delivery.isEnabled: false` when 0 zones exist) |
| 10 | **Critical Blockers** | `4` external blockers | **`4` external business/approval blockers** | (1) Accountant GST rules (`tax.rateBps = 0`), (2) Owner online gateway & Baner delivery coordinates/zones, (3) Chef/owner BOM ingredient weights & purchase rates for 154 items, (4) Owner approval for future VPS/Django/Next.js migration |
| 11 | **Technical Debt** | `MODERATE` | **`MODERATE` (Catalog/Costing Debt Cleared; Bundle Split & Test Harness Remaining)** | Production JS bundle is `1.7 MB` uncompressed (`index-NxLm10FI.js`, includes Admin ERP modules); route-level Vite lazy splitting and Vitest runner recommended for Phase 005 |

---

## 2. All 24 Monitored ERP Modules — Exact Progress Table

| # | Module | Owner | Verified / Total Criteria | Completion (%) | Current State | Next Milestone |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Public Website | `A08` | `3 / 4` | **`75.0%`** | Implemented & Phase 003 UI/UX Upgraded | Phase 007 Next.js SSR + PWA |
| 2 | Digital Menu | `A08` | `3 / 4` | **`75.0%`** | Implemented (`5` sections, `22` cats, `154` items, `82` variants, `18` combos, zero cost leakage) | Phase 006 multi-branch UI switcher |
| 3 | Product Master | `A12` | `4 / 4` | **`100.0%`** | **`VERIFIED COMPLETE`** — 7-Tab Menu ERP, 10-Tab Product Modal, 16-Sheet Excel Import/Export, 5-Class Dedup, 6-Tier Branch Pricing, WS Sync | Protect via regression suite |
| 4 | Customer Ordering | `A23` | `3 / 4` | **`75.0%`** | Implemented (`DEF-001` Closed; WS `catalog:updated` live price-change banner in Cart/Checkout; Delivery safely `OFF`) | Delivery zones & Gateway signoff (Phase 005) |
| 5 | QR Management | `A22` | `2 / 4` | **`50.0%`** | Partial (Table verify, QR menu banner, static QR live) | Phase 005 dynamic `/qr/:code` router & analytics |
| 6 | Table Management | `A22` | `2 / 4` | **`50.0%`** | Partial (`8` Baner tables + CRUD live) | Phase 005 live floor plan & merge/transfer |
| 7 | Central Admin | `A09` | `3 / 4` | **`75.0%`** | Implemented (RBAC Shell + Menu ERP + Recipes/Costing/SOPs wired) | Phase 006 multi-branch HQ switcher |
| 8 | Branch Admin | `A32` | `0 / 4` | **`0.0%`** | Schema & 6-tier branch pricing/availability engine ready; Branch UI console pending | Phase 006 `branch_id` isolation & Branch Console |
| 9 | POS Billing | `A21` | `2 / 4` | **`50.0%`** | Partial (POS catalog, portion picker, session Hold/Recall, Cash/UPI live) | Phase 005 persistent Hold/Split backend & ESC/POS print |
| 10 | Kitchen Display (KDS) | `A24` | `3 / 4` | **`75.0%`** | Implemented (4-col semantic KDS + Phase 004 Read-Only Approved SOP Viewer) | Phase 005 multi-station routing & SLA alerts |
| 11 | Token Display | `A24` | `0 / 4` | **`0.0%`** | Not Started (TV Design Spec documented) | Phase 005 dedicated `/token-display/` screen |
| 12 | Inventory | `A25` | `2 / 4` | **`50.0%`** | Partial (Raw Materials, 8 Units + live Conversion Tester, append-only ledger) | Phase 005 auto BOM deduction (awaiting approved recipes) |
| 13 | Recipe and BOM | `A25` | `3 / 4` | **`75.0%`** | Implemented (Sub-recipes + cycle guard, BigInt micro-paise Costing Engine, `COST_INCOMPLETE`, Combo Costing, Versioned SOPs & Approval Queue) | Chef/owner entry of real dish recipes for 154 items |
| 14 | Procurement | `A26` | `2 / 4` | **`50.0%`** | Partial (Suppliers, POs, single-post GRN live) | Phase 005 3-way match & AP ledger link |
| 15 | Finance and Accounting | `A27` | `1 / 4` | **`25.0%`** | Partial (Collections, Expenses, `0%` tax default) | Phase 005 double-entry CoA & accountant GST rules |
| 16 | CRM | `A29` | `1 / 4` | **`25.0%`** | Partial (`customers` table order linkage only) | Phase 005 Admin CRM directory & LTV analytics |
| 17 | Loyalty | `A29` | `0 / 4` | **`0.0%`** | Not Started | Phase 006 append-only points ledger & tiers |
| 18 | Marketing | `A30` | `2 / 4` | **`50.0%`** | Partial (Hero CMS + Coupons/Offers engine) | Phase 006 campaigns & SEO structured data |
| 19 | Mobile Applications | `A19` | `1 / 4` | **`25.0%`** | Partial (`/api/v1/*` contract + Flutter Design Spec documented) | Phase 007 Flutter Customer & Staff apps |
| 20 | HRMS | `A31` | `1 / 4` | **`25.0%`** | Partial (8-role staff directory) | Phase 006 shifts, attendance, leave & payroll |
| 21 | Franchise | `A32` | `0 / 4` | **`0.0%`** | Not Started | Phase 006 onboarding, royalties & MIS |
| 22 | Reports | `A27` | `2 / 4` | **`50.0%`** | Partial (Dashboard KPIs, Costing/Margin Dashboard, CSV/XLSX exports) | Phase 005 food-cost variance & shift X/Z reports |
| 23 | Security | `A33` | `3 / 4` | **`75.0%`** | Implemented (Auth, RBAC, 10/10 new admin HTTP `401`, formula-injection defense, 0 public cost leaks, KDS zero-PII/cost) | Phase 007 rate limits, strict CSP & OWASP pentest |
| 24 | Deployment | `A37` | `2 / 4` | **`50.0%`** | Partial (Clean build/lint, Docker/Nginx drafts) | Phase 008 CI/CD, VPS live deployment & restore drill |
| **TOTAL** | **All 24 Modules** | `A03` | **`45 / 96`** | **`46.88%`** | **Phase 004 Central Menu Master, Excel Import, Recipe BOM, Costing & SOP Complete** | **Ready for PROMPT 005** |

---

## 3. Explicit Measurement Boundaries (`NOT MEASURED`)
- **Automated Unit / Integration Code Coverage (%)**: `NOT MEASURED` — no Vitest/Jest coverage binary is installed in the workspace (compensated in Phase 004 by a 14-point `npx tsx` assertion suite).
- **Automated Headless Browser Console Error Check & Rendered Screenshots**: `NOT MEASURED` — no Chromium/Playwright browser automation binary is installed in this Linux container runtime.
- **Dependency Vulnerability Count (`npm audit`)**: `NOT MEASURED` (`ENOLOCK`) — workspace uses `bun.lock` without a `package-lock.json` file.
- **Load / Stress Throughput (RPS)**: `NOT MEASURED` — deferred to staging environment benchmarking (`A36`, Phase 008).


---

## Phase 005 — Complete Customer Website, Digital Food Commerce, PWA & Online Ordering (2026-12-08)
- **Status**: `COMPLETED (Local Tag: 711-cafe-erp-phase-05-customer-commerce)`
- **Execution Mode**: `sequential_instruction_driven`
- **Database Integrity**: Non-destructive schema extension applied to Cloud SQL PostgreSQL (`customer_accounts`, `customer_sessions`, `customer_favorites`, `payment_attempts`, `qr_redirects`, `website_sections` + additive columns on `stores`, `customer_addresses`, `orders`). Preserved 154 active products, 22 active categories, 8 dining tables, and all existing orders.
- **Storefront & Commerce**: Dedicated `/product/:slug` PDP, `/offers/`, `/locate-us/`, `/branch/:slug`, `/faq/`, `/account/` optional portal (Email/Password + Google Sign-In, saved addresses, favorites, live-validated reorder), `/terms/`, `/refund-policy/`, `/delivery-policy/` (draft-marked), 404 page, `StorefrontErrorBoundary`, Original 17-Page Menu Card poster viewer, dynamic CMS section order/visibility, and Admin CMS 4-tab manager.
- **PWA & SEO**: `vite-plugin-pwa` manifest + Workbox service worker (`NetworkOnly` for `/api/`, `CacheFirst` for media), 4 generated PNG brand icons (`192`, `512`, `maskable-512`, `apple-touch-icon`), `PWAInstallButton` + `OfflineIndicator`, dynamic `/robots.txt`, `/sitemap.xml` (154 product URLs), and `Restaurant` / `Product` / `BreadcrumbList` JSON-LD.
- **Verification**: `30/30` live E2E + negative security checks PASSED; `compile_applet` & `lint_applet` verified; headless browser Lighthouse/visual screenshots `NOT MEASURED` in this runtime environment.
