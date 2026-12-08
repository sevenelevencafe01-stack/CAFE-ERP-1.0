import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import multer from 'multer';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  addonGroups,
  addons,
  categories,
  cmsPages,
  comboComponents,
  combos,
  heroSlides,
  mediaAssets,
  offers,
  productAddonGroups,
  productImages,
  productPrices,
  products,
  productVariants,
  seoMetadata,
} from '../../db/schema.ts';
import { runIdempotentSeed } from '../../db/seed.ts';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  writeAuditLog,
} from '../../middleware/auth.ts';
import { broadcastEvent } from '../realtime.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'application/pdf',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Allowed: JPG, PNG, WebP, MP4, WebM, PDF.'));
      return;
    }
    cb(null, true);
  },
});

export const adminCatalogRouter = Router();
adminCatalogRouter.use(requireAuth);

function slugify(val: string): string {
  return val
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// POST /api/v1/admin/migrate-menu (Idempotent menu migration audit trigger)
adminCatalogRouter.post('/migrate-menu', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const summary = await runIdempotentSeed();
    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'menu_migration_run',
      entityType: 'menu',
      afterJson: summary,
      ipAddress: req.ip,
    });
    res.json({ summary });
  } catch (err) {
    console.error('POST /admin/migrate-menu failed:', err);
    res.status(500).json({ error: 'Menu migration failed.' });
  }
});

// POST /api/v1/admin/media/upload
adminCatalogRouter.post(
  '/media/upload',
  requirePermission('catalog:write'),
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No valid media file uploaded.' });
        return;
      }
      const url = `/uploads/${req.file.filename}`;
      const [asset] = await db
        .insert(mediaAssets)
        .values({
          storeId: req.authUser!.storeId,
          url,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          assetCategory: typeof req.body.assetCategory === 'string' ? req.body.assetCategory : 'general',
          uploadedBy: req.authUser!.id,
        })
        .returning();
      res.status(201).json({ asset });
    } catch (err) {
      console.error('POST /admin/media/upload failed:', err);
      res.status(500).json({ error: 'Failed to store uploaded file.' });
    }
  },
);

// ===================== CATEGORIES =====================

adminCatalogRouter.get('/categories', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.storeId, req.authUser!.storeId))
      .orderBy(asc(categories.displayOrder), asc(categories.id));
    res.json({ categories: rows });
  } catch (err) {
    console.error('GET /admin/categories failed:', err);
    res.status(500).json({ error: 'Failed to fetch categories.' });
  }
});

adminCatalogRouter.post('/categories', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.name?.trim()) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = b.slug?.trim() ? slugify(b.slug) : slugify(b.name);
    const [created] = await db
      .insert(categories)
      .values({
        storeId: req.authUser!.storeId,
        code: b.code?.trim().toUpperCase() || null,
        name: b.name.trim(),
        slug,
        menuGroup: b.menuGroup || 'cafe',
        menuSectionId: b.menuSectionId ? Number(b.menuSectionId) : null,
        parentId: b.parentId ? Number(b.parentId) : null,
        kitchenStation: b.kitchenStation || 'main_kitchen',
        description: b.description?.trim() || null,
        imageUrl: b.imageUrl?.trim() || null,
        bannerUrl: b.bannerUrl?.trim() || null,
        displayOrder: Number(b.displayOrder ?? 0),
        isActive: b.isActive !== false,
        availableDineIn: b.availableDineIn !== false,
        availableTakeaway: b.availableTakeaway !== false,
        availableDelivery: b.availableDelivery !== false,
      })
      .returning();

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'create',
      entityType: 'category',
      entityId: created.id,
      afterJson: created,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'category', id: created.id });
    res.status(201).json({ category: created });
  } catch (err) {
    console.error('POST /admin/categories failed:', err);
    res.status(400).json({ error: 'Could not create category (duplicate slug or invalid input).' });
  }
});

adminCatalogRouter.patch('/categories/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(categories).where(eq(categories.id, id));
    if (!before) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(categories)
      .set({
        code: b.code !== undefined ? (b.code ? String(b.code).trim().toUpperCase() : null) : before.code,
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        slug: b.slug !== undefined ? slugify(String(b.slug)) : before.slug,
        menuGroup: b.menuGroup ?? before.menuGroup,
        menuSectionId:
          b.menuSectionId !== undefined ? (b.menuSectionId ? Number(b.menuSectionId) : null) : before.menuSectionId,
        parentId: b.parentId !== undefined ? (b.parentId ? Number(b.parentId) : null) : before.parentId,
        kitchenStation: b.kitchenStation ?? before.kitchenStation,
        description: b.description !== undefined ? b.description : before.description,
        imageUrl: b.imageUrl !== undefined ? b.imageUrl : before.imageUrl,
        bannerUrl: b.bannerUrl !== undefined ? b.bannerUrl : before.bannerUrl,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : before.displayOrder,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        availableDineIn: b.availableDineIn !== undefined ? Boolean(b.availableDineIn) : before.availableDineIn,
        availableTakeaway:
          b.availableTakeaway !== undefined ? Boolean(b.availableTakeaway) : before.availableTakeaway,
        availableDelivery:
          b.availableDelivery !== undefined ? Boolean(b.availableDelivery) : before.availableDelivery,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, id))
      .returning();

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'update',
      entityType: 'category',
      entityId: id,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'category', id });
    res.json({ category: updated });
  } catch (err) {
    console.error('PATCH /admin/categories/:id failed:', err);
    res.status(400).json({ error: 'Failed to update category.' });
  }
});

