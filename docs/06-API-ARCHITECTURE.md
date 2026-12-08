# 06 — API Architecture

## 1. Core API Principles
- **API-First Design:** Every client (Next.js Website, React Admin/POS/KDS/Kiosk, Flutter Mobile App) consumes the same versioned **Django REST Framework** API under `/api/v1/`.
- **OpenAPI 3.1 Contract:** Automatically generated via `drf-spectacular` at `/api/v1/schema/` with interactive Swagger UI at `/api/v1/docs/`. TypeScript DTOs (`packages/api-types`) and Dart models are generated from this contract.
- **Branch Context & Tenant Header:**
  - Public storefront endpoints resolve branch via URL/query (`?branch=<slug>`) or permanent QR slug (`/q/<slug>`).
  - Authenticated branch operations accept `X-Branch-ID: <uuid>` and verify against the caller's JWT & `user_branch_roles` table on every request.
- **Consistent Envelope & Error Contract:**
  ```json
  {
    "error": {
      "code": "CHANNEL_DISABLED",
      "message": "Delivery ordering is currently unavailable for this branch.",
      "details": {}
    }
  }
  ```
- **Integer Paise Convention:** All request/response money fields end in `_paise` (e.g., `selling_price_paise`, `net_payable_paise`). Never accept floating-point rupees for financial mutations.

## 2. Authentication & Session Architecture
| Client Surface | Auth Mechanism | Token Lifetime |
| --- | --- | --- |
| Central Super Admin / Branch Admin / POS / KDS | JWT (`SimpleJWT` access + HttpOnly refresh cookie / rotation + blacklist) + optional MFA/SSO for Super Admin | Access: 15 min · Refresh: 7 days |
| Customer Web & Flutter App | Guest browsing + OTP / Account JWT for saved addresses, order history & loyalty | Access: 30 min · Refresh: 30 days |
| Self-Ordering Kiosk Device | Branch-paired Device API Token (scoped strictly to `kiosk:order` & `catalog:read` for 1 branch) | Rotatable device token |
| Guest Order Tracking | Cryptographic unguessable `tracking_token` (32+ bytes hex) scoped strictly to 1 order | 72 hours post-completion |

## 3. REST Endpoint Namespaces (`/api/v1/`)

### A. Public & Customer Ordering (`/api/v1/public/*`)
- `GET /public/branches/` — Active branches, coordinates, live open/closed state
- `GET /public/qr/{slug}/` — Resolve permanent dynamic QR destination & log scan
- `GET /public/branches/{slug}/menu/` — Live categories, products (3 imgs), variants, add-ons, combos with branch overrides
- `GET /public/branches/{slug}/service-channels/` — Dine-In, Takeaway, Delivery ON/OFF & closure messages
- `POST /public/branches/{slug}/delivery/check/` — Zone/PIN/radius serviceability & fee calculation
- `POST /public/branches/{slug}/cart/quote/` — Authoritative server-side cart pricing, offer, loyalty, delivery & GST quote
- `POST /public/branches/{slug}/orders/` — Idempotent (`Idempotency-Key` required) order placement
- `GET /public/orders/track/{tracking_token}/` — Scoped single-order tracking (zero phone/billing PII)
- `POST /public/tables/{qr_slug}/signal/` — Guest "Call Waiter" or "Request Bill" alert

### B. Customer Account, CRM & Loyalty (`/api/v1/customer/*`)
- `POST /customer/auth/otp/request/` & `POST /customer/auth/otp/verify/`
- `GET/PATCH /customer/profile/` & `GET/POST/DELETE /customer/addresses/`
- `GET /customer/orders/` & `POST /customer/orders/{id}/reorder/`
- `GET /customer/loyalty/wallet/` & `GET /customer/loyalty/ledger/`

### C. POS, Billing & Operations (`/api/v1/ops/*`)
- `GET/POST /ops/shifts/` & `POST /ops/shifts/{id}/close/` — Cashier shift open/close reconciliation
- `GET/POST /ops/orders/` & `POST /ops/orders/{id}/transition/` — Central/Branch order management & validated state machine
- `GET /ops/kds/tickets/` & `POST /ops/kds/tickets/{id}/bump/` — Sanitized KDS station queue (no financial PII)
- `POST /ops/bills/{id}/payments/` & `POST /ops/payments/{id}/refund/` — Manual Cash/UPI & gateway payment recording + audited refunds
- `POST /ops/bills/merge/` & `POST /ops/bills/{id}/split/` — Consolidated & split table billing

### D. Catalog, Recipes, Inventory & Procurement (`/api/v1/erp/*`)
- `CRUD /erp/categories/`, `/erp/products/`, `/erp/products/{id}/images/`, `/erp/combos/`, `/erp/addons/`
- `PATCH /erp/branches/{id}/overrides/` — Branch stock-outs & bounded price overrides
- `CRUD /erp/recipes/` & `POST /erp/recipes/{id}/approve/` — Versioned BOM approval
- `CRUD /erp/suppliers/`, `/erp/raw-materials/`, `/erp/purchase-orders/`, `/erp/goods-receipts/`
- `POST /erp/goods-receipts/{id}/post/` — Single-post transactional stock & payable ledger write
- `GET /erp/inventory/balances/`, `POST /erp/inventory/adjustments/`, `POST /erp/inventory/wastage/`, `POST /erp/inventory/transfers/`

### E. Finance, Franchise, Marketing, QR, Kiosk & MIS (`/api/v1/enterprise/*`)
- `CRUD /enterprise/franchises/`, `/enterprise/branches/`, `/enterprise/royalties/`
- `CRUD /enterprise/qr-codes/` — Permanent dynamic QR creation & live target remapping
- `CRUD /enterprise/offers/`, `/enterprise/campaigns/`, `/enterprise/loyalty-rules/`
- `CRUD /enterprise/expenses/`, `GET /enterprise/accounting/gst-register/`, `GET /enterprise/accounting/pnl/`
- `GET /enterprise/reports/{report_type}/` & `POST /enterprise/reports/{report_type}/export/` (async Celery CSV/Excel/PDF)
- `GET /enterprise/audit-logs/`

### F. Payment Gateway Webhooks (`/api/v1/webhooks/payments/{provider}/`)
- Strict HMAC-SHA256 signature verification, timestamp replay window check, raw payload audit log, and idempotent payment state reconciliation (enabled only when a payment gateway is explicitly approved and configured).

## 4. Real-Time WebSocket Channels (Django Channels)
- `ws/branch/{branch_id}/pos/` — Requires staff JWT with `pos:read` for that branch
- `ws/branch/{branch_id}/kds/{station_slug}/` — Requires staff JWT with `kds:read` for that branch
- `ws/branch/{branch_id}/public/` — Public menu/channel availability broadcasts
- `ws/order/{tracking_token}/` — Token-verified single-order live status events
