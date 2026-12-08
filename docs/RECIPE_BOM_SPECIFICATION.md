# Recipe, Bill of Materials (BOM) & Unit Conversion Specification — 7/11 Café Digital ERP 1.0 (Phase 004 / T408–T410)

> Owned by **A25 (Inventory, Recipe & BOM Specialist)** and **A17 (Database Architect)**.
> **Implementation**: `/src/db/schema.ts`, `/src/server/services/costingEngine.ts`, `/src/server/routes/adminMenuErpRoutes.ts`, `/src/admin/RecipeCostingSopModule.tsx`

## 1. Strict Separation: Customer Ingredients vs. Confidential Raw Materials

| Layer | Tables | Visibility | Purpose |
| --- | --- | --- | --- |
| **Customer-Facing Ingredients** | `ingredients`, `product_ingredients` | Public menu / allergen disclosure (when marked customer-visible) | Allergen tags, highlight ingredients (e.g., *Fresh Paneer*, *Arabica Coffee*), dietary disclosure |
| **Confidential Raw Materials & BOM** | `raw_materials`, `recipes`, `recipe_versions`, `recipe_ingredients` | Strict Admin RBAC (`recipes:read`, `costing:read`, `inventory:read`) | Exact gram/ml quantities, sub-recipes, wastage %, supplier rates, food-costing & future inventory deduction |

## 2. Units of Measurement & Safe Conversion Graph (`convertQuantity`)

- **Seeded Authoritative Units (`8`)**: `kg`, `g`, `L`, `ml`, `pcs`, `pkt`, `bottle`, `tray` plus standard conversions (`1 kg = 1000 g`, `1 L = 1000 ml`).
- **Conversion Algorithm**: Undirected weighted BFS up to 3 hops supporting exact match, direct conversion, inverse conversion (`1 / multiplier`), and multi-hop weight/volume paths.
- **Strict Rejection Policy**: Incompatible dimension pairs (e.g., `kg → ml` without an explicit material-specific density conversion) return `{ ok: false, error: "Incompatible units..." }` and force recipe costing to `COST_INCOMPLETE` rather than silently guessing or returning `0`.

## 3. Versioned Recipe & Sub-Recipe BOM Rules

1. **Product & Variant Independence**: Every product variant (e.g., `Half` vs `Full`) can bind to its own independent recipe version. The engine **never assumes `Full = 2× Half`**.
2. **Sub-Recipes (Semi-Finished Bases)**: Recipes may reference another recipe (`sub_recipe_id`) for sauces, gravies, doughs, or marinades.
3. **Circular Sub-Recipe Prevention (`detectCircularSubRecipe`)**: DFS cycle detection runs before every recipe save and during recursive cost traversal, rejecting direct (`A → A`) and transitive (`A → B → A`) loops with HTTP `400`.
4. **Governance & Approval Workflow**:
   - All newly created, edited, or Excel-imported recipes enter as **`draft`** (`status = 'draft'`, incrementing `version_number`).
   - Only users holding `recipes:approve` (Owner / Super Admin / authorized Chef Supervisor) can transition a recipe version to **`approved`** (automatically superseding the previous active version).
   - Unapproved drafts never drive live stock deductions.
5. **Non-Fabrication Status**: Zero recipes or raw-material gram weights were fabricated during Phase 004. The ERP engine, APIs, UI, and approval queue are ready for owner/chef data entry.