// ===================== PRODUCTS =====================

adminCatalogRouter.get('/products', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const includeArchived = req.query.includeArchived === 'true';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(10, Number(req.query.pageSize || 50)));

    const [prodRows, catRows] = await Promise.all([
      db
        .select()
        .from(products)
        .where(eq(products.storeId, storeId))
        .orderBy(asc(products.displayOrder), asc(products.id)),
      db.select().from(categories).where(eq(categories.storeId, storeId)),
    ]);

    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const filtered = prodRows.filter((p) => {
      if (!includeArchived && p.isArchived) return false;
      if (categoryId && p.categoryId !== categoryId) return false;
      if (q && !`${p.name} ${p.sku} ${p.description || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
    const ids = paged.map((p) => p.id);

    const [variants, images, addonLinks] = await Promise.all([
      ids.length > 0
        ? db.select().from(productVariants).where(inArray(productVariants.productId, ids))
        : Promise.resolve([]),
      ids.length > 0
        ? db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.sortOrder))
        : Promise.resolve([]),
      ids.length > 0
        ? db.select().from(productAddonGroups).where(inArray(productAddonGroups.productId, ids))
        : Promise.resolve([]),
    ]);

    res.json({
      products: paged.map((p) => ({
        ...p,
        categoryName: catMap.get(p.categoryId)?.name ?? 'Uncategorized',
        variants: variants.filter((v) => v.productId === p.id),
        images: images.filter((i) => i.productId === p.id),
        addonGroupIds: addonLinks.filter((l) => l.productId === p.id).map((l) => l.addonGroupId),
      })),
      total,
      page,
      pageSize,
    });
  } catch (err) {
    console.error('GET /admin/products failed:', err);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

adminCatalogRouter.post('/products', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.name?.trim() || !b.categoryId) {
      res.status(400).json({ error: 'Product name and category are required.' });
      return;
    }
    const sku = b.sku?.trim() || `711-${Date.now().toString().slice(-6)}`;
    const slug = `${slugify(b.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const sellingPaise = Math.max(0, Math.round(Number(b.sellingPricePaise ?? 0)));
    const regularPaise = Math.max(sellingPaise, Math.round(Number(b.regularPricePaise ?? sellingPaise)));

    const [created] = await db
      .insert(products)
      .values({
        storeId: req.authUser!.storeId,
        productCode: b.productCode?.trim() || sku,
        sku,
        barcode: b.barcode?.trim() || null,
        name: b.name.trim(),
        displayName: b.displayName?.trim() || b.name.trim(),
        slug,
        categoryId: Number(b.categoryId),
        subcategoryId: b.subcategoryId ? Number(b.subcategoryId) : null,
        description: b.description?.trim() || null,
        productType: b.productType || 'standard',
        dietary: b.dietary || 'unknown',
        allergensJson: Array.isArray(b.allergens) ? b.allergens : [],
        spiceLevel: b.spiceLevel || 'none',
        kitchenStation: b.kitchenStation || 'main_kitchen',
        tagsJson: Array.isArray(b.tags) ? b.tags : [],
        primaryImageUrl: b.primaryImageUrl?.trim() || null,
        defaultUnit: b.defaultUnit || 'serving',
        regularPricePaise: regularPaise,
        sellingPricePaise: sellingPaise,
        packagingCostPaise: Math.max(0, Math.round(Number(b.packagingCostPaise ?? 0))),
        variableCostPaise: Math.max(0, Math.round(Number(b.variableCostPaise ?? 0))),
        targetMarginBps: Math.max(0, Math.min(10000, Math.round(Number(b.targetMarginBps ?? 6000)))),
        taxInclusive: Boolean(b.taxInclusive),
        channelPricingEnabled: Boolean(b.channelPricingEnabled),
        dineInPricePaise: b.dineInPricePaise != null ? Math.round(Number(b.dineInPricePaise)) : null,
        takeawayPricePaise: b.takeawayPricePaise != null ? Math.round(Number(b.takeawayPricePaise)) : null,
        deliveryPricePaise: b.deliveryPricePaise != null ? Math.round(Number(b.deliveryPricePaise)) : null,
        prepTimeMins: b.prepTimeMins ? Number(b.prepTimeMins) : null,
        isFeatured: Boolean(b.isFeatured),
        isAvailable: b.isAvailable !== false,
        isActive: b.isActive !== false,
        availableDineIn: b.availableDineIn !== false,
        availableTakeaway: b.availableTakeaway !== false,
        availableDelivery: b.availableDelivery !== false,
        availablePos: b.availablePos !== false,
        availableKiosk: b.availableKiosk !== false,
        availableOnline: b.availableOnline !== false,
        availabilityScheduleJson: b.availabilityScheduleJson ?? null,
        displayOrder: Number(b.displayOrder ?? 999),
      })
      .returning();

    if (created.primaryImageUrl) {
      await db.insert(productImages).values({
        productId: created.id,
        imageUrl: created.primaryImageUrl,
        altText: created.name,
        sortOrder: 1,
        isPrimary: true,
      });
    }

    await db.insert(productPrices).values({
      productId: created.id,
      channel: 'all',
      regularPricePaise: regularPaise,
      sellingPricePaise: sellingPaise,
      changedBy: req.authUser!.id,
    });

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'create',
      entityType: 'product',
      entityId: created.id,
      afterJson: created,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'product', id: created.id });
    res.status(201).json({ product: created });
  } catch (err) {
    console.error('POST /admin/products failed:', err);
    res.status(400).json({ error: 'Could not create product (duplicate SKU or invalid fields).' });
  }
});

