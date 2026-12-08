# 03 — Proposed Repository Structure

A single, cleanly partitioned **GitHub Monorepo** keeps the Django Modular Monolith, Next.js Customer Website, React Ops Console (Admin/POS/KDS/Kiosk), Flutter Customer App, shared design tokens, infrastructure configs, and documentation synchronized under one version-controlled history.

```text
711-cafe-digital-erp/
├── AGENTS.md                          # Persistent engineering & AI-agent rules
├── README.md                          # Quickstart, architecture links, local Docker setup
├── .env.example                       # Non-secret environment variable template
├── .github/
│   └── workflows/
│       ├── backend-ci.yml             # Ruff/Black, Django checks, Pytest + Postgres service
│       ├── frontend-ci.yml            # ESLint, TypeScript tsc, Vitest, Next/Vite builds
│       └── flutter-ci.yml             # flutter analyze, flutter test
│
├── docs/                              # Phase 0 Architecture & Governance Specs
│   ├── README.md
│   ├── 01-SCOPE-OF-WORK.md
│   ├── 02-SYSTEM-ARCHITECTURE.md
│   ├── 03-REPOSITORY-STRUCTURE.md
│   ├── 04-MODULE-DEPENDENCY-MAP.md
│   ├── 05-DATABASE-ER-DIAGRAM.md
│   ├── 06-API-ARCHITECTURE.md
│   ├── 07-ROLE-PERMISSION-MATRIX.md
│   ├── 08-UI-UX-DESIGN-SYSTEM.md
│   ├── 09-DEVELOPMENT-ROADMAP.md
│   ├── 10-TESTING-STRATEGY.md
│   ├── 11-SECURITY-POLICY.md
│   └── 12-ACCEPTANCE-CRITERIA.md
│
├── backend/                           # Django 5 + DRF + Channels + Celery Modular Monolith
│   ├── manage.py
│   ├── pyproject.toml
│   ├── Dockerfile
│   ├── config/
│   │   ├── settings/                  # base.py, local.py, test.py, production.py
│   │   ├── urls.py                    # /api/v1/ + /api/v1/schema/ + /api/v1/docs/
│   │   ├── asgi.py                    # HTTP + Django Channels WebSocket router
│   │   └── celery.py                  # Celery app & Beat schedules
│   └── apps/
│       ├── core/                      # Base models (UUID/timestamps/audit), money utils, exceptions
│       ├── accounts/                  # Custom User, JWT Auth, 8+ Roles, Permissions, RBAC guards
│       ├── organization/              # Organization, FranchiseEntity, Branch, ServiceChannels, Hours
│       ├── qr_management/             # Permanent dynamic QR codes, table mappings, scan logs
│       ├── catalog/                   # Master Categories, Products (3 imgs), Variants, Add-ons, Combos, Branch Overrides
│       ├── ordering/                  # Cart Quote Engine, Dine-In/Takeaway/Delivery/Kiosk Orders, Idempotency
│       ├── pos_billing/               # POS Sessions, Consolidated/Split Bills, Payments, Refunds, Shift Closing
│       ├── kds/                       # Kitchen Stations, Sanitized KOT Queue, Prep Timers, Channels Consumers
│       ├── recipes/                   # Versioned Recipes, BOM Ingredients, Costing, Owner Approval
│       ├── inventory/                 # Suppliers, Units, Raw Materials, POs, GRN Single-Post, Stock Ledger, Wastage
│       ├── accounting/                # Sub-ledgers, Expenses, Tax/GST Registers, Royalty Accruals, P&L
│       ├── crm/                       # Customer Profiles, Saved Addresses, Consent, Order History
│       ├── loyalty/                   # Loyalty Tiers, Rules, Immutable Points Ledger, Redemptions
│       ├── marketing/                 # Offers/Coupons, Campaign Scheduler, WhatsApp/SMS/Push/Email Dispatch
│       ├── franchise/                 # Agreements, Royalty Rules, Compliance Audits, Commissary Orders
│       ├── kiosk/                     # Kiosk Device Registry, Pairing Tokens, Upsell Flows
│       ├── cms/                       # Hero Slides, Static Pages, Media Library, SEO Metadata
│       ├── reports/                   # 18+ MIS & Financial Queries, Async CSV/Excel/PDF Export
│       └── audit/                     # Immutable Centralized Audit Log Middleware & Signals
│
├── apps/
│   ├── web-customer/                  # Next.js 15 (App Router) + TypeScript + Tailwind CSS
│   │   ├── src/app/                   # /, /menu/*, /q/[slug], /cart, /checkout, /track/[token], /loyalty
│   │   ├── src/components/            # Maroon & Gold Storefront components
│   │   └── Dockerfile
│   │
│   ├── ops-console/                   # React 19 + Vite + TypeScript + Tailwind CSS
│   │   ├── src/portals/
│   │   │   ├── super-admin/           # Central Super Admin portal
│   │   │   ├── branch-admin/          # Branch Manager portal
│   │   │   ├── pos/                   # Touch/Keyboard POS & Billing terminal
│   │   │   ├── kds/                   # Full-screen Kitchen Display System
│   │   │   └── kiosk/                 # Portrait Self-Ordering Kiosk mode
│   │   └── Dockerfile
│   │
│   └── mobile-flutter/                # Flutter 3.x Customer App (iOS & Android)
│       ├── lib/
│       │   ├── core/                  # API client, WebSocket client, theme tokens
│       │   └── features/              # menu, qr_scan, cart, checkout, tracking, loyalty, profile
│       └── pubspec.yaml
│
├── packages/
│   ├── design-tokens/                 # Shared Maroon/Gold + ERP neutral Tailwind tokens & typography
│   └── api-types/                     # Auto-generated TypeScript types from DRF OpenAPI 3.1 schema
│
├── seed_data/                         # Approved 7/11 Café Menu JSON, PDF, & verified brand assets
│   └── seven_eleven_menu.json         # Source of truth (22 categories, 154 products, 18 combos)
│
└── infra/
    ├── docker-compose.yml             # Local dev stack (Postgres, Redis, Django, Celery, Next, React, Nginx)
    ├── docker-compose.prod.yml        # Production VPS stack
    ├── nginx/
    │   ├── nginx.conf
    │   └── sites-enabled/sevenelevencafe.conf
    └── scripts/
        ├── backup-postgres.sh
        └── restore-postgres.sh
```

## Key Structural Rules
1. **API Contract Single Source of Truth:** Django `drf-spectacular` generates `openapi.yaml`; `packages/api-types` generates typed TypeScript DTOs consumed by both `apps/web-customer` and `apps/ops-console`.
2. **No Cross-App Direct ORM Hacks:** Django apps call each other through `apps/<module>/services.py`, never mutating another module's internal ledger tables directly.
3. **Immutable Seed Preservation:** `seed_data/seven_eleven_menu.json` is never modified by automated scripts and is imported idempotently via `python manage.py import_approved_menu`.
