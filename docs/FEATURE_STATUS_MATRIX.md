# Feature Status Matrix — 7/11 Café Digital ERP 1.0

> Honest, evidence-backed status across all **24 monitored ERP modules** as of **Phase 004** (`711-cafe-erp-phase-04-catalog-bom`).
> Strictly separates `VERIFIED COMPLETE`, `IMPLEMENTED`, `PARTIAL`, `UI ONLY`, `NOT STARTED`, and `BLOCKED`.
> No UI-only screen or unverified route is marked complete.

| # | Module | Owner | Status Classification | Verified Criteria | Real Implemented Capabilities | Known Gaps / Pending Commercial Capabilities |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Public Website | `A08` | `IMPLEMENTED` (Transitional SPA) | `3 / 4` (`75.0%`) | Multi-route SPA (`/`, `/about/`, `/gallery/`, `/contact/`, `/menu/`, `/privacy-policy/`), Phase 003 design tokens & `src/components/ui/*`, brand assets, verified `17`-page PDF (`11.5 MB`), CMS settings hydration | Target Next.js SSR + PWA offline support (Phase 007) |
| 2 | Digital Menu | `A08` | `IMPLEMENTED` | `3 / 4` (`75.0%`) | `5` sections, `22` categories, `154` products, `82` variants, `18` combos in INR; `0` public cost leaks; `SearchField`, `FilterPanel`, Veg/Non-Veg `DietaryIndicator`, sticky mobile rail, mobile QR banner | Multi-branch customer storefront switcher (Phase 006) |
| 3 | Product Master | `A12` | **`VERIFIED COMPLETE`** | `4 / 4` (`100.0%`) | 7-Tab Menu ERP (`MenuManagementModule.tsx`), 10-Tab Product Modal (with unsaved-change guard), 16-Sheet XLSX / 16-Col CSV Bulk Import & Export, OWASP formula defense, 5-Class Duplicate Engine, 6-Tier Branch Pricing & Availability, Safe Archive Guard, WS `catalog:updated` sync | Maintain via regression suite |
| 4 | Customer Ordering | `A23` | `IMPLEMENTED` (Delivery/Gateway Gated) | `3 / 4` (`75.0%`) | Integer paise server quote, `0%` tax default, WCAG-labeled Cart/Checkout with live WS `catalog:updated` auto-requote & amber price-change banner, Kiosk portion picker + PII reset, `/track-order/` timeline, `DEF-001` fixed (`delivery.isEnabled: false` until zones exist) | Online payment gateway & Delivery zones awaiting owner signoff (`BLOCKED`) |
| 5 | QR Management | `A22` | `PARTIAL` | `2 / 4` (`50.0%`) | `/api/v1/public/tables/verify` endpoint, static menu QR PNG asset | Permanent dynamic short-link router, scan analytics, printable tent cards (Phase 005) |
| 6 | Table Management | `A22` | `PARTIAL` | `2 / 4` (`50.0%`) | `8` Baner tables seeded, Admin CRUD for tables & capacity | Live floor plan, occupancy timers, table merge/transfer/split (Phase 005) |
| 7 | Central Admin | `A09` | `IMPLEMENTED` (Single-Branch) | `3 / 4` (`75.0%`) | Grouped RBAC sidebar (`Menu & Catalog ERP`, `Recipes, Costing & SOPs`, POS, KDS, Supply, Finance, Settings), `<Breadcrumb>`, `<MobileBottomNav>`, accessible `<ConfirmationDialog>`, Firebase Auth + 8-role RBAC, HTTP `401` enforcement, audit logs | Multi-branch HQ switcher & franchise governance (Phase 006) |
| 8 | Branch Admin | `A32` | `NOT STARTED` | `0 / 4` (`0.0%`) | Backend `branch_prices` & `branch_product_availability` schema + 6-tier precedence engine ready | Full `branch_id` isolation, branch manager console, shift reconciliation (Phase 006) |
| 9 | POS Billing | `A21` | `PARTIAL` | `2 / 4` (`50.0%`) | Counter POS catalog, multi-variant portion picker `<ModalDialog>`, cart, client-session Hold/Recall bar, `>=44px` touch buttons, `F2`/`F4`/`F6` shortcuts, Cash/UPI settlement in DB | Server-persisted Hold/Recall, Split Bill backend, ESC/POS thermal printing, shift X/Z close (Phase 005) |
| 10 | Kitchen Display (KDS) | `A24` | `IMPLEMENTED` (Single-Station) | `3 / 4` (`75.0%`) | 4-column semantic board, `#B91C1C` urgent >10m indicator, `>=42px` buttons, zero customer PII, WebSocket real-time sync, DB-persisted bumps, **Read-Only Approved SOP Viewer (`GET /api/v1/admin/kds/sops`, zero pricing/cost exposure)** | Multi-station kitchen routing (Bar/Wok/Biryani) + SLA escalation (Phase 005) |
| 11 | Token Display | `A24` | `NOT STARTED` | `0 / 4` (`0.0%`) | Pickup tokens generated on orders in DB; 1920×1080/4K TV display spec documented | Dedicated `/token-display/` counter TV screen + live WS broadcast + audio callout (Phase 005) |
| 12 | Inventory | `A25` | `PARTIAL` | `2 / 4` (`50.0%`) | Raw material master CRUD + CSV export, `8` Units + live BFS Unit Conversion Tester, append-only stock ledger, low-stock flags, wastage logs | Automated BOM consumption (`BLOCKED` on chef-approved recipes), batch/expiry, transfers (Phase 005/006) |
| 13 | Recipe and BOM | `A25` | **`IMPLEMENTED`** (Engine & UI Complete; Data Pending Chef Entry) | `3 / 4` (`75.0%`) | 6-Tab `RecipeCostingSopModule.tsx`, Customer Ingredients vs Confidential Raw Materials, Sub-recipes with DFS cycle guard, BigInt micro-paise Food & Combo Costing (`COST_INCOMPLETE` guard, zero-price safety, low-margin alerts), Versioned SOPs w/ AI-draft banner & printable sheets, Approval Queue | Populate & approve real recipes/costs for 154 dishes (`BLOCKED` on chef/owner input; zero fabricated data) |
| 14 | Procurement | `A26` | `PARTIAL` | `2 / 4` (`50.0%`) | Supplier CRUD, Purchase Orders, transactional single-post GRN to stock ledger | 3-way invoice match, AP ledger link, automated low-stock PO drafts (Phase 005) |
| 15 | Finance and Accounting | `A27` | `PARTIAL` | `1 / 4` (`25.0%`) | Collections summary, expense CRUD, configurable tax (`0%` default) | Double-entry CoA, journals, P&L, GSTR-1/3B (`BLOCKED` on accountant GST setup) (Phase 005) |
| 16 | CRM | `A29` | `PARTIAL` | `1 / 4` (`25.0%`) | Customer snapshots persisted in `customers` table and linked to orders | Dedicated CRM directory, LTV/frequency analytics, feedback/complaints, segments (Phase 005) |
| 17 | Loyalty | `A29` | `NOT STARTED` | `0 / 4` (`0.0%`) | None | Append-only points ledger, tiers, omnichannel redemption, liability accounting (Phase 006) |
| 18 | Marketing | `A30` | `PARTIAL` | `2 / 4` (`50.0%`) | Hero CMS, Coupons/Offers CRUD, server-side promo discount calculation | Scheduled campaigns, opt-in WhatsApp/SMS triggers, SEO JSON-LD & attribution (Phase 006) |
| 19 | Mobile Applications | `A19` | `PARTIAL` (API Foundation Only) | `1 / 4` (`25.0%`) | Shared `/api/v1/*` JSON REST API contract live; Flutter design system spec documented | Native Flutter Customer & Staff apps + FCM/APNs push pipeline (Phase 007) |
| 20 | HRMS | `A31` | `PARTIAL` | `1 / 4` (`25.0%`) | 8-role staff directory & access control in Admin Settings | Shift scheduling, attendance, leave management, monthly payroll (Phase 006) |
| 21 | Franchise | `A32` | `NOT STARTED` | `0 / 4` (`0.0%`) | None | Onboarding, territory mapping, automated royalty billing, franchisee MIS (Phase 006) |
| 22 | Reports | `A27` | `PARTIAL` | `2 / 4` (`50.0%`) | Live Dashboard KPIs, Food Cost & Margin Dashboard, 16-Sheet XLSX & CSV exports | Food-cost variance, cashier X/Z shift close, GST & multi-branch MIS (Phase 005/006) |
| 23 | Security | `A33` | **`IMPLEMENTED`** | `3 / 4` (`75.0%`) | Firebase server verification, 8-role granular RBAC, `10/10` new Admin API HTTP `401` enforcement, `0` cost leaks across `154` public products, OWASP Excel formula-injection defense, KDS zero-PII & zero-cost SOP endpoint, audit logs | Rate limiting, strict CSP, OWASP ASVS pentest & key rotation (Phase 007/008) |
| 24 | Deployment | `A37` | `PARTIAL` | `2 / 4` (`50.0%`) | Clean `vite build` & `tsc`, AI Studio runtime live, Docker/Nginx templates & backup scripts drafted | Automated CI/CD, independent VPS deployment, Redis/Celery/S3, verified restore drill (Phase 008) |

