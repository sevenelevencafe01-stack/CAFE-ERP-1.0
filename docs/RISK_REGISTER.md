# Risk Register & Technical Debt Ledger — 7/11 Café Digital ERP 1.0

> Maintained by **Master Monitoring Controller (`A03`)**, **Architecture Compliance Controller (`A02`)**, **Independent Audit Controller (`A35`)**, and **Cybersecurity Architect (`A33`)**.

## 1. Active Project Risks

| Risk ID | Category | Severity | Description | Owner | Mitigation / Current Control | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `RISK-01` | Architecture / Migration | **High** | Current AI Studio runtime runs Node.js/Express + Vite SPA + Drizzle ORM, whereas target commercial architecture is Next.js + Django REST + Channels + Redis/Celery + Flutter. | `A02` | Maintain strict API-first `/api/v1/*` parity and execute staged migration only when approved (`docs/MIGRATION_PLAN.md`). Zero silent stack changes. | OPEN (Managed) |
| `RISK-02` | Multi-Branch Readiness | **High** | Current `76` PostgreSQL tables operate for single flagship outlet (Baner); Phase 004 added `branch_prices` and `branch_product_availability` (`store_id`), while full `branch_id` isolation across orders/inventory/finance remains Phase 006. | `A17` / `A32` | Tracked as Phase 006 prerequisite before onboarding branch #2 or franchises. Never claim multi-branch live today. | OPEN (Partial Foundation) |
| `RISK-03` | Testing Coverage | **Medium** | No Vitest/Jest coverage runner, `package-lock.json` (`npm audit` returns `ENOLOCK`), or headless Chromium/Playwright browser is installed in the Linux preview container. | `A34` | Compensated in Phase 004 via `tsc --noEmit`, `vite build`, and a 14-point `npx tsx` automated service + live HTTP assertion suite; code coverage %, `npm audit`, and browser screenshots reported honestly as `NOT MEASURED`. | OPEN (Partially Mitigated) |
| `RISK-04` | Business Configuration | **Medium** | Tax is `0%`, Delivery is `OFF` (`DEF-001` fixed), café GPS coordinates are unset, and Raw Materials/Recipes/SOPs are unpopulated awaiting owner/chef entry. | `A04` / `A25` / `A27` | Safe-by-default policy prevents incorrect GST billing, unserviceable delivery promises, or fabricated food costs (`COST_INCOMPLETE` guard active). | OPEN (Awaiting Owner) |
| `RISK-05` | Design Token Alignment | **Low** | Legacy pre-Phase-003 hex variance across `src/`. | `A07` | Resolved in Phase 003 (`0` legacy hex codes remaining; centralized `design-tokens/tokens.json` & `src/components/ui/*` enforced across Phase 004 modules). | **CLOSED (Phase 003)** |
| `RISK-06` | Version Control Persistence | **Low** | Workspace has no external GitHub remote configured for push. | `A37` | Local Git checkpoints maintained cleanly (`711-cafe-erp-phase-02-foundation`, `711-cafe-erp-phase-03-uiux`, `711-cafe-erp-phase-04-catalog-bom`); external push awaits owner authorization. | MITIGATED LOCALLY |
| `RISK-07` | Runtime Agent Concurrency | **Low** | Google AI Studio Build does not natively execute 40 parallel independent agents. | `A01` / `A03` | All 40 specialist profiles stored in portable Antigravity-compatible format (`/agents/`) and executed sequentially (`sequential_instruction_driven`) with strict controller gates. | ACCEPTED / DOCUMENTED |
| `RISK-08` | Frontend Bundle Size | **Low** | Combined Customer + Kiosk + Admin ERP SPA JS bundle grew to `1.7 MB` uncompressed (`index-NxLm10FI.js`) after adding Phase 004 Menu ERP and Recipe/Costing/SOP workspaces. | `A14` / `A15` | Implement Vite `React.lazy()` route-level code splitting for `/admin/*` and `/kiosk/*` in Phase 005. | OPEN (Scheduled Ph 005) |

## 2. Outstanding Technical Debt Backlog
1. **TD-01 (`src/components/ui/` extraction):** **CLOSED (Phase 003)** — shared primitives live and reused across Phase 004 `MenuManagementModule.tsx` and `RecipeCostingSopModule.tsx`.
2. **TD-02 (Automated test runner & lockfile audit):** Add `"test"` script with Vitest + Supertest integration tests and CI dependency audit (Scheduled: Phase 005).
3. **TD-03 (POS Hold/Recall & Split Bill):** Current `PosBillingModule.tsx` supports immediate Cash/UPI settlement plus client-session Hold/Recall; server-persisted Hold/Recall, Split Bill, and ESC/POS thermal printing remain backlog items (Scheduled: Phase 005).
4. **TD-04 (Kitchen Station Filtering):** `kitchen_station` column added to categories & products in Phase 004; KDS multi-station filtering & SLA escalation scheduled for Phase 005 after owner confirms station mapping.
5. **TD-05 (Accounting & Loyalty Ledgers):** Double-entry accounting (`journal_entries`, Trial Balance, P&L, Balance Sheet) and `loyalty_ledger` remain unbuilt (Scheduled: Phase 005/006).
6. **TD-06 (Route-Level Code Splitting):** Lazy-load Admin ERP modules (`MenuManagementModule`, `RecipeCostingSopModule`, `PosBillingModule`, `OrdersAndKdsModules`) to reduce initial public storefront bundle size (Scheduled: Phase 005).


---

## Phase 005 Risks & Operational Prerequisites (2026-12-08)

| Risk ID | Category | Severity | Status | Description & Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| R-501 | Commerce / Delivery | Medium | Open (Config) | Delivery channel remains OFF with 0 delivery zones until Baner coordinates and service polygons/PINs are approved by owner. |
| R-502 | Payments | Medium | Open (Config) | Online UPI/Card gateways are `INTERFACE_ONLY` pending merchant onboarding (Razorpay/Stripe/Cashfree credentials & webhook secret). |
| R-503 | Legal Compliance | Medium | Open (Review) | CMS legal policies (`terms`, `refund-policy`, `delivery-policy`) are explicitly marked `DRAFT POLICY` pending legal & owner approval. |
| R-504 | Dependencies | Medium | Monitored | `bun audit` flagged 9 transitive advisories (2 high in `@grpc/grpc-js` / `unzipper`, 6 moderate, 1 low). Plan coordinated upgrade of `firebase`, `firebase-admin`, and `exceljs` in maintenance window. |
| R-505 | QA Coverage | Low | Noted | Headless browser Lighthouse/CWV and visual screenshot regression were `NOT MEASURED` in this runtime environment; recommended in CI/staging. |
