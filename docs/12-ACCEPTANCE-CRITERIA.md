# 12 — Phase-Wise Acceptance Criteria

No phase may be marked complete or promoted to the next phase until **100% of its exit gates** pass automated CI checks and stakeholder review.

## Phase 0 — Architecture, Governance & Documentation *(Current Gate)*
- [ ] All 12 specification documents inside `/docs/` and `/AGENTS.md` are complete, internally consistent, and free of contradictions.
- [ ] Mandatory technology stack (Next.js, React, Tailwind, Flutter, Django REST Framework, PostgreSQL, Django Channels, Redis + Celery, Docker + Nginx, GitHub) is locked with zero unauthorized substitutions.
- [ ] All 18 Core Modules are mapped across the Scope of Work, Dependency Map, ER Diagram, API Architecture, RBAC Matrix, and Roadmap.
- [ ] Stakeholder reviews and explicitly approves Phase 0 (including the runtime alignment note in `02-SYSTEM-ARCHITECTURE.md`) before Phase 1 starts.

## Phase 1 — Core Platform, Multi-Branch Foundation & Menu Migration
- [ ] Docker Compose boots PostgreSQL 16, Redis 7, Django ASGI/DRF, Celery Worker, Celery Beat, and Nginx cleanly from a fresh checkout.
- [ ] Multi-branch RBAC isolation automated test suite passes (`0` cross-branch read/write leaks across 2+ test branches).
- [ ] `import_approved_menu` runs twice consecutively importing the exact verified 7/11 Café catalog (22 categories, 154 products, 82 variants, 18 combos) with `0` duplicates on Run 2 and exact INR paise fidelity.
- [ ] `/api/v1/schema/` and `/api/v1/docs/` generate cleanly with zero OpenAPI warnings; immutable audit logs record admin catalog mutations.

## Phase 2 — Customer Storefront, Digital Menu & Permanent Dynamic QR
- [ ] Next.js storefront faithfully renders the approved 7/11 Café Maroon & Gold design, original logo, hero media, all menu sections, and official PDF menu on desktop and mobile (`Lighthouse Performance >= 85`, `Accessibility >= 90`).
- [ ] Permanent Dynamic QR `/q/<slug>` resolves cleanly, logs scans, and allows Admin destination updates without changing the printed QR image.
- [ ] Guest can complete Dine-In (table QR), Takeaway, and Delivery (when enabled + serviceable zone) orders with server-verified quotes, idempotent submission, and live WebSocket order tracking.
- [ ] Disabled service channels return HTTP `400` on checkout attempt; Delivery defaults to `OFF` until branch coordinates & zones are configured.

## Phase 3 — Live Operations: POS, Billing & Kitchen Display System
- [ ] POS operator can create walk-in/table/takeaway orders, merge/split table bills, record manual Cash/Counter UPI payments, open/close cashier shifts with drawer reconciliation, and print 80mm bills.
- [ ] Refund/void actions fail for standard cashiers (`403`), succeed for authorized managers with mandatory reason, and write immutable audit logs.
- [ ] KDS receives new tickets over Django Channels in `< 500ms`, transitions `Accepted → Preparing → Ready` in real time, and exposes zero customer phone/email/billing fields.

## Phase 4 — Recipes, BOM, Inventory & Procurement
- [ ] Purchase workflow (Supplier → PO → GRN → `POST /post/`) increments stock balances and generates supplier payable invoices atomically; calling `post` twice fails safely (`409`) with zero double stock inflation.
- [ ] Draft recipes never deduct stock; only Owner-approved recipe versions reserve stock on order acceptance, consume on completion, and release on cancellation (including combo component explosion).
- [ ] Wastage, physical audit adjustments, inter-location transfers, and low-stock/expiry Celery alerts are verified end to end.

## Phase 5 — Accounting, Finance & Enterprise MIS Reports
- [ ] Double-entry operational sub-ledgers reconcile 100% (`0` paise drift) against POS collections, refunds, GRN payables, and expenses across a multi-day multi-branch dataset.
- [ ] GST register, Cashier Closing, Estimated Gross Profit (with management-estimate disclaimer), and all 18+ MIS reports render accurately per branch and consolidated organization-wide with working async CSV/Excel/PDF downloads.

## Phase 6 — Customer CRM, Loyalty & Marketing Automation
- [ ] Unified customer profile aggregates Web, QR, POS, Kiosk, and App orders cleanly without duplicate profiles per phone number.
- [ ] Loyalty points earn, redeem, and expiry run on an append-only ledger with concurrency protection preventing negative balances.
- [ ] Promo/coupon validation enforces min-cart, date windows, branch scope, and per-user limits; Celery dispatches order notifications with retry & delivery status logging.

## Phase 7 — Franchise Management & Self-Ordering Kiosk
- [ ] Franchise Owner role sees only their own franchised branches; price override bounds enforce franchise policy; automated monthly royalty invoices reconcile against branch net sales.
- [ ] Self-Ordering Kiosk runs full-screen on portrait touch viewports, completes guided upsell ordering, prints token numbers, authenticates via scoped device token, and automatically clears guest sessions after idle timeout.

## Phase 8 — Flutter Customer App & Production Launch Hardening
- [ ] Flutter iOS & Android builds pass `flutter analyze` and integration tests for browsing, QR table scanning, checkout, live WebSocket tracking, loyalty wallet, and push notifications.
- [ ] Load test sustains target peak concurrency across branches without DB deadlocks or KDS message drops.
- [ ] Full PostgreSQL backup + point-in-time restore drill succeeds cleanly on staging prior to production cutover.