adminCatalogRouter.patch('/products/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(products).where(eq(products.id, id));
    if (!before) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const b = req.body;
    const newSelling =
      b.sellingPricePaise !== undefined ? Math.max(0, Math.round(Number(b.sellingPricePaise))) : before.sellingPricePaise;
    const newRegular =
      b.regularPricePaise !== undefined ? Math.max(0, Math.round(Number(b.regularPricePaise))) : before.regularPricePaise;

    const [updated] = await db
      .update(products)
      .set({
        productCode: b.productCode !== undefined ? String(b.productCode).trim() : before.productCode,
        sku: b.sku !== undefined ? String(b.sku).trim() : before.sku,
        barcode: b.barcode !== undefined ? (b.barcode ? String(b.barcode).trim() : null) : before.barcode,
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        displayName: b.displayName !== undefined ? (b.displayName ? String(b.displayName).trim() : null) : before.displayName,
        categoryId: b.categoryId !== undefined ? Number(b.categoryId) : before.categoryId,
        subcategoryId: b.subcategoryId !== undefined ? (b.subcategoryId ? Number(b.subcategoryId) : null) : before.subcategoryId,
        description: b.description !== undefined ? b.description : before.description,
        productType: b.productType ?? before.productType,
        dietary: b.dietary ?? before.dietary,
        allergensJson: Array.isArray(b.allergens) ? b.allergens : before.allergensJson,
        spiceLevel: b.spiceLevel ?? before.spiceLevel,
        kitchenStation: b.kitchenStation ?? before.kitchenStation,
        tagsJson: Array.isArray(b.tags) ? b.tags : before.tagsJson,
        primaryImageUrl: b.primaryImageUrl !== undefined ? b.primaryImageUrl : before.primaryImageUrl,
        defaultUnit: b.defaultUnit ?? before.defaultUnit,
        regularPricePaise: newRegular,
        sellingPricePaise: newSelling,
        packagingCostPaise:
          b.packagingCostPaise !== undefined ? Math.max(0, Math.round(Number(b.packagingCostPaise))) : before.packagingCostPaise,
        variableCostPaise:
          b.variableCostPaise !== undefined ? Math.max(0, Math.round(Number(b.variableCostPaise))) : before.variableCostPaise,
        targetMarginBps:
          b.targetMarginBps !== undefined ? Math.max(0, Math.min(10000, Math.round(Number(b.targetMarginBps)))) : before.targetMarginBps,
        taxInclusive: b.taxInclusive !== undefined ? Boolean(b.taxInclusive) : before.taxInclusive,
        channelPricingEnabled:
          b.channelPricingEnabled !== undefined ? Boolean(b.channelPricingEnabled) : before.channelPricingEnabled,
        dineInPricePaise:
          b.dineInPricePaise !== undefined
            ? b.dineInPricePaise === null
              ? null
              : Math.round(Number(b.dineInPricePaise))
            : before.dineInPricePaise,
        takeawayPricePaise:
          b.takeawayPricePaise !== undefined
            ? b.takeawayPricePaise === null
              ? null
              : Math.round(Number(b.takeawayPricePaise))
            : before.takeawayPricePaise,
        deliveryPricePaise:
          b.deliveryPricePaise !== undefined
            ? b.deliveryPricePaise === null
              ? null
              : Math.round(Number(b.deliveryPricePaise))
            : before.deliveryPricePaise,
        prepTimeMins: b.prepTimeMins !== undefined ? (b.prepTimeMins ? Number(b.prepTimeMins) : null) : before.prepTimeMins,
        isFeatured: b.isFeatured !== undefined ? Boolean(b.isFeatured) : before.isFeatured,
        isAvailable: b.isAvailable !== undefined ? Boolean(b.isAvailable) : before.isAvailable,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        isArchived: b.isArchived !== undefined ? Boolean(b.isArchived) : before.isArchived,
        availableDineIn: b.availableDineIn !== undefined ? Boolean(b.availableDineIn) : before.availableDineIn,
        availableTakeaway:
          b.availableTakeaway !== undefined ? Boolean(b.availableTakeaway) : before.availableTakeaway,
        availableDelivery:
          b.availableDelivery !== undefined ? Boolean(b.availableDelivery) : before.availableDelivery,
        availablePos: b.availablePos !== undefined ? Boolean(b.availablePos) : before.availablePos,
        availableKiosk: b.availableKiosk !== undefined ? Boolean(b.availableKiosk) : before.availableKiosk,
        availableOnline: b.availableOnline !== undefined ? Boolean(b.availableOnline) : before.availableOnline,
        availabilityScheduleJson:
          b.availabilityScheduleJson !== undefined ? b.availabilityScheduleJson : before.availabilityScheduleJson,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : before.displayOrder,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (newSelling !== before.sellingPricePaise || newRegular !== before.regularPricePaise) {
      await db.insert(productPrices).values({
        productId: id,
        channel: 'all',
        regularPricePaise: newRegular,
        sellingPricePaise: newSelling,
        changedBy: req.authUser!.id,
      });
    }

    if (Array.isArray(b.addonGroupIds)) {
      await db.delete(productAddonGroups).where(eq(productAddonGroups.productId, id));
      for (const gid of b.addonGroupIds) {
        await db.insert(productAddonGroups).values({ productId: id, addonGroupId: Number(gid) }).onConflictDoNothing();
      }
    }

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: b.isArchived ? 'archive' : 'update',
      entityType: 'product',
      entityId: id,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'product', id });
    res.json({ product: updated });
  } catch (err) {
    console.error('PATCH /admin/products/:id failed:', err);
    res.status(400).json({ error: 'Failed to update product.' });
  }
});

