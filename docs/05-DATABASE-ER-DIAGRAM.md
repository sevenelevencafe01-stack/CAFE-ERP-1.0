# 05 — Database ER Diagram & Multi-Branch Data Architecture

**Primary Database:** PostgreSQL 16 (strictly relational, ACID-compliant; **Firebase is never used as the primary database**).

## 1. Core Database Design Standards
1. **Multi-Branch & Franchise Isolation:** Every operational table includes a non-null `branch_id` FK (`branches.id`) and optional `franchise_id` lineage via `branches.franchise_id`. Composite indexes lead with `branch_id` (e.g., `(branch_id, status, placed_at DESC)`).
2. **Exact Integer Monetary Precision:** Every price, discount, tax, delivery fee, payment, refund, GRN cost, expense, and royalty column is stored as `BIGINT` in **paise** (`*_paise`), currency `INR`, timezone `Asia/Kolkata`.
3. **Immutable Financial & Stock Ledgers:** `payments`, `payment_refunds`, `stock_movements`, `loyalty_ledger`, `journal_entries`, and `audit_logs` are append-only. Corrections create explicit reversing/adjustment entries—never destructive updates.
4. **Idempotency & Concurrency:**
   - Orders enforce unique `(branch_id, idempotency_key)` to guarantee zero duplicate orders on retry/double-click.
   - Goods Receipt posting (`goods_receipts.status`) locks the GRN row with `SELECT FOR UPDATE` so a GRN can be posted to `stock_movements` **exactly once**.

