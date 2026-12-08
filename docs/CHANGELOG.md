# Changelog — 7/11 Café Digital ERP 1.0

> All notable project phases, governance checkpoints, and verified changes are recorded chronologically.

---

## [Phase 004 — Central Menu Master, Product Management, Excel Import, Recipe BOM, Food Costing & SOP System] — 2026-12-08
**Local Recovery Checkpoint Tag**: `711-cafe-erp-phase-04-catalog-bom`

### Added
- **Non-Destructive Cloud SQL Schema Extension (`+10` tables → `76` live PostgreSQL tables)**: Added `menu_sections`, `branch_prices`, `branch_product_availability`, `ingredients`, `product_ingredients`, `preparation_sops`, `sop_versions`, `sop_steps`, `import_batches`, and `import_validation_errors` plus commercial columns on `categories`, `products`, `product_variants`, `raw_materials`, and `recipes` with zero data loss (`5` sections, `22` categories, `154` products, `82` variants, `18` combos, `8` units, `6` existing orders preserved).
- **Backend ERP Engines (`/src/server/services/`)**:
  - `costingEngine.ts`: BigInt micro-paise recipe/product/combo costing, BFS multi-hop UOM conversion (`convertQuantity`), DFS circular sub-recipe guard (`detectCircularSubRecipe`), `COST_INCOMPLETE` flagging, and zero-selling-price safety.
  - `catalogSyncService.ts`: Deterministic 6-tier branch pricing precedence (`resolveEffectivePrice`), branch availability merger (`resolveEffectiveAvailability`), public cost-field sanitizer (`sanitizePublicProduct`), and 5-class duplicate detection (`classifyDuplicateCandidate`).
  - `excelMenuService.ts`: Safe `ExcelJS` 16-Sheet Enterprise ERP Workbook & 16-Column Simplified CSV/XLSX templates, live catalog export, OWASP formula-injection defense (`sanitizeCellInput`/`sanitizeCellOutput`), 11-step dry-run preview, error CSV export, and atomic transactional commit.
- **Enterprise REST APIs (`/src/server/routes/adminMenuErpRoutes.ts`)**: Mounted under `/api/v1/admin` with granular RBAC (`recipes:read`, `recipes:approve`, `sop:read`, `costing:read`, `inventory:read`, `catalog:write`), covering Menu Sections, Reconciliation Audit, Bulk Actions, Dry-Run Price Adjuster, Branch Pricing & Availability, Ingredients, Recipes/Sub-Recipes, Costing Summary, Versioned SOPs, KDS Approved SOPs, and Excel Import/Export.
- **Admin ERP & Connected Surface Modules**:
  - `src/admin/MenuManagementModule.tsx`: 7-sub-tab Menu & Catalog ERP including Reconciliation Audit, Bulk Action Bar, Dry-Run Price Adjuster, **10-Tab Create/Edit Product Modal with Unsaved Changes Confirmation Guard**, Branch Pricing/Availability, and Excel Import/Export Preview & Review.
  - `src/admin/RecipeCostingSopModule.tsx`: 6-sub-tab Food Cost & Margins Dashboard, Raw Materials & Live Unit Conversion Tester, Customer-Facing Ingredients, Recipes & BOM with Sub-Recipes, Preparation SOPs (with AI-draft warning banner & printable SOP sheet), and Approval Queue.
  - `src/admin/OrdersAndKdsModules.tsx`: Read-only high-contrast **"View Approved SOPs"** modal in KDS (`GET /api/v1/admin/kds/sops` — approved SOPs only, zero prices/costs/PII).
  - `src/customer/CartCheckoutPages.tsx`: WebSocket `catalog:updated` listener triggering automatic `refreshQuote()` and amber live price-change notice banner.
- **6 New Phase 004 Specification Docs**: `docs/MENU_DATA_AUDIT.md`, `docs/MENU_IMPORT_SPECIFICATION.md`, `docs/PRODUCT_MASTER_ARCHITECTURE.md`, `docs/RECIPE_BOM_SPECIFICATION.md`, `docs/FOOD_COSTING_RULES.md`, and `docs/SOP_MANAGEMENT.md`.

