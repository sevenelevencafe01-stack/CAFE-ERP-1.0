# Original Menu Data Protection Policy — 7/11 Café Digital ERP 1.0

> Governed by **Menu Data and Product Catalog Specialist (`A12`)** and **QSR Domain Specialist (`A05`)**.

## 1. Authoritative Source of Truth
- The approved **29-page printed menu card** (`/public/assets/documents/cafe-menu.pdf`) and verified migrated catalog (`MENU_DATA_AUDIT.md`, `src/db/seed.ts`) are the **sole authoritative initial product catalog**.
- **Verified Preserved Baseline:**
  - `22` categories
  - `154` unique products
  - `82` dual/portion variants
  - `18` value & breakfast combos
  - Primary Commercial Currency: **INR (`₹`)**, stored internally in integer **paise** (`1 INR = 100 paise`).

## 2. Mandatory Supported Catalog & Culinary Schema Attributes
The data architecture (current PostgreSQL schema + target commercial schema) must support all 24 commercial attributes:

| Attribute | Current Schema Support (`src/db/schema.ts`) | Verification / Owner Approval Status |
| --- | --- | --- |
| Menu name | Supported (`categories.menuGroup`) | Verified |
| Category | Supported (`categories`) | Verified (`22` categories) |
| Subcategory | Planned extension / `categories.subtitle` | Target enhancement |
| Product name | Supported (`products.name`) | Verified (`154` products) |
| Product code / SKU | Supported (`products.slug` / `sku`) | Verified slugs; commercial SKU standardization optional |
| Product image | Supported (`product_images`, `primaryImageUrl`) | Verified original WebP assets |
| Description | Supported (`products.description`) | Preserved where verified; empty where unverified |
| Vegetarian / Non-Veg classification | Supported (`products.dietary`: `veg`/`non_veg`/`egg`/`unknown`) | Verified only where unambiguous; `unknown` never fabricated |
| Product variants | Supported (`product_variants`) | Verified (`82` variants) |
| Half portion / Full portion | Supported (`product_variants.label`) | Verified for applicable Chinese/Biryani items |
| Size / Quantity | Supported (`product_variants.label`) | Verified |
| Selling price (INR) | Supported (`sellingPricePaise` / `pricePaise`) | Verified exact menu prices |
| Add-ons | Supported (`addon_groups`, `addons`) | Schema live; owner-approved add-on catalog pending |
| Combo components | Supported (`combos`, `combo_components`, `componentsJson`) | Verified (`18` combos) |
| Ingredients & Raw materials | Supported (`raw_materials`) | Schema live; awaiting real owner stock list |
| Recipe BOM | Supported (`recipes`, `recipe_ingredients`) | Schema live; owner approval required before activation |
| Preparation SOP | Target column extension (`recipes.notes` today) | Pending owner SOP entry |
| Preparation time | Target column extension (`prepTimeMins`) | Pending owner kitchen timing |
| Kitchen station | Target column extension (Café Bar / Chinese Wok / Biryani) | Pending owner station mapping |
| Branch availability | Channel availability live (`availableDineIn`/`Takeaway`/`Delivery`); multi-branch table planned | Single Baner outlet live |
| Active and inactive status | Supported (`isAvailable`, `isActive`) | Verified |

## 3. Strict Anti-Fabrication & Owner Approval Queue
- **NEVER** invent missing product names, prices, ingredients, recipes, SOPs, prep times, or dietary labels.
- **NEVER** copy sample dishes (`Beef Burger`, `Pork Xiao Long Bao`) or currencies (`$`, `RM`) from AI mockup imagery into live data.
- **Unverified Data Requiring Owner Approval (`navgenaiconsultancy@gmail.com`):**
  1. Dietary confirmation for any product currently marked `unknown`.
  2. Real raw material master list, vendor purchase prices, and opening stock quantities.
  3. Authentic recipe BOMs, portion yields, preparation times, and kitchen station assignments.
  4. Commercial add-on groups (e.g., extra cheese, extra pav, Schezwan dip) and their verified INR prices.
