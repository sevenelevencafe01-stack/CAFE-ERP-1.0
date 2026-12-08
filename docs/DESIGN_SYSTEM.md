# Design System & Component Library — 7/11 Café Digital ERP 1.0

> Governed by **Creative Director (`A06`)**, **Design System Architect (`A07`)**, and **Accessibility Auditor (`A13`)**.
> **Status**: **Phase 003 Implemented** (`design-tokens/tokens.json` v`1.0.0-phase-03`, `src/index.css`, and `src/components/ui/*` live across all web, QR, kiosk, POS, KDS, and ERP surfaces).

---

## 1. Permanent Brand Identity
- **Brand Name:** `7/11 Café — Seven Eleven` (`Seven Eleven Café & Chinese`, Baner, Pune – 411045)
- **Approved Visual System:** Premium Warm Café Commerce & Enterprise QSR ERP — Espresso Brown, Coffee Brown, Copper, Caramel, Warm Beige, Ivory Cream, crisp White workspaces, original brand logo (`/assets/images/brand/logo.webp`), authentic food photography (`/assets/images/food/*.webp`, `/assets/images/hero/*.webp`), and strict INR (`₹`) pricing.

---

## 2. Implemented Design Tokens (`design-tokens/tokens.json` & `src/index.css`)

### A. Brand & Surface Tokens
| Token Name | CSS Variable | Hex | Usage | Contrast / WCAG 2.2 AA Note |
| --- | --- | --- | --- | --- |
| **Espresso Dark** | `--brand-espresso` | `#321508` | Headers, dark chrome, ERP sidebar, footer, primary dark ink | WCAG AAA (`>14:1`) on `#FFF5E9` and `#FFFFFF` |
| **Coffee Primary** | `--brand-coffee` | `#652900` | Primary CTAs, active tabs/filters, key brand actions | WCAG AAA (`>10:1`) with `#FFFFFF` text |
| **Coffee Hover** | `--brand-coffee-hover` | `#4E1F00` | Hover/active state for primary CTAs & POS sub-bar | WCAG AAA with `#FFFFFF` text |
| **Copper Accent** | `--brand-copper` | `#A65B26` | Active sidebar highlight, chart accents, secondary brand links | Use `#FFFFFF` on fills; AA on large labels |
| **Caramel Accent** | `--brand-caramel` | `#D99A58` | Heritage gold/caramel icons & highlights on `#321508` dark chrome | Pair with `#321508` ink on light badges |
| **Warm Beige** | `--surface-beige` | `#F5DCC0` | Category tiles, table header tint, quantity steppers, secondary pills | Pair with `#321508` primary ink |
| **Ivory Cream** | `--surface-ivory` | `#FFF5E9` | Global page canvas and glare-free ERP workspace background | Glare-free for 8+ hour shifts |
| **Pure White** | `--surface-white` | `#FFFFFF` | Cards, form inputs, modals, print-safe bills/KOTs | Crisp contrast with `#E7CEB5` border |
| **Primary Text** | `--text-primary` | `#321508` | Display headings, body text, tabular INR currency | Consistent across all platforms |
| **Secondary Text** | `--text-secondary` | `#795548` | Metadata, helper text, muted timestamps, category subtitles | WCAG AA (`>=4.8:1`) on `#FFFFFF` and `#FFF5E9` |
| **Subtle Border** | `--border-subtle` | `#E7CEB5` | Card strokes, dividers, input borders, table rules | Clean single-elevation structure |

### B. Semantic Operational Colors (Never Replaced with Brand Brown)
| Semantic Role | Foreground | Background | Border | Mandatory Non-Color Pairing |
| --- | --- | --- | --- | --- |
| **Success** | `#166534` | `#ECFDF3` | `#BBF7D0` | `CheckCircle2` icon + text label (`Veg`, `Paid`, `Ready`, `Completed`, `Available`) |
| **Warning** | `#B45309` | `#FFFBEB` | `#FDE68A` | `AlertTriangle` icon + text label (`Preparing`, `Unpaid`, `Low Stock`, `Egg`) |
| **Error** | `#B91C1C` | `#FEF2F2` | `#FECACA` | `XCircle` / Triangle icon + text label (`Urgent`, `Overdue`, `Cancelled`, `Non-Veg`) |
| **Info** | `#1D4ED8` | `#EFF6FF` | `#BFDBFE` | `Info` icon + text label (`New Order`, `Sync`, `Held Session`, `Draft`) |

### C. Typography, Spacing, Radii & Breakpoints
- **Fonts**: `Playfair Display` (Display/Editorial headings), `Plus Jakarta Sans` (UI/body, `Inter` fallback), `JetBrains Mono` (order numbers, tracking tokens, SKU codes).
- **Numeric Discipline**: `.tabular-nums` applied on all INR (`₹`) prices, quantities, timers, KPI values, and financial columns.
- **8-Point Spacing Scale**: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `64px`.
- **Breakpoints**: `360px` (Small Mobile), `390px` (Standard Mobile), `768px` (Tablet), `1024px` (Small Desktop / Landscape Tablet), `1366px` (POS / Standard Laptop), `1440px` (Desktop), `1920px` (Full HD / KDS / TV Board).
- **Touch Targets**: `>=40px` standard web inputs/buttons, `>=44px` mobile & POS touch targets, `>=52px–56px` Kiosk primary controls.
- **Accessibility**: Global `:focus-visible` `2px solid #A65B26` ring + `prefers-reduced-motion: reduce` support + skip-to-content links in both Customer & Admin layouts.

---

## 3. Implemented Shared UI Component Library (`src/components/ui/`)

All reusable primitives are exported cleanly from `/src/components/ui/index.ts`:

| File | Exported Components | Key Capabilities & States |
| --- | --- | --- |
| `Button.tsx` | `Button`, `IconButton` | `primary`, `secondary`, `outline`, `ghost`, `danger`, `success`, `creamGold`; `sm/md/lg`; `loading` spinner + `aria-busy`; disabled & focus-visible states |
| `FormControls.tsx` | `TextInput`, `NumberInput`, `SearchField`, `SelectDropdown`, `DatePicker`, `Checkbox`, `RadioButton`, `ToggleSwitch` | Auto `useId()` `htmlFor`/`id` wiring, `aria-invalid`, error/hint slots, tabular numeric inputs, clearable search |
| `DataDisplay.tsx` | `StatusBadge`, `resolveOrderTone`, `DietaryIndicator`, `CurrencyFormatter`, `QuantitySelector`, `KpiCard`, `CategoryCard`, `ChartContainer`, `DataTable`, `Pagination`, `FilterPanel`, `Breadcrumb`, `Tabs`, `OrderStatusTimeline`, `resolveOrderStage` | Non-color-only semantic badges & FSSAI Veg/Non-Veg/Egg shapes, INR paise formatter, sortable responsive data table, ARIA tablist, 4-stage live kitchen timeline |
| `Overlays.tsx` | `ModalDialog`, `ConfirmationDialog`, `Drawer`, `ToastProvider`, `useToast`, `Tooltip`, `ImageUploader` | `Escape` key close, `role="dialog"`, `aria-modal="true"`, iframe-safe `ConfirmationDialog` (replaced all `window.prompt`), polite `aria-live` toasts |
| `FeedbackStates.tsx` | `LoadingSkeleton`, `EmptyState`, `ErrorState`, `SafeImage` | Card/Row/KPI shimmer skeletons, actionable empty/error recovery cards, resilient zero-broken-image fallback (`SafeImage`) |
| `NavigationPrimitives.tsx` | `MobileBottomNav` | Ergonomic thumb-zone sticky navigation with active state, badge counter, and safe-area padding |

---

## 4. Customer Token Display & Digital Menu Board Specification (Phase 004 TV Spec)

> **Honest Scope Disclosure**: Dedicated `/token-display/` TV screen is scheduled for **Phase 004 (`TSK-011`)** alongside multi-station KDS routing. No fake token data is displayed in Phase 003.

- **Target Displays**: `1920×1080` (Full HD) and `3840×2160` (4K) landscape counter TVs (readable from `4m–8m` distance).
- **Layout Split**:
  - **Top Brand Header (`96px`)**: `#321508` Espresso chrome with `/assets/images/brand/logo.webp`, outlet title (`Seven Eleven Café & Chinese — Baner`), and live IST clock.
  - **Left Column (`45%` — Preparing)**: `#FFF5E9` panel with `#B45309` Amber header (`PREPARING`) and `72px` bold `tabular-nums` token chips (`T-104`, `T-105`).
  - **Right Column (`55%` — Now Serving / Ready)**: `#ECFDF3` high-contrast zone with `#166534` Success header (`READY FOR PICKUP`) and `96px` bold token callouts with subtle highlight animation on newly promoted tokens.
  - **Optional Digital Menu Board Mode**: Rotating split-screen showcase featuring verified Baner Value Combos (`₹` INR only) and Digital Menu QR (`/assets/qr/digital-menu-qr.png`).
- **Privacy & Security Rule**: Strictly zero customer names, phone numbers, addresses, or billing totals shown on public TV displays.
- **Audio & Real-Time Rule**: Live WebSocket `/ws` updates triggered directly by KDS `ready` / `collected` transitions with optional chime toggle.

---

## 5. Mobile Applications (Flutter) Design System Specification (Phase 007 Spec)

> **Honest Scope Disclosure**: Native Flutter applications (Customer, Staff/Captain, Delivery) are scheduled for **Phase 007 (`TSK-021`)**. All color, typography, spacing, and component tokens in `/design-tokens/tokens.json` are structured for direct 1:1 generation into Flutter `ThemeData` (`ColorScheme` + `TextTheme`).

- **Token Parity Mapping (Flutter `ThemeData`)**:
  - `primaryColor`: `Color(0xFF652900)`, `scaffoldBackgroundColor`: `Color(0xFFFFF5E9)`, `cardColor`: `Color(0xFFFFFFFF)`, `colorScheme.secondary`: `Color(0xFFA65B26)`, `colorScheme.tertiary`: `Color(0xFFD99A58)`, `dividerColor`: `Color(0xFFE7CEB5)`.
  - Semantic roles: `success = Color(0xFF166534)`, `warning = Color(0xFFB45309)`, `error = Color(0xFFB91C1C)`, `info = Color(0xFF1D4ED8)`.
- **App-Specific UX Patterns**:
  1. **Customer App**: Sticky bottom navigation (`Home`, `Menu`, `Cart`, `Orders`, `Profile`), thumb-zone quantity steppers (`>=48dp`), horizontal category rail, live WebSocket order timeline, QR scanner for Dine-In tables.
  2. **Staff / Captain App**: High-contrast dark-espresso header, fast table grid, multi-variant portion picker, quick KOT dispatch, offline queue indicator when outlet Wi-Fi drops.
  3. **Delivery Rider App**: Large readable address/landmark card, one-tap Call / Maps navigation, COD collection confirmation dialog, delivery status progression (`Out for Delivery` → `Delivered`).
- **Localization Readiness Note**: No fake language switcher is shown in the live web/kiosk UI; future `en` / `mr` (Marathi) / `hi` (Hindi) localization keys will bind to verified translations in Phase 007.
