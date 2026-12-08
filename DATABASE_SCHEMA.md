# Database Schema — 7/11 Café Digital ERP 1.0

- **Database Engine**: PostgreSQL (Google Cloud SQL `ai-studio-dd5a4755`, region `asia-southeast1`)
- **ORM**: Drizzle ORM (`src/db/schema.ts`, `src/db/drizzle.config.ts`)
- **Monetary Precision**: Integer paise (`BIGINT`) across all product prices, cart calculations, order totals, manual payments, refunds, purchases, inventory average costs, and expenses (`INR`, `Asia/Kolkata`).
- **Total Normalized Tables Verified Live**: `66`

## Core Entity Groups

1. **Identity & 8-Role RBAC (6 tables)**: `stores`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`
2. **Menu Catalog, Pricing & Combos (13 tables)**: `categories`, `products`, `product_images`, `product_variants`, `product_prices`, `price_history`, `addon_groups`, `addons`, `product_addon_groups`, `combos`, `combo_components`, `offers`, `offer_redemptions`
3. **Channels, Dining Tables & Delivery Zones (5 tables)**: `service_channels`, `dining_tables`, `delivery_zones`, `delivery_rate_slabs`, `customers`, `customer_addresses`
4. **Orders, Kitchen Tickets & Offline Billing (12 tables)**: `orders`, `order_items`, `order_item_addons`, `order_discounts`, `order_status_history`, `kitchen_tickets`, `bills`, `bill_order_references`, `payment_modes`, `payments`, `payment_refunds`, `tax_configurations`
5. **Purchases, Inventory & Approved BOM Recipes (19 tables)**: `suppliers`, `units`, `unit_conversions`, `raw_materials`, `inventory_locations`, `purchase_requests`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `supplier_invoices`, `supplier_payments`, `stock_batches`, `stock_movements`, `stock_adjustments`, `wastage_records`, `recipes`, `recipe_versions`, `recipe_ingredients`
6. **Expenses, Website CMS & Audit (10 tables)**: `expense_categories`, `expenses`, `hero_slides`, `cms_pages`, `media_assets`, `seo_metadata`, `audit_logs`, `daily_closings`, `notifications`, `idempotency_keys`
