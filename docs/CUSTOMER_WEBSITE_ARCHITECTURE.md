# Customer Website Architecture — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Overview
The customer storefront is a responsive, PWA-enabled React + TypeScript single-page application served over Express + Vite with Cloud SQL PostgreSQL backing all live catalog, branch, order, CMS, and customer account data. It preserves the original **7/11 Café (Seven Eleven Café & Chinese, Baner, Pune)** brand identity (`#321508` Deep Espresso, `#FFF5E9` Warm Cream, `#652900` Brand Coffee Brown, `#D99A58` / `#F2C98A` Warm Amber Gold).

## 2. Storefront Route Architecture
| Route | Component | Indexability | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | `HomePage` | Indexable | Dynamic CMS-ordered homepage (Hero Slider, Ordering Modes, 8 Category Tiles, Today's Combos, Popular Picks, Baner Location & QR strip) |
| `/menu/`, `/menu/cafe/`, `/menu/breakfast/`, `/menu/chinese/`, `/menu/biryani/`, `/menu/combos/` | `MenuPage` | Indexable | Full live catalog (154 products, 22 categories), filters, sticky desktop cart, Original 17-Page Menu Card poster viewer, PDF menu link |
| `/product/:slug` | `ProductDetailPage` | Indexable | Dedicated Product Detail Page with gallery, portion variants, add-on groups, prep notes, favorites heart, Buy Now, Breadcrumb + `Product` JSON-LD, related items |
| `/offers/` | `OffersPage` | Indexable | Live DB-verified active offers & curated value combos |
| `/locate-us/`, `/branch/:slug` | `BranchDirectoryPage` | Indexable | Multi-branch directory (Baner Flagship `baner-pune`), live channel status, timings, directions, Google Business/Review QR |
| `/faq/` | `FaqPage` | Indexable | Admin CMS-managed FAQ accordion |
| `/about/`, `/contact/`, `/gallery/` | `StaticContentPages` | Indexable | Brand story, contact card, gallery |
| `/terms/`, `/refund-policy/`, `/delivery-policy/`, `/privacy-policy/` | `LegalPolicyPage` / `PrivacyPolicyPage` | Indexable | CMS-managed legal policies (explicitly marked `DRAFT POLICY — Pending owner and legal review` where applicable) |
| `/cart/`, `/checkout/`, `/order-confirmation/`, `/account/` | Commerce & Account pages | `noindex, nofollow` | Private cart, idempotent checkout, confirmation, optional customer portal |
| `/track-order/` | `TrackOrderPage` | Indexable | Live server-backed order status tracking via cryptographic token |
| `/mobile-app/`, `/app/` | `MobileUserAppPage` | Indexable | Dedicated mobile-first customer web app interface |
| `/qr/:code` | Server-side `302` resolver | Non-indexed redirect | Permanent dynamic QR entry point with strict URL allow-list |
| Any unmatched route | `NotFoundPage` | `404` UX | Clean branded 404 recovery page with menu/home CTAs |

## 3. Resilience & Error Handling
- Top-level `StorefrontErrorBoundary` prevents blank-screen crashes.
- Real-time catalog and order updates subscribe over WebSocket (`/ws`) with graceful HTTP fallback.
- `OfflineIndicator` notifies customers immediately if connectivity drops while preserving offline menu browsing without allowing false offline order submission.
