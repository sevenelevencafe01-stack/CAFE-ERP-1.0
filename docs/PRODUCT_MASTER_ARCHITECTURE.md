# Central Product Master & Multi-Branch Catalog Architecture — 7/11 Café Digital ERP 1.0 (Phase 004 / T402–T404, T414–T415)

> Owned by **A02 (Enterprise Solution Architect)**, **A12 (Menu Data Specialist)**, and **A17 (Database Architect)**.

## 1. Single Source of Truth Architecture

All selling channels — Public Website, Digital Menu, QR Table Ordering, Self-Order Kiosk, Counter POS, Kitchen Display (KDS), Cart/Checkout Quoting, and Future Mobile/TV Displays — read from the same Cloud SQL PostgreSQL product master (`76` total tables after Phase 004's `10` additive catalog/BOM/SOP/import tables).

### Hierarchy
```
Store / Branch (stores)
 └── Menu Sections (menu_sections) [5 seeded sections]
      └── Categories (categories, optional parent_id) [22 preserved categories]
           └── Products (products) [154 preserved products]
                ├── Product Variants (product_variants) [82 preserved variants]
                ├── Product Images (product_images)
                ├── Add-on Groups & Add-ons (addon_groups, addons, product_addon_groups)
                ├── Customer-Facing Ingredients & Allergens (ingredients, product_ingredients)
                ├── Branch Price Overrides (branch_prices)
                ├── Branch Availability Overrides (branch_product_availability)
                ├── Recipes / BOM (recipes, recipe_versions, recipe_ingredients)
                └── Preparation SOPs (preparation_sops, sop_versions, sop_steps)
```

## 2. 6-Tier Deterministic Branch Pricing Precedence (`resolveEffectivePrice`)

Implemented in `/src/server/services/catalogSyncService.ts` and enforced in server-side quoting (`orderEngine.ts`):
1. **`branch_variant_channel`**: Active `branch_prices` row matching `(storeId, productId, variantId, channel)` within `[effectiveFrom, effectiveTo]`.
2. **`branch_variant_all`**: Active `branch_prices` row matching `(storeId, productId, variantId, 'all')`.
3. **`branch_product_channel`**: Active `branch_prices` row matching `(storeId, productId, null, channel)` (for non-variant items).
4. **`branch_product_all`**: Active `branch_prices` row matching `(storeId, productId, null, 'all')`.
5. **`central_variant_channel` → `central_variant_base`**: Central variant channel price (if `channelPricingEnabled`) else `product_variants.price_paise`.
6. **`central_product_channel` → `central_product_base`**: Central product channel price (if `channelPricingEnabled`) else `products.selling_price_paise`.

## 3. Public Data Sanitization & Safe Delete Guards

- **Confidential Cost Isolation (`sanitizePublicProduct`)**: Public endpoints (`/api/v1/public/products`, `/api/v1/public/combos`) strip `packagingCostPaise`, `variableCostPaise`, `targetMarginBps`, and never join recipe cost or supplier rate columns. Verified `0` cost leaks across all `154` live public products.
- **Safe Archive/Delete Guard**: Products referenced by historical orders or active combos cannot be hard-deleted; they are soft-archived (`is_archived = true`, `is_active = false`) to preserve accounting and order history integrity.
- **Category Delete Guard**: Categories containing active products cannot be deleted until products are reassigned or archived.
- **Real-Time Catalog Synchronization**: Any product, variant, price, combo, branch override, or bulk import mutation emits `catalog:updated` on the WebSocket `public` channel. `CartCheckoutPages.tsx` subscribes to `catalog:updated`, automatically re-quotes the active cart against the server, and renders an amber live price-change notice banner whenever server prices change mid-session.

## 4. Admin ERP UI Architecture (`MenuManagementModule.tsx`)
- **7 Sub-Tabs**: `Menu Dashboard` (with Reconciliation Audit), `Sections & Categories`, `All Products` (with Bulk Action Bar, Dry-Run Price Adjuster, and **10-Tab Create/Edit Product Modal with Unsaved Changes Confirmation Guard**), `Media Library`, `Combos & Add-ons`, `Branch Pricing`, and `Excel Import / Export`.
