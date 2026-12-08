# Acceptance Criteria — 7/11 Café Digital ERP 1.0

> Master evidence-backed functional acceptance registry across all **24 monitored ERP modules**.
> **Total Applicable Functional Criteria**: `96` (`4` measurable criteria per module).
> **Formula**: `Completion % = (Verified applicable functional criteria / Total applicable functional criteria) × 100`.
> No criterion may be marked `VERIFIED` without executed code, database, build, or live HTTP/API proof recorded in `docs/TEST_RESULTS.md`.

---

## Criteria Status Legend
- `VERIFIED`: Implemented in codebase and confirmed via Phase 001/002/003 build, lint, schema, or live HTTP/API checks.
- `PENDING`: Planned in approved roadmap (`docs/DEVELOPMENT_ROADMAP.md`); not yet implemented or not yet verified.
- `BLOCKED`: Waiting on external owner input, legal/tax configuration, or formal architecture approval.

---

## Module-by-Module Functional Criteria (AC-01 through AC-24)

### 1. Public Website (Owner: `A08`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-01.1` | Core public routes (`/`, `/about/`, `/location/`, `/contact/`, `/menu/`, `/menu/combos/`) return HTTP `200` and render approved Roasted Espresso/Caramel/Cream branding. | `VERIFIED` | Live `18/18` HTTP `200` route check + Phase 003 design tokens (`docs/UIUX_AUDIT.md`, `docs/TEST_RESULTS.md`) |
| `AC-01.2` | Original brand assets (`logo.webp`, hero media, 29-page `cafe-menu.pdf`, `digital-menu-qr.png`) serve HTTP `200` without broken paths. | `VERIFIED` | Live static asset HTTP `200` check |
| `AC-01.3` | Dynamic outlet settings and hero content hydrate from PostgreSQL via `/api/v1/public/settings`. | `VERIFIED` | `server/routes/publicRoutes.ts` + live JSON check |
| `AC-01.4` | Target Next.js SSR migration with PWA manifest, service worker, and offline menu caching. | `PENDING` | Planned Phase 007 |

### 2. Digital Menu (Owner: `A08`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-02.1` | Original 29-page catalog (`22` categories, `154` products, `82` variants, `18` combos) preserved with exact INR pricing. | `VERIFIED` | Live `/api/v1/public/products` & `/combos` count verification |
| `AC-02.2` | Search, category navigation, Veg/Non-Veg filtering, and variant selection work on desktop & mobile layouts. | `VERIFIED` | `src/customer/MenuPage.tsx` + `src/components/ui/*` (`SearchField`, `FilterPanel`, `DietaryIndicator`) + Phase 003 build/lint |
| `AC-02.3` | Mobile QR digital menu view renders table context cleanly when opened with table query parameters. | `VERIFIED` | `src/customer/MenuPage.tsx` (active QR Table banner + Track Order + Waiter WhatsApp CTA), `CustomerLayout.tsx` |
| `AC-02.4` | Per-branch menu availability and regional pricing overrides supported via `branch_id`. | `PENDING` | Planned Phase 006 (Multi-Branch) |

### 3. Product Master (Owner: `A12`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-03.1` | Admin CRUD for categories, products, variants, and combos persisted in PostgreSQL. | `VERIFIED` | `src/admin/CatalogModules.tsx` + `src/server/routes/adminCatalogRoutes.ts` |
| `AC-03.2` | Up to 3-image local upload per item with strict MIME type and size validation. | `VERIFIED` | `adminCatalogRoutes.ts` upload handler |
| `AC-03.3` | Soft-archive deletion guard protects original menu products from destructive removal. | `VERIFIED` | `src/db/schema.ts` (`isActive` / archive flags) + policy in `docs/MENU_DATA_POLICY.md` |
| `AC-03.4` | Full 24 commercial catalog attributes (HSN/GST slab, allergens, nutritional profile, prep SLA, franchise overrides) active end-to-end. | `PENDING` | Planned Phase 004 / Phase 006 |

