# QR Entry Architecture — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Permanent Dynamic QR Redirector (`GET /qr/:code`)
Printed café signage, table tents, standees, and takeaway flyers point to permanent short URLs hosted on the platform (`/qr/:code`) rather than hardcoded external URLs. Destinations can be updated in Admin CMS without reprinting physical QR codes.

### Seeded Baseline Codes (`qr_redirects` table)
- `/qr/menu` → `/menu/?source=qr_menu` (`general_menu`)
- `/qr/baner` → `/branch/baner-pune/?source=qr_menu` (`branch_menu`)
- `/qr/review` → Safe Google Maps/Business search URL for Seven Eleven Café & Chinese, Baner (`google_review`)
- `/qr/table-1` … `/qr/table-8` → `/menu/?source=qr_table&channel=dine_in&tableToken=<token>` (`table_order`)

## 2. Strict Open-Redirect, XSS & SSRF Prevention
Every destination stored via Admin CMS and resolved by `GET /qr/:code` passes `validateSafeQrDestination` (`src/server/services/qrRedirectService.ts`):
- **Allowed**: Internal single-slash relative routes (`/menu/...`, `/branch/...`, `/offers/...`) OR `https://` URLs whose hostname is strictly on the allow-list (`google.com`, `www.google.com`, `maps.google.com`, `maps.app.goo.gl`, `g.page`, `search.google.com`, `sevenelevencafe.in`, `www.sevenelevencafe.in`, `instagram.com`, `www.instagram.com`).
- **Blocked**: `javascript:`, `data:`, `http://`, protocol-relative `//evil.example`, loopback/private IPs (`127.0.0.1`, `localhost`, RFC1918), and arbitrary third-party hosts.
- Verified by 7/7 negative security unit tests.

## 3. Storefront QR Context Handling
When a customer lands via `?source=qr_menu` or `?source=qr_table&channel=dine_in&tableToken=...`:
1. `CustomerPortal` verifies the table token against `/api/v1/public/tables/verify/:token`.
2. Cart channel switches automatically to `dine_in` with the active Table badge visible in the header and menu bar.
3. `orderSource` persists in `sessionStorage` and attaches to the final order in Cloud SQL.
