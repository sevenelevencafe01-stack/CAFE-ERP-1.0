# Excel Bulk Menu Import & Export Specification — 7/11 Café Digital ERP 1.0 (Phase 004 / T405–T406)

> Maintained by **A12 (Menu Data Specialist)**, **A18 (API & Integration Lead)**, and **A33 (Cybersecurity Architect)**.
> **Implementation Module**: `/src/server/services/excelMenuService.ts`, `/src/server/services/catalogSyncService.ts`, `/src/server/routes/adminMenuErpRoutes.ts`

## 1. Supported Formats & Templates

### A. Full 16-Sheet Enterprise ERP Workbook (`.xlsx`)
Generated via `ExcelJS` (`generateFull16SheetWorkbook`) with frozen espresso headers (`#321508` / `#FFF5E9`), auto-sized columns, and zero macros:
1. `Instructions`
2. `Menu Sections`
3. `Categories`
4. `Products`
5. `Product Variants`
6. `Product Images`
7. `Raw Materials`
8. `Units of Measurement`
9. `Ingredients`
10. `Recipe BOM`
11. `Preparation SOP`
12. `Add-ons`
13. `Combos`
14. `Branch Pricing`
15. `Availability`
16. `Validation Rules`

### B. Simplified Single-Sheet Menu Import Template (`.xlsx` & `.csv`)
Exact **16 columns** (`SIMPLIFIED_COLUMNS`):
`category_name`, `subcategory_name`, `product_code`, `product_name`, `variant_name`, `portion_size`, `regular_price`, `selling_price`, `food_type`, `short_description`, `prep_time_minutes`, `kitchen_station`, `is_available`, `is_featured`, `tags`, `image_filename_or_url`

## 2. 11-Step Dry-Run & Atomic Commit Workflow

1. **Upload & Size/MIME Validation**: Accepts `.xlsx` or `.csv` up to `10 MB` (`MAX_IMPORT_BYTES`). Rejects executable/macro-enabled `.xlsm` files.
2. **Formula-Injection Defense (OWASP)**:
   - On import (`sanitizeCellInput`), cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` have leading formula triggers stripped and are flagged (`hadFormulaPrefix: true`).
   - On export (`sanitizeCellOutput`), any string starting with formula trigger characters is prefixed with a single quote (`'`).
3. **Header & Schema Validation**: Verifies mandatory columns and sheet presence.
4. **Type, Price & Portion Validation**: Converts INR decimals safely to integer `paise`, rejects negative prices, rejects non-positive prep times, and **never auto-computes Full = 2× Half**.
5. **5-Class Duplicate Detection (`classifyDuplicateCandidate`)**:
   - `exact_duplicate`: Same SKU/code or same name + category + variant + identical price → recommended `skip`.
   - `conflicting_record`: Same SKU/code with different name/category, or same item/variant with differing price → recommended `update` or `owner_review`.
   - `different_valid_variant`: Same product name + category with a distinct portion/variant label (e.g., `Half` vs `Full`) → recommended `add_variant`.
   - `possible_duplicate`: Exact name in a different category OR lexical token Jaccard similarity `>= 0.75` within the same category without a distinct culinary modifier → requires `owner_review`.
   - `different_valid_product`: Distinct valid item (protected culinary modifiers: `gravy`, `dry`, `mix`, `paneer`, `cheese`, `indian`, `chicken`, `egg`, `veg`, `schezwan`, `double`, `triple`, `special`, `peri`, `butter`, `masala`, `grilled`, `cold`, `hot`, `iced`) → recommended `create_new`.
6. **Batch Staging**: Stores batch summary in `import_batches` and row-level errors/warnings in `import_validation_errors`.
7. **Dry-Run Preview UI**: Admin reviews creates, updates, skips, conflicts, and `possible_duplicate` decisions per row.
8. **Error CSV Download**: `GET /api/v1/admin/menu/import/batches/:id/errors.csv` exports sanitized row-level validation failures.
9. **Atomic Commit**: `POST /api/v1/admin/menu/import/batches/:id/commit` executes inside a PostgreSQL transaction (`db.transaction`). Any fatal error rolls back the entire batch cleanly.
10. **Recipe/SOP Draft Guard**: Imported Recipes and SOPs always enter as `draft` until explicitly approved by Owner/Supervisor.
11. **Audit Log & Real-Time Broadcast**: Writes an immutable `audit_logs` entry and broadcasts `catalog:updated` over WebSocket so Public Menu, POS, Kiosk, Cart, and Checkout refresh automatically.

## 3. REST API Endpoints (RBAC-Protected)
- `GET /api/v1/admin/menu/templates/:kind` (`full-xlsx` | `simplified-xlsx` | `simplified-csv`)
- `GET /api/v1/admin/menu/export?format=xlsx|csv`
- `POST /api/v1/admin/menu/import/preview`
- `POST /api/v1/admin/menu/import/batches/:id/commit`
- `GET /api/v1/admin/menu/import/batches`
- `GET /api/v1/admin/menu/import/batches/:id/errors.csv`
