# Verification & Regression Test Results — 7/11 Café Digital ERP 1.0

> Executed by **A34 (QA Automation & Regression Lead)** and verified by **A35 (Independent Audit & Compliance Reviewer)**.
> **Latest Execution Date**: `2026-12-08` (**Phase 004 — Central Menu Master, Excel Import, Recipe BOM, Food Costing & SOP System**)
> **Strict Honesty Policy**: Every pass, fail, bundle metric, closed defect, and unmeasured tool boundary below reflects actual commands executed in this runtime.

---

## 1. Phase 004 Execution Summary (T417)

| Verification Suite | Checks Run | Passed | Failed | Phase 004 Regressions | Notes |
| --- | --- | --- | --- | --- | --- |
| TypeScript Static Type Check (`npm run lint` / `tsc --noEmit`) | `1` | `1` | `0` | `0` | Clean exit `0` across all Phase 004 backend services, routes, and Admin/KDS/Customer UI |
| Production Frontend Bundle (`vite build` / `compile_applet`) | `1` | `1` | `0` | `0` | Clean exit `0`; `index-D8Bx1NQG.css` (`78 KB`), `index-NxLm10FI.js` (`1.7 MB` uncompressed) |
| Cloud SQL Schema Migration & Row Integrity (`cloudsql.UpdateSchema` + `ExecuteSql`) | `2` | `2` | `0` | `0` | `10` new tables applied (`76` total); verified `5` sections, `22` categories, `154` active products, `82` variants, `18` combos, `8` units, `0` delivery zones, `6` orders (zero data loss) |
| Automated Domain & Security Verification Script (`npx tsx`, 14 assertions) | `14` | `14` | `0` | `0` | Exit `0`: UOM conversion, cycle detection, recipe/wastage/product/combo costing, zero-price & `COST_INCOMPLETE` guards, formula-injection defense, 16-sheet XLSX (`21,791 B`) & 16-col CSV, 5-class dedup, 6-tier branch pricing, public cost stripping, live HTTP checks |
| Live HTML Route Availability (`18` routes on `:3000`) | `18` | `18` | `0` | `0` | All `18` routes returned HTTP `200` |
| Static Brand, Hero, 17-Page PDF & QR Assets (`4` assets) | `4` | `4` | `0` | `0` | All `4` assets returned HTTP `200` (`HEAD`) |
| Unauthenticated New Admin ERP Security Checks (`10` endpoints) | `10` | `10` | `0` | `0` | `/menu-sections`, `/menu/reconciliation`, `/menu/export`, `/menu/import/batches`, `/branch-prices`, `/ingredients`, `/sops`, `/costing/summary`, `/kds/sops`, `/recipes` all returned HTTP `401` |
| Live Public API Cost Isolation & `DEF-001` Delivery Guard | `5` | `5` | `0` | `0` | `154` public products verified `0` leaked cost/margin fields; `service-channels` returns `delivery.isEnabled: false` (`DEF-001` **CLOSED**); Takeaway quote `₹100.00` (`0%` tax); Delivery quote HTTP `400` |
| Dependency Vulnerability Audit (`npm audit --omit=dev`) | `1` | `0` | `0` *(ENOLOCK)* | `0` | **`NOT MEASURED`** — returned `ENOLOCK` because repository uses `bun.lock` with no `package-lock.json` |
| Automated Code Coverage % / Headless Browser Screenshots | `0` | `0` | `0` | `0` | **`NOT MEASURED`** — no Vitest/Jest/Chromium/Playwright binary installed in container |

