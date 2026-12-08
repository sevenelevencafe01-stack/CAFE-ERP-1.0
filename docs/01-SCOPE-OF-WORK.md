# 01 — Detailed Scope of Work

## 1. Executive Vision
**7/11 Café Digital ERP 1.0** is a scalable, multi-branch, franchise-ready restaurant commerce and enterprise operations platform built specifically for **Seven Eleven Café & Chinese** (flagship branch: Baner, Pune – 411045). Inspired functionally by enterprise QSR ecosystems (rapid digital ordering, table QR ordering, self-ordering kiosks, synchronized POS/KDS workflows, centralized menu governance, loyalty, and franchise controls), the platform retains an **original 7/11 Café brand identity** (approved Maroon `#650D10`, Deep Maroon `#350709`, Metallic Gold `#D4AF37`, Warm Cream `#FFF8ED`, and Coffee Brown `#321B16` palette plus original brand logo).

## 2. Source-of-Truth Menu & Data Baseline
- **Never invent menu items, prices, recipes, customer reviews, or unverified outlet metadata.**
- The approved baseline catalog already audited in this workspace (`/site/assets/data/menu.json` and `/site/assets/documents/cafe-menu.pdf`) comprises **22 categories**, **154 unique products**, **82 dual/variant price options**, and **18 combos** in **INR (`Asia/Kolkata`)**.
- All monetary figures are stored as integer **paise (`BIGINT`)** (`1 INR = 100 paise`) to prevent floating-point rounding drift.

## 3. Detailed Scope Across All 18 Core Modules

### Module 1: Customer Website & Digital Menu (Next.js + TypeScript)
- SSR/ISR brand storefront preserving approved Maroon & Gold aesthetics, original logo, hero media, category pages (`/menu/`, `/menu/cafe/`, `/menu/breakfast/`, `/menu/chinese/`, `/menu/biryani/`, `/menu/combos/`), Gallery, About, Contact, and official PDF menu access.
- Live branch-aware menu hydration: real-time availability, branch price overrides, dietary markers, variants, add-on groups, combos, and promotional offers.
- Full Dine-In, Takeaway, and Delivery ordering flows with server-verified cart quotes, service channel ON/OFF enforcement, delivery zone/PIN validation, and live order tracking via scoped tokens.

### Module 2: Permanent Dynamic QR Management
- Generates **permanent, immutable QR codes** (`/q/<permanent_slug>`) per branch, dining table, counter pickup stand, and promotional campaign.
- Re-targetable destination rules in Admin (e.g., switch a table QR between Digital Menu Only, Table Ordering, or Seasonal Offer Landing) without reprinting physical acrylic stands.
- Scan telemetry (branch, table, timestamp, conversion to order) stored in PostgreSQL.

### Module 3: QR Table Ordering
- Guest scans a table's permanent QR code to open a branch- and table-bound ordering session.
- Supports multi-round ordering per dining session (additional rounds link to the same active table bill via consolidated billing references).
- Supports "Call Waiter" / "Request Bill" table signals routed in real time to POS/Floor view via Django Channels.

### Module 4: Central Super Admin (React + TypeScript)
- Organization-wide governance across all company-owned and franchised branches.
- Master Catalog & Master Price Books, Franchise & Branch provisioning, Tax/GST templates, Global Offers, Role & Permission administration, Consolidated MIS dashboards, and Centralized Immutable Audit Logs.

