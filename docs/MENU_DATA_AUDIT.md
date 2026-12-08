# Menu Data Reconciliation Audit — 7/11 Café Digital ERP 1.0 (Phase 004 / T401)

> Audited by **A12 (Menu Data Specialist)**, **A17 (Database Architect)**, and **A35 (Independent Audit Controller)**.
> **Audit Date**: `2026-12-08`

## 1. Authoritative Source Reconciliation Summary

| Artifact / Source | Measured Reality | Status |
| --- | --- | --- |
| Original Menu PDF (`site/assets/documents/cafe-menu.pdf`) | **`17` pages** (`11,513,333` bytes): Page 1 cover + Pages 2–17 menu listings | **Verified** *(corrected earlier narrative reference to "29-page PDF")* |
| Static Dataset (`site/assets/data/menu.json`) | `22` categories, `154` products, `82` variants (across `41` multi-portion products), `18` combos | **Verified** |
| Live Cloud SQL PostgreSQL (`asia-southeast1`) | `5` menu sections, `22` categories, `154` active products, `82` variants, `18` combos, `8` UOM units, `0` delivery zones, `6` existing orders | **1:1 Parity Verified (Zero Data Loss)** |

## 2. Exact Reconciliation Findings

1. **Page Count Clarification (`17` pages, not `29`)**:
   - Direct inspection of `site/assets/documents/cafe-menu.pdf` and `site/assets/data/menu.json` confirms the authoritative Baner printed menu spans **17 pages** (`pages 2–17` contain all menu items). Previous prose referring to a "29-page PDF" was a legacy description; this audit records the verified `17`-page count honestly.
2. **Menu Sections Mapping (`5` Sections → `22` Categories)**:
   - `menu_sections` table backfilled non-destructively with `5` commercial sections (`Café & Beverages`, `Breakfast & Bakery`, `Chinese & Starters`, `Biryani & Mains`, `Combos & Specials`) mapped across all `22` existing categories without modifying category IDs or slugs.
3. **Printed Combo Discount Discrepancy (`1` Preserved Print Fact)**:
   - `Cheese Pizza + Classic Mojito` shows a printed `12%` badge on the café menu versus an exact mathematical savings of `13.04%` (`₹230` combined vs `₹200` combo price). Per the Menu Data Protection Policy, the authoritative selling price (`₹200` / `20000` paise) is preserved untouched and the discrepancy is flagged transparently in the Reconciliation Audit panel (`GET /api/v1/admin/menu/reconciliation`).
4. **Legitimate Similar-Name Pairs Preserved (`4` Pairs)**:
   - Distinct culinary items such as `Veg Wrap` vs `Mix Veg Wrap` and `Veg Manchurian` vs `Veg Manchurian Gravy` are preserved as distinct valid products (not collapsed as duplicates) and protected by the culinary modifier exclusion list in `classifyDuplicateCandidate` (`T406`).
5. **Non-Fabrication Guarantee**:
   - **Zero** fabricated recipes, ingredient weights, purchase costs, stock levels, or menu products were inserted. All `154` products remain cleanly linked to their original INR prices and product images; recipes and raw material costs await owner/chef entry and approval.

## 3. Live API Endpoint
- `GET /api/v1/admin/menu/reconciliation` (RBAC-protected, returns HTTP `401` unauthenticated) provides real-time counts comparing DB records against `site/assets/data/menu.json`, surfacing missing SKUs, missing images, unlinked combos, and printed discrepancy notes.
