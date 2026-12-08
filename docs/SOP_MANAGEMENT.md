# Preparation SOP Management & Kitchen Integration — 7/11 Café Digital ERP 1.0 (Phase 004 / T411, T415)

> Owned by **A24 (KDS & Kitchen Operations Specialist)**, **A25 (Recipe & BOM Specialist)**, and **A33 (Cybersecurity Architect)**.
> **Implementation**: `/src/db/schema.ts` (`preparation_sops`, `sop_versions`, `sop_steps`), `/src/server/routes/adminMenuErpRoutes.ts`, `/src/admin/RecipeCostingSopModule.tsx`, `/src/admin/OrdersAndKdsModules.tsx`

## 1. Data Model & Versioning

- **`preparation_sops`**: Links a master SOP record to a `product_id` (and optional `variant_id`) and `store_id`.
- **`sop_versions`**: Immutable version records (`version_number`, `status`: `draft` | `pending_approval` | `approved` | `archived`, `is_ai_draft`, `equipment_notes`, `plating_notes`, `quality_checks`, `prep_time_minutes`, `cook_time_minutes`, `temperature_notes`, `approved_by_user_id`, `approved_at`).
- **`sop_steps`**: Ordered step-by-step preparation checklist (`step_number`, `title`, `instruction`, `duration_seconds`, `critical_control_point`, `media_url`).

## 2. Governance & Safety Controls

1. **Approval Gate**: Only **`approved`** SOP versions are exposed to kitchen staff via `GET /api/v1/admin/kds/sops`. Draft, unapproved, or archived SOPs remain hidden from live kitchen displays.
2. **AI-Draft Disclosure Banner**: Any SOP version flagged `is_ai_draft = true` displays a prominent amber warning banner in `RecipeCostingSopModule.tsx` requiring chef/owner physical verification before approval.
3. **Zero Cost / Pricing Exposure on KDS**: `GET /api/v1/admin/kds/sops` returns strictly preparation steps, equipment, temperature, plating, and quality-check data — **zero** selling prices, raw-material costs, margins, or customer PII.
4. **Printable Kitchen Sheet**: `RecipeCostingSopModule.tsx` supports clean A4 browser printing of approved SOP sheets (`window.print()` under `@media print` rules defined in `src/index.css`).

## 3. Live KDS Integration (`OrdersAndKdsModules.tsx`)

- Added **"View Approved SOPs"** button in the `KdsModule` header opening a high-contrast, read-only modal searchable by dish name.
- Kitchen staff can inspect approved step-by-step instructions, timings, critical control points, and plating guidance directly from the KDS tablet without switching modules or viewing financial data.