// Product Multiple Images (up to 3 images per product)
adminCatalogRouter.post('/products/:id/images', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const { imageUrl, altText, isPrimary } = req.body;
    if (!imageUrl?.trim()) {
      res.status(400).json({ error: 'imageUrl is required.' });
      return;
    }
    const existing = await db.select().from(productImages).where(eq(productImages.productId, productId));
    if (existing.length >= 3) {
      res.status(400).json({ error: 'Maximum 3 images per product allowed. Remove one first.' });
      return;
    }
    if (isPrimary) {
      await db.update(productImages).set({ isPrimary: false }).where(eq(productImages.productId, productId));
      await db.update(products).set({ primaryImageUrl: imageUrl.trim(), updatedAt: new Date() }).where(eq(products.id, productId));
    }
    const [img] = await db
      .insert(productImages)
      .values({
        productId,
        imageUrl: imageUrl.trim(),
        altText: altText?.trim() || null,
        sortOrder: existing.length + 1,
        isPrimary: Boolean(isPrimary || existing.length === 0),
      })
      .returning();
    res.status(201).json({ image: img });
  } catch (err) {
    console.error('POST /admin/products/:id/images failed:', err);
    res.status(400).json({ error: 'Failed to add product image.' });
  }
});

adminCatalogRouter.delete('/products/:id/images/:imageId', requirePermission('catalog:write'), async (req, res) => {
  try {
    await db.delete(productImages).where(eq(productImages.id, Number(req.params.imageId)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE product image failed:', err);
    res.status(500).json({ error: 'Failed to delete product image.' });
  }
});

// ===================== VARIANTS & PRICE MASTER =====================

adminCatalogRouter.get('/prices', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [prodRows, varRows, history] = await Promise.all([
      db
        .select()
        .from(products)
        .where(and(eq(products.storeId, storeId), eq(products.isArchived, false)))
        .orderBy(asc(products.displayOrder)),
      db.select().from(productVariants).orderBy(asc(productVariants.displayOrder)),
      db.select().from(productPrices).orderBy(desc(productPrices.createdAt)).limit(100),
    ]);
    res.json({
      products: prodRows.map((p) => ({
        ...p,
        variants: varRows.filter((v) => v.productId === p.id),
      })),
      priceHistory: history,
    });
  } catch (err) {
    console.error('GET /admin/prices failed:', err);
    res.status(500).json({ error: 'Failed to load price master.' });
  }
});

