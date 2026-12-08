# Cart and Checkout Rules — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Server-Authoritative Pricing & Tamper Resistance
- Client-supplied item prices are **never trusted** during quote calculation or order placement (`POST /api/v1/public/cart/quote`, `POST /api/v1/public/orders`).
- Every line item, variant, and add-on is re-queried from Cloud SQL PostgreSQL at checkout time.
- If a product price changed while sitting in the customer's cart, both `/cart/` and `/checkout/` display a clear notice showing the verified server total, and `POST /api/v1/public/cart/revalidate` explicitly surfaces `hasPriceChanges` and `affectedItems` when switching channels.

## 2. Channel Enforcement Rules
- **Dine-In (`dine_in`)**: LIVE. Requires a valid active dining table (`tableId` or verified `tableQrToken`). Guest name/phone optional. Settles via `Pay at Billing Counter`.
- **Takeaway (`takeaway`)**: LIVE. Requires customer name and mobile number. Assigns sequential `pickupToken`. Settles via `Pay at Pickup Counter`.
- **Delivery (`delivery`)**: Currently **OFF / BLOCKED** by store configuration (0 delivery zones configured; Baner coordinates not yet owner-verified). Backend rejects any direct `delivery` order POST with HTTP `400`.

## 3. Tax & Promotions
- Default tax rate remains **0% (`Tax Exempt (0%)`)** until explicitly updated and approved by the business owner/accountant in Admin Settings.
- Promo codes and offers validate active dates, channel eligibility, and minimum order thresholds server-side.

## 4. Idempotency & Duplicate Prevention
- `CheckoutPage` sends a unique `Idempotency-Key` HTTP header on `POST /api/v1/public/orders`.
- Re-submitting an identical `Idempotency-Key` returns the existing persisted order (`HTTP 200`, `deduplicated: true`) without creating duplicate orders or double-posting KDS tickets.
