# 04 — Module Dependency Map

All 18 Core Modules follow a **strictly acyclic layered dependency graph** inside the Django Modular Monolith. Lower layers never import from upper layers; cross-module side effects flow either through explicit service calls (`services.py`) or transactional `transaction.on_commit()` domain events dispatched to Django Channels / Celery.

## 1. Layered Dependency Graph

```mermaid
flowchart TD
    subgraph L0["Layer 0: Foundation Kernel"]
        CORE["core\n(Money, BaseModel, TenantMixin)"]
        ACCOUNTS["accounts\n(Auth, JWT, RBAC)"]
        AUDIT["audit\n(Immutable Audit Trail)"]
    end

    subgraph L1["Layer 1: Organization & Tenant Master"]
        ORG["organization\n(Org, Branch, Channels, Tables, Zones)"]
        FRAN["franchise\n(Franchisees, Agreements, Royalties)"]
    end

    subgraph L2["Layer 2: Master Data & Supply Chain"]
        CAT["catalog\n(Categories, Products, Variants, Add-ons, Combos)"]
        INV["inventory\n(Suppliers, Raw Materials, PO, GRN, Stock Ledger)"]
        REC["recipes\n(Versioned Recipes, Approved BOM, Costing)"]
        QR["qr_management\n(Permanent Dynamic QR & Scans)"]
        CMS["cms\n(Hero, Pages, SEO, Media)"]
        CRM["crm\n(Customer Profiles, Addresses, Consent)"]
    end

    subgraph L3["Layer 3: Engagement & Pricing Rules"]
        LOY["loyalty\n(Tiers, Rules, Points Ledger)"]
        MKT["marketing\n(Offers/Coupons, Notification Dispatcher)"]
    end

    subgraph L4["Layer 4: Transactional Order & Operations Engine"]
        ORD["ordering\n(Server Quote Engine, Web/QR/App/Kiosk Orders)"]
        POS["pos_billing\n(POS Terminal, Bills, Payments, Refunds, Shifts)"]
        KDS["kds\n(Sanitized Kitchen Display & Stations)"]
        KIOSK["kiosk\n(Self-Ordering Kiosk Device Flows)"]
    end

    subgraph L5["Layer 5: Financial Rollup, MIS & Client Portals"]
        ACC["accounting\n(Sub-Ledgers, Expenses, GST, Royalties, P&L)"]
        REP["reports\n(18+ Operational & Consolidated MIS Reports)"]
        WEB["Customer Web (Next.js) + Flutter App"]
    end

    ORG --> CORE
    ORG --> ACCOUNTS
    FRAN --> ORG
    CAT --> ORG
    INV --> ORG
    REC --> CAT
    REC --> INV
    QR --> ORG
    CMS --> ORG
    CRM --> ORG

    LOY --> CRM
    LOY --> ORG
    MKT --> CAT
    MKT --> CRM
    MKT --> ORG

    ORD --> CAT
    ORD --> ORG
    ORD --> QR
    ORD --> CRM
    ORD --> MKT
    ORD --> LOY
    ORD --> REC
    ORD --> INV

    POS --> ORD
    POS --> CRM
    KDS --> ORD
    KIOSK --> ORD
    KIOSK --> CAT

    ACC --> POS
    ACC --> INV
    ACC --> FRAN
    REP --> ORD
    REP --> POS
    REP --> INV
    REP --> REC
    REP --> ACC
    REP --> LOY
    REP --> FRAN

    WEB --> ORD
    WEB --> CMS
    WEB --> QR
    WEB --> LOY
```

## 2. Module-by-Module Dependency Table

| # | Core Module | Depends On | Exposes Service Boundary To |
| --- | --- | --- | --- |
| 1 | Customer Website & Digital Menu | `organization`, `catalog`, `cms`, `ordering`, `qr_management`, `loyalty` | Public customers (Next.js SSR/CSR) |
| 2 | Permanent Dynamic QR Management | `organization`, `audit` | `ordering`, `web-customer`, `mobile-flutter`, `reports` |
| 3 | QR Table Ordering | `qr_management`, `organization`, `catalog`, `ordering`, `pos_billing` | `kds`, `pos_billing` |
| 4 | Central Super Admin | All backend modules (org-wide RBAC) | Corporate headquarters users |
| 5 | Branch Admin | All branch-scoped modules (`branch_id` enforced) | Outlet managers |
| 6 | POS & Billing | `ordering`, `organization`, `crm`, `loyalty`, `audit` | `accounting`, `reports`, `kds` |
| 7 | Kitchen Display System (KDS) | `ordering`, `organization` (sanitized DTO only) | `reports` (prep-time SLA) |
| 8 | Product & Combo Management | `organization`, `audit` | `ordering`, `recipes`, `marketing`, `kiosk`, `web-customer` |
| 9 | Recipe & BOM | `catalog`, `inventory`, `audit` | `ordering` (reservation/consumption), `reports` (food cost) |
| 10 | Inventory & Procurement | `organization`, `audit` | `recipes`, `ordering`, `accounting`, `reports` |
| 11 | Accounting & Finance | `pos_billing`, `inventory`, `franchise`, `organization` | `reports` |
| 12 | Customer CRM | `organization`, `accounts` | `ordering`, `pos_billing`, `loyalty`, `marketing` |
| 13 | Loyalty & Rewards | `crm`, `organization`, `audit` | `ordering`, `pos_billing`, `marketing`, `reports` |
| 14 | Marketing & Notifications | `catalog`, `crm`, `organization`, `loyalty` | `ordering` (coupon validation), Celery workers |
| 15 | Flutter Customer Application | Public & Customer `/api/v1/` REST + Channels WS | iOS & Android consumers |
| 16 | Franchise Management | `organization`, `accounts`, `audit` | `catalog` (price bounds), `accounting` (royalties), `reports` |
| 17 | Self-Ordering Kiosk | `organization`, `catalog`, `ordering`, `kds` | In-store touchscreen hardware |
| 18 | Reports & MIS | Read-only replicas/views across `ordering`, `pos_billing`, `inventory`, `recipes`, `accounting`, `loyalty`, `franchise` | Super Admin, Franchisee, Branch Manager |

## 3. Anti-Cycle Enforcement Rules
1. `inventory` MUST NEVER import `ordering`; instead `ordering/services.py` calls `inventory.services.reserve_stock()` / `consume_stock()` / `release_reservation()`.
2. `kds` MUST NEVER query `payments`, `bills`, or customer phone/email columns; `ordering` pushes a sanitized `KdsTicketDTO` payload.
3. `accounting` consumes immutable committed facts (`Payment`, `Refund`, `GoodsReceipt`, `Expense`, `RoyaltyAccrual`) and never mutates POS orders.
