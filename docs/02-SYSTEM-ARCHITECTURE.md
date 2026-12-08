# 02 — System Architecture

## 1. Architectural Pattern: Modular Monolith
The system uses a **Modular Monolith** backend built with **Django + Django REST Framework (DRF)**, backed by **PostgreSQL** as the single source of truth, **Django Channels** (ASGI) for real-time WebSockets, and **Redis + Celery** for caching, channel layers, and background job execution.

Why Modular Monolith over Microservices:
- **ACID Transactions Across Domains:** Placing an order, validating coupons, reserving approved recipe inventory, creating a KOT, and updating loyalty points occur inside atomic PostgreSQL transactions without distributed-saga failure modes.
- **Operational Simplicity:** Single deployable backend image (running HTTP WSGI/ASGI, Celery worker, and Celery beat from one codebase), single migration timeline, and fast local/CI testing.
- **Clear Internal Boundaries:** Each of the 18 modules is an isolated Django app with explicit service-layer entry points (`services.py`), preventing cross-app spaghetti imports and allowing future extraction only if scale truly demands it.

## 2. High-Level Topology

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        WEB["Customer Website\n(Next.js + TS + Tailwind)"]
        OPS["Admin / Branch / POS / KDS / Kiosk\n(React + TS + Tailwind)"]
        MOB["Customer Mobile App\n(Flutter iOS & Android)"]
    end

    subgraph Edge["Edge / Reverse Proxy"]
        NGINX["Nginx\nTLS Termination · Rate Limits · Static/Media · WS Upgrade"]
    end

    subgraph Backend["Django Modular Monolith (Docker)"]
        API["Django REST Framework\n(/api/v1/* + OpenAPI)"]
        WS["Django Channels (ASGI / Daphne)\n(/ws/orders, /ws/kds, /ws/pos, /ws/tables)"]
        WORKER["Celery Workers\n(Notifications, Reports, Stock Alerts, PDF/QR)"]
        BEAT["Celery Beat\n(Scheduled Offers, Loyalty Expiry, Daily Snapshots)"]
    end

    subgraph Data["Data & Messaging Layer"]
        PG[("PostgreSQL 16\nPrimary Transactional DB\nBranch-Isolated Schemas/Indexes")]
        REDIS[("Redis 7\nCache · Channel Layer · Celery Broker · Locks")]
        MEDIA["Object Storage / Mounted Media Volume\n(Product Images, Hero Media, Exports)"]
    end

    WEB --> NGINX
    OPS --> NGINX
    MOB --> NGINX

    NGINX --> API
    NGINX --> WS

    API --> PG
    API --> REDIS
    API --> MEDIA
    WS --> REDIS
    WS --> PG
    WORKER --> PG
    WORKER --> REDIS
    BEAT --> REDIS
```

## 3. Multi-Branch & Franchise Isolation Architecture
1. **Tenant Hierarchy:** `Organization` → `FranchiseEntity` (Company-Owned or Franchisee) → `Branch`.
2. **Row-Level Scoping:** Every operational table (`orders`, `bills`, `payments`, `stock_movements`, `purchase_orders`, `expenses`, `dining_tables`, `kiosk_devices`, `daily_closings`) carries a mandatory non-null `branch_id` foreign key and composite indexes `(branch_id, created_at)` / `(branch_id, status)`.
3. **Central vs Branch Catalog Inheritance:**
   - Central Super Admin maintains `MasterCategory`, `MasterProduct`, `MasterVariant`, `MasterRecipe`, and `MasterPriceBook`.
   - Each Branch inherits the central menu and applies `BranchProductOverride` (local availability/stock-out, optional approved price override within franchise bounds, local channel flags).
4. **Request Context Middleware:** Every authenticated API request resolves `request.branch_context` from the JWT claims + `X-Branch-ID` header, verified against the user's `UserBranchRole` assignments. A Branch Manager for Branch A receives `403 Forbidden` if attempting to query or mutate Branch B's records.

## 4. Real-Time & Asynchronous Architecture
- **Django Channels (WebSockets over Redis Channel Layer):**
  - `branch_{id}_pos`: New online/QR/kiosk orders, waiter call alerts, bill requests, payment updates.
  - `branch_{id}_kds`: Sanitized kitchen order tickets (zero financial/phone PII), station updates, recall events.
  - `order_{tracking_token}`: Scoped live order progress for Web/Flutter customers.
  - `branch_{id}_public`: Instant storefront sync when a branch toggles a channel OFF or marks an item unavailable.
- **Celery Workers + Redis:**
  - Async WhatsApp/SMS/Email/FCM push notifications (with exponential backoff & delivery logs).
  - Heavy MIS report CSV/Excel/PDF exports.
  - Automated low-stock & batch-expiry alerts.
  - Scheduled price activation, offer start/end, loyalty point expiration, and nightly PostgreSQL analytics rollups.

## 5. Runtime Alignment Note (AI Studio Preview vs Production Target)
> **Important Engineering Transparency:**
> - **Approved Production Stack (Locked per Brief):** Next.js + React + Flutter + Django REST Framework + PostgreSQL + Django Channels + Redis + Celery + Docker + Nginx.
> - **Current Google AI Studio Preview Container:** Runs a Node.js 22 + Express + Vite + React + Cloud SQL PostgreSQL sandbox (Python/Django, Redis, Celery, and Flutter SDK are not native to the single-container Node preview runtime).
> - **Phase 1+ Execution Decision Required at Phase 0 Sign-Off:** Before writing Phase 1 code, please confirm whether Phase 1 should scaffold the exact **Django + Next.js + React + Flutter + Docker Compose** repository files directly in this GitHub workspace (deployed/run via Docker on your VPS/CI) while preserving the existing Node preview, or how you want preview vs target-stack development sequenced.
