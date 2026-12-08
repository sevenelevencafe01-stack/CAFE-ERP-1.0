# 08 — UI/UX Design System Plan

The **7/11 Café Digital ERP 1.0** ecosystem maintains **one unified warm hospitality visual language** across every customer and staff surface—Customer Website (Desktop & Mobile), QR Table Ordering, Self-Ordering Kiosk, Super Admin Dashboard, POS Quick-Service Billing Terminal, and Kitchen Display System (KDS)—aligned with the approved 9-screen Roasted Espresso, Caramel & Warm Cream visual reference suite while preserving all underlying backend, database, RBAC, and offline-settlement architecture unchanged.

## 1. Shared Brand & Semantic Design Tokens

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-espresso-900` | `#2B1408` | Top navbar chrome, Admin left sidebar, Kiosk/KDS header & footer, sticky Cart panel |
| `--color-espresso-800` | `#3D1C0B` | Secondary dark espresso bands, Today's Offers banner, subtle sidebar hover |
| `--color-caramel-600` | `#6B2D0E` | Primary action buttons (`Add to Cart`, `+ Add`), active category tiles, Total Payable bar |
| `--color-caramel-400` | `#9C5121` | Active sidebar navigation highlight, chart accents, warm borders |
| `--color-gold-cta-start` / `end` | `#F7E3B5` → `#ECC67E` | Butter-gold primary CTAs on dark backgrounds (`Order Now`, `View Menu`, `Proceed to Checkout`, POS `Cash`/`UPI` keys) |
| `--color-gold-display` | `#F6CF8C` | Italic `Playfair Display` hero headlines over dark photography |
| `--color-burgundy-offer` | `#7A1812` | Circular `"Save X%"` discount bursts on combo & meal offer cards |
| `--color-parchment` | `#FAF0E1` | Global page & ERP workspace canvas |
| `--color-cream-card` | `#FFFBF3` | Elevated cards, product tiles, KPI blocks, POS order builder, KDS tickets |
| `--color-tile-warm` | `#F5E6CE` | Inactive category tiles, filter chips, quantity steppers |
| `--color-sand-border` | `#E9D8BE` | Crisp 1px card, input, and table borders |
| `--color-ink-espresso` | `#2D160B` | Primary display and body typography (WCAG AAA on cream) |
| `--color-ink-mocha` | `#7A5B47` | Muted subtitles, metadata, timestamps |
| `--status-success` | `#1E7E46` | Veg marker, Ready/Completed status, Active/Online pills, Applied savings |
| `--status-warning` | `#B45309` | Preparing countdown, Low-Stock warning |
| `--status-danger` | `#B91C1C` | Urgent KDS (>10m), Non-Veg marker, Cancelled/Out of Stock |

## 2. Typography Scale
- **Display Headings:** `Playfair Display` (Bold & Italic) — golden italic titles on hero banners (`Café & Chinese Cuisine`, `Digital Menu`, `Welcome to 7/11 Café`) and crisp dark espresso section titles (`Explore Our Menu`, `Today's Offers`).
- **UI & Operational Copy:** `Plus Jakarta Sans` / `DM Sans` — clean single-line labels (`whitespace-nowrap shrink-0`) across navigation, buttons, POS, and Kiosk.
- **Prices, SKUs, Timers & KPIs:** `JetBrains Mono` / `tabular-nums` (`font-variant-numeric: tabular-nums`) in **INR (`₹`)** sourced live from PostgreSQL.

## 3. Multi-Platform Screen Specifications (All 9 Reference Views)

### A. Customer Website Homepage (Desktop & Mobile)
- Deep espresso (`#2B1408`) top header with original `/assets/images/brand/logo.webp`, single-row links (`Home`, `Menu`, `Offers`, `About Us`, `Locate Us`, `Track Order`), subtle `Kiosk` & `Admin` links, and warm cream-gold `Order Now / Cart` pill button.
- Full-bleed atmospheric hero with dark scrim, italic gold `Playfair Display` headline, butter-gold `View Menu →` + outlined `Order Now →`.
- `"— Explore Our Menu —"` visual rounded-square category tile strip (`#F5E6CE`).
- Rich espresso `"Today's Offers"` section with live combo cards and burgundy `"Save X%"` circular badges.
- Featured dishes grid, Baner address + QR menu strip, and dark espresso footer.

