# SEO and Analytics Specification — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Technical SEO & Crawlability
- **Baseline Metadata (`index.html`)**: Clean `<title>`, `<meta name="description">`, OpenGraph (`og:title`, `og:description`, `og:image`, `og:type`), Twitter Card, iOS PWA meta tags, and static `Restaurant` Schema.org JSON-LD (`Seven Eleven Café & Chinese`, Baner, Pune – 411045, INR).
- **Dynamic Route SEO (`src/lib/seoAndAnalytics.ts`)**: Updates document `<title>`, description, canonical `<link rel="canonical">`, OG/Twitter tags, and route-specific JSON-LD on navigation.
  - `/product/:slug` injects `Product` + `Offer` (INR, live availability) + `BreadcrumbList` JSON-LD.
  - Private/transactional routes (`/cart/`, `/checkout/`, `/account/`, `/order-confirmation/`) enforce `<meta name="robots" content="noindex, nofollow">`.
- **Dynamic `GET /robots.txt`**: Explicitly disallows `/admin`, `/admin-panel`, `/pos`, `/kds`, `/cart`, `/checkout`, `/account`, `/order-confirmation`, `/api/` and advertises the live `/sitemap.xml` URL.
- **Dynamic `GET /sitemap.xml`**: Generated live from Cloud SQL PostgreSQL including all public storefront routes, active category group pages, Baner branch page, and all 154+ active `/product/:slug` URLs.

## 2. Consent-Safe, Zero-PII Analytics Readiness
- `trackCommerceEvent` (`src/lib/seoAndAnalytics.ts`) supports standard commerce funnel events (`menu_viewed`, `product_viewed`, `add_to_cart`, `begin_checkout`, `purchase`, `qr_entry`, `offer_viewed`).
- **Privacy Guardrail**: Any key matching `/email|phone|mobile|address|password|token/i` is stripped defensively before dispatch.
- **Honest Activation State**: Analytics remains passive until the business owner configures an explicit GA4 Measurement ID in Admin CMS (`stores.analytics_config_json`). Zero hardcoded tracking IDs or fake analytics dashboards are included.
