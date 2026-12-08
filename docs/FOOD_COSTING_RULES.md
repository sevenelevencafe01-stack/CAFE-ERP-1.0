# Automated Food Costing & Profitability Rules — 7/11 Café Digital ERP 1.0 (Phase 004 / T412–T413)

> Owned by **A25 (Recipe & BOM Specialist)** and **A27 (Finance & Accounting Specialist)**.
> **Engine**: `/src/server/services/costingEngine.ts`

## 1. Decimal-Safe Arithmetic Standard

All monetary and recipe cost computations execute using **BigInt micro-paise arithmetic** (`1 paise = 10,000 micro-paise`, `MICRO_SCALE = 10_000n`) with deterministic half-up rounding (`roundHalfUpDivide`). This prevents JavaScript IEEE-754 floating-point drift and avoids sub-paise truncation (e.g., `₹0.40/g` or `₹200/kg` = `20 paise/g`).

## 2. Core Costing Formulas

1. **Raw Material Consumption Unit Cost**:
   - Preferred: `purchase_rate_paise / conversion_factor` (in micro-paise) whenever `purchase_rate_paise > 0` and `conversion_factor > 0`.
   - Fallback: `cost_per_consumption_unit_paise` if explicitly set `> 0`.
2. **Line Cost (with Line Wastage Allowance)**:
   - `line_cost = converted_qty × unit_cost × (1 + line_wastage_bps / 10,000)`
3. **Recipe Batch & Per-Serving Cost**:
   - `wastage_adjusted_batch_cost = sum(line_costs) × (1 + recipe_wastage_bps / 10,000)`
   - `unit_recipe_cost = wastage_adjusted_batch_cost / yield_qty`
4. **Product Profitability**:
   - `net_selling_price`: equals `selling_price_paise` when tax-exclusive or `tax_rate_bps = 0`; when `tax_inclusive = true` and `tax_rate_bps > 0`, extracted via `selling_price × 10,000 / (10,000 + tax_rate_bps)`.
   - `total_product_cost = ingredient_cost + packaging_cost + variable_cost`
   - `gross_profit = net_selling_price - total_product_cost`
   - `food_cost_pct = (total_product_cost / net_selling_price) × 100`
   - `gross_margin_pct = (gross_profit / net_selling_price) × 100`
   - `is_low_margin_alert = gross_margin_pct < target_margin_pct`
5. **Combo Profitability (`calculateComboCosting`)**:
   - `total_combo_cost = sum(component_unit_cost × component_qty) + combo_packaging_cost`
   - Evaluates against `combo.offer_price_paise`.

## 3. Mandatory Safety Invariants

| Condition | Enforced System Behavior |
| --- | --- |
| Missing recipe, empty lines, zero raw-material cost, or incompatible unit conversion | Returns **`costStatus: 'COST_INCOMPLETE'`** with explicit `missingReasons[]` and `null` cost/margin fields — **never silently reports `₹0.00` cost or `100%` margin**. |
| Zero selling price (`sellingPricePaise === 0`) | Returns `foodCostPct: null`, `grossMarginPct: null` — **never `NaN` or `Infinity`**; flags `isLowMarginAlert: true` when `totalProductCostPaise > 0`. |
| Missing component recipe inside a Combo | Marks entire combo **`COST_INCOMPLETE`** with the specific incomplete component name(s). |
| Public API Exposure | Costing endpoints require `costing:read` RBAC; public routes never query or serialize any cost or margin field. |
