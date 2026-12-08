# Website CMS Specification — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Admin CMS Control Surface
Located in Admin ERP under **Website CMS & Hero** (`src/admin/OperationsAndSettingsModules.tsx` -> `CmsAndHeroModule`), protected by Firebase Auth + `cms:manage` RBAC permission and backed by `/api/v1/admin/website/*` and `/api/v1/admin/qr-redirects`:

1. **Hero Slider**: Create, publish, and toggle live homepage image/video hero slides (`hero_slides` table).
2. **Homepage Sections (`website_sections`)**: Reorder (`displayOrder`), toggle visibility (`isVisible`), and switch between `draft` and `published` states for the 6 storefront sections:
   - `hero`
   - `ordering_modes`
   - `categories`
   - `combos`
   - `featured_products`
   - `visit_us`
3. **Permanent QR Manager (`qr_redirects`)**: Create, toggle active/disabled, inspect scan counters, and preview printable QR codes for General Menu, Branch, Table, Google Review, and Campaign QRs.
4. **Policy Pages, FAQ & Store Links**: Edit structured JSON content for `terms`, `refund-policy`, `delivery-policy`, and `faq` (`cms_pages`), plus update safe `googleBusinessUrl`, `googleReviewUrl`, and optional `analyticsConfigJson` (GA4 Measurement ID) on the `stores` record.

## 2. Governance & Audit Trail
- Every CMS write action logs an immutable row to `audit_logs` (`actorUserId`, `action`, `entityType`, `entityId`, `afterJson`).
- Legal policy drafts (`terms`, `refund-policy`, `delivery-policy`) explicitly display an amber `DRAFT POLICY — Pending owner and legal review` banner on the storefront until finalized by the owner.