### Fixed
- **`DEF-001` (Closed)**: Updated `/api/v1/public/service-channels` (`publicRoutes.ts`) so Delivery reports `isEnabled: false` whenever store coordinates or delivery zones are unconfigured (`0` delivery zones), matching the server-side HTTP `400` quote guard.
- **Honest Menu PDF Page Count**: Reconciled and documented that `site/assets/documents/cafe-menu.pdf` has **`17` pages** (`pages 2–17` menu content; `11,513,333` bytes), correcting earlier narrative references to 29 pages.

### Verified
- Passed `tsc --noEmit` (`0` errors), `vite build` (`78 KB` CSS, `1.7 MB` JS), and `14/14` automated `npx tsx` verification checks (costing, UOM, cycle detection, 5-class dedup, 16-sheet Excel, 6-tier pricing, formula safety, `18/18` routes HTTP `200`, `4/4` assets HTTP `200`, `10/10` new admin endpoints HTTP `401`, `154/154` public products `0` cost leaks, and `DEF-001` Delivery OFF).

---

## [Phase 003 — Complete Premium UI/UX Design System Implementation] — 2026-12-08
**Local Recovery Checkpoint Tag**: `711-cafe-erp-phase-03-uiux`

### Added
- **Centralized Phase 003 Design Tokens (`/design-tokens/tokens.json` v`1.0.0-phase-03`, `/src/index.css`)**: Enforced the approved brand palette (`#321508`, `#652900`, `#4E1F00`, `#A65B26`, `#D99A58`, `#F5DCC0`, `#FFF5E9`, `#FFFFFF`, `#795548`, `#E7CEB5`), semantic tokens (`#166534`, `#B45309`, `#B91C1C`, `#1D4ED8`), WCAG 2.2 AA `:focus-visible` outlines, `prefers-reduced-motion: reduce` support, `tabular-nums` currency alignment, single-elevation cards, and thermal/A4 print rules.
- **Standardized Shared UI Component Library (`/src/components/ui/`)**: Created `Button.tsx`, `FormControls.tsx`, `DataDisplay.tsx`, `Overlays.tsx`, `FeedbackStates.tsx`, `NavigationPrimitives.tsx`, and barrel `index.ts` covering buttons, form inputs, `StatusBadge`, `DietaryIndicator`, `CurrencyFormatter`, `QuantitySelector`, `KpiCard`, `CategoryCard`, `ChartContainer`, `DataTable`, `Pagination`, `FilterPanel`, `Breadcrumb`, `Tabs`, `OrderStatusTimeline`, `ModalDialog`, `ConfirmationDialog`, `Drawer`, `ToastProvider`/`useToast`, `Tooltip`, `ImageUploader`, `LoadingSkeleton`, `EmptyState`, `ErrorState`, `SafeImage`, and `MobileBottomNav`.
- **Phase 003 UI/UX Audit & Future Surface Specs**: Added `/docs/UIUX_AUDIT.md` (18-row screen-level verification matrix, responsive `360px`–`1920px` audit, WCAG 2.2 AA audit) and expanded `/docs/DESIGN_SYSTEM.md` with Counter TV Token Display (`1920×1080` / 4K) and Flutter Mobile design specifications.

### Changed
- **Customer Website, Digital Menu, QR Table, Cart/Checkout, Tracking & Static Pages** (`src/App.tsx`, `src/customer/*.tsx`): Wrapped root app in `<ToastProvider>`, upgraded 3-zone header + `<MobileBottomNav>` + `<Drawer>` cart, sticky mobile category rail, QR Table active banner with Track Order & Waiter WhatsApp CTA, WCAG `htmlFor`/`id` checkout form labels, `OrderStatusTimeline`, `SafeImage` fallback, and Escape-key gallery lightbox.
- **Self-Order Kiosk (`src/customer/KioskPage.tsx`)**: Upgraded to `>=52px` portrait touch targets, added multi-variant Portion Picker `<ModalDialog>`, and implemented PII-safe `resetKioskSession()` clearing cart, guest name/phone, and table selection on manual Reset and 60-second idle timeout.
- **Central Admin ERP, Dashboard, POS Billing, KDS & Master Modules** (`src/admin/*.tsx`): Reorganized Admin sidebar into 5 enterprise RBAC groups preserving `anyPerm` gating, added `<Breadcrumb>` and `<MobileBottomNav>`, upgraded Dashboard with `KpiCard`/`ChartContainer`/`Tabs`, upgraded POS with multi-variant Portion Picker `<ModalDialog>`, client-session Hold/Recall bar, and `>=44px` buttons, upgraded KDS to high-contrast semantic lanes (`#1D4ED8`/`#B45309`/`#166534`) + `#B91C1C` urgent >10m alert and `>=42px` buttons, removed static "POS Online"/"Kitchen Online" pills, and normalized `237` legacy hex values across Catalog, Supply Chain, and Operations modules (`0` legacy hex codes remain in `src/`).

