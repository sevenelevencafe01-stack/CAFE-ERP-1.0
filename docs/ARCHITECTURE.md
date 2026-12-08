# System Architecture — 7/11 Café Digital ERP 1.0

> Complements `/docs/02-SYSTEM-ARCHITECTURE.md` by explicitly documenting both the **current verified AI Studio runtime** and the **approved long-term commercial target architecture**, ensuring zero silent stack changes.

## 1. Current Verified Implementation (Google AI Studio Transitional Runtime)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Client Browser (Desktop, Mobile QR, Portrait Kiosk, POS, KDS, Admin)    │
│ React 19 + TypeScript + Vite SPA + Tailwind CSS v4                      │
│ Routes: / | /menu/* | /cart | /checkout | /track-order | /kiosk | /admin│
└───────────────────────────────┬──────────────────────────────┬──────────┘
                                │ HTTPS REST (/api/v1/*)       │ WSS (/ws)
                                ▼                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Node.js + Express Server (server.ts, Port 3000)                         │
│ - Public Catalog & Order Engine (src/server/routes/publicRoutes.ts)     │
│ - Admin Catalog, Ops, Supply (src/server/routes/admin*Routes.ts)        │
│ - Order Pricing & Idempotency (src/server/services/orderEngine.ts)      │
│ - Auth & 8-Role RBAC (src/middleware/auth.ts, src/server/rbac.ts)       │
│ - Room-Scoped WebSockets (src/server/realtime.ts: public/admin/kds/ord) │
└───────────────────────────────┬──────────────────────────────┬──────────┘
                                │ Drizzle ORM (Parameterized)  │ ID Token Verify
                                ▼                              ▼
┌──────────────────────────────────────────┐   ┌──────────────────────────┐
│ Google Cloud SQL PostgreSQL              │   │ Firebase Authentication  │
│ Instance: ai-studio-dd5a4755             │   │ (Google Sign-In Identity │
│ Region: asia-southeast1 (66 Tables)      │   │  only — NOT primary DB)  │
└──────────────────────────────────────────┘   └──────────────────────────┘
```

## 2. Approved Long-Term Commercial Target Architecture (Locked)

| Layer | Current AI Studio Implementation | Approved Target Commercial Stack | Migration Rule |
| --- | --- | --- | --- |
| Customer Website & PWA | React 19 + Vite SPA | **Next.js + TypeScript + Tailwind CSS (PWA)** | Preserve all URL routes; migrate in approved Phase |
| Admin, POS, KDS & Kiosk | React 19 + TypeScript + Tailwind CSS | **React + TypeScript + Tailwind CSS** | Direct component & design-token continuity |
| Mobile Applications | Responsive Mobile Web only | **Flutter (iOS & Android)** | New codebase consuming versioned `/api/v1/*` |
| Backend API | Node.js + Express (`server.ts`) | **Django + Django REST Framework (Modular Monolith)** | API-first OpenAPI parity before cutover |
| Database | Cloud SQL PostgreSQL (66 tables, Drizzle) | **PostgreSQL (Multi-Branch `branch_id` isolated)** | Reversible migrations; zero data loss |
| Cache & Background Jobs | In-process Node memory | **Redis + Celery (Worker & Beat)** | Added during backend migration phase |
| Real-Time Communication | Node `ws` server (`realtime.ts`) | **Django Channels (ASGI + Redis Layer)** | Preserve room-scoped zero-PII topics |
| API Documentation | Static OpenAPI JSON + docs route | **OpenAPI 3.1 (`drf-spectacular`)** | Generated directly from DRF serializers |
| Media Storage | Local `public/assets` + `uploads/` (Multer) | **S3-Compatible Object Storage + CDN** | Preserve original WebP filenames & paths |
| Deployment & Hosting | AI Studio preview container (port 3000) | **Docker + Docker Compose + Nginx on Independent VPS** | Never deploy prematurely |
| Source Control | Local Git checkpoint (`phase-02-foundation`) | **GitHub Repository + CI Quality Gates** | Authorized push only |

## 3. Non-Negotiable Architectural Invariants (Enforced by `A02`)
1. **Modular Monolith Boundary:** All business modules operate inside one cohesive backend with domain service isolation (`orderEngine`, `rbac`, `realtime`, `catalog`, `supply`, `ops`).
2. **Server Authority:** Cart quotes, coupon eligibility, delivery zone checks, tax calculation, and order totals are computed exclusively on the server in integer **paise (INR)**.
3. **Immutable Ledgers:** Payments, payment refunds, inventory stock movements, and audit logs are append-only.
4. **Zero-PII Isolation:** KDS (`/api/v1/admin/kds`) and public order tracking (`/api/v1/public/order-tracking/:token`) never return customer phone numbers, emails, or billing internals.
5. **Multi-Branch Forward Readiness:** All future schema additions must plan for `organization_id` and non-null `branch_id` foreign keys per `docs/MIGRATION_PLAN.md`.