### Phase 004 Automated Assertion Output (`npx tsx`, exit `0`)
1. **Unit conversions**: `1.5 kg → 1500 g` (`ok: true`); `1 kg → ml` rejected (`ok: false`) — **`PASS`**
2. **Circular sub-recipe detection**: `1 → 2 → 1` blocked (`hasCycle: true`); `1 → 2 → 3` allowed (`hasCycle: false`) — **`PASS`**
3. **Verified recipe cost**: `200 g @ ₹200/kg + 50 ml @ ₹100/L = 4500 paise` (`₹45.00`) — **`PASS`**
4. **Recipe cost w/ 10% wastage**: `4500 × 1.10 = 4950 paise` (`₹49.50`) — **`PASS`**
5. **Product costing & low-margin alert**: `4950 + 1000 pkg + 500 var = 6450p`; sell `15000p` → profit `8550p`, food cost `43%`, gross margin `57%`, `isLowMarginAlert: true` (vs `65%` target) — **`PASS`**
6. **Zero selling price guard**: `foodCostPct: null`, `grossMarginPct: null` (zero `NaN` / `Infinity`) — **`PASS`**
7. **Missing raw material cost guard**: returns `costStatus: 'COST_INCOMPLETE'`, `unitRecipeCostPaise: null` (never `0`) — **`PASS`**
8. **Combo costing**: Burger (`4950p`) + Fries (`1500p`) + Packaging (`500p`) = `6950p` (`verified`) — **`PASS`**
9. **OWASP Excel/CSV formula injection defense**: `sanitizeCellOutput('=CMD|calc') === "'=CMD|calc"`, `sanitizeCellOutput('+1+1') === "'+1+1"`, `sanitizeCellInput('=HYPERLINK(...)')` flags `hadFormulaPrefix: true` and strips leading `=` — **`PASS`**
10. **16-sheet XLSX & 16-col CSV templates**: Generated `21,791`-byte XLSX verified via `ExcelJS` to contain exact `16` sheet names (`FULL_16_SHEET_NAMES`), plus exact `16`-column CSV (`SIMPLIFIED_COLUMNS`) — **`PASS`**
11. **5-class duplicate detection**: Verified all 5 classes (`exact_duplicate`, `conflicting_record`, `different_valid_variant`, `possible_duplicate` cross-category & Jaccard `>= 0.75`, and `different_valid_product` for `Mix Veg Wrap` vs `Veg Wrap`) — **`PASS`**
12. **6-tier branch pricing precedence**: `resolveEffectivePrice` selected `branch_variant_channel` (`13500p`) over `branch_variant_all` (`13000p`) and central prices — **`PASS`**
13. **Public product sanitization**: `sanitizePublicProduct` stripped `packagingCostPaise`, `variableCostPaise`, and `targetMarginBps` — **`PASS`**
14. **Live HTTP verification (`http://127.0.0.1:3000`)**: `18/18` routes HTTP `200`, `4/4` assets HTTP `200`, `10/10` new admin endpoints HTTP `401`, `154/154` public products `0` cost leaks, `GET /api/v1/public/service-channels` `delivery.isEnabled === false` (`DEF-001` closed), `18` combos, `8` tables, Takeaway quote `₹100.00` (`0%` tax), Delivery quote HTTP `400` — **`PASS`**

---

## 2. Historical Phase 003 Execution Summary (Preserved)
- Passed `vite build` (`74.51 KB` CSS, `1,408.24 KB` JS), `tsc --noEmit`, `18/18` routes HTTP `200`, `4/4` static assets HTTP `200`, `4/4` admin HTTP `401`, `0` legacy hex codes, `0` native browser `window.alert/confirm/prompt` dialogs.

---

## 3. Defect Tracker Update (Phase 004)

