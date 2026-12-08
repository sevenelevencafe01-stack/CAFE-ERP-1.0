# 09 — Phase-Wise Development Roadmap

The 18 Core Modules are delivered across **9 structured phases (Phase 0 through Phase 8)** so every phase produces a tested, deployable, production-grade milestone without breaking earlier modules.

| Phase | Name | Modules Covered | Key Deliverables |
| --- | --- | --- | --- |
| **Phase 0** *(Current)* | Architecture, Specs & Governance | All 18 (Blueprint) | Complete `/docs/*` specification suite, ER diagram, RBAC matrix, API contract, roadmap, security policy, and `/AGENTS.md`. **Requires Owner Sign-Off before Phase 1.** |
| **Phase 1** | Core Platform, Multi-Branch Foundation & Menu Migration | #4 (Core), #5 (Core), #8 (Catalog) | Django Modular Monolith scaffold, PostgreSQL schema for Org/Branch/RBAC/Audit/Catalog, JWT Auth, `drf-spectacular` OpenAPI, Docker Compose + Nginx, and idempotent migration of the verified 22-category / 154-product / 18-combo 7/11 Café menu. |
| **Phase 2** | Customer Storefront, Digital Menu & Permanent Dynamic QR | #1, #2, #3 | Next.js + TS Maroon & Gold Customer Website, Permanent Dynamic QR engine (`/q/<slug>`) with scan analytics, QR Table Ordering with multi-round table bills, Server Cart Quote Engine, Dine-In/Takeaway/Delivery Checkout, Live Order Tracking, and Django Channels WebSockets. |
| **Phase 3** | Live Operations: POS, Billing & Kitchen Display System | #5, #6, #7 | React Ops Console (Branch Admin + Touch/Keyboard POS + Shift Open/Close + Split/Merge Billing + Manual Cash/UPI & Audited Refunds + 80mm Receipt Print + Sanitized Station-Based KDS with real-time WebSocket bump/recall). |
| **Phase 4** | Recipes, BOM, Inventory & Procurement | #9, #10 | Suppliers, Units/Conversions, Raw Materials, Purchase Requisitions & POs, Single-Post Transactional GRNs, Supplier Payables, Batch/Expiry Stock Ledger, Transfers, Wastage, Versioned Recipes with Owner Approval, and automatic order-driven BOM reservation/consumption. |
| **Phase 5** | Accounting, Finance & Enterprise MIS Reports | #11, #18 | Operational sub-ledgers, Expenses, GST/Tax Registers, Daily Cashier Reconciliation, Estimated Gross Profit & Operating P&L, and all 18+ Branch & Consolidated MIS Reports with async Celery CSV/Excel/PDF exports. |
| **Phase 6** | Customer CRM, Loyalty & Marketing Automation | #12, #13, #14 | Unified Customer CRM profiles & consents, Loyalty Tiers & Immutable Points Ledger (earn/redeem/expiry), Coupon & Promo Engine, and Celery Notification Dispatcher (WhatsApp, SMS, Email, Push). |
| **Phase 7** | Franchise Management & Self-Ordering Kiosk | #4 (Full), #16, #17 | Franchise Entities, Royalty Agreements & Automated Royalty Invoicing, Menu/Price Governance Bounds, Commissary Supply Orders, and Portrait Touchscreen Self-Ordering Kiosk mode with device pairing tokens & idle reset. |
| **Phase 8** | Flutter Customer Mobile App & Production Launch Hardening | #15 + Go-Live | Flutter iOS & Android App (Menu, QR Scanner, Cart, Tracking, Loyalty Card, FCM Push), full load/penetration testing, automated PostgreSQL backups/restore drills, and staged production rollout. |

## Dependency Sequencing Rationale
1. **Catalog & Multi-Branch Isolation first (Phase 1):** Retrofitting `branch_id` isolation later causes massive rework; locking tenant scoping in Phase 1 protects all 17 subsequent modules.
2. **Ordering + POS + KDS before Inventory (Phases 2–3 → 4):** Establishes real order state transitions (`placed → accepted → preparing → ready → completed/cancelled`) so Phase 4 Recipe/BOM stock reservation and deduction hook cleanly into proven lifecycle events.
3. **Accounting & MIS after Inventory (Phase 5):** Ensures COGS, GRN payables, POS collections, and wastage figures are backed by real transactional ledgers rather than mock estimates.
4. **Flutter App & Kiosk after API Stabilization (Phases 7–8):** Mobile and kiosk clients consume a frozen, battle-tested `/api/v1/` contract with minimal breaking churn.
