# Digital Commerce Specification — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Authoritative Catalog & Pricing Single Source of Truth
- **Catalog**: 154 active products across 22 active categories and 8 dining tables stored in Cloud SQL PostgreSQL. Zero hardcoded fake dishes or prices.
- **Channel Pricing**: Effective prices resolve server-side via `resolveEffectivePrice` across `dine_in`, `takeaway`, and `delivery` channels, incorporating branch overrides and variant deltas in integer paise (`INR`).
- **Availability**: Effective availability resolves via `resolveEffectiveAvailability` (product active, category active, channel toggles, and branch overrides).

## 2. Optional Customer Account Portal (`/account/`)
Guest checkout remains permanently enabled without login friction. Customers who opt into an account gain:
- **Email/Password Registration & Login**: Passwords hashed using Node `crypto.scryptSync` with per-user random salt and verified with `crypto.timingSafeEqual`.
- **Google Sign-In**: Firebase ID token verified server-side via `adminAuth.verifyIdToken`.
- **Session Security**: Custom customer Bearer tokens (`c711_*`) are hashed (`SHA-256`) in `customer_sessions` and held **strictly in React memory** (`CustomerAuthContext.tsx`) — never written to `localStorage` or `sessionStorage`.
- **Saved Addresses CRUD**: Structured Indian address validation (enforcing 6-digit PIN `^\d{6}$`) with strict per-account ownership checks (cross-user IDOR blocked with `404`).
- **Favorites & Live-Validated Reorder**: `POST /api/v1/public/customer/orders/:id/reorder` revalidates live product availability, variant status, and current branch/channel pricing — never reusing stale historical order prices.
- **Rewards Slot**: Honest "Integration Slot Ready — Planned for Upcoming Phase" placeholder; zero fabricated point balances.

## 3. Public Commerce API Endpoints (`/api/v1/public/*`)
- `GET /settings`, `GET /service-channels`, `GET /branches`, `GET /cms/sections`
- `GET /products`, `GET /products/:slug`, `GET /combos`, `GET /offers`, `GET /hero`, `GET /pages/:slug`, `GET /tables`
- `GET /payments/methods`, `POST /payments/webhook/:provider`
- `POST /delivery/check`, `POST /cart/quote`, `POST /cart/revalidate`, `POST /orders`, `GET /order-tracking/:token`
- Customer Account Suite (`/api/v1/public/customer/*`): `/register`, `/login`, `/google-login`, `/logout`, `/me`, `/profile`, `/addresses`, `/favorites`, `/orders`, `/orders/:id/reorder`
