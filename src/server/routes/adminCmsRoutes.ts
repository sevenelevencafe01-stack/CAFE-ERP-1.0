import { Router } from 'express';
import { asc, eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '../../db/index.ts';
import { cmsPages, qrRedirects, seoMetadata, stores, websiteSections } from '../../db/schema.ts';
import { type AuthRequest, requireAuth, requirePermission, writeAuditLog } from '../../middleware/auth.ts';
import { ensurePhase005Defaults, validateSafeQrDestination } from '../services/qrRedirectService.ts';
import { broadcastEvent } from '../realtime.ts';

export const adminCmsRouter = Router();
adminCmsRouter.use(requireAuth);

// GET /api/v1/admin/website/sections
adminCmsRouter.get('/website/sections', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    await ensurePhase005Defaults(storeId);
    const sections = await db
      .select()
      .from(websiteSections)
      .where(eq(websiteSections.storeId, storeId))
      .orderBy(asc(websiteSections.displayOrder), asc(websiteSections.id));
    res.json({ sections });
  } catch (err) {
    console.error('GET /admin/website/sections failed:', err);
    res.status(500).json({ error: 'Unable to load website sections.' });
  }
});

// PATCH /api/v1/admin/website/sections/:id
adminCmsRouter.patch('/website/sections/:id', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const storeId = req.authUser!.storeId;
    const [before] = await db.select().from(websiteSections).where(eq(websiteSections.id, id));
    if (!before || before.storeId !== storeId) {
      res.status(404).json({ error: 'Website section not found.' });
      return;
    }

    const b = req.body as {
      title?: string;
      subtitle?: string;
      displayOrder?: number;
      isVisible?: boolean;
      status?: 'draft' | 'published';
      configJson?: Record<string, unknown>;
    };

    const [updated] = await db
      .update(websiteSections)
      .set({
        title: b.title !== undefined ? String(b.title).trim() : before.title,
        subtitle: b.subtitle !== undefined ? String(b.subtitle).trim() : before.subtitle,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : before.displayOrder,
        isVisible: b.isVisible !== undefined ? Boolean(b.isVisible) : before.isVisible,
        status: b.status === 'draft' || b.status === 'published' ? b.status : before.status,
        configJson: b.configJson !== undefined ? b.configJson : before.configJson,
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(websiteSections.id, id))
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'website_section_updated',
      entityType: 'website_section',
      entityId: id,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'cms:updated', { type: 'section', sectionKey: updated.sectionKey });
    res.json({ section: updated });
  } catch (err) {
    console.error('PATCH /admin/website/sections/:id failed:', err);
    res.status(400).json({ error: 'Unable to update website section.' });
  }
});

// GET /api/v1/admin/website/pages
adminCmsRouter.get('/website/pages', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    await ensurePhase005Defaults(storeId);
    const pages = await db
      .select()
      .from(cmsPages)
      .where(eq(cmsPages.storeId, storeId))
      .orderBy(asc(cmsPages.slug));
    const seo = await db
      .select()
      .from(seoMetadata)
      .where(eq(seoMetadata.storeId, storeId))
      .orderBy(asc(seoMetadata.routePath));
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
    res.json({ pages, seo, store });
  } catch (err) {
    console.error('GET /admin/website/pages failed:', err);
    res.status(500).json({ error: 'Unable to load CMS pages.' });
  }
});

// PUT /api/v1/admin/website/pages/:slug
adminCmsRouter.put('/website/pages/:slug', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const slug = String(req.params.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '');
    if (!slug) {
      res.status(400).json({ error: 'Valid page slug is required.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const status = req.body?.status === 'draft' ? 'draft' : 'published';
    const contentJson = req.body?.contentJson ?? {};
    if (!title) {
      res.status(400).json({ error: 'Page title is required.' });
      return;
    }

    const existing = await db
      .select()
      .from(cmsPages)
      .where(eq(cmsPages.slug, slug));
    const existingForStore = existing.find((p) => p.storeId === storeId);

    let saved;
    if (existingForStore) {
      [saved] = await db
        .update(cmsPages)
        .set({
          title,
          status,
          contentJson,
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(cmsPages.id, existingForStore.id))
        .returning();
    } else {
      [saved] = await db
        .insert(cmsPages)
        .values({
          storeId,
          slug,
          title,
          status,
          contentJson,
          updatedBy: req.authUser!.id,
        })
        .returning();
    }

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'cms_page_saved',
      entityType: 'cms_page',
      entityId: slug,
      afterJson: { title, status },
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'cms:updated', { type: 'page', slug });
    res.json({ page: saved });
  } catch (err) {
    console.error('PUT /admin/website/pages/:slug failed:', err);
    res.status(400).json({ error: 'Unable to save CMS page.' });
  }
});

// PATCH /api/v1/admin/website/store-profile (hours, Google Business/Review URLs, optional analytics IDs)
adminCmsRouter.patch('/website/store-profile', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [before] = await db.select().from(stores).where(eq(stores.id, storeId));
    if (!before) {
      res.status(404).json({ error: 'Store not found.' });
      return;
    }
    const b = req.body;
    if (b.googleBusinessUrl) {
      const check = validateSafeQrDestination(b.googleBusinessUrl);
      if (!check.valid) {
        res.status(400).json({ error: `Invalid Google Business URL: ${check.reason}` });
        return;
      }
    }
    if (b.googleReviewUrl) {
      const check = validateSafeQrDestination(b.googleReviewUrl);
      if (!check.valid) {
        res.status(400).json({ error: `Invalid Google Review URL: ${check.reason}` });
        return;
      }
    }

    const [updated] = await db
      .update(stores)
      .set({
        openingHoursJson: b.openingHoursJson !== undefined ? b.openingHoursJson : before.openingHoursJson,
        googleBusinessUrl: b.googleBusinessUrl !== undefined ? b.googleBusinessUrl || null : before.googleBusinessUrl,
        googleReviewUrl: b.googleReviewUrl !== undefined ? b.googleReviewUrl || null : before.googleReviewUrl,
        instagram: b.instagram !== undefined ? b.instagram || null : before.instagram,
        facebook: b.facebook !== undefined ? b.facebook || null : before.facebook,
        analyticsConfigJson:
          b.analyticsConfigJson !== undefined ? b.analyticsConfigJson : before.analyticsConfigJson,
        updatedAt: new Date(),
      })
      .where(eq(stores.id, storeId))
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'website_store_profile_updated',
      entityType: 'store',
      entityId: storeId,
      afterJson: {
        googleBusinessUrl: updated.googleBusinessUrl,
        googleReviewUrl: updated.googleReviewUrl,
      },
      ipAddress: req.ip,
    });
    res.json({ store: updated });
  } catch (err) {
    console.error('PATCH /admin/website/store-profile failed:', err);
    res.status(400).json({ error: 'Unable to update website profile.' });
  }
});

