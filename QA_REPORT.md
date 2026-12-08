# QA & Verification Report — 7/11 Café Digital ERP 1.0

- **Date**: 2026-12-08
- **Environment**: Node.js 22 + Express + React 19 + TypeScript + Tailwind CSS v4 + Google Cloud SQL PostgreSQL (`ai-studio-dd5a4755`, `asia-southeast1`) + Firebase Google Sign-In
- **TypeScript Lint (`tsc --noEmit`)**: Passed (0 errors)
- **Production Build (`vite build`)**: Passed (0 errors)
- **Live HTTP/API/DB Integration Suite**: **32 / 32 Passed**

## Verified Test Cases
1. **Storefront & Static Assets (16/16 HTTP 200)**: `/`, `/menu/`, `/menu/cafe/`, `/menu/combos/`, `/cart/`, `/checkout/`, `/track-order/`, `/admin-panel/`, `/assets/images/brand/logo.webp`, `/assets/images/hero/hero-1.webp`, `/assets/images/food/cold-coffee.webp`, `/assets/documents/cafe-menu.pdf`, `/assets/qr/digital-menu-qr.png`, `/api/health`, `/api/v1/docs`, `/api/v1/public/openapi.json`.
2. **Idempotent Menu Migration (2 Consecutive Runs)**:
   - Run 1 imported `22` categories, `154` products, `82` variants, `18` combos.
   - Run 2 imported `0` duplicates (`22` categories, `154` products, `18` combos confirmed via live SQL query).
3. **Business Policy Enforcement**:
   - Online payment gateway disabled (`onlineGatewayEnabled: false`).
   - Tax default confirmed `0%` (`rateBps: 0`) until accountant/owner enables in Admin Settings.
   - Delivery channel confirmed `OFF` by default (`isEnabled: false`); checkout attempt rejected with HTTP `400`.
4. **RBAC & Auth Enforcement**:
   - Unauthenticated requests to `/api/v1/admin/dashboard`, `/api/v1/admin/orders`, `/api/v1/admin/kds`, and `/api/v1/admin/settings` all returned HTTP `401`.
5. **Server Pricing, Idempotency & Tracking Privacy**:
   - `POST /api/v1/public/cart/quote` computed exact integer paise totals (`2 × ₹50 = ₹100 / 10000 paise`).
   - Duplicate `POST /api/v1/public/orders` with identical `Idempotency-Key` returned `deduplicated: true` with the same order ID (zero duplicate rows).
   - `GET /api/v1/public/order-tracking/:token` returned scoped order status with zero customer phone PII exposure.
   - Synthetic QA order removed cleanly after verification (`remaining_orders = 0`).

## Environment Notes
- Headless browser pixel screenshots were not captured because Chromium/Playwright is not installed in this Linux runtime; all routes, assets, APIs, database constraints, and TypeScript types were verified directly against the running server and live Cloud SQL database.