### B. Customer Digital Menu — Desktop 3-Column & Mobile QR Table Ordering
- **Desktop:** Compact espresso `"Digital Menu"` hero banner → horizontal visual category bar (`All Menu` active `#6B2D0E`, categories `#F5E6CE`) → 3-column grid:
  1. Left `Filter Menu` card (`Cuisine Type`, `Dietary`, `Price Range` slider, `Clear All`).
  2. Center Search + Sort bar + 3-column cream food cards (`#FFFBF3`) with INR prices and `#6B2D0E` `Add to Cart` buttons.
  3. Right sticky **Dark Espresso `Your Cart (N)` panel** (`#2B1408`) with live line items, Subtotal/Tax/Total, and butter-gold `Proceed to Checkout →`.
- **Mobile (`<768px`) & QR Table View:** Espresso top bar + rounded cream **Table / Ordering Mode bar** (`Table XX | Dine-In · Scan to Order` or `Takeaway`) + Digital Menu mini-hero + rounded search pill + horizontal square category tiles with active pointer + Featured Combo banner + horizontal list cards with left thumbnail and right `+ Add` / `− qty +` stepper.

### C. Product & Combo Customization Modal
- Multi-column cream modal displaying primary photo + gallery thumbnail strip on the left, numbered customization steps (`1. Choose Option`, `2. Add-ons`, `3. Kitchen Note`) in the center, quantity stepper + dark roast `Add to Cart`, and *"Perfect With"* live menu suggestions below.

### D. Mobile & Desktop Cart, Checkout & Live Order Tracking
- Clean rounded `#FFFBF3` cards on `#FAF0E1` parchment: item cards with qty steppers, Promo Code pill + green savings banner, Bill Summary, offline settlement cards (**Pay at Billing Counter / Pay at Pickup Counter / Cash on Delivery** — strictly zero online payment gateway), and Live Order Tracking featuring a dark espresso food header banner, 4-step circular progress indicator (`Confirmed → Preparing → Ready → Served/Completed`), and warm chef-status banner.

### E. Self-Ordering Kiosk Display (`/kiosk/`)
- Frameless full-screen portrait-ready kiosk shell with dark espresso top bar (`7/11 Café | Self-Order Kiosk`, `Exit`), `"Welcome to 7/11 Café"` hero, `"Explore Our Menu"` visual tiles, 4-card `"Popular Picks"` grid with circular brown `+` buttons, `"Bundle & Save"` espresso combo strip, persistent bottom espresso order bar (`My Order (N) | ₹...` + oversized cream-gold `Place Order →`), Dine-In/Takeaway token confirmation, and 60s idle auto-reset.

### F. Super Admin Dashboard & Responsive Mobile Admin ERP
- Deep espresso (`#2B1408` → `#3D1C0B`) left sidebar with warm caramel (`#9C5121`) active item pill, responsive mobile slide-over drawer + bottom quick-nav bar, and `#FAF0E1` warm parchment workspace.
- `"Welcome back"` greeting header with Branch & Date filters, 4 KPI cards with inline SVG sparklines, wide **Sales Analytics** SVG area/line chart (`Sales` / `Orders` / `AOV`) + **Sales by Category** SVG Donut chart, 3-column lower grid (`Recent Orders`, ranked `Popular Items #1–#5`, `Low-Stock Alerts` with progress bars), and bottom espresso **Business Overview** strip.

### G. POS Quick-Service Billing Terminal (`/admin-panel/` → `POS Billing`)
- Espresso top bar with `Outlet`, `Cashier`, live IST clock, and quick view tabs (`Billing | Orders | KDS | Dashboard`).
- Left 60%: Visual category icon tiles, search bar (`F2` shortcut), grid/list toggle, 3-column cream SKU cards with `+ Add` buttons, and bottom keyboard shortcut strip.
- Right 40%: Cream `New Order` card with `Dine In | Takeaway` toggle, table/covers selector, itemized list with thumbnails & steppers, Discount/Promo/Customer buttons, Subtotal/Tax, **Dark Roast `Total Payable ₹...` bar**, and oversized butter-gold **`Cash` & `Counter UPI`** instant order creation + offline manual settlement keys.

### H. Kitchen Display System (KDS) — 4-Column Chevron Pipeline
- Dark espresso KDS topbar (`Kitchen Display System (KDS)`, live IST clock, `Kitchen Online` badge).
- 4-column chevron pipeline (`New Orders`, `Preparing`, `Ready`, `Served`) with warm cream/amber/sienna/espresso arrow headers.
- Sanitized KOT cards (zero financial/customer PII) with `#Order`, `Takeaway`/`Table` pill, live elapsed countdown + progress bar (red `Urgent` highlight >10m), item quantities & kitchen notes, full-width green `Ready` / action buttons, and bottom espresso metrics & action strip (`Active Orders`, `Avg. Prep Time`, `Urgent Orders`, `Ready for Pickup`, `Bump to Ready`, `Mark Served`).
