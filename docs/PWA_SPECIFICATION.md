# PWA Specification — 7/11 Café Digital ERP 1.0 (Phase 005)

## 1. Manifest & Installability (`vite-plugin-pwa`)
Configured in `vite.config.ts` and linked in `index.html`:
- **Name**: `7/11 Café — Digital Menu & Ordering` (`short_name`: `7/11 Café`)
- **Start URL**: `/?source=pwa` | **Scope**: `/` | **Display**: `standalone`
- **Theme Color**: `#321508` (Deep Espresso) | **Background Color**: `#FFF5E9` (Warm Cream)
- **Generated Brand Icons** (derived from `site/assets/images/brand/logo.webp` on `#321508` canvas):
  - `/pwa-192x192.png` (`192x192`, `purpose: any`)
  - `/pwa-512x512.png` (`512x512`, `purpose: any`)
  - `/pwa-maskable-512x512.png` (`512x512`, `purpose: maskable`, artwork centered in 70% safe zone)
  - `/apple-touch-icon.png` (`180x180`, iOS home screen)

## 2. Service Worker Caching Safety Rules
- **Precache**: App shell assets (`*.{js,css,html,ico,png,svg,webp,woff2}`), explicitly excluding large unreferenced `assets/aistudio/**` files.
- **Media Cache (`CacheFirst`)**: `/assets/images/*` and `/assets/qr/*` (max 120 entries, 14-day TTL).
- **API Safety (`NetworkOnly`)**: All `/api/*` requests strictly bypass service worker cache so live menu prices, stock availability, channel ON/OFF status, and order submissions are never stale.
- **Navigation Fallback Denylist**: `/api/*`, `/qr/*`, `/robots.txt`, `/sitemap.xml` are excluded from SPA fallback.

## 3. UI Controls (`src/components/pwa/PwaControls.tsx`)
- `PWAInstallButton`: Triggers native `beforeinstallprompt` on Android/Desktop Chrome/Edge or displays clear iOS Safari "Share → Add to Home Screen" instructions; mounted in `CustomerLayout` (desktop header + mobile drawer) and `MobileUserAppPage`.
- `OfflineIndicator`: Listens to browser `online`/`offline` events and displays an honest banner explaining cached viewing vs. online checkout requirements.
