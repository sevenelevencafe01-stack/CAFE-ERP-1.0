# Payment Integration Status — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Honest Payment Capability Matrix
Served live from `GET /api/v1/public/payments/methods` via `src/server/services/paymentProviderService.ts`:

| Code | Label | Status | Applicable Channels | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `pay_at_restaurant` | Pay at Billing Counter (Cash / Counter UPI) | **LIVE** | `dine_in` | Active offline settlement recorded in POS payment ledger |
| `cash_counter` | Pay at Pickup Counter (Cash / Counter UPI) | **LIVE** | `takeaway` | Active offline settlement recorded upon counter handover |
| `cod` | Cash on Delivery (COD) | **BLOCKED** | `delivery` | Blocked while Delivery channel is OFF and 0 delivery zones are configured |
| `upi_gateway` | Online UPI Payment Gateway | **INTERFACE_ONLY** | `takeaway`, `delivery` | Provider-independent adapter ready; NO live gateway credentials configured |
| `card_gateway` | Online Card / NetBanking Gateway | **INTERFACE_ONLY** | `takeaway`, `delivery` | Provider-independent adapter ready; NO live gateway credentials configured |

## 2. Provider-Independent Architecture & Webhook Security
- Every order records an immutable initial row in `payment_attempts` (`provider: 'offline_counter'`, `status: 'pending_offline_settlement'`).
- `POST /api/v1/public/payments/webhook/:provider` enforces strict fail-closed verification:
  - Rejects any unconfigured provider with **HTTP `503`** (`Payment provider webhook is not configured`).
  - Requires valid HMAC-SHA256 signature verified with `crypto.timingSafeEqual` (rejects forged/missing signatures with **HTTP `401`**).
- Zero fake payment gateways, simulated UPI QR confirmation modals, or auto-paid flags exist.
