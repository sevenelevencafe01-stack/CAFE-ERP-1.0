# Module Ownership Matrix — 7/11 Café Digital ERP 1.0

Every one of the **24 monitored ERP modules** has a single Primary Owner, Supporting Specialists, and Mandatory Reviewers (`A02` Architecture, `A18` Integration, `A34` QA, `A35` Audit, `A40` Release).

| # | Module | Primary Owner | Supporting Specialists | Key Codebase / Doc Paths |
| --- | --- | --- | --- | --- |
| 1 | Public Website | `A08` | `A06`, `A14`, `A15`, `A30` | `src/customer/CustomerLayout.tsx`, `HomePage.tsx`, `StaticContentPages.tsx` |
| 2 | Digital Menu | `A08` | `A12`, `A15`, `A18` | `src/customer/MenuPage.tsx`, `ProductCard.tsx`, `publicRoutes.ts` |
| 3 | Product Master | `A12` | `A15`, `A17`, `A16` | `src/admin/CatalogModules.tsx`, `adminCatalogRoutes.ts`, `src/db/seed.ts` |
| 4 | Customer Ordering | `A23` | `A08`, `A15`, `A18`, `A28` | `src/customer/CartCheckoutPages.tsx`, `OrderTrackingPages.tsx`, `orderEngine.ts` |
| 5 | QR Management | `A22` | `A08`, `A18`, `A37` | `public/assets/qr/*`, `publicRoutes.ts` (`/tables/verify`), `adminOpsRoutes.ts` |
| 6 | Table Management | `A22` | `A09`, `A17`, `A23` | `src/admin/OperationsAndSettingsModules.tsx`, `src/db/schema.ts` (`diningTables`) |
| 7 | Central Admin | `A09` | `A01`, `A15`, `A33` | `src/admin/AdminPortal.tsx`, `DashboardModule.tsx` |
| 8 | Branch Admin | `A32` | `A02`, `A09`, `A17` | `docs/ARCHITECTURE.md`, `docs/MIGRATION_PLAN.md` (Target Multi-Branch) |
| 9 | POS Billing | `A21` | `A11`, `A23`, `A28` | `src/admin/PosBillingModule.tsx`, `adminOpsRoutes.ts` (`/payments`) |
| 10 | Kitchen Display (KDS) | `A24` | `A11`, `A20`, `A33` | `src/admin/OrdersAndKdsModules.tsx` (`KdsModule`), `adminOpsRoutes.ts` (`/kds`) |
| 11 | Token Display | `A24` | `A11`, `A20`, `A15` | `docs/SCOPE_OF_WORK.md`, `docs/TASK_REGISTRY.md` (Pending dedicated display) |
| 12 | Inventory | `A25` | `A17`, `A09`, `A16` | `src/admin/SupplyChainModules.tsx`, `adminSupplyRoutes.ts` |
| 13 | Recipe and BOM | `A25` | `A05`, `A12`, `A17` | `src/admin/SupplyChainModules.tsx`, `adminSupplyRoutes.ts` (`/recipes`) |
| 14 | Procurement | `A26` | `A25`, `A17`, `A27` | `src/admin/SupplyChainModules.tsx` (Suppliers/GRN), `adminSupplyRoutes.ts` |
| 15 | Finance and Accounting | `A27` | `A28`, `A17`, `A04` | `src/admin/OperationsAndSettingsModules.tsx`, `adminOpsRoutes.ts` (`/expenses`, `/reports`) |
| 16 | CRM | `A29` | `A17`, `A23`, `A33` | `src/db/schema.ts` (`customers`), `orderEngine.ts` |
| 17 | Loyalty | `A29` | `A04`, `A17`, `A18` | `docs/MODULE_DEPENDENCIES.md`, `docs/TASK_REGISTRY.md` |
| 18 | Marketing | `A30` | `A06`, `A08`, `A29` | `src/admin/OperationsAndSettingsModules.tsx` (CMS/Hero), `CatalogModules.tsx` (Offers) |
| 19 | Mobile Applications | `A19` | `A10`, `A18`, `A33` | `docs/MIGRATION_PLAN.md` (Flutter Track) |
| 20 | HRMS | `A31` | `A04`, `A17`, `A33` | `src/admin/OperationsAndSettingsModules.tsx` (Staff Users) + Future HRMS |
| 21 | Franchise | `A32` | `A01`, `A02`, `A27` | `docs/MIGRATION_PLAN.md`, `docs/MODULE_DEPENDENCIES.md` |
| 22 | Reports | `A27` | `A09`, `A17`, `A36` | `src/admin/DashboardModule.tsx`, `OperationsAndSettingsModules.tsx` (Reports) |
| 23 | Security | `A33` | `A02`, `A16`, `A35` | `docs/SECURITY_POLICY.md`, `src/middleware/auth.ts`, `src/server/rbac.ts` |
| 24 | Deployment | `A37` | `A38`, `A36`, `A40` | `Dockerfile`, `docker-compose.yml`, `nginx.conf`, `DEPLOYMENT.md`, `scripts/*` |