### Fixed
- **`DEF-003` (Closed)**: Replaced browser-blocking `window.prompt` refund dialog in `OrdersAndKdsModules.tsx` with accessible iframe-safe `<ConfirmationDialog>` (`0` `window.alert`/`confirm`/`prompt` calls remain in `src/`).
- **`DEF-004` (Closed)**: Added Kiosk multi-variant Portion Picker modal and PII-safe automatic 60s idle & manual session reset in `KioskPage.tsx`.
- **`DEF-002` (Improved)**: Added working multi-variant Portion Picker and honest client-session Hold/Recall bar in `PosBillingModule.tsx` (server-persisted Hold/Split & ESC/POS bridge remain Phase 004).

### Verified (Zero Backend/Data Regressions)
- Passed `vite build` (`74.51 KB` CSS, `1,408.24 KB` JS) and `tsc --noEmit` with zero errors.
- Passed `18/18` live HTML routes HTTP `200`, `4/4` static assets HTTP `200`, `4/4` unauthenticated Admin API HTTP `401` checks, intact 29-page INR catalog (`22` categories, `154` products, `82` variants, `18` combos, `8` tables), `0%` tax quote calculation, and Delivery HTTP `400` server guard (pre-existing `DEF-001` documented unchanged for Phase 004).

---

## [Phase 002 — Governance, Specialist Agents & Project Protection] — 2026-12-08
**Local Recovery Checkpoint Tag**: `711-cafe-erp-phase-02-foundation`

### Added
- **40 Portable Specialist Agent Profiles (`A01`–`A40`)** across Departments A–E stored in `/agents/specialists/A01-*.md` through `A40-*.md` with YAML frontmatter and all 14 mandatory fields, plus `/agents/manifest.json` (ready for future migration to Google Antigravity).
- **6 Mandatory Cross-Department Control Functions**: `A03` (Master Monitoring), `A34` (Functional Verification), `A02` (Architecture Compliance), `A35` (Independent Audit), `A18` (Integration), `A40` (Release Gate).
- **Centralized Design-Token Specification**: `/design-tokens/tokens.json` locking the exact approved brand palette (`#321508`, `#652900`, `#A65B26`, `#D99A58`, `#F5DCC0`, `#FFF5E9`, `#FFFFFF`), semantic colors, typography, radius, and touch targets, paired with `/docs/DESIGN_SYSTEM.md` (including 16-component Phase 003 standardization roadmap).
- **Complete 22-Document Project Governance Suite**:
  - Updated `/AGENTS.md` with permanent Master Protection Rules, execution mode honesty (`sequential_instruction_driven`), and security/data invariants.
  - Added `/docs/PROJECT_BASELINE.md`, `/docs/SCOPE_OF_WORK.md`, `/docs/ARCHITECTURE.md`, `/docs/AGENT_REGISTRY.md`, `/docs/AGENT_RESPONSIBILITIES.md`, `/docs/AGENT_COORDINATION.md`, `/docs/MODULE_OWNERSHIP.md`, `/docs/MODULE_DEPENDENCIES.md`, `/docs/DESIGN_SYSTEM.md`, `/docs/MENU_DATA_POLICY.md`, `/docs/DEVELOPMENT_ROADMAP.md`, `/docs/TASK_REGISTRY.md`, `/docs/FEATURE_STATUS_MATRIX.md`, `/docs/DEVELOPMENT_STATUS.md`, `/docs/ACCEPTANCE_CRITERIA.md`, `/docs/TEST_RESULTS.md`, `/docs/SECURITY_POLICY.md`, `/docs/RISK_REGISTER.md`, `/docs/DECISION_LOG.md`, `/docs/MIGRATION_PLAN.md`, and `/docs/CHANGELOG.md`.