### 4. Customer Ordering (Owner: `A23`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-04.1` | Server-side cart quote calculates totals strictly in integer INR paise (`POST /api/v1/public/cart/quote`) with `0%` tax default. | `VERIFIED` | Live `POST /api/v1/public/cart/quote` check |
| `AC-04.2` | Dine-In and Takeaway checkout persists orders in PostgreSQL and serves live order tracking (`/track-order/`). | `VERIFIED` | `src/server/orderEngine.ts` + `src/customer/OrderTrackingPages.tsx` |
| `AC-04.3` | Delivery checkout is safely blocked server-side until café coordinates and delivery zones are configured (`hasConfiguredCoordinates: false`). | `VERIFIED` | Live `POST /api/v1/public/cart/quote` (`delivery`) returns HTTP `400` (`No delivery zones have been configured yet.`); pre-existing `DEF-001` logged for `/service-channels` display flag |
| `AC-04.4` | Online payment gateway and scheduled ordering activated following explicit owner payment approval. | `BLOCKED` | Blocked on owner payment gateway & tax signoff (`onlineGatewayEnabled: false`) |

### 5. QR Management (Owner: `A22`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-05.1` | Permanent table QR verification endpoint (`/api/v1/public/tables/verify`) validates table codes cleanly. | `VERIFIED` | `src/server/routes/publicRoutes.ts` |
| `AC-05.2` | Master Digital Menu QR asset (`/assets/qr/digital-menu-qr.png`) served with HTTP `200`. | `VERIFIED` | Live asset check |
| `AC-05.3` | Dynamic QR short-link router (`/qr/:code`) with scan analytics and printable branded table tent exports. | `PENDING` | Planned Phase 004 |
| `AC-05.4` | Multi-branch QR namespace isolation and security token rotation audit log. | `PENDING` | Planned Phase 006 |

### 6. Table Management (Owner: `A22`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-06.1` | `8` Baner dining tables seeded in PostgreSQL and exposed via `/api/v1/public/tables`. | `VERIFIED` | Live `/api/v1/public/tables` count (`8`) |
| `AC-06.2` | Admin CRUD for table codes, zones/sections, seating capacity, and active status. | `VERIFIED` | `src/admin/OperationsAndSettingsModules.tsx` + `adminOpsRoutes.ts` |
| `AC-06.3` | Interactive floor plan with live Occupied/Vacant status and elapsed table dwell timers. | `PENDING` | Planned Phase 004 |
| `AC-06.4` | Table merge, table transfer, and split-check session workflow. | `PENDING` | Planned Phase 004 |

### 7. Central Admin (Owner: `A09`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-07.1` | Admin Portal (`/admin-panel/`) renders cleanly and all `/api/v1/admin/*` endpoints reject unauthenticated requests with HTTP `401`. | `VERIFIED` | Live `4/4` HTTP `401` verification + Phase 003 grouped RBAC shell (`src/admin/AdminPortal.tsx`, `docs/UIUX_AUDIT.md`) |
| `AC-07.2` | 8-role PostgreSQL RBAC matrix enforced server-side with role-scoped navigation. | `VERIFIED` | `src/server/rbac.ts` + `src/middleware/auth.ts` + `src/admin/AdminPortal.tsx` |
| `AC-07.3` | Outlet settings, service channel controls, staff management, and audit log viewer operational. | `VERIFIED` | `src/admin/OperationsAndSettingsModules.tsx` + `adminOpsRoutes.ts` |
| `AC-07.4` | Multi-branch switcher and centralized HQ override controls across franchise/company outlets. | `PENDING` | Planned Phase 006 |

### 8. Branch Admin (Owner: `A32`) — `0 / 4` (`0.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-08.1` | Strict `branch_id` data isolation enforced across operational tables and API queries. | `PENDING` | Planned Phase 006 |
| `AC-08.2` | Dedicated Branch Admin role restricted strictly to assigned branch records. | `PENDING` | Planned Phase 006 |
| `AC-08.3` | Per-branch item availability toggle, local stock check, and shift open/close controls. | `PENDING` | Planned Phase 006 |
| `AC-08.4` | Automated branch end-of-day reconciliation submission to Central Admin. | `PENDING` | Planned Phase 006 |

