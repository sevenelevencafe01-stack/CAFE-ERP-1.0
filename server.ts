import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { and, eq } from 'drizzle-orm';
import { initRealtimeHub } from './src/server/realtime.ts';
import { publicRouter } from './src/server/routes/publicRoutes.ts';
import { customerAccountRouter } from './src/server/routes/customerAccountRoutes.ts';
import { adminCatalogRouter } from './src/server/routes/adminCatalogRoutes.ts';
import { adminCmsRouter } from './src/server/routes/adminCmsRoutes.ts';
import { adminMenuErpRouter } from './src/server/routes/adminMenuErpRoutes.ts';
import { adminOpsRouter } from './src/server/routes/adminOpsRoutes.ts';
import { adminSupplyRouter } from './src/server/routes/adminSupplyRoutes.ts';
import { ensurePhase005Defaults, resolveQrRedirectCode } from './src/server/services/qrRedirectService.ts';
import { ensureSeededStoreId } from './src/middleware/auth.ts';
import { db } from './src/db/index.ts';
import { categories, products } from './src/db/schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';
const SITE_DIR = path.resolve(__dirname, 'site');
const SITE_ASSETS_DIR = path.resolve(SITE_DIR, 'assets');
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const DIST_DIR = path.resolve(__dirname, 'dist');
const IS_PROD = process.env.NODE_ENV === 'production';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Basic security headers (compatible with AI Studio iframe preview)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Healthcheck (does not eagerly probe DB on startup)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      project: '7/11 Café Digital ERP 1.0',
      mode: IS_PROD ? 'production' : 'development',
      timezone: 'Asia/Kolkata',
    });
  });

  // Uploaded product / hero media
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '1d',
      index: false,
    }),
  );

  // Preserve all original restored website assets (/assets/images/*, /assets/documents/cafe-menu.pdf, /assets/qr/*, /assets/data/*)
  if (fs.existsSync(SITE_ASSETS_DIR)) {
    app.use(
      '/assets',
      express.static(SITE_ASSETS_DIR, {
        maxAge: '1d',
        index: false,
      }),
    );
  }

  // Favicon
  app.get('/favicon.ico', (_req: Request, res: Response, next: NextFunction) => {
    const target = path.join(SITE_DIR, 'favicon.ico');
    if (fs.existsSync(target)) {
      res.sendFile(target);
      return;
    }
    next();
  });

  // Dynamic robots.txt — blocks private operational, checkout & customer account routes
  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get('host') || 'www.sevenelevencafe.com'}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /admin-panel',
        'Disallow: /pos',
        'Disallow: /kds',
        'Disallow: /cart',
        'Disallow: /checkout',
        'Disallow: /account',
        'Disallow: /order-confirmation',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n'),
    );
  });

  // Dynamic sitemap.xml — public pages, menu groups, categories, branches & active products
  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const origin = `${req.protocol}://${req.get('host') || 'www.sevenelevencafe.com'}`;
      const storeId = await ensureSeededStoreId();
      const [activeCats, activeProds] = await Promise.all([
        db.select({ slug: categories.slug }).from(categories).where(and(eq(categories.storeId, storeId), eq(categories.isActive, true))),
        db
          .select({ slug: products.slug, updatedAt: products.updatedAt })
          .from(products)
          .where(and(eq(products.storeId, storeId), eq(products.isActive, true), eq(products.isArchived, false))),
      ]);

      const staticRoutes = [
        '/',
        '/menu/',
        '/menu/cafe/',
        '/menu/breakfast/',
        '/menu/chinese/',
        '/menu/biryani/',
        '/menu/combos/',
        '/offers/',
        '/locate-us/',
        '/branch/baner-pune/',
        '/about/',
        '/gallery/',
        '/contact/',
        '/faq/',
        '/privacy-policy/',
        '/terms/',
        '/refund-policy/',
        '/delivery-policy/',
      ];

      const urls: string[] = [];
      const escapeXml = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

      for (const route of staticRoutes) {
        urls.push(`  <url><loc>${escapeXml(`${origin}${route}`)}</loc><changefreq>weekly</changefreq></url>`);
      }
      for (const cat of activeCats) {
        urls.push(`  <url><loc>${escapeXml(`${origin}/menu/#${cat.slug}`)}</loc><changefreq>weekly</changefreq></url>`);
      }
      for (const p of activeProds) {
        const lastmod = p.updatedAt ? new Date(p.updatedAt).toISOString().slice(0, 10) : '';
        urls.push(
          `  <url><loc>${escapeXml(`${origin}/product/${p.slug}`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<changefreq>weekly</changefreq></url>`,
        );
      }

      res
        .type('application/xml')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
        );
    } catch (err) {
      console.error('GET /sitemap.xml failed:', err);
      res.status(500).type('text/plain').send('Sitemap temporarily unavailable');
    }
  });

  // Permanent Safe Dynamic QR Redirect Resolver (/qr/:code)
  app.get('/qr/:code', async (req: Request, res: Response) => {
    try {
      const storeId = await ensureSeededStoreId();
      await ensurePhase005Defaults(storeId);
      const resolved = await resolveQrRedirectCode(req.params.code);
      if (!resolved) {
        res.redirect(302, '/menu/?qrError=not_found');
        return;
      }
      res.redirect(302, resolved.safeTargetUrl);
    } catch (err) {
      console.error('GET /qr/:code failed:', err);
      res.redirect(302, '/menu/');
    }
  });

  // REST API v1
  app.use('/api/v1/public/customer', customerAccountRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/admin', adminOpsRouter);
  app.use('/api/v1/admin', adminCatalogRouter);
  app.use('/api/v1/admin', adminCmsRouter);
  app.use('/api/v1/admin', adminMenuErpRouter);
  app.use('/api/v1/admin', adminSupplyRouter);

  // Interactive OpenAPI / API Docs HTML Viewer
  app.get('/api/v1/docs', (_req: Request, res: Response) => {
    res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>7/11 Café Digital ERP 1.0 — API Reference</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #F8F7F5; color: #1E1817; }
    header { background: #350709; color: #FFF8ED; padding: 20px 32px; border-bottom: 2px solid #D4AF37; }
    main { max-width: 1080px; margin: 24px auto; padding: 0 24px 64px; }
    .card { background: #fff; border: 1px solid #E5DFD7; border-radius: 8px; padding: 16px 20px; margin-bottom: 12px; }
    .method { display: inline-block; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 4px; margin-right: 8px; }
    .GET { background: #E7F3EC; color: #14532D; }
    .POST { background: #FEF3C7; color: #78350F; }
    .PATCH { background: #E0E7FF; color: #1E3A8A; }
    .DELETE { background: #FEE2E2; color: #7F1D1D; }
    code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 13px; }
    a { color: #650D10; }
  </style>
</head>
<body>
  <header>
    <h1 style="margin:0;font-size:20px;">7/11 Café Digital ERP 1.0 — REST API v1</h1>
    <p style="margin:6px 0 0;opacity:.85;font-size:13px;">OpenAPI JSON spec: <a style="color:#D4AF37" href="/api/v1/public/openapi.json">/api/v1/public/openapi.json</a></p>
  </header>
  <main id="app">Loading OpenAPI specification…</main>
  <script>
    fetch('/api/v1/public/openapi.json').then(r => r.json()).then(spec => {
      const root = document.getElementById('app');
      root.innerHTML = '';
      const intro = document.createElement('p');
      intro.textContent = (spec.info?.title || 'API') + ' v' + (spec.info?.version || '1.0.0') + ' — ' + (spec.info?.description || '');
      root.appendChild(intro);
      for (const [pathStr, methods] of Object.entries(spec.paths || {})) {
        for (const [method, info] of Object.entries(methods)) {
          const card = document.createElement('div');
          card.className = 'card';
          const badge = document.createElement('span');
          badge.className = 'method ' + method.toUpperCase();
          badge.textContent = method.toUpperCase();
          const code = document.createElement('code');
          code.textContent = pathStr;
          const desc = document.createElement('p');
          desc.style.margin = '8px 0 0';
          desc.style.fontSize = '13px';
          desc.style.color = '#554A47';
          desc.textContent = info.summary || info.description || '';
          card.append(badge, code, desc);
          root.appendChild(card);
        }
      }
    }).catch(err => {
      document.getElementById('app').textContent = 'Failed to load OpenAPI spec: ' + err.message;
    });
  </script>
</body>
</html>`);
  });

  // Unknown /api/* JSON 404 handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Frontend SPA serving (Vite middleware in dev, prebuilt dist in production)
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  // Global error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', err);
    if (res.headersSent) return;
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  const httpServer = http.createServer(app);
  initRealtimeHub(httpServer);

  httpServer.listen(PORT, HOST, () => {
    console.log(`7/11 Café Digital ERP 1.0 server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