- **Local Git Repository & Recovery Tag**: Initialized clean local Git repository (no external push, zero secrets tracked) and created annotated recovery tag `711-cafe-erp-phase-02-foundation`.

### Verified (Zero Code Regressions)
- Preserved all existing application source code (`src/`, `server.ts`), database tables (`66`), original 29-page menu catalog (`22` categories, `154` products, `82` variants, `18` combos), routes, and assets untouched.
- Passed `vite build`, `tsc --noEmit`, all `12` HTML route HTTP `200` checks, `4` static brand/PDF/QR asset checks, `4` unauthenticated admin HTTP `401` checks, and live INR paise quote calculation.
- Documented pre-existing `DEF-001` (`service-channels` `delivery.isEnabled` display flag mismatch despite server-side HTTP `400` checkout guard) plus `DEF-002` and `DEF-003` UI-only placeholders honestly in `docs/TEST_RESULTS.md`.

---

## [Pre-Phase 002 — Approved UI Reference Alignment] — 2026-12-08
### Changed
- Aligned visual surfaces across Customer Storefront, Mobile QR Menu, Self-Order Kiosk (`/kiosk/`), Counter POS (`PosBillingModule.tsx`), 4-Column Chevron KDS (`OrdersAndKdsModules.tsx`), and Admin ERP to the owner-supplied Roasted Espresso, Warm Caramel, and Cream reference mockups without altering backend architecture or menu pricing.

---

## [Phase 001 — Existing Website Restoration & Cloud SQL ERP Foundation] — 2026-12-08
### Added
- Imported original Seven Eleven Café & Chinese website assets, 29-page menu PDF, brand logo, hero imagery, and complete `22`-category / `154`-product / `82`-variant / `18`-combo INR catalog from `sevenelevencafe01-stack/CAFE-ERP-1.0`.
- Provisioned Cloud SQL PostgreSQL (`66` Drizzle tables), Express + Vite runtime on port `3000`, Firebase Auth + 8-role PostgreSQL RBAC, real-time WebSocket KDS, and initial 12 operational/audit documents (`docs/01-*`–`docs/12-*`, `PROJECT_STATUS.md`, `QA_REPORT.md`).


## [1.5.0] — Phase 005: Customer Website, Digital Food Commerce, PWA & Online Ordering (2026-12-08)
- **Database (Non-Destructive)**: Added `customer_accounts`, `customer_sessions`, `customer_favorites`, `payment_attempts`, `qr_redirects`, `website_sections` and additive nullable columns on `stores`, `customer_addresses`, and `orders`.
- **Backend APIs**: Added `/api/v1/public/customer/*` account suite, `/api/v1/public/branches`, `/api/v1/public/cms/sections`, `/api/v1/public/payments/methods`, `/api/v1/public/payments/webhook/:provider`, `/api/v1/public/cart/revalidate`, `/api/v1/admin/website/*`, `/api/v1/admin/qr-redirects`, `/qr/:code`, `/robots.txt`, and `/sitemap.xml`.
- **Customer Storefront**: Added dedicated `/product/:slug` PDP, `/offers/`, `/locate-us/`, `/branch/:slug`, `/faq/`, `/account/` portal, `/terms/`, `/refund-policy/`, `/delivery-policy/`, branded 404 & Error Boundary, Original 17-Page Menu Card poster viewer, dynamic CMS homepage sections, and checkout account pre-fill + honest payment matrix.
- **Admin CMS**: Upgraded `CmsAndHeroModule` to 4 tabs (Hero Slider, Homepage Sections, Permanent QRs, Pages & Store Links).
- **PWA & SEO**: Configured `vite-plugin-pwa`, generated 4 PNG brand icons, added `PWAInstallButton` & `OfflineIndicator`, route-level SEO + `Product`/`BreadcrumbList`/`Restaurant` JSON-LD, and zero-PII commerce analytics hooks.
- **Local Git Tag**: `711-cafe-erp-phase-05-customer-commerce`.