// ===================== PERMANENT QR REDIRECT MANAGER =====================

adminCmsRouter.get('/qr-redirects', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    await ensurePhase005Defaults(storeId);
    const rows = await db
      .select()
      .from(qrRedirects)
      .where(eq(qrRedirects.storeId, storeId))
      .orderBy(asc(qrRedirects.qrType), asc(qrRedirects.code));

    const hostUrl = `${req.protocol}://${req.get('host') || 'www.sevenelevencafe.com'}`;
    const enriched = await Promise.all(
      rows.map(async (r) => {
        const permanentUrl = `${hostUrl}/qr/${r.code}`;
        const qrDataUrl = await QRCode.toDataURL(permanentUrl, { width: 200, margin: 1 });
        return { ...r, permanentUrl, qrDataUrl };
      }),
    );
    res.json({ redirects: enriched });
  } catch (err) {
    console.error('GET /admin/qr-redirects failed:', err);
    res.status(500).json({ error: 'Unable to load permanent QR redirects.' });
  }
});

adminCmsRouter.post('/qr-redirects', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const code = String(req.body?.code || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const title = String(req.body?.title || '').trim();
    const qrType = String(req.body?.qrType || 'general_menu').trim();
    const targetType = String(req.body?.targetType || 'internal_path').trim();
    const rawTargetUrl = String(req.body?.targetUrl || '').trim();

    if (!code || code.length < 2 || !title) {
      res.status(400).json({ error: 'QR code slug (min 2 chars) and title are required.' });
      return;
    }

    const validation = validateSafeQrDestination(rawTargetUrl);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason });
      return;
    }

    const [created] = await db
      .insert(qrRedirects)
      .values({
        storeId,
        code,
        qrType,
        title,
        targetType,
        targetUrl: validation.normalizedUrl,
        isActive: true,
        updatedBy: req.authUser!.id,
      })
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'qr_redirect_created',
      entityType: 'qr_redirect',
      entityId: created.code,
      afterJson: created,
      ipAddress: req.ip,
    });

    res.status(201).json({ redirect: created });
  } catch (err) {
    console.error('POST /admin/qr-redirects failed:', err);
    res.status(400).json({ error: 'Unable to create QR redirect (code may already exist).' });
  }
});

adminCmsRouter.patch('/qr-redirects/:id', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const storeId = req.authUser!.storeId;
    const [before] = await db.select().from(qrRedirects).where(eq(qrRedirects.id, id));
    if (!before || before.storeId !== storeId) {
      res.status(404).json({ error: 'QR redirect not found.' });
      return;
    }

    let nextTargetUrl = before.targetUrl;
    if (req.body?.targetUrl !== undefined) {
      const validation = validateSafeQrDestination(String(req.body.targetUrl));
      if (!validation.valid) {
        res.status(400).json({ error: validation.reason });
        return;
      }
      nextTargetUrl = validation.normalizedUrl;
    }

    const [updated] = await db
      .update(qrRedirects)
      .set({
        title: req.body?.title !== undefined ? String(req.body.title).trim() : before.title,
        targetType: req.body?.targetType !== undefined ? String(req.body.targetType).trim() : before.targetType,
        targetUrl: nextTargetUrl,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : before.isActive,
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(qrRedirects.id, id))
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'qr_redirect_updated',
      entityType: 'qr_redirect',
      entityId: updated.code,
      beforeJson: { targetUrl: before.targetUrl, isActive: before.isActive },
      afterJson: { targetUrl: updated.targetUrl, isActive: updated.isActive },
      ipAddress: req.ip,
    });
    res.json({ redirect: updated });
  } catch (err) {
    console.error('PATCH /admin/qr-redirects/:id failed:', err);
    res.status(400).json({ error: 'Unable to update QR redirect.' });
  }
});