adminCatalogRouter.post('/variants', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [created] = await db
      .insert(productVariants)
      .values({
        productId: Number(b.productId),
        label: String(b.label).trim(),
        sku: b.sku?.trim() || null,
        portionQty: b.portionQty != null && b.portionQty !== '' ? Number(b.portionQty) : null,
        measurementUnit: b.measurementUnit?.trim() || null,
        prepTimeMins: b.prepTimeMins != null && b.prepTimeMins !== '' ? Number(b.prepTimeMins) : null,
        pricePaise: Math.max(0, Math.round(Number(b.pricePaise))),
        dineInPricePaise: b.dineInPricePaise != null ? Math.round(Number(b.dineInPricePaise)) : null,
        takeawayPricePaise: b.takeawayPricePaise != null ? Math.round(Number(b.takeawayPricePaise)) : null,
        deliveryPricePaise: b.deliveryPricePaise != null ? Math.round(Number(b.deliveryPricePaise)) : null,
        isAvailable: b.isAvailable !== false,
        isDefault: Boolean(b.isDefault),
        isActive: b.isActive !== false,
        displayOrder: Number(b.displayOrder ?? 1),
      })
      .returning();
    broadcastEvent('public', 'catalog:updated', { type: 'variant', id: created.id });
    res.status(201).json({ variant: created });
  } catch (err) {
    console.error('POST /admin/variants failed:', err);
    res.status(400).json({ error: 'Failed to create variant.' });
  }
});

adminCatalogRouter.patch('/variants/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(productVariants).where(eq(productVariants.id, id));
    if (!before) {
      res.status(404).json({ error: 'Variant not found.' });
      return;
    }
    const b = req.body;
    const newPrice = b.pricePaise !== undefined ? Math.max(0, Math.round(Number(b.pricePaise))) : before.pricePaise;
    const [updated] = await db
      .update(productVariants)
      .set({
        label: b.label !== undefined ? String(b.label).trim() : before.label,
        sku: b.sku !== undefined ? (b.sku ? String(b.sku).trim() : null) : before.sku,
        portionQty: b.portionQty !== undefined ? (b.portionQty ? Number(b.portionQty) : null) : before.portionQty,
        measurementUnit: b.measurementUnit !== undefined ? b.measurementUnit : before.measurementUnit,
        prepTimeMins: b.prepTimeMins !== undefined ? (b.prepTimeMins ? Number(b.prepTimeMins) : null) : before.prepTimeMins,
        pricePaise: newPrice,
        dineInPricePaise:
          b.dineInPricePaise !== undefined
            ? b.dineInPricePaise === null
              ? null
              : Math.round(Number(b.dineInPricePaise))
            : before.dineInPricePaise,
        takeawayPricePaise:
          b.takeawayPricePaise !== undefined
            ? b.takeawayPricePaise === null
              ? null
              : Math.round(Number(b.takeawayPricePaise))
            : before.takeawayPricePaise,
        deliveryPricePaise:
          b.deliveryPricePaise !== undefined
            ? b.deliveryPricePaise === null
              ? null
              : Math.round(Number(b.deliveryPricePaise))
            : before.deliveryPricePaise,
        isAvailable: b.isAvailable !== undefined ? Boolean(b.isAvailable) : before.isAvailable,
        isDefault: b.isDefault !== undefined ? Boolean(b.isDefault) : before.isDefault,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, id))
      .returning();

    if (newPrice !== before.pricePaise) {
      await db.insert(productPrices).values({
        productId: before.productId,
        variantId: id,
        channel: 'all',
        regularPricePaise: newPrice,
        sellingPricePaise: newPrice,
        changedBy: req.authUser!.id,
      });
    }
    broadcastEvent('public', 'catalog:updated', { type: 'variant', id });
    res.json({ variant: updated });
  } catch (err) {
    console.error('PATCH /admin/variants/:id failed:', err);
    res.status(400).json({ error: 'Failed to update variant.' });
  }
});

// ===================== ADD-ONS =====================

adminCatalogRouter.get('/addons', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const groups = await db
      .select()
      .from(addonGroups)
      .where(eq(addonGroups.storeId, req.authUser!.storeId))
      .orderBy(asc(addonGroups.displayOrder));
    const items = await db.select().from(addons).orderBy(asc(addons.displayOrder));
    res.json({
      groups: groups.map((g) => ({ ...g, addons: items.filter((a) => a.addonGroupId === g.id) })),
    });
  } catch (err) {
    console.error('GET /admin/addons failed:', err);
    res.status(500).json({ error: 'Failed to fetch add-ons.' });
  }
});

adminCatalogRouter.post('/addons/groups', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [group] = await db
      .insert(addonGroups)
      .values({
        storeId: req.authUser!.storeId,
        name: String(b.name).trim(),
        description: b.description?.trim() || null,
        minSelect: Number(b.minSelect ?? 0),
        maxSelect: Number(b.maxSelect ?? 5),
        isRequired: Boolean(b.isRequired),
        isActive: b.isActive !== false,
      })
      .returning();
    res.status(201).json({ group });
  } catch (err) {
    console.error('POST /admin/addons/groups failed:', err);
    res.status(400).json({ error: 'Failed to create add-on group.' });
  }
});