## 2. Enterprise Entity Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ FRANCHISES : owns_or_licenses
    FRANCHISES ||--o{ BRANCHES : operates
    ORGANIZATIONS ||--o{ BRANCHES : includes
    USERS ||--o{ USER_BRANCH_ROLES : assigned
    ROLES ||--o{ USER_BRANCH_ROLES : grants
    ROLES ||--o{ ROLE_PERMISSIONS : contains
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : mapped
    BRANCHES ||--o{ USER_BRANCH_ROLES : scopes

    BRANCHES ||--o{ SERVICE_CHANNELS : configures
    BRANCHES ||--o{ DINING_TABLES : has
    BRANCHES ||--o{ DELIVERY_ZONES : defines
    BRANCHES ||--o{ KIOSK_DEVICES : registers
    BRANCHES ||--o{ PERMANENT_QR_CODES : issues
    DINING_TABLES ||--o| PERMANENT_QR_CODES : bound_to
    PERMANENT_QR_CODES ||--o{ QR_SCAN_LOGS : tracks

    ORGANIZATIONS ||--o{ MASTER_CATEGORIES : defines
    MASTER_CATEGORIES ||--o{ MASTER_PRODUCTS : groups
    MASTER_PRODUCTS ||--o{ PRODUCT_IMAGES : has_up_to_3
    MASTER_PRODUCTS ||--o{ PRODUCT_VARIANTS : has
    MASTER_PRODUCTS ||--o{ PRODUCT_ADDON_GROUPS : links
    ADDON_GROUPS ||--o{ ADDONS : contains
    MASTER_PRODUCTS ||--o{ COMBO_COMPONENTS : bundled_in
    COMBOS ||--o{ COMBO_COMPONENTS : includes
    BRANCHES ||--o{ BRANCH_PRODUCT_OVERRIDES : customizes
    MASTER_PRODUCTS ||--o{ BRANCH_PRODUCT_OVERRIDES : overridden_by

    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : saves
    CUSTOMERS ||--o{ ORDERS : places
    CUSTOMERS ||--o{ LOYALTY_LEDGER : earns_redeems
    BRANCHES ||--o{ ORDERS : fulfills
    DINING_TABLES ||--o{ ORDERS : hosts
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDER_ITEMS ||--o{ ORDER_ITEM_ADDONS : includes
    ORDERS ||--o{ ORDER_STATUS_HISTORY : audits
    ORDERS ||--o{ KITCHEN_TICKETS : dispatches_to_kds
    ORDERS ||--o{ BILL_ORDER_REFERENCES : billed_by
    BILLS ||--|{ BILL_ORDER_REFERENCES : consolidates
    BILLS ||--o{ PAYMENTS : settled_by
    PAYMENTS ||--o{ PAYMENT_REFUNDS : reversed_by
    POS_SHIFTS ||--o{ PAYMENTS : reconciles

    MASTER_PRODUCTS ||--o{ RECIPES : formulated_by
    RECIPES ||--|{ RECIPE_VERSIONS : versions
    RECIPE_VERSIONS ||--|{ RECIPE_INGREDIENTS : consumes
    RAW_MATERIALS ||--o{ RECIPE_INGREDIENTS : used_in

    BRANCHES ||--o{ INVENTORY_LOCATIONS : contains
    BRANCHES ||--o{ SUPPLIERS : procures_from
    BRANCHES ||--o{ PURCHASE_ORDERS : raises
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : received_as
    GOODS_RECEIPTS ||--|{ GOODS_RECEIPT_ITEMS : details
    GOODS_RECEIPTS ||--o| SUPPLIER_INVOICES : generates
    RAW_MATERIALS ||--o{ STOCK_BATCHES : tracked_in
    RAW_MATERIALS ||--o{ STOCK_MOVEMENTS : ledger
    BRANCHES ||--o{ WASTAGE_RECORDS : logs

    BRANCHES ||--o{ EXPENSES : incurs
    BRANCHES ||--o{ JOURNAL_ENTRIES : posts
    FRANCHISES ||--o{ ROYALTY_INVOICES : billed
    BRANCHES ||--o{ OFFERS : runs
    OFFERS ||--o{ OFFER_REDEMPTIONS : tracks
    USERS ||--o{ AUDIT_LOGS : triggers
```

## 3. Domain Table Groups Summary (80+ Normalized Tables in Full Ecosystem)
1. **Identity & RBAC:** `users`, `roles`, `permissions`, `role_permissions`, `user_branch_roles`, `api_service_tokens`, `audit_logs`.
2. **Organization & Franchise:** `organizations`, `franchises`, `franchise_agreements`, `franchise_compliance_audits`, `branches`, `branch_operating_hours`, `service_channels`, `dining_tables`, `delivery_zones`, `delivery_rate_slabs`, `kiosk_devices`.
3. **Permanent Dynamic QR:** `permanent_qr_codes` (unique immutable `slug`, `target_type`, `target_url_or_route`, `branch_id`, `table_id`), `qr_scan_logs`.
4. **Central Catalog & Branch Overrides:** `master_categories`, `master_products`, `product_images` (max 3 per product), `product_variants`, `price_books`, `price_history`, `addon_groups`, `addons`, `product_addon_groups`, `combos`, `combo_components`, `branch_product_overrides`.
5. **Ordering, POS & KDS:** `orders`, `order_items`, `order_item_addons`, `order_discounts`, `order_status_history`, `kitchen_stations`, `kitchen_tickets`, `pos_shifts`, `bills`, `bill_order_references`, `payment_modes`, `payments`, `payment_refunds`, `tax_configurations`.
6. **Recipes, Inventory & Procurement:** `units`, `unit_conversions`, `raw_materials`, `recipes`, `recipe_versions` (`draft`/`approved`/`archived`), `recipe_ingredients`, `inventory_locations`, `suppliers`, `purchase_requests`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `supplier_invoices`, `supplier_payments`, `stock_batches`, `stock_movements`, `stock_transfers`, `stock_adjustments`, `wastage_records`.
7. **Accounting, CRM, Loyalty & Marketing:** `chart_of_accounts`, `journal_entries`, `journal_lines`, `expense_categories`, `expenses`, `royalty_invoices`, `daily_closings`, `customers`, `customer_addresses`, `customer_consents`, `loyalty_tiers`, `loyalty_rules`, `loyalty_ledger`, `offers`, `offer_redemptions`, `campaigns`, `notification_logs`.
8. **CMS & SEO:** `hero_slides`, `cms_pages`, `media_assets`, `seo_metadata`.