| Defect ID | Severity | Status | Description | Notes |
| --- | --- | --- | --- | --- |
| `DEF-001` | `Medium` | **CLOSED (Phase 004)** | `/api/v1/public/service-channels` now computes `effectiveDeliveryEnabled` and returns `isEnabled: false` with clear closure message whenever store coordinates or delivery zones are unconfigured (`0` delivery zones). | Verified live in Check #14 (`delivery.isEnabled === false`). |
| `DEF-002` | `Low` | **OPEN (Backend Follow-Up)** | POS includes multi-variant portion picker and client-session Hold/Recall; server-persisted Hold/Split Bill & ESC/POS printing scheduled for Phase 005 (`TSK-009`). | Honest status maintained. |
| `DEF-003` | `Low` | **CLOSED (Phase 003)** | Replaced `window.prompt` refund dialog in `OrdersAndKdsModules.tsx` with accessible `ConfirmationDialog`. | Verified `0` native prompts in `src/`. |
| `DEF-004` | `Low` | **CLOSED (Phase 003)** | Added multi-variant Portion Picker modal & PII-safe session reset on manual reset & 60s idle timer in `KioskPage.tsx`. | Zero PII leaks between kiosk guests. |

---

## 4. Environment & Tooling Limitations Reported Transparently
- `vitest`, `jest`, `playwright`, `chromium`, and `google-chrome` are not installed in this Linux container runtime; code coverage % and headless browser screenshots remain **`NOT MEASURED`**.
- `npm audit --omit=dev` returned `ENOLOCK` because this workspace uses `bun.lock` without a `package-lock.json` file.


---

## Phase 005 Verification & Test Execution Log (2026-12-08)
- **Automated Live E2E & Negative Security Suite** (executed against `http://127.0.0.1:3000` with Cloud SQL PostgreSQL): **30 / 30 PASSED**
  - Public Storefront Routes & 4 PWA PNG Icons HTTP 200: `15/15 PASS`
  - `/robots.txt` private route disallows & Sitemap reference: `PASS`
  - `/sitemap.xml` dynamic generation: `PASS` (`154` active `/product/:slug` URLs)
  - `/manifest.webmanifest` generation with brand icons: `PASS`
  - Catalog preservation check: `PASS` (`154` active products, `22` categories)
  - PDP endpoint `/api/v1/public/products/:slug`: `PASS` (with 4 related products)
  - Multi-branch directory `/api/v1/public/branches`: `PASS` (`baner-pune`)
  - CMS sections `/api/v1/public/cms/sections`: `PASS` (`6` seeded sections)
  - Payment capability matrix `/api/v1/public/payments/methods`: `PASS` (`pay_at_restaurant:LIVE`, `cash_counter:LIVE`, `cod:BLOCKED`, `upi_gateway:INTERFACE_ONLY`, `card_gateway:INTERFACE_ONLY`)
  - Permanent QR 302 redirects (`/qr/menu`, `/qr/review`): `PASS`
  - Negative Security QR URL validator (`javascript:`, `data:`, `http://`, arbitrary host, `//`, `127.0.0.1`, `localhost`): `7/7 BLOCKED (PASS)`
  - Customer Registration (`scrypt`), Login, Wrong Password (`401`), Invalid PIN (`400`), Valid Saved Address (`201`), Favorites (`201`): `PASS`
  - Negative IDOR checks (Customer B deleting Customer A address `404`; Customer B reordering Customer A order `404`): `PASS`
  - Takeaway E2E Order + Tampered Client Price Ignored + `Idempotency-Key` Deduplication (`200`, `deduplicated: true`): `PASS`
  - Customer Order History + Live-Validated Reorder: `PASS`
  - Dine-In QR Table Order (`201`) + Invalid Table ID (`400`) + Delivery Blocked While OFF (`400`): `PASS`
  - Negative Admin CMS Auth (`401`) & Unconfigured/Forged Payment Webhook (`503`): `PASS`
  - Cart Revalidation price mismatch & unavailable item detection: `PASS`
  - Cleanup: All 2 QA test orders & 2 QA test accounts deleted cleanly post-run.
- **Defect Found & Fixed During QA**: Added `'qr_table'` to `orderSource` Zod enum in `src/server/routes/publicRoutes.ts` so table QR orders validate cleanly.
- **Headless Browser / Lighthouse / Visual Screenshots**: `NOT MEASURED` in this CLI environment.
