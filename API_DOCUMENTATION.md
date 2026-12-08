# REST API Documentation — 7/11 Café Digital ERP 1.0

- **Base URL**: `/api/v1`
- **Interactive Docs**: `/api/v1/docs`
- **OpenAPI 3.1 JSON Spec**: `/api/v1/public/openapi.json`
- **Realtime WebSocket**: `/ws` (`subscribe` to `public`, `admin`, `kds`, or `order:<trackingToken>`)
- **Admin Authentication**: `Authorization: Bearer <Firebase Google ID Token>` verified server-side via `firebase-admin` + 8-role PostgreSQL RBAC.

## Public Storefront Endpoints (`/api/v1/public`)
- `GET /settings` — Store profile, active tax configuration (`0%` default), and offline payment policy (`onlineGatewayEnabled: false`)
- `GET /service-channels` — Live ON/OFF/Pause state for Dine-In, Takeaway, and Delivery
- `GET /categories` — Active categories (`?group=cafe|breakfast|chinese|biryani|combos`)
- `GET /products` — Active catalog with variants, images, and attached add-on groups
- `GET /products/:slug` — Single product detail
- `GET /combos` — Active combos and included components
- `GET /offers` — Active public promotional offers
- `GET /hero` — Published hero slides
- `GET /pages/:slug` — Published CMS page & SEO metadata
- `GET /tables` & `GET /tables/verify/:qrToken` — Active dining tables & QR token verification
- `POST /delivery/check` — Validates PIN code, area, blocked zone, minimum order, and straight-line distance slab
- `POST /cart/quote` — Authoritative backend cart pricing, offer validation, delivery charge, and tax calculation
- `POST /orders` — Idempotent (`Idempotency-Key` header) guest order placement with server revalidation
- `GET /order-tracking/:token` — Single-order tracking via cryptographic token (never leaks other orders or phone PII)

## Protected Admin ERP Endpoints (`/api/v1/admin`)
- `GET /me` — Authenticated staff profile, assigned roles, and effective permissions
- `GET /dashboard` — Real DB KPIs separating placed value, completed net sales, actual manual collections, and unpaid balance
- `GET /orders`, `POST /orders/:id/transition`, `GET /kds` — Central Order Management & sanitized KDS (zero billing PII)
- `GET /payments`, `POST /payments`, `POST /payments/:id/refund` — Manual payment recording (Cash / Manual UPI) & audited refunds
- `GET/POST/PATCH /products`, `POST/DELETE /products/:id/images`, `POST /upload`, `POST /migrate-menu` — Product Master & 3-image uploads
- `GET/POST/PATCH /categories`, `GET /prices`, `POST/PATCH /variants`, `GET/POST /addons`, `GET/POST/PATCH /offers`, `GET/POST/PATCH /combos`
- `GET/POST/PATCH /suppliers`, `GET/POST /raw-materials`, `GET/POST /purchases`, `POST /goods-receipts`, `POST /goods-receipts/:id/post`, `POST /supplier-payments`
- `GET /inventory`, `POST /inventory/transaction` — Stock balances, opening stock, adjustments, and wastage
- `GET/POST /recipes`, `POST /recipes/:id/approve` — Draft BOM costing & Owner approval
- `GET/POST /expenses`, `GET /reports?type=...&from=...&to=...&format=json|csv` — 13+ live operational/financial reports & CSV export
- `GET/POST/PATCH /tables`, `GET/PATCH /service-channels/:channel`, `GET/POST/PATCH /delivery-zones`
- `GET/POST/PATCH /hero`, `GET /cms`, `PUT /cms/pages/:slug`
- `GET /users`, `POST /users/:id/roles`, `GET /settings`, `PATCH /settings/store`, `PATCH /settings/tax/:id`, `GET /audit-logs`