---

## Summary Breakdown by Status Classification
- `VERIFIED COMPLETE` (100% of commercial criteria): **1 / 24** (`Product Master`)
- `IMPLEMENTED` (`3/4` = 75% — transitional/single-branch core live): **7 / 24** (`Public Website`, `Digital Menu`, `Customer Ordering`, `Central Admin`, `Kitchen Display (KDS)`, `Recipe and BOM`, `Security`)
- `PARTIAL` (`1/4` to `2/4` = 25%–50%): **12 / 24** (`QR Management`, `Table Management`, `POS Billing`, `Inventory`, `Procurement`, `Finance and Accounting`, `CRM`, `Marketing`, `Mobile Applications`, `HRMS`, `Reports`, `Deployment`)
- `NOT STARTED` (`0/4` = 0%): **4 / 24** (`Branch Admin`, `Token Display`, `Loyalty`, `Franchise`)
- Total: `1 + 7 + 12 + 4 = 24 modules`.


---

## Phase 005 Feature Status Matrix Update (2026-12-08)

| Capability | Status | Truthful Notes |
| :--- | :--- | :--- |
| Public Storefront + Dedicated PDP (`/product/:slug`) | **LIVE** | All 154 products & 22 categories served from Cloud SQL |
| Original 17-Page Menu Card Poster Viewer | **LIVE** | Modal viewer on `/menu/` using `/assets/images/posters/*.webp` |
| Dine-In QR Table & Takeaway Online Ordering | **LIVE** | Server-authoritative INR pricing, `Idempotency-Key` dedup, KDS/POS broadcast |
| Local Delivery Ordering & COD | **BLOCKED (Config)** | Delivery channel OFF & 0 delivery zones until owner verifies Baner coordinates/zones |
| Offline Settlement (Pay at Billing / Pickup Counter) | **LIVE** | Recorded in `payment_attempts` & POS payment ledger |
| Online UPI / Card Payment Gateway | **INTERFACE_ONLY** | Provider-independent adapter & HMAC webhook route implemented; no gateway credentials |
| Optional Customer Accounts (`/account/`) | **LIVE** | Email/Password (`scrypt`) + Google Sign-In; in-memory Bearer token; addresses, favorites, reorder |
| Customer Loyalty Points / Wallet | **PLACEHOLDER** | Honest "Planned for Upcoming Phase" UI slot; zero fake balances |
| Permanent Dynamic QR Redirects (`/qr/:code`) | **LIVE** | Strict URL allow-list prevents open redirects/XSS/SSRF |
| Admin Website CMS (Hero, Sections, QRs, Pages, Store Links) | **LIVE** | RBAC (`cms:manage`) + immutable `audit_logs` |
| Legal Policies (`/terms/`, `/refund-policy/`, `/delivery-policy/`) | **DRAFT** | Clearly marked pending owner & legal review |
| PWA Installability & Offline Menu Shell | **LIVE** | `vite-plugin-pwa`, 4 PNG icons, `NetworkOnly` `/api/` |
| Technical SEO (`/robots.txt`, `/sitemap.xml`, JSON-LD) | **LIVE** | 154 product URLs indexed; private routes disallowed/`noindex` |
| Lighthouse / Headless Visual Audit | **NOT MEASURED** | No headless browser available in sandbox; HTTP/API/build/lint verified |
