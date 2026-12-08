# Order Lifecycle — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. End-to-End State Machine
Orders created from Website (`website`), QR Menu (`qr_menu`), Table QR (`qr_table`), PWA (`pwa`), Mobile App (`mobile_app`), Kiosk (`kiosk`), or POS (`pos`) persist atomically in Cloud SQL PostgreSQL (`orders`, `order_items`, `order_item_addons`, `order_status_history`, `payment_attempts`).

Valid server-enforced lifecycle statuses:
1. `placed` — Initial persisted state upon checkout; broadcasts real-time event to Admin POS & KDS over WebSocket.
2. `accepted` — Store staff/cashier acknowledges order.
3. `preparing` — Kitchen begins preparation (visible on KDS with approved recipe SOPs).
4. `ready` — Food ready for table service or takeaway pickup counter.
5. `out_for_delivery` — (Delivery channel only, once enabled).
6. `served` / `completed` — Order handed over and closed; approved BOM recipe ingredients deduct transactionally from inventory ledger.
7. `cancelled` — Cancelled with mandatory audit note; no false stock deduction if cancelled prior to fulfillment.

## 2. Order Source Attribution
`orders.order_source` tracks exact attribution (`website`, `qr_menu`, `qr_table`, `pwa`, `mobile_app`, `kiosk`, `pos`), and `orders.customer_account_id` links optional signed-in accounts so orders appear automatically in `/account/` history and support live-validated reorder.

## 3. Honest Tracking & Privacy
- `GET /api/v1/public/order-tracking/:token` uses a high-entropy cryptographic `trackingToken` scoped strictly to that single order.
- Tracking never exposes other table bills, internal cost margins, or sensitive customer PII.
- Zero simulated kitchen auto-progression or synthetic GPS rider locations exist anywhere in the codebase.