adminCatalogRouter.post('/addons', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [addon] = await db
      .insert(addons)
      .values({
        addonGroupId: Number(b.addonGroupId),
        name: String(b.name).trim(),
        pricePaise: Math.max(0, Math.round(Number(b.pricePaise ?? 0))),
        dietary: b.dietary || 'unknown',
        rawMaterialId: b.rawMaterialId ? Number(b.rawMaterialId) : null,
        consumptionQty: b.consumptionQty ? Number(b.consumptionQty) : null,
        isActive: b.isActive !== false,
      })
      .returning();
    res.status(201).json({ addon });
  } catch (err) {
    console.error('POST /admin/addons failed:', err);
    res.status(400).json({ error: 'Failed to create add-on.' });
  }
});

// ===================== OFFERS & COMBOS =====================

adminCatalogRouter.get('/offers', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(offers)
      .where(eq(offers.storeId, req.authUser!.storeId))
      .orderBy(desc(offers.createdAt));
    res.json({ offers: rows });
  } catch (err) {
    console.error('GET /admin/offers failed:', err);
    res.status(500).json({ error: 'Failed to load offers.' });
  }
});

adminCatalogRouter.post('/offers', requirePermission('offers:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const resolvedOfferType = b.offerType || (b.discountType === 'flat' ? 'fixed' : 'percentage');
    const resolvedDiscountBps =
      b.discountBps !== undefined
        ? Math.max(0, Math.round(Number(b.discountBps)))
        : b.discountType === 'percent' && b.discountValue != null
          ? Math.max(0, Math.round(Number(b.discountValue) * 100))
          : 0;
    const resolvedDiscountPaise =
      b.discountPaise !== undefined
        ? Math.max(0, Math.round(Number(b.discountPaise)))
        : b.discountType === 'flat' && b.discountValue != null
          ? Math.max(0, Math.round(Number(b.discountValue) * 100))
          : 0;

    const [created] = await db
      .insert(offers)
      .values({
        storeId: req.authUser!.storeId,
        name: String(b.name).trim(),
        code: b.code ? String(b.code).trim().toUpperCase() : null,
        offerType: resolvedOfferType,
        discountBps: resolvedDiscountBps,
        discountPaise: resolvedDiscountPaise,
        maxDiscountPaise: b.maxDiscountPaise != null ? Math.round(Number(b.maxDiscountPaise)) : null,
        minOrderPaise: Math.max(0, Math.round(Number(b.minOrderPaise ?? 0))),
        applicableChannelsJson: Array.isArray(b.applicableChannels)
          ? b.applicableChannels
          : ['dine_in', 'takeaway', 'delivery'],
        targetProductId: b.targetProductId ? Number(b.targetProductId) : null,
        targetCategoryId: b.targetCategoryId ? Number(b.targetCategoryId) : null,
        usageLimit: b.usageLimit ? Number(b.usageLimit) : null,
        stackable: Boolean(b.stackable),
        validFrom: b.validFrom ? new Date(b.validFrom) : null,
        validTo: b.validTo ? new Date(b.validTo) : null,
        isActive: b.isActive !== false,
      })
      .returning();

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'create',
      entityType: 'offer',
      entityId: created.id,
      afterJson: created,
      ipAddress: req.ip,
    });
    res.status(201).json({ offer: created });
  } catch (err) {
    console.error('POST /admin/offers failed:', err);
    res.status(400).json({ error: 'Failed to create offer.' });
  }
});

adminCatalogRouter.patch('/offers/:id', requirePermission('offers:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(offers).where(eq(offers.id, id));
    if (!before) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(offers)
      .set({
        name: b.name ?? before.name,
        code: b.code !== undefined ? (b.code ? String(b.code).trim().toUpperCase() : null) : before.code,
        discountBps: b.discountBps !== undefined ? Math.round(Number(b.discountBps)) : before.discountBps,
        discountPaise: b.discountPaise !== undefined ? Math.round(Number(b.discountPaise)) : before.discountPaise,
        minOrderPaise: b.minOrderPaise !== undefined ? Math.round(Number(b.minOrderPaise)) : before.minOrderPaise,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(offers.id, id))
      .returning();
    res.json({ offer: updated });
  } catch (err) {
    console.error('PATCH /admin/offers/:id failed:', err);
    res.status(400).json({ error: 'Failed to update offer.' });
  }
});

adminCatalogRouter.get('/combos', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(combos)
      .where(eq(combos.storeId, req.authUser!.storeId))
      .orderBy(asc(combos.displayOrder));
    const comps = await db.select().from(comboComponents);
    res.json({
      combos: rows.map((c) => ({ ...c, components: comps.filter((cp) => cp.comboId === c.id) })),
    });
  } catch (err) {
    console.error('GET /admin/combos failed:', err);
    res.status(500).json({ error: 'Failed to load combos.' });
  }
});

