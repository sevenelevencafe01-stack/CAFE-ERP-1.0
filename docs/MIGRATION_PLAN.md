# Target Architecture & Stack Migration Plan — 7/11 Café Digital ERP 1.0

> Owned by **A01 (Enterprise Solution Architect)**, **A02 (Technical Architect)**, **A17 (Database Architect)**, and **A37 (DevOps Engineer)**.
> **Strict Rule**: No automated or silent migration is permitted in Phase 002. Every migration stage requires explicit written owner approval, a verified PostgreSQL backup, and rollback proof before cutover.

---

## 1. Current Transitional Stack vs. Approved Target Commercial Stack

| Layer | Current Transitional Runtime (AI Studio Build — Live) | Target Commercial Stack (Independent VPS Production) | Migration Strategy |
| --- | --- | --- | --- |
| **Customer Website** | React 19 + Vite 8.3 SPA (`src/customer/*`) | **Next.js (App Router) + TypeScript + PWA** | Port shared design tokens & React components into Next.js App Router consuming `/api/v1/*` |
| **Admin / POS / KDS / Kiosk** | React 19 + TypeScript + Vite (`src/admin/*`, `src/kiosk/*`) | **React + TypeScript + Tailwind CSS** (dedicated operational SPA bundle) | Preserve React codebase directly; point API base to Django REST `/api/v1/*` |
| **UI System** | Tailwind CSS v4 + `design-tokens/tokens.json` | **Tailwind CSS + Shared Token Package** | Zero rework — `design-tokens/tokens.json` is framework-agnostic |
| **Mobile Applications** | Responsive Mobile Web | **Flutter (Customer + Staff/Captain/Delivery Apps)** | Consume identical `/api/v1/*` REST + WebSocket contracts |
| **Backend API** | Node.js + Express (`server.ts`, `src/server/routes/*`) | **Django REST Framework (Python)** | Strangler-fig route parity migration (`/api/v1/public/*`, `/api/v1/admin/*`) |
| **Database** | Google Cloud SQL PostgreSQL 15+ (`66` Drizzle tables) | **Self-Hosted / Managed PostgreSQL 15+** | Logical `pg_dump` / `pg_restore` preserving all 154 products, orders, ledgers, audit logs |
| **Real-Time (KDS / Token / Order)** | Node `ws` WebSocket server inside `server.ts` | **Django Channels + Redis Channel Layer** | Preserve identical JSON event payloads (`ORDER_CREATED`, `KDS_UPDATED`, `TOKEN_READY`) |
| **Cache & Async Workers** | In-process synchronous execution | **Redis + Celery** | Offload report exports, WhatsApp/SMS notifications, scheduled backups, royalty runs |
| **Media & Assets** | Local `public/assets/*` & `uploads/` | **S3-Compatible Object Storage + CDN** | Sync `public/assets/*` & uploaded product images with immutable cache headers |
| **Hosting & Proxy** | Google AI Studio Cloud Run dev runtime | **Docker + Nginx + TLS (Certbot) on Independent VPS** | Hardened `Dockerfile`, `docker-compose.yml`, `nginx.conf` with rate limiting & CSP |
| **AI Agent Orchestration** | Sequential Instruction-Driven (`AGENTS.md` + `/agents/`) | **Google Antigravity Multi-Agent Workspace** | Direct import of `/agents/manifest.json` + `/agents/specialists/A01..A40.md` |

---

## 2. Zero-Data-Loss Staged Migration Roadmap (Gated on Owner Approval)

### Stage 1 — Contract Freeze & Data Export Verification (Pre-Migration Gate)
- Freeze `/api/v1/*` OpenAPI specification (`A18` API Integration Architect).
- Export live Cloud SQL PostgreSQL database via `scripts/backup-db.sh` and test clean restore into a staging PostgreSQL 15 container using `scripts/restore-db.sh`.
- Verify exact row counts after restore: `22` categories, `154` products, `82` variants, `18` combos, `8` dining tables, all orders, payments, recipes, stock ledger entries, and immutable audit logs.

### Stage 2 — Parallel Django REST + Channels Backend (Strangler-Fig Parity)
- Map existing 66 PostgreSQL tables to Django ORM models (`managed = False` initial inspection → clean Django migrations with zero destructive drops).
- Implement 100% API parity for `/api/v1/public/*` and `/api/v1/admin/*`, maintaining:
  - Integer INR `paise` arithmetic
  - 8-role PostgreSQL RBAC
  - Zero-PII KDS payloads
  - `onlineGatewayEnabled: false`, `0%` tax default, Delivery `OFF` until explicitly toggled in DB settings
- Replace Node `ws` with Django Channels + Redis while preserving exact WebSocket event schemas.
- Run automated contract parity test suite comparing Node/Express responses against Django REST responses.

### Stage 3 — Next.js Customer Storefront + Shared React Operational App
- Port `/`, `/menu/*`, `/cart/`, `/checkout/`, `/track-order/`, `/about/`, `/location/`, `/contact/` into Next.js App Router for SSR SEO & Core Web Vitals.
- Retain the React SPA for `/admin-panel/`, `/pos/`, `/kds/`, `/kiosk/`, and `/token-display/` served via Nginx subpaths or subdomain (`erp.sevenelevencafe.in`).
- Keep `design-tokens/tokens.json` as the single source of visual truth across Next.js, React, and Flutter.

### Stage 4 — Flutter Native Mobile Apps & Async Services
- Launch Flutter Customer App and Staff/Captain App consuming `/api/v1/*` + WebSockets + FCM/APNs push notifications.
- Enable Celery workers for heavy MIS exports, scheduled backups, and automated royalty/payroll runs.
- Migrate local uploads to S3-compatible object storage with signed upload URLs.

### Stage 5 — Independent VPS Cutover & Rollback Drill
- Provision production VPS with Docker Compose (`nginx`, `nextjs`, `django-api`, `django-channels`, `celery-worker`, `postgres`, `redis`).
- Execute blue/green cutover after `A34` QA, `A33` Security, `A35` Independent Audit, and `A40` Release Manager signoff.
- Keep Cloud SQL snapshot + cold fallback verified for 30 days post-cutover.

---

## 3. Portable Antigravity Agent Migration Protocol
1. Copy `/agents/manifest.json`, `/agents/specialists/A01..A40.md`, `/AGENTS.md`, `/design-tokens/tokens.json`, and `/docs/*` directly into the target Google Antigravity repository.
2. Map each specialist file's YAML frontmatter (`id`, `department`, `controls`, `read_scope`, `write_scope`, `approval_gates`) to Antigravity agent roles.
3. Preserve the 6 mandatory control gates (`A03`, `A34`, `A02`, `A35`, `A18`, `A40`) before enabling parallel multi-agent execution.