### 9. POS Billing (Owner: `A21`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-09.1` | Counter POS (`PosBillingModule.tsx`) supports item search, category tabs, cart qty adjustments, and server order creation. | `VERIFIED` | `src/admin/PosBillingModule.tsx` (Phase 003 portion picker `<ModalDialog>`, `>=44px` touch buttons, session Hold/Recall) + `adminOpsRoutes.ts` |
| `AC-09.2` | Cash and Counter UPI settlement recorded in PostgreSQL payments table with invoice summary. | `VERIFIED` | `src/server/routes/adminOpsRoutes.ts` (`/payments`) |
| `AC-09.3` | Persistent Hold/Recall order, Split Bill, and keyboard shortcut bindings (`F1`–`F7`) backed by server state. | `PENDING` | Planned Phase 004 (client-session Hold/Recall & `F2`/`F4`/`F6` live; server-persisted Hold/Split pending) |
| `AC-09.4` | 80mm thermal ESC/POS receipt & KOT print bridge with cashier shift X/Z closure report. | `PENDING` | Planned Phase 004 / Phase 005 |

### 10. Kitchen Display (KDS) (Owner: `A24`) — `3 / 4` (`75.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-10.1` | 4-column chevron KDS board (`New Orders`, `Preparing`, `Ready`, `Served`) displays live kitchen tickets. | `VERIFIED` | `src/admin/OrdersAndKdsModules.tsx` (`KdsModule` w/ Phase 003 high-contrast semantic lanes & `#B91C1C` >10m urgent alert) |
| `AC-10.2` | KDS API payload strictly excludes customer PII (phone, email, delivery address). | `VERIFIED` | `src/server/routes/adminOpsRoutes.ts` (`/kds`) |
| `AC-10.3` | WebSocket real-time order updates and status bump transitions persisted in PostgreSQL. | `VERIFIED` | `server.ts` WS hub + `adminOpsRoutes.ts` |
| `AC-10.4` | Multi-station kitchen routing (Café Bar, Chinese Wok, Biryani Counter) with SLA breach escalation. | `PENDING` | Planned Phase 004 |

### 11. Token Display (Owner: `A24`) — `0 / 4` (`0.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-11.1` | Public counter TV display route (`/token-display/`) rendering Preparing & Ready token boards. | `PENDING` | Planned Phase 004 |
| `AC-11.2` | Live WebSocket token updates triggered directly by KDS Ready/Served transitions. | `PENDING` | Planned Phase 004 |
| `AC-11.3` | Optional audio chime / callout alert when a token moves to Ready. | `PENDING` | Planned Phase 004 |
| `AC-11.4` | Zero customer PII rendered on public counter display screen. | `PENDING` | Planned Phase 004 |

### 12. Inventory (Owner: `A25`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-12.1` | Raw material master CRUD with base units, reorder thresholds, and live stock balances. | `VERIFIED` | `src/admin/SupplyChainModules.tsx` + `adminSupplyRoutes.ts` |
| `AC-12.2` | Append-only stock ledger recording manual adjustments, wastage entries, and GRN receipts. | `VERIFIED` | `src/db/schema.ts` (`stockLedger`) + `adminSupplyRoutes.ts` |
| `AC-12.3` | Automated BOM-driven stock deduction triggered on order completion. | `BLOCKED` | Blocked on owner-approved recipes (`OWNER_APPROVAL_REQUIRED`) |
| `AC-12.4` | Batch/expiry date tracking and inter-branch stock transfer notes. | `PENDING` | Planned Phase 006 |

### 13. Recipe and BOM (Owner: `A25`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-13.1` | Recipe header and ingredient line-item CRUD in Admin Supply Chain module. | `VERIFIED` | `src/admin/SupplyChainModules.tsx` + `adminSupplyRoutes.ts` |
| `AC-13.2` | Explicit `DRAFT` → `OWNER_APPROVAL_REQUIRED` → `APPROVED` lifecycle governance enforced. | `VERIFIED` | `src/db/schema.ts` + `adminSupplyRoutes.ts` |
| `AC-13.3` | Automated theoretical food-cost % and gross margin report per menu item. | `PENDING` | Planned Phase 005 |
| `AC-13.4` | Approved BOM coverage across all 154 active menu items. | `BLOCKED` | Requires chef/owner verified ingredient gram weights |