adminCatalogRouter.post('/combos', requirePermission('offers:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const regularPaise = Math.max(0, Math.round(Number(b.regularCombinedPaise ?? 0)));
    const offerPaise = Math.max(0, Math.round(Number(b.offerPricePaise ?? 0)));
    const savingPaise = Math.max(0, regularPaise - offerPaise);
    const calcPct = regularPaise > 0 ? Math.round(((regularPaise - offerPaise) / regularPaise) * 10000) / 100 : 0;

    const [created] = await db
      .insert(combos)
      .values({
        storeId: req.authUser!.storeId,
        code: b.code?.trim().toUpperCase() || `CMB-${crypto.randomInt(1000, 9999)}`,
        name: String(b.name).trim(),
        slug: `${slugify(b.name)}-${crypto.randomBytes(2).toString('hex')}`,
        description: b.description?.trim() || null,
        comboType: b.comboType || 'fixed',
        imageUrl: b.imageUrl?.trim() || null,
        regularCombinedPaise: regularPaise,
        offerPricePaise: offerPaise,
        packagingCostPaise: Math.max(0, Math.round(Number(b.packagingCostPaise ?? 0))),
        savingPaise,
        calculatedDiscountPct: calcPct,
        isAvailable: b.isAvailable !== false,
        isActive: b.isActive !== false,
        displayOrder: Number(b.displayOrder ?? 99),
      })
      .returning();

    if (Array.isArray(b.components)) {
      for (const comp of b.components) {
        await db.insert(comboComponents).values({
          comboId: created.id,
          productId: comp.productId ? Number(comp.productId) : null,
          variantId: comp.variantId ? Number(comp.variantId) : null,
          componentName: String(comp.componentName || 'Item'),
          quantity: Math.max(1, Number(comp.quantity ?? 1)),
          isRequired: comp.isRequired !== false,
          substitutionGroup: comp.substitutionGroup?.trim() || null,
          kitchenStation: comp.kitchenStation?.trim() || null,
        });
      }
    }
    broadcastEvent('public', 'catalog:updated', { type: 'combo', id: created.id });
    res.status(201).json({ combo: created });
  } catch (err) {
    console.error('POST /admin/combos failed:', err);
    res.status(400).json({ error: 'Failed to create combo.' });
  }
});

adminCatalogRouter.patch('/combos/:id', requirePermission('offers:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(combos).where(eq(combos.id, id));
    if (!before) {
      res.status(404).json({ error: 'Combo not found.' });
      return;
    }
    const b = req.body;
    const regularPaise =
      b.regularCombinedPaise !== undefined ? Math.round(Number(b.regularCombinedPaise)) : before.regularCombinedPaise;
    const offerPaise =
      b.offerPricePaise !== undefined ? Math.round(Number(b.offerPricePaise)) : before.offerPricePaise;
    const calcPct = regularPaise > 0 ? Math.round(((regularPaise - offerPaise) / regularPaise) * 10000) / 100 : 0;

    const [updated] = await db
      .update(combos)
      .set({
        name: b.name ?? before.name,
        description: b.description !== undefined ? b.description : before.description,
        comboType: b.comboType ?? before.comboType,
        regularCombinedPaise: regularPaise,
        offerPricePaise: offerPaise,
        packagingCostPaise:
          b.packagingCostPaise !== undefined ? Math.max(0, Math.round(Number(b.packagingCostPaise))) : before.packagingCostPaise,
        savingPaise: Math.max(0, regularPaise - offerPaise),
        calculatedDiscountPct: calcPct,
        isAvailable: b.isAvailable !== undefined ? Boolean(b.isAvailable) : before.isAvailable,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(combos.id, id))
      .returning();

    if (Array.isArray(b.components)) {
      await db.delete(comboComponents).where(eq(comboComponents.comboId, id));
      for (const comp of b.components) {
        await db.insert(comboComponents).values({
          comboId: id,
          productId: comp.productId ? Number(comp.productId) : null,
          variantId: comp.variantId ? Number(comp.variantId) : null,
          componentName: String(comp.componentName || 'Item'),
          quantity: Math.max(1, Number(comp.quantity ?? 1)),
          isRequired: comp.isRequired !== false,
          substitutionGroup: comp.substitutionGroup?.trim() || null,
          kitchenStation: comp.kitchenStation?.trim() || null,
        });
      }
    }
    broadcastEvent('public', 'catalog:updated', { type: 'combo', id });
    res.json({ combo: updated });
  } catch (err) {
    console.error('PATCH /admin/combos/:id failed:', err);
    res.status(400).json({ error: 'Failed to update combo.' });
  }
});

// ===================== HERO & CMS =====================

adminCatalogRouter.get('/hero', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const slides = await db
      .select()
      .from(heroSlides)
      .where(eq(heroSlides.storeId, req.authUser!.storeId))
      .orderBy(asc(heroSlides.displayOrder), asc(heroSlides.id));
    res.json({ slides });
  } catch (err) {
    console.error('GET /admin/hero failed:', err);
    res.status(500).json({ error: 'Failed to load hero slides.' });
  }
});

