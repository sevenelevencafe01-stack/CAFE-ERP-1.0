# Module Dependency Control Matrix — 7/11 Café Digital ERP 1.0

> Maintained by **Architecture Compliance Controller (`A02`)** and **Integration Controller (`A18`)**. Preserves and expands `/docs/04-MODULE-DEPENDENCY-MAP.md`.

## 1. Six Core End-to-End Dependency Chains (Mandatory Continuity)

### Chain 1 — Customer Ordering
`Product Master` → `Menu` → `Cart` → `Checkout` → `Order` → `Payment` → `Kitchen` → `Fulfilment` → `Invoice` → `Loyalty`
- *Current verified link status:* `Product Master` → `Invoice` live (offline settlement); `Loyalty` not started.

### Chain 2 — Restaurant Operations
`QR Code` → `Branch` → `Table` → `Order` → `POS` → `KOT` → `Kitchen Display` → `Token Display` → `Service`
- *Current verified link status:* Single-outlet Baner mode active; `QR Code → Table → Order → POS → KOT → KDS → Service` live; multi-`Branch` isolation and dedicated `Token Display` board pending.

### Chain 3 — Inventory
`Supplier` → `Purchase Order` → `Goods Receipt (GRN)` → `Raw Material Stock` → `Recipe BOM` → `Consumption` → `Stock Ledger` → `Costing`
- *Current verified link status:* Schema, API, and Admin UI implemented (`SupplyChainModules.tsx`, `adminSupplyRoutes.ts`); awaiting owner entry of real raw materials & approved recipes for live deduction.

### Chain 4 — Finance
`Sales` → `Payments` → `Invoices` → `Accounting Entries` → `Ledger` → `Trial Balance` → `Profit and Loss` → `Balance Sheet`
- *Current verified link status:* `Sales → Payments → Invoices/Receipts` & Expenses live; double-entry `Accounting Entries → Ledger → Trial Balance → P&L → Balance Sheet` not started.

### Chain 5 — Customer Retention
`Customer` → `Order History` → `Loyalty Points` → `Rewards` → `Offers` → `Marketing Campaigns`
- *Current verified link status:* `Customer` snapshots, `Order History`, and `Offers` (coupons) live; `Loyalty Points`, `Rewards`, and automated `Marketing Campaigns` not started.

### Chain 6 — Multi-Branch Management
`Organization` → `Branch` → `Employees` → `Tables` → `Branch Inventory` → `Branch Sales` → `Branch Reports` → `Central MIS`
- *Current verified link status:* Single flagship outlet (`Baner`) live; multi-branch isolation (`branch_id` across operational tables + `Branch Admin` + `Franchise` MIS) pending approved multi-branch phase.

---

## 2. Module-to-Module Dependency Matrix

| Module | Upstream Dependencies | Downstream Dependents | Shared Contracts / Data Keys |
| --- | --- | --- | --- |
| Public Website | CMS/Hero, Settings, Design Tokens | Digital Menu, SEO | `PublicSettings`, `PublicHeroSlide` |
| Digital Menu | Product Master, Categories, Channels | Cart, Checkout, Kiosk, POS | `PublicCategory`, `PublicProduct`, `PublicCombo` |
| Product Master | Categories, Media Storage | Menu, POS, Kiosk, Recipes, Reports | `productId`, `variantId`, `sellingPricePaise` |
| Customer Ordering | Menu, Tables, Delivery Zones, Offers, Tax | Payments, KDS, Tracking, Reports | `orderId`, `orderNumber`, `trackingToken`, `Idempotency-Key` |
| QR & Table Management | Branch, Tables | Dine-In Checkout, POS, KDS | `tableId`, `tableQrToken` |
| POS Billing | Product Master, Tables, Order Engine, Payments | KDS, Reports, Cash Reconciliation | `orderId`, `paymentModeCode` (`cash`/`manual_upi`) |
| Kitchen Display (KDS) | Order Engine, WebSocket Realtime | Token Display, Order Tracking | Sanitized `KdsTicket` (zero PII) |
| Inventory & Recipe BOM | Product Master, Raw Materials, GRN | Costing, Wastage, P&L | `rawMaterialId`, `recipeId`, `stockMovements` |
| Procurement (GRN) | Suppliers, Raw Materials | Inventory Stock Ledger, Finance | Single-post `grnId` lock |
| Finance & Reports | Orders, Payments, Expenses, GRN | Central MIS, Tax Filing | Integer `paise` totals, CSV exports |
| Security & RBAC | Firebase Auth, PostgreSQL Roles | All `/api/v1/admin/*` modules | `roleCode`, `permissionCode`, `auditLogs` |