### 14. Procurement (Owner: `A26`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-14.1` | Supplier master CRUD persisted in PostgreSQL. | `VERIFIED` | `src/admin/SupplyChainModules.tsx` + `adminSupplyRoutes.ts` |
| `AC-14.2` | Purchase Order lifecycle and single-post Goods Receipt Note (GRN) atomically updating stock ledger. | `VERIFIED` | `adminSupplyRoutes.ts` transactional GRN post |
| `AC-14.3` | 3-way match (PO vs GRN vs Supplier Invoice) linked to accounts payable ledger. | `PENDING` | Planned Phase 005 |
| `AC-14.4` | Automated low-stock reorder PO drafts and supplier rate history comparison. | `PENDING` | Planned Phase 005 |

### 15. Finance and Accounting (Owner: `A27`) — `1 / 4` (`25.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-15.1` | Daily collections summary, expense entry CRUD, and configurable tax rules (`0%` default). | `VERIFIED` | `src/admin/OperationsAndSettingsModules.tsx` + `adminOpsRoutes.ts` |
| `AC-15.2` | Double-entry Chart of Accounts, automated journal entries, and trial balance report. | `PENDING` | Planned Phase 005 |
| `AC-15.3` | GST tax slab reporting (GSTR-1/3B export) once accountant finalizes tax configuration. | `BLOCKED` | Blocked on accountant GST rules (`tax.rateBps = 0`) |
| `AC-15.4` | Automated P&L statement, cashier shift variance reconciliation, and payment gateway settlement ledger. | `PENDING` | Planned Phase 005 |

### 16. CRM (Owner: `A29`) — `1 / 4` (`25.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-16.1` | Customer profile records captured and linked to orders in PostgreSQL (`customers` table). | `VERIFIED` | `src/db/schema.ts` + `src/server/orderEngine.ts` |
| `AC-16.2` | Dedicated Admin CRM directory with search, visit frequency, and lifetime spend KPIs. | `PENDING` | Planned Phase 005 |
| `AC-16.3` | Customer order history timeline and complaint/feedback resolution workflow. | `PENDING` | Planned Phase 005 |
| `AC-16.4` | Customer segmentation (VIP, Regular, Dormant) with opt-in marketing consent tracking. | `PENDING` | Planned Phase 005 |

### 17. Loyalty (Owner: `A29`) — `0 / 4` (`0.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-17.1` | Append-only loyalty points ledger (earn, redeem, expire, reverse). | `PENDING` | Planned Phase 006 |
| `AC-17.2` | Configurable earn/burn rules and customer tier progression. | `PENDING` | Planned Phase 006 |
| `AC-17.3` | Member QR scan points redemption across Website, Kiosk, and POS. | `PENDING` | Planned Phase 006 |
| `AC-17.4` | Unredeemed points liability posting to Finance module. | `PENDING` | Planned Phase 006 |

### 18. Marketing (Owner: `A30`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-18.1` | Admin Hero/CMS content management and Coupons/Offers CRUD persisted in PostgreSQL. | `VERIFIED` | `CatalogModules.tsx`, `OperationsAndSettingsModules.tsx` |
| `AC-18.2` | Server-side coupon validation and discount deduction during cart quote calculation. | `VERIFIED` | `src/server/orderEngine.ts` |
| `AC-18.3` | Time-scheduled campaign banners and opt-in WhatsApp/SMS offer triggers. | `PENDING` | Planned Phase 006 |
| `AC-18.4` | Restaurant/Menu Schema.org JSON-LD and campaign conversion attribution analytics. | `PENDING` | Planned Phase 006 |

### 19. Mobile Applications (Owner: `A19`) — `1 / 4` (`25.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-19.1` | Versioned `/api/v1/*` JSON REST API contract live and ready for Flutter client consumption. | `VERIFIED` | `src/server/routes/*.ts` + `docs/ARCHITECTURE.md` |
| `AC-19.2` | Native Flutter Customer App (Android/iOS) with digital menu, cart, checkout, and tracking. | `PENDING` | Planned Phase 007 |
| `AC-19.3` | Native Flutter Staff/Captain/Delivery App with role-based permissions. | `PENDING` | Planned Phase 007 |
| `AC-19.4` | Push notification service (FCM/APNs) for order status and kitchen alerts. | `PENDING` | Planned Phase 007 |