### Module 5: Branch Admin (React + TypeScript)
- Strictly branch-isolated operational console for a single outlet (`branch_id` enforced on every query and mutation).
- Local staff roster, dining table & floor layout, local service channel ON/OFF & pause controls, local delivery zone rules, local stock-outs (86'ing items), branch price overrides (only when permitted by Central policy), and branch daily closing.

### Module 6: POS & Billing (React + TypeScript)
- Keyboard- and touch-optimized counter POS for walk-in Dine-In, Takeaway, Phone, and Delivery orders.
- Split bills, merged table bills, manual discount authorization (with reason + manager PIN/audit log), Cash + Counter UPI + future payment-gateway settlement, partial payments, manual refunds, shift open/close cash drawer reconciliation, and thermal 80mm/58mm receipt printing.

### Module 7: Kitchen Display System — KDS (React + TypeScript)
- Real-time WebSocket KOT board grouped by station (Café Bar, Wok/Chinese, Tandoor/Biryani, Bakery/Snacks) or unified kitchen queue.
- Elapsed-time color thresholds, add-on and allergy/note highlighting, one-tap `Accept → Preparing → Ready` transitions, bump/recall ticket support, KOT thermal print fallback, and strict omission of customer billing/phone PII.

### Module 8: Product & Combo Management
- Centralized Product Master with up to 3 media assets per product, SKU/barcode, dietary classification, channel availability (`dine_in`, `takeaway`, `delivery`, `kiosk`), variants, reusable add-on groups, scheduled price changes with immutable price history, and Combo Master linking exact component products for BOM explosion and offer valuation.

### Module 9: Recipe & BOM (Bill of Materials)
- Versioned recipes per product/variant linking raw materials, yield quantities, wastage factors, and automatic weighted-average food costing.
- Draft → Owner/Chef Approval workflow: only **approved** recipe versions trigger automatic stock reservation on order acceptance and stock consumption on kitchen completion.
- Combo BOM resolution automatically explodes included components into underlying approved recipes.

### Module 10: Inventory & Procurement
- Multi-location per-branch stock management (`Main Store`, `Kitchen Line`, `Cold Storage`).
- Supplier Master, Purchase Requisitions, Purchase Orders (PO), Goods Receipt Notes (GRN) with single-post transactional ledger locking (preventing double-posting), Supplier Invoices & Payables, Opening Stock, Batch/Expiry tracking, Stock Transfers between locations/branches, Physical Stock Audits, Adjustments, and Kitchen Wastage logs.

### Module 11: Accounting & Finance
- Automated double-entry operational sub-ledgers synced from POS sales, manual/gateway collections, refunds, GRN supplier payables, supplier payouts, and branch operating expenses.
- Daily Cashier Shift Closings, Bank/Cash deposit reconciliation, GST/Tax liability registers (CGST/SGST/IGST), Franchise Royalty calculation ledger, and Profit & Loss / Estimated Gross Profit reporting (clearly separating management COGS estimates from statutory filings).

### Module 12: Customer CRM
- Unified customer profile across Web, QR Table, POS, Kiosk, and Flutter Mobile App keyed by verified mobile number/account ID.
- Order history, favorite items, saved delivery addresses, lifetime spend, visit frequency, dietary preferences, support notes, and opt-in marketing consent flags (DPDP/privacy compliant).

### Module 13: Loyalty & Rewards
- Configurable points-earning rules (points per INR spent, channel multipliers, tier thresholds: Bronze / Silver / Gold).
- Immutable `loyalty_ledger` tracking earn, redeem, expiry, and manual manager adjustments.
- Wallet/points redemption validated server-side during cart quote & POS checkout with expiry reminders.

### Module 14: Marketing & Notifications
- Coupon & Promo Engine (flat, percentage, BOGO, category/product/combo scoped, branch-scoped, min-cart, per-user usage limits, scheduled windows).
- Multi-channel notification dispatcher via Celery (WhatsApp Business API, SMS, Email, Flutter Push/FCM) for order status alerts, loyalty milestones, and consented promotional campaigns with delivery logs.

### Module 15: Flutter Customer Application (iOS & Android)
- Native-performance Flutter app consuming the same `/api/v1/` REST API and Django Channels WebSockets.
- Branch locator, live menu, one-tap reorder, QR scanner for in-café table ordering, loyalty points & digital membership card, real-time order tracking, and push notifications.

### Module 16: Franchise Management
- Franchisee legal entities, franchise agreements, royalty % / fixed fee schedules, brand compliance checklists, menu/pricing lock levels (Locked / Bounded Range / Flexible), central commissary supply ordering, and franchisee-scoped multi-branch dashboards.

### Module 17: Self-Ordering Kiosk (React + TypeScript)
- Full-screen kiosk mode optimized for vertical 24"–32" portrait touchscreens in high-footfall outlets.
- Visual category cards, guided combo upsells ("Make it a Combo"), clear customization steps, idle-timeout session reset, token number printing, and Pay-at-Counter or integrated QR/terminal payment flow.

### Module 18: Reports & MIS
- Real-time branch and consolidated multi-branch reporting across Sales, Product/Category Mix, Channel Performance, Cashier Shift Closing, Tax/GST Register, Discounts & Voids, Food Cost & Recipe Variance, Inventory Valuation, Low Stock & Expiry, Wastage, Purchase/Supplier Aging, Expenses, Loyalty Liability, Franchise Royalties, and KDS Prep SLA — all supporting filtered CSV/Excel/PDF exports.

## 4. Explicit Out-of-Scope & Non-Negotiable Constraints
1. **No Unnecessary Microservices:** All 18 modules run inside a single well-bounded **Django Modular Monolith** backed by PostgreSQL.
2. **PostgreSQL Only as Primary Database:** Firebase must never be used as the primary operational database.
3. **No Real Customer PII or Production Payment Credentials in Dev:** Use synthetic fixtures and sandbox/test keys only; never commit secrets.
4. **No Fabricated Menu Data:** Seed exclusively from the approved 7/11 Café menu dataset.