adminCatalogRouter.post('/hero', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [slide] = await db
      .insert(heroSlides)
      .values({
        storeId: req.authUser!.storeId,
        mediaType: b.mediaType || 'image',
        desktopImageUrl: b.desktopImageUrl?.trim() || null,
        mobileImageUrl: b.mobileImageUrl?.trim() || null,
        videoUrl: b.videoUrl?.trim() || null,
        posterImageUrl: b.posterImageUrl?.trim() || null,
        eyebrow: b.eyebrow?.trim() || null,
        heading: b.heading?.trim() || null,
        subheading: b.subheading?.trim() || null,
        ctaText: b.ctaText?.trim() || 'Explore Menu',
        ctaDestination: b.ctaDestination?.trim() || '/menu/',
        overlayOpacityBps: Number(b.overlayOpacityBps ?? 6500),
        slideDurationMs: Number(b.slideDurationMs ?? 3000),
        autoplay: b.autoplay !== false,
        displayOrder: Number(b.displayOrder ?? 10),
        status: b.status || 'published',
        isActive: b.isActive !== false,
      })
      .returning();
    broadcastEvent('public', 'cms:updated', { type: 'hero', id: slide.id });
    res.status(201).json({ slide });
  } catch (err) {
    console.error('POST /admin/hero failed:', err);
    res.status(400).json({ error: 'Failed to create hero slide.' });
  }
});

adminCatalogRouter.patch('/hero/:id', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(heroSlides).where(eq(heroSlides.id, id));
    if (!before) {
      res.status(404).json({ error: 'Hero slide not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(heroSlides)
      .set({
        mediaType: b.mediaType ?? before.mediaType,
        desktopImageUrl: b.desktopImageUrl !== undefined ? b.desktopImageUrl : before.desktopImageUrl,
        mobileImageUrl: b.mobileImageUrl !== undefined ? b.mobileImageUrl : before.mobileImageUrl,
        videoUrl: b.videoUrl !== undefined ? b.videoUrl : before.videoUrl,
        posterImageUrl: b.posterImageUrl !== undefined ? b.posterImageUrl : before.posterImageUrl,
        eyebrow: b.eyebrow !== undefined ? b.eyebrow : before.eyebrow,
        heading: b.heading !== undefined ? b.heading : before.heading,
        subheading: b.subheading !== undefined ? b.subheading : before.subheading,
        ctaText: b.ctaText !== undefined ? b.ctaText : before.ctaText,
        ctaDestination: b.ctaDestination !== undefined ? b.ctaDestination : before.ctaDestination,
        overlayOpacityBps: b.overlayOpacityBps !== undefined ? Number(b.overlayOpacityBps) : before.overlayOpacityBps,
        slideDurationMs: b.slideDurationMs !== undefined ? Number(b.slideDurationMs) : before.slideDurationMs,
        autoplay: b.autoplay !== undefined ? Boolean(b.autoplay) : before.autoplay,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : before.displayOrder,
        status: b.status ?? before.status,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(heroSlides.id, id))
      .returning();
    broadcastEvent('public', 'cms:updated', { type: 'hero', id });
    res.json({ slide: updated });
  } catch (err) {
    console.error('PATCH /admin/hero/:id failed:', err);
    res.status(400).json({ error: 'Failed to update hero slide.' });
  }
});

adminCatalogRouter.get('/cms', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [pages, seo, assets] = await Promise.all([
      db.select().from(cmsPages).where(eq(cmsPages.storeId, storeId)),
      db.select().from(seoMetadata).where(eq(seoMetadata.storeId, storeId)),
      db.select().from(mediaAssets).where(eq(mediaAssets.storeId, storeId)).orderBy(desc(mediaAssets.createdAt)).limit(50),
    ]);
    res.json({ pages, seo, mediaAssets: assets });
  } catch (err) {
    console.error('GET /admin/cms failed:', err);
    res.status(500).json({ error: 'Failed to load CMS content.' });
  }
});

adminCatalogRouter.put('/cms/pages/:slug', requirePermission('cms:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const slug = slugify(req.params.slug);
    const { title, contentJson, status } = req.body;
    const [page] = await db
      .insert(cmsPages)
      .values({
        storeId,
        slug,
        title: title || slug,
        contentJson: contentJson || {},
        status: status || 'published',
        updatedBy: req.authUser!.id,
      })
      .onConflictDoUpdate({
        target: [cmsPages.storeId, cmsPages.slug],
        set: {
          title: title || slug,
          contentJson: contentJson || {},
          status: status || 'published',
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        },
      })
      .returning();
    broadcastEvent('public', 'cms:updated', { type: 'page', slug });
    res.json({ page });
  } catch (err) {
    console.error('PUT /admin/cms/pages/:slug failed:', err);
    res.status(400).json({ error: 'Failed to save CMS page.' });
  }
});