### 20. HRMS (Owner: `A31`) — `1 / 4` (`25.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-20.1` | Staff directory with 8-role RBAC assignment and active/inactive controls in Admin Portal. | `VERIFIED` | `src/admin/OperationsAndSettingsModules.tsx` + `src/db/schema.ts` |
| `AC-20.2` | Shift roster scheduling and daily clock-in/clock-out attendance logs. | `PENDING` | Planned Phase 006 |
| `AC-20.3` | Leave application, manager approval, and overtime calculation engine. | `PENDING` | Planned Phase 006 |
| `AC-20.4` | Monthly payroll run and salary slip export linked to Finance expense ledger. | `PENDING` | Planned Phase 006 |

### 21. Franchise (Owner: `A32`) — `0 / 4` (`0.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-21.1` | Franchisee onboarding registry, territory definition, and agreement metadata. | `PENDING` | Planned Phase 006 |
| `AC-21.2` | Automated royalty % / fixed-fee calculation from branch net sales. | `PENDING` | Planned Phase 006 |
| `AC-21.3` | Brand compliance audit checklists and branch quality scoring. | `PENDING` | Planned Phase 006 |
| `AC-21.4` | Franchisee-scoped MIS portal limited strictly to owned branches. | `PENDING` | Planned Phase 006 |

### 22. Reports (Owner: `A27`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-22.1` | Live Admin Dashboard KPIs (orders, revenue, AOV, low-stock count) queried from PostgreSQL. | `VERIFIED` | `src/admin/DashboardModule.tsx` + `adminOpsRoutes.ts` |
| `AC-22.2` | Date-filtered sales, payment, and item breakdown reports with CSV export. | `VERIFIED` | `src/admin/OperationsAndSettingsModules.tsx` (`ReportsModule`) |
| `AC-22.3` | Theoretical vs actual food cost variance, cashier shift X/Z, and GST summary reports. | `PENDING` | Planned Phase 005 |
| `AC-22.4` | Multi-branch consolidated MIS comparison and scheduled email digests. | `PENDING` | Planned Phase 006 |

### 23. Security (Owner: `A33`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-23.1` | Firebase ID token server verification + 8-role PostgreSQL RBAC returning HTTP `401` for unauthenticated admin APIs. | `VERIFIED` | Live HTTP `401` checks + `src/middleware/auth.ts` |
| `AC-23.2` | Zero production secrets in client bundle/Git, KDS PII isolation, and immutable admin audit logs. | `VERIFIED` | Secret scan + `adminOpsRoutes.ts` + `auditLogs` table |
| `AC-23.3` | Endpoint rate limiting, strict CSP headers, and automated OWASP ASVS security test suite. | `PENDING` | Planned Phase 007 |
| `AC-23.4` | Independent penetration test verification and production secrets rotation drill. | `PENDING` | Planned Phase 008 |

### 24. Deployment (Owner: `A37`) — `2 / 4` (`50.0%`)
| ID | Functional Criterion | Status | Verification Evidence |
| --- | --- | --- | --- |
| `AC-24.1` | Production Vite build (`npm run build`) and TypeScript verification (`npm run lint`) pass with zero errors. | `VERIFIED` | Executed in Phase 002 & Phase 003 verification (`docs/TEST_RESULTS.md`; `74.51 KB` CSS, `1,408.24 KB` JS) |
| `AC-24.2` | Container/reverse-proxy templates (`Dockerfile`, `docker-compose.yml`, `nginx.conf`) and DB backup/restore scripts drafted. | `VERIFIED` | Present in workspace root & `scripts/` |
| `AC-24.3` | Automated CI/CD pipeline running unit/integration tests, lint, and vulnerability scans on every PR. | `PENDING` | Planned Phase 008 |
| `AC-24.4` | Production VPS staging & live deployment with TLS, Redis, Celery, S3 backups, and verified restore drill. | `PENDING` | Planned Phase 008 |

---

## Aggregate Evidence Rollup
- **Total Monitored Modules**: `24`
- **Total Applicable Functional Criteria**: `96`
- **Verified Criteria**: `42`
- **Pending Criteria**: `50`
- **Blocked Criteria (External Owner / Accountant Input)**: `4` (`AC-04.4`, `AC-12.3`, `AC-13.4`, `AC-15.3`)
- **Calculated Overall Functional Completion**: `(42 / 96) × 100 = 43.75%`
