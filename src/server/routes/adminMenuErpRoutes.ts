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
  branchPrices,
  branchProductAvailability,
  categories,
  comboComponents,
  combos,
  importBatches,
  importValidationErrors,
  ingredients,
  mediaAssets,
  menuSections,
  orderItems,
  preparationSops,
  productAddonGroups,
  productImages,
  productIngredients,
  productPrices,
  products,
  productVariants,
  rawMaterials,
  recipeIngredients,
  recipes,
  recipeVersions,
  sopSteps,
  sopVersions,
  stores,
  taxConfigurations,
  unitConversions,
  units,
  userRoles,
} from '../../db/schema.ts';
import {
  type AuthRequest,
  requireAnyPermission,
  requireAuth,
  requirePermission,
  writeAuditLog,
} from '../../middleware/auth.ts';
import { broadcastEvent } from '../realtime.ts';
import {
  calculateComboCosting,
  calculateProductCosting,
  calculateRecipeCost,
  convertQuantity,
  detectCircularSubRecipe,
  type RawMaterialCostInput,
  type RecipeGraphNode,
} from '../services/costingEngine.ts';
import {
  commitImportBatch,
  generateFull16SheetWorkbook,
  generateSimplifiedTemplate,
  parseAndPreviewImport,
  sanitizeCellOutput,
  type ImportRowAction,
} from '../services/excelMenuService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_MENU_JSON_PATH = path.resolve(__dirname, '../../../site/assets/data/menu.json');
const UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const memorySpreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const ALLOWED_MEDIA_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'application/pdf',
]);

const diskMediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MEDIA_MIME.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Allowed: JPG, PNG, WebP, MP4, WebM, PDF.'));
      return;
    }
    cb(null, true);
  },
});

export const adminMenuErpRouter = Router();
adminMenuErpRouter.use(requireAuth);

function slugify(val: string): string {
  return val
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * T414 Security: Enforce branch-level authorization server-side.
 * owner_super_admin can access any valid branch; other staff can only access branches assigned in user_roles.
 */
async function resolveAuthorizedStoreId(req: AuthRequest, requestedStoreId?: unknown): Promise<number> {
  const user = req.authUser!;
  if (!requestedStoreId) return user.storeId;
  const targetId = Number(requestedStoreId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new Error('Invalid branch/store ID.');
  }
  if (targetId === user.storeId) return targetId;
  if (user.roles.includes('owner_super_admin')) {
    const [exists] = await db.select({ id: stores.id }).from(stores).where(eq(stores.id, targetId));
    if (!exists) throw new Error('Requested branch not found.');
    return targetId;
  }
  const assigned = await db
    .select({ storeId: userRoles.storeId })
    .from(userRoles)
    .where(and(eq(userRoles.userId, user.id), eq(userRoles.storeId, targetId)));
  if (assigned.length === 0) {
    const err = new Error('Forbidden: You are not authorized to access or modify this branch.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  return targetId;
}

// ============================================================================
// T401 & T416 — MENU DASHBOARD & RECONCILIATION AUDIT
// ============================================================================

adminMenuErpRouter.get('/menu-dashboard', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [
      sectionRows,
      catRows,
      prodRows,
      varRows,
      imgRows,
      comboRows,
      addonGrpRows,
      matRows,
      ingRows,
      recRows,
      sopRows,
      batchRows,
      bPriceRows,
      bAvailRows,
    ] = await Promise.all([
      db.select().from(menuSections).where(eq(menuSections.storeId, storeId)),
      db.select().from(categories).where(eq(categories.storeId, storeId)),
      db.select().from(products).where(eq(products.storeId, storeId)),
      db.select().from(productVariants),
      db.select().from(productImages),
      db.select().from(combos).where(eq(combos.storeId, storeId)),
      db.select().from(addonGroups).where(eq(addonGroups.storeId, storeId)),
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)),
      db.select().from(ingredients).where(eq(ingredients.storeId, storeId)),
      db.select().from(recipes).where(eq(recipes.storeId, storeId)),
      db.select().from(preparationSops).where(eq(preparationSops.storeId, storeId)),
      db.select().from(importBatches).where(eq(importBatches.storeId, storeId)).orderBy(desc(importBatches.createdAt)).limit(5),
      db.select().from(branchPrices).where(eq(branchPrices.storeId, storeId)),
      db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, storeId)),
    ]);

    const activeProducts = prodRows.filter((p) => !p.isArchived);
    const prodIdSet = new Set(activeProducts.map((p) => p.id));
    const activeVariants = varRows.filter((v) => prodIdSet.has(v.productId) && v.isActive);
    const missingImages = activeProducts.filter((p) => !p.primaryImageUrl);
    const unlinkedRecipes = activeProducts.filter((p) => !recRows.some((r) => r.productId === p.id));
    const pendingRecipes = recRows.filter((r) => ['draft', 'under_review'].includes(r.status));
    const pendingSops = sopRows.filter((s) => ['draft', 'under_review'].includes(s.status));
    const pendingIngredients = ingRows.filter((i) => i.approvalStatus !== 'approved');

    // Audit image uniqueness across active products
    const imageFrequency = new Map<string, number>();
    for (const p of activeProducts) {
      if (p.primaryImageUrl) {
        imageFrequency.set(p.primaryImageUrl, (imageFrequency.get(p.primaryImageUrl) ?? 0) + 1);
      }
    }

    res.json({
      kpis: {
        menuSections: sectionRows.length,
        totalCategories: catRows.length,
        activeCategories: catRows.filter((c) => c.isActive).length,
        totalProducts: activeProducts.length,
        activeProducts: activeProducts.filter((p) => p.isActive).length,
        availableProducts: activeProducts.filter((p) => p.isAvailable).length,
        outOfStockProducts: activeProducts.filter((p) => !p.isAvailable).length,
        archivedProducts: prodRows.filter((p) => p.isArchived).length,
        totalVariants: activeVariants.length,
        productsWithVariants: new Set(activeVariants.map((v) => v.productId)).size,
        totalCombos: comboRows.length,
        totalAddonGroups: addonGrpRows.length,
        totalProductImages: imgRows.length,
        uniqueFoodImages: imageFrequency.size,
        productsMissingImages: missingImages.length,
        rawMaterialsCount: matRows.length,
        ingredientsCount: ingRows.length,
        recipesCount: recRows.length,
        approvedRecipesCount: recRows.filter((r) => ['approved', 'active'].includes(r.status)).length,
        productsWithoutRecipe: unlinkedRecipes.length,
        sopsCount: sopRows.length,
        approvedSopsCount: sopRows.filter((s) => ['approved', 'active'].includes(s.status)).length,
        branchPriceOverrides: bPriceRows.filter((bp) => bp.isActive).length,
        branchAvailabilityOverrides: bAvailRows.length,
        pendingApprovals: pendingRecipes.length + pendingSops.length + pendingIngredients.length,
      },
      recentImports: batchRows,
      missingImageProducts: missingImages.slice(0, 20).map((p) => ({ id: p.id, sku: p.sku, name: p.name })),
    });
  } catch (err) {
    console.error('GET /admin/menu-dashboard failed:', err);
    res.status(500).json({ error: 'Failed to load menu management dashboard.' });
  }
});

adminMenuErpRouter.get('/menu-audit', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [catRows, prodRows, varRows, comboRows] = await Promise.all([
      db.select().from(categories).where(eq(categories.storeId, storeId)),
      db.select().from(products).where(eq(products.storeId, storeId)),
      db.select().from(productVariants),
      db.select().from(combos).where(eq(combos.storeId, storeId)),
    ]);
    let sourceSummary: Record<string, unknown> | null = null;
    if (fs.existsSync(SITE_MENU_JSON_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SITE_MENU_JSON_PATH, 'utf-8'));
      sourceSummary = {
        sourceDocument: parsed.sourceDocument,
        sourcePageCount: parsed.sourcePageCount,
        categoriesCount: parsed.categories?.length ?? 0,
        productsCount: parsed.products?.length ?? 0,
        combosCount: parsed.combos?.length ?? 0,
        similarNamesCount: parsed.audit?.similarNames?.length ?? 0,
        discrepancies: parsed.audit?.discrepancies ?? [],
      };
    }
    res.json({
      source: sourceSummary,
      database: {
        categoriesCount: catRows.length,
        activeProductsCount: prodRows.filter((p) => !p.isArchived).length,
        variantsCount: varRows.length,
        combosCount: comboRows.length,
        comboDiscrepancies: comboRows
          .filter((c) => c.discrepancyNote)
          .map((c) => ({
            id: c.id,
            name: c.name,
            advertisedDiscountPct: c.advertisedDiscountPct,
            calculatedDiscountPct: c.calculatedDiscountPct,
            note: c.discrepancyNote,
          })),
      },
    });
  } catch (err) {
    console.error('GET /admin/menu-audit failed:', err);
    res.status(500).json({ error: 'Failed to run menu audit.' });
  }
});

// ============================================================================
// T402 — MENU SECTIONS & CATEGORY DELETE GUARD / REORDER
// ============================================================================

adminMenuErpRouter.get('/menu-sections', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(menuSections)
      .where(eq(menuSections.storeId, req.authUser!.storeId))
      .orderBy(asc(menuSections.displayOrder), asc(menuSections.id));
    res.json({ sections: rows });
  } catch (err) {
    console.error('GET /admin/menu-sections failed:', err);
    res.status(500).json({ error: 'Failed to fetch menu sections.' });
  }
});

adminMenuErpRouter.post('/menu-sections', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.name?.trim()) {
      res.status(400).json({ error: 'Menu section name is required.' });
      return;
    }
    const code = b.code?.trim() ? slugify(b.code) : slugify(b.name);
    const [created] = await db
      .insert(menuSections)
      .values({
        storeId: req.authUser!.storeId,
        code,
        name: b.name.trim(),
        description: b.description?.trim() || null,
        displayOrder: Number(b.displayOrder ?? 10),
        isActive: b.isActive !== false,
      })
      .returning();
    broadcastEvent('public', 'catalog:updated', { type: 'menu_section', id: created.id });
    res.status(201).json({ section: created });
  } catch (err) {
    console.error('POST /admin/menu-sections failed:', err);
    res.status(400).json({ error: 'Could not create menu section (code may already exist).' });
  }
});

adminMenuErpRouter.patch('/menu-sections/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(menuSections).where(eq(menuSections.id, id));
    if (!before) {
      res.status(404).json({ error: 'Menu section not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(menuSections)
      .set({
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        description: b.description !== undefined ? b.description : before.description,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : before.displayOrder,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(menuSections.id, id))
      .returning();
    broadcastEvent('public', 'catalog:updated', { type: 'menu_section', id });
    res.json({ section: updated });
  } catch (err) {
    console.error('PATCH /admin/menu-sections/:id failed:', err);
    res.status(400).json({ error: 'Failed to update menu section.' });
  }
});

adminMenuErpRouter.delete('/categories/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [cat] = await db
      .select()
      .from(categories)
      .where(and(eq(categories.id, id), eq(categories.storeId, req.authUser!.storeId)));
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }

    const activeProducts = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.categoryId, id), eq(products.isArchived, false)));
    if (activeProducts.length > 0) {
      res.status(409).json({
        error: `Cannot delete category "${cat.name}": ${activeProducts.length} active product(s) are assigned to it. Reassign or archive those products first.`,
      });
      return;
    }

    const childCats = await db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, id));
    if (childCats.length > 0) {
      res.status(409).json({
        error: `Cannot delete category "${cat.name}": ${childCats.length} subcategory(s) reference it.`,
      });
      return;
    }

    await db.delete(categories).where(eq(categories.id, id));
    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'delete',
      entityType: 'category',
      entityId: id,
      beforeJson: cat,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'category', id });
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /admin/categories/:id failed:', err);
    res.status(400).json({ error: 'Category cannot be deleted while referenced by historical products.' });
  }
});

// ============================================================================
// T403, T404, T407 — FULL PRODUCT DETAIL, DUPLICATE AS DRAFT, BULK UPDATE, ARCHIVE GUARD, MEDIA LIBRARY
// ============================================================================

adminMenuErpRouter.get('/products/:id/full', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.storeId, req.authUser!.storeId)));
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [vars, imgs, addonLinks, prodIngs, recRows, sopRows, bPrices, bAvails] = await Promise.all([
      db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.displayOrder)),
      db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.sortOrder)),
      db.select().from(productAddonGroups).where(eq(productAddonGroups.productId, id)),
      db.select().from(productIngredients).where(eq(productIngredients.productId, id)),
      db.select().from(recipes).where(eq(recipes.productId, id)),
      db.select().from(preparationSops).where(eq(preparationSops.productId, id)),
      db.select().from(branchPrices).where(eq(branchPrices.productId, id)),
      db.select().from(branchProductAvailability).where(eq(branchProductAvailability.productId, id)),
    ]);

    res.json({
      product: {
        ...prod,
        variants: vars,
        images: imgs,
        addonGroupIds: addonLinks.map((l) => l.addonGroupId),
        productIngredients: prodIngs,
        recipes: recRows,
        sops: sopRows,
        branchPrices: bPrices,
        branchAvailability: bAvails,
      },
    });
  } catch (err) {
    console.error('GET /admin/products/:id/full failed:', err);
    res.status(500).json({ error: 'Failed to load full product record.' });
  }
});

adminMenuErpRouter.post('/products/:id/duplicate', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [orig] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.storeId, req.authUser!.storeId)));
    if (!orig) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const copyName = `${orig.name} (Copy)`;
    const copySku = `${orig.sku}-CPY-${suffix}`;
    const copySlug = `${slugify(orig.name)}-copy-${suffix.toLowerCase()}`;

    const [created] = await db.transaction(async (tx) => {
      const [np] = await tx
        .insert(products)
        .values({
          storeId: orig.storeId,
          productCode: orig.productCode ? `${orig.productCode}-CPY` : copySku,
          sku: copySku,
          name: copyName,
          displayName: copyName,
          slug: copySlug,
          categoryId: orig.categoryId,
          subcategoryId: orig.subcategoryId,
          description: orig.description,
          productType: orig.productType,
          dietary: orig.dietary,
          allergensJson: orig.allergensJson,
          spiceLevel: orig.spiceLevel,
          kitchenStation: orig.kitchenStation,
          tagsJson: orig.tagsJson,
          primaryImageUrl: orig.primaryImageUrl,
          defaultUnit: orig.defaultUnit,
          regularPricePaise: orig.regularPricePaise,
          sellingPricePaise: orig.sellingPricePaise,
          packagingCostPaise: orig.packagingCostPaise,
          variableCostPaise: orig.variableCostPaise,
          targetMarginBps: orig.targetMarginBps,
          taxInclusive: orig.taxInclusive,
          prepTimeMins: orig.prepTimeMins,
          isFeatured: false,
          isAvailable: false,
          isActive: false, // Duplicate starts as inactive draft until reviewed!
          displayOrder: orig.displayOrder + 1,
          verificationStatus: 'draft',
        })
        .returning();

      const origVars = await tx.select().from(productVariants).where(eq(productVariants.productId, orig.id));
      for (const v of origVars) {
        await tx.insert(productVariants).values({
          productId: np.id,
          label: v.label,
          portionQty: v.portionQty,
          measurementUnit: v.measurementUnit,
          prepTimeMins: v.prepTimeMins,
          pricePaise: v.pricePaise,
          isDefault: v.isDefault,
          isAvailable: v.isAvailable,
          isActive: v.isActive,
          displayOrder: v.displayOrder,
        });
      }

      if (orig.primaryImageUrl) {
        await tx.insert(productImages).values({
          productId: np.id,
          imageUrl: orig.primaryImageUrl,
          altText: np.name,
          sortOrder: 1,
          isPrimary: true,
        });
      }

      return [np];
    });

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'duplicate_as_draft',
      entityType: 'product',
      entityId: created.id,
      afterJson: { sourceProductId: id, createdProductId: created.id },
      ipAddress: req.ip,
    });
    res.status(201).json({ product: created });
  } catch (err) {
    console.error('POST /admin/products/:id/duplicate failed:', err);
    res.status(400).json({ error: 'Failed to duplicate product.' });
  }
});

adminMenuErpRouter.post('/products/bulk-update', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const { productIds, action, payload, dryRun } = req.body as {
      productIds: number[];
      action: 'availability' | 'category' | 'price_adjust' | 'active_status';
      payload: Record<string, unknown>;
      dryRun?: boolean;
    };

    if (!Array.isArray(productIds) || productIds.length === 0) {
      res.status(400).json({ error: 'Select at least one product.' });
      return;
    }

    const targets = await db
      .select()
      .from(products)
      .where(and(eq(products.storeId, storeId), inArray(products.id, productIds.map(Number))));

    if (targets.length === 0) {
      res.status(404).json({ error: 'No matching products found.' });
      return;
    }

    if (action === 'price_adjust') {
      const mode = String(payload.mode || 'percent'); // percent | flat_paise
      const value = Number(payload.value ?? 0);
      if (!Number.isFinite(value)) {
        res.status(400).json({ error: 'Invalid price adjustment value.' });
        return;
      }

      const preview = targets.map((p) => {
        const delta =
          mode === 'percent' ? Math.round((p.sellingPricePaise * value) / 100) : Math.round(value);
        const nextSelling = Math.max(0, p.sellingPricePaise + delta);
        const nextRegular = Math.max(nextSelling, p.regularPricePaise + delta);
        return {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          beforeSellingPaise: p.sellingPricePaise,
          afterSellingPaise: nextSelling,
          beforeRegularPaise: p.regularPricePaise,
          afterRegularPaise: nextRegular,
        };
      });

      if (dryRun) {
        res.json({ dryRun: true, count: preview.length, preview });
        return;
      }

      await db.transaction(async (tx) => {
        for (const row of preview) {
          await tx
            .update(products)
            .set({
              sellingPricePaise: row.afterSellingPaise,
              regularPricePaise: row.afterRegularPaise,
              updatedAt: new Date(),
            })
            .where(eq(products.id, row.productId));
          await tx.insert(productPrices).values({
            productId: row.productId,
            channel: 'all',
            regularPricePaise: row.afterRegularPaise,
            sellingPricePaise: row.afterSellingPaise,
            changedBy: req.authUser!.id,
          });
        }
      });

      await writeAuditLog({
        storeId,
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: 'bulk_price_adjust',
        entityType: 'product',
        afterJson: { count: preview.length, mode, value },
        ipAddress: req.ip,
      });
      broadcastEvent('public', 'catalog:updated', { type: 'bulk_price_update' });
      res.json({ dryRun: false, updatedCount: preview.length, preview });
      return;
    }

    if (action === 'availability') {
      const isAvailable = Boolean(payload.isAvailable);
      if (dryRun) {
        res.json({ dryRun: true, count: targets.length, isAvailable });
        return;
      }
      await db
        .update(products)
        .set({ isAvailable, updatedAt: new Date() })
        .where(and(eq(products.storeId, storeId), inArray(products.id, targets.map((t) => t.id))));
      broadcastEvent('public', 'catalog:updated', { type: 'bulk_availability' });
      res.json({ updatedCount: targets.length });
      return;
    }

    if (action === 'active_status') {
      const isActive = Boolean(payload.isActive);
      await db
        .update(products)
        .set({ isActive, updatedAt: new Date() })
        .where(and(eq(products.storeId, storeId), inArray(products.id, targets.map((t) => t.id))));
      broadcastEvent('public', 'catalog:updated', { type: 'bulk_status' });
      res.json({ updatedCount: targets.length });
      return;
    }

    if (action === 'category') {
      const categoryId = Number(payload.categoryId);
      if (!categoryId) {
        res.status(400).json({ error: 'Target categoryId is required.' });
        return;
      }
      await db
        .update(products)
        .set({ categoryId, updatedAt: new Date() })
        .where(and(eq(products.storeId, storeId), inArray(products.id, targets.map((t) => t.id))));
      broadcastEvent('public', 'catalog:updated', { type: 'bulk_category' });
      res.json({ updatedCount: targets.length });
      return;
    }

    res.status(400).json({ error: 'Unsupported bulk action.' });
  } catch (err) {
    console.error('POST /admin/products/bulk-update failed:', err);
    res.status(400).json({ error: 'Bulk product update failed.' });
  }
});

// Safe delete/archive guard: never hard-delete products referenced in order_items
adminMenuErpRouter.delete('/products/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.storeId, req.authUser!.storeId)));
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const referencedOrders = await db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, id)).limit(1);
    await db
      .update(products)
      .set({ isArchived: true, isActive: false, isAvailable: false, updatedAt: new Date() })
      .where(eq(products.id, id));

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'archive',
      entityType: 'product',
      entityId: id,
      afterJson: { referencedInHistoricalOrders: referencedOrders.length > 0 },
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'product_archived', id });
    res.json({
      ok: true,
      archived: true,
      message:
        referencedOrders.length > 0
          ? 'Product archived (historical orders preserved — hard delete blocked).'
          : 'Product safely archived.',
    });
  } catch (err) {
    console.error('DELETE /admin/products/:id failed:', err);
    res.status(400).json({ error: 'Failed to archive product.' });
  }
});

adminMenuErpRouter.delete('/variants/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const refs = await db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.variantId, id)).limit(1);
    if (refs.length > 0) {
      await db.update(productVariants).set({ isActive: false, isAvailable: false, updatedAt: new Date() }).where(eq(productVariants.id, id));
      broadcastEvent('public', 'catalog:updated', { type: 'variant_deactivated', id });
      res.json({ ok: true, deactivated: true, message: 'Variant deactivated to preserve historical orders.' });
      return;
    }
    await db.delete(productVariants).where(eq(productVariants.id, id));
    broadcastEvent('public', 'catalog:updated', { type: 'variant_deleted', id });
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /admin/variants/:id failed:', err);
    res.status(400).json({ error: 'Failed to remove variant.' });
  }
});

// T407: Media Library + /upload compatibility alias + set primary / alt text
adminMenuErpRouter.get('/media', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const [uploaded, prodImgs] = await Promise.all([
      db.select().from(mediaAssets).where(eq(mediaAssets.storeId, storeId)).orderBy(desc(mediaAssets.createdAt)),
      db.select().from(productImages).orderBy(desc(productImages.createdAt)),
    ]);

    const seen = new Set<string>();
    const combined: Array<{ id: string; url: string; label: string; source: string; mimeType: string }> = [];

    for (const a of uploaded) {
      if (!seen.has(a.url)) {
        seen.add(a.url);
        combined.push({
          id: `asset-${a.id}`,
          url: a.url,
          label: a.originalName,
          source: 'uploaded',
          mimeType: a.mimeType,
        });
      }
    }
    for (const pi of prodImgs) {
      if (!seen.has(pi.imageUrl)) {
        seen.add(pi.imageUrl);
        combined.push({
          id: `prodimg-${pi.id}`,
          url: pi.imageUrl,
          label: pi.altText || path.basename(pi.imageUrl),
          source: 'catalog',
          mimeType: 'image/jpeg',
        });
      }
    }

    const filtered = q ? combined.filter((c) => `${c.label} ${c.url}`.toLowerCase().includes(q)) : combined;
    res.json({ media: filtered, total: filtered.length });
  } catch (err) {
    console.error('GET /admin/media failed:', err);
    res.status(500).json({ error: 'Failed to load media library.' });
  }
});

adminMenuErpRouter.post(
  '/upload',
  requirePermission('catalog:write'),
  diskMediaUpload.single('file'),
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
          assetCategory: typeof req.body.assetCategory === 'string' ? req.body.assetCategory : 'product',
          uploadedBy: req.authUser!.id,
        })
        .returning();
      res.status(201).json({ url, asset });
    } catch (err) {
      console.error('POST /admin/upload failed:', err);
      res.status(500).json({ error: 'Failed to store uploaded file.' });
    }
  },
);

adminMenuErpRouter.patch(
  '/products/:id/images/:imageId',
  requirePermission('catalog:write'),
  async (req: AuthRequest, res) => {
    try {
      const productId = Number(req.params.id);
      const imageId = Number(req.params.imageId);
      const [img] = await db.select().from(productImages).where(eq(productImages.id, imageId));
      if (!img || img.productId !== productId) {
        res.status(404).json({ error: 'Product image not found.' });
        return;
      }
      const b = req.body;
      if (b.isPrimary) {
        await db.update(productImages).set({ isPrimary: false }).where(eq(productImages.productId, productId));
        await db
          .update(products)
          .set({ primaryImageUrl: img.imageUrl, updatedAt: new Date() })
          .where(eq(products.id, productId));
      }
      const [updated] = await db
        .update(productImages)
        .set({
          altText: b.altText !== undefined ? String(b.altText).trim() : img.altText,
          isPrimary: b.isPrimary !== undefined ? Boolean(b.isPrimary) : img.isPrimary,
          sortOrder: b.sortOrder !== undefined ? Number(b.sortOrder) : img.sortOrder,
        })
        .where(eq(productImages.id, imageId))
        .returning();
      broadcastEvent('public', 'catalog:updated', { type: 'product_image', productId });
      res.json({ image: updated });
    } catch (err) {
      console.error('PATCH product image failed:', err);
      res.status(400).json({ error: 'Failed to update product image.' });
    }
  },
);

// ============================================================================
// T408 — UNITS OF MEASUREMENT, CONVERSIONS & RAW MATERIAL UPDATE / CSV EXPORT
// ============================================================================

adminMenuErpRouter.get('/units', requirePermission('inventory:read'), async (_req, res) => {
  try {
    const [unitRows, convRows] = await Promise.all([
      db.select().from(units).orderBy(asc(units.code)),
      db.select().from(unitConversions),
    ]);
    const unitMap = new Map(unitRows.map((u) => [u.id, u]));
    res.json({
      units: unitRows,
      conversions: convRows.map((c) => ({
        ...c,
        fromUnitCode: unitMap.get(c.fromUnitId)?.code ?? '',
        toUnitCode: unitMap.get(c.toUnitId)?.code ?? '',
      })),
    });
  } catch (err) {
    console.error('GET /admin/units failed:', err);
    res.status(500).json({ error: 'Failed to load units of measurement.' });
  }
});

adminMenuErpRouter.post('/units', requirePermission('inventory:manage'), async (req, res) => {
  try {
    const { code, name, unitType } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Unit code and name are required.' });
      return;
    }
    const [created] = await db
      .insert(units)
      .values({
        code: String(code).trim().toLowerCase(),
        name: String(name).trim(),
        unitType: ['weight', 'volume', 'count'].includes(unitType) ? unitType : 'count',
      })
      .returning();
    res.status(201).json({ unit: created });
  } catch (err) {
    console.error('POST /admin/units failed:', err);
    res.status(400).json({ error: 'Failed to create unit (code may already exist).' });
  }
});

adminMenuErpRouter.post('/unit-conversions', requirePermission('inventory:manage'), async (req, res) => {
  try {
    const fromUnitId = Number(req.body.fromUnitId);
    const toUnitId = Number(req.body.toUnitId);
    const multiplier = Number(req.body.multiplier);
    if (!fromUnitId || !toUnitId || fromUnitId === toUnitId || !Number.isFinite(multiplier) || multiplier <= 0) {
      res.status(400).json({ error: 'Two distinct units and a positive multiplier are required.' });
      return;
    }
    const [created] = await db
      .insert(unitConversions)
      .values({ fromUnitId, toUnitId, multiplier })
      .onConflictDoUpdate({
        target: [unitConversions.fromUnitId, unitConversions.toUnitId],
        set: { multiplier },
      })
      .returning();
    res.status(201).json({ conversion: created });
  } catch (err) {
    console.error('POST /admin/unit-conversions failed:', err);
    res.status(400).json({ error: 'Failed to save unit conversion.' });
  }
});

adminMenuErpRouter.delete('/unit-conversions/:id', requirePermission('inventory:manage'), async (req, res) => {
  try {
    await db.delete(unitConversions).where(eq(unitConversions.id, Number(req.params.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /admin/unit-conversions/:id failed:', err);
    res.status(400).json({ error: 'Failed to remove unit conversion.' });
  }
});

adminMenuErpRouter.post('/units/convert', requirePermission('inventory:read'), async (req, res) => {
  try {
    const { quantity, fromUnitId, toUnitId } = req.body;
    const [unitRows, convRows] = await Promise.all([db.select().from(units), db.select().from(unitConversions)]);
    const result = convertQuantity(
      Number(quantity),
      Number(fromUnitId),
      Number(toUnitId),
      convRows,
      new Map(unitRows.map((u) => [u.id, u])),
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('POST /admin/units/convert failed:', err);
    res.status(400).json({ error: 'Unit conversion failed.' });
  }
});

adminMenuErpRouter.patch('/raw-materials/:id', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db
      .select()
      .from(rawMaterials)
      .where(and(eq(rawMaterials.id, id), eq(rawMaterials.storeId, req.authUser!.storeId)));
    if (!before) {
      res.status(404).json({ error: 'Raw material not found.' });
      return;
    }
    const b = req.body;
    const conv = b.conversionFactor !== undefined ? Math.max(0.0001, Number(b.conversionFactor)) : before.conversionFactor;
    const purRate =
      b.purchaseRatePaise !== undefined ? Math.max(0, Math.round(Number(b.purchaseRatePaise))) : before.purchaseRatePaise;
    const costPerCons = Math.round(purRate / conv);

    const [updated] = await db
      .update(rawMaterials)
      .set({
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        category: b.category ?? before.category,
        purchaseUnitId: b.purchaseUnitId ? Number(b.purchaseUnitId) : before.purchaseUnitId,
        baseUnitId: b.baseUnitId !== undefined ? (b.baseUnitId ? Number(b.baseUnitId) : null) : before.baseUnitId,
        consumptionUnitId: b.consumptionUnitId ? Number(b.consumptionUnitId) : before.consumptionUnitId,
        conversionFactor: conv,
        purchaseRatePaise: purRate,
        costPerConsumptionUnitPaise: costPerCons,
        wastageAllowanceBps:
          b.wastageAllowanceBps !== undefined ? Math.max(0, Math.round(Number(b.wastageAllowanceBps))) : before.wastageAllowanceBps,
        minStockQty: b.minStockQty !== undefined ? Number(b.minStockQty) : before.minStockQty,
        reorderLevelQty: b.reorderLevelQty !== undefined ? Number(b.reorderLevelQty) : before.reorderLevelQty,
        storageLocation: b.storageLocation !== undefined ? b.storageLocation : before.storageLocation,
        storageInstructions: b.storageInstructions !== undefined ? b.storageInstructions : before.storageInstructions,
        shelfLifeDays: b.shelfLifeDays !== undefined ? (b.shelfLifeDays ? Number(b.shelfLifeDays) : null) : before.shelfLifeDays,
        defaultSupplierId:
          b.defaultSupplierId !== undefined ? (b.defaultSupplierId ? Number(b.defaultSupplierId) : null) : before.defaultSupplierId,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(rawMaterials.id, id))
      .returning();

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'update',
      entityType: 'raw_material',
      entityId: id,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    res.json({ rawMaterial: updated });
  } catch (err) {
    console.error('PATCH /admin/raw-materials/:id failed:', err);
    res.status(400).json({ error: 'Failed to update raw material.' });
  }
});

adminMenuErpRouter.get('/raw-materials/export.csv', requirePermission('inventory:read'), async (req: AuthRequest, res) => {
  try {
    const [mats, unitRows] = await Promise.all([
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, req.authUser!.storeId)).orderBy(asc(rawMaterials.name)),
      db.select().from(units),
    ]);
    const unitMap = new Map(unitRows.map((u) => [u.id, u.code]));
    const headers = [
      'code',
      'name',
      'category',
      'purchase_unit',
      'consumption_unit',
      'conversion_factor',
      'purchase_rate_inr',
      'wastage_pct',
      'current_stock',
      'reorder_level',
      'storage_location',
      'shelf_life_days',
    ];
    const esc = (v: unknown) => `"${String(sanitizeCellOutput(v)).replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...mats.map((m) =>
        [
          m.code,
          m.name,
          m.category,
          unitMap.get(m.purchaseUnitId) ?? '',
          unitMap.get(m.consumptionUnitId) ?? '',
          m.conversionFactor,
          (m.purchaseRatePaise / 100).toFixed(2),
          (m.wastageAllowanceBps / 100).toFixed(2),
          m.currentStockQty,
          m.reorderLevelQty,
          m.storageLocation ?? '',
          m.shelfLifeDays ?? '',
        ]
          .map(esc)
          .join(','),
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="711-cafe-raw-materials.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    console.error('GET /admin/raw-materials/export.csv failed:', err);
    res.status(500).json({ error: 'Failed to export raw materials.' });
  }
});

// ============================================================================
// T409 — INGREDIENT MANAGEMENT (SEPARATING CUSTOMER-FACING VS CONFIDENTIAL INTERNAL)
// ============================================================================

adminMenuErpRouter.get('/ingredients', requirePermission('recipes:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [rows, matRows, unitRows] = await Promise.all([
      db.select().from(ingredients).where(eq(ingredients.storeId, storeId)).orderBy(asc(ingredients.name)),
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)),
      db.select().from(units),
    ]);
    const matMap = new Map(matRows.map((m) => [m.id, m.name]));
    const unitMap = new Map(unitRows.map((u) => [u.id, u.code]));
    res.json({
      ingredients: rows.map((i) => ({
        ...i,
        rawMaterialName: i.rawMaterialId ? matMap.get(i.rawMaterialId) ?? null : null,
        defaultUnitCode: i.defaultUnitId ? unitMap.get(i.defaultUnitId) ?? null : null,
      })),
    });
  } catch (err) {
    console.error('GET /admin/ingredients failed:', err);
    res.status(500).json({ error: 'Failed to load ingredients.' });
  }
});

adminMenuErpRouter.post('/ingredients', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    if (!b.name?.trim()) {
      res.status(400).json({ error: 'Ingredient name is required.' });
      return;
    }
    const code = b.code?.trim().toUpperCase() || `ING-${crypto.randomInt(1000, 9999)}`;
    const [created] = await db
      .insert(ingredients)
      .values({
        storeId: req.authUser!.storeId,
        code,
        name: b.name.trim(),
        category: b.category?.trim() || 'general',
        rawMaterialId: b.rawMaterialId ? Number(b.rawMaterialId) : null,
        defaultUnitId: b.defaultUnitId ? Number(b.defaultUnitId) : null,
        customerFacingName: b.customerFacingName?.trim() || null,
        allergensJson: Array.isArray(b.allergens) ? b.allergens : [],
        dietary: b.dietary || 'unknown',
        substitutionNotes: b.substitutionNotes?.trim() || null,
        approvalStatus: 'draft', // Always starts as draft until approved!
        isActive: b.isActive !== false,
      })
      .returning();
    res.status(201).json({ ingredient: created });
  } catch (err) {
    console.error('POST /admin/ingredients failed:', err);
    res.status(400).json({ error: 'Failed to create ingredient.' });
  }
});

adminMenuErpRouter.patch('/ingredients/:id', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.id, id), eq(ingredients.storeId, req.authUser!.storeId)));
    if (!before) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    const b = req.body;
    let approvalStatus = before.approvalStatus;
    let approvedBy = before.approvedBy;
    if (b.approvalStatus === 'approved') {
      const canApprove =
        req.authUser!.roles.includes('owner_super_admin') || req.authUser!.permissions.includes('recipes:approve');
      if (!canApprove) {
        res.status(403).json({ error: 'Approval requires recipes:approve permission.' });
        return;
      }
      approvalStatus = 'approved';
      approvedBy = req.authUser!.id;
    } else if (b.approvalStatus === 'draft') {
      approvalStatus = 'draft';
    }

    const [updated] = await db
      .update(ingredients)
      .set({
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        category: b.category ?? before.category,
        rawMaterialId: b.rawMaterialId !== undefined ? (b.rawMaterialId ? Number(b.rawMaterialId) : null) : before.rawMaterialId,
        defaultUnitId: b.defaultUnitId !== undefined ? (b.defaultUnitId ? Number(b.defaultUnitId) : null) : before.defaultUnitId,
        customerFacingName: b.customerFacingName !== undefined ? b.customerFacingName : before.customerFacingName,
        allergensJson: Array.isArray(b.allergens) ? b.allergens : before.allergensJson,
        dietary: b.dietary ?? before.dietary,
        substitutionNotes: b.substitutionNotes !== undefined ? b.substitutionNotes : before.substitutionNotes,
        approvalStatus,
        approvedBy,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(ingredients.id, id))
      .returning();
    res.json({ ingredient: updated });
  } catch (err) {
    console.error('PATCH /admin/ingredients/:id failed:', err);
    res.status(400).json({ error: 'Failed to update ingredient.' });
  }
});

adminMenuErpRouter.post('/products/:id/ingredients', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const b = req.body;
    const [created] = await db
      .insert(productIngredients)
      .values({
        productId,
        variantId: b.variantId ? Number(b.variantId) : null,
        ingredientId: Number(b.ingredientId),
        quantity: Math.max(0, Number(b.quantity ?? 0)),
        unitId: b.unitId ? Number(b.unitId) : null,
        isOptional: Boolean(b.isOptional),
        substitutionRule: b.substitutionRule?.trim() || null,
        customerVisible: Boolean(b.customerVisible),
        approvalStatus: 'draft',
      })
      .returning();
    res.status(201).json({ productIngredient: created });
  } catch (err) {
    console.error('POST /admin/products/:id/ingredients failed:', err);
    res.status(400).json({ error: 'Failed to link ingredient to product.' });
  }
});

adminMenuErpRouter.delete(
  '/products/:id/ingredients/:linkId',
  requirePermission('recipes:write'),
  async (req, res) => {
    try {
      await db.delete(productIngredients).where(eq(productIngredients.id, Number(req.params.linkId)));
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE product ingredient failed:', err);
      res.status(400).json({ error: 'Failed to unlink ingredient.' });
    }
  },
);

// ============================================================================
// T410 — ADVANCED RECIPE VERSIONING, SUB-RECIPE CYCLE GUARD & STATUS WORKFLOW
// ============================================================================

async function buildRecipeGraphContext(storeId: number) {
  const [matRows, unitRows, convRows, recRows, verRows, ingRows] = await Promise.all([
    db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)),
    db.select().from(units),
    db.select().from(unitConversions),
    db.select().from(recipes).where(eq(recipes.storeId, storeId)),
    db.select().from(recipeVersions).orderBy(desc(recipeVersions.versionNumber)),
    db.select().from(recipeIngredients),
  ]);

  const rawMaterialMap = new Map<number, RawMaterialCostInput>(
    matRows.map((m) => [
      m.id,
      {
        id: m.id,
        code: m.code,
        name: m.name,
        purchaseUnitId: m.purchaseUnitId,
        consumptionUnitId: m.consumptionUnitId,
        conversionFactor: m.conversionFactor,
        purchaseRatePaise: m.purchaseRatePaise,
        costPerConsumptionUnitPaise: m.costPerConsumptionUnitPaise,
        wastageAllowanceBps: m.wastageAllowanceBps,
      },
    ]),
  );
  const unitMap = new Map(unitRows.map((u) => [u.id, u]));

  const subRecipeMap = new Map<number, RecipeGraphNode>();
  const existingEdges = new Map<number, number[]>();

  for (const r of recRows) {
    const activeVer = verRows.find((v) => v.id === r.activeVersionId) || verRows.find((v) => v.recipeId === r.id);
    const lines = activeVer ? ingRows.filter((i) => i.recipeVersionId === activeVer.id) : [];
    subRecipeMap.set(r.id, {
      recipeId: r.id,
      name: r.name,
      yieldQty: activeVer?.yieldQty ?? r.yieldQty,
      yieldUnitId: r.yieldUnitId,
      wastagePctBps: r.wastagePctBps,
      status: r.status,
      lines: lines.map((l) => ({
        id: l.id,
        rawMaterialId: l.rawMaterialId,
        subRecipeId: l.subRecipeId,
        ingredientId: l.ingredientId,
        quantity: l.quantity,
        unitId: l.unitId,
        wastageAllowanceBps: l.wastageAllowanceBps,
        isOptional: l.isOptional,
      })),
    });
    existingEdges.set(
      r.id,
      lines.map((l) => l.subRecipeId).filter((sid): sid is number => sid != null),
    );
  }

  return { matRows, unitRows, convRows, recRows, verRows, ingRows, rawMaterialMap, unitMap, subRecipeMap, existingEdges };
}

adminMenuErpRouter.post('/recipes/:id/versions', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const recipeId = Number(req.params.id);
    const { yieldQty, notes, ingredients: lines } = req.body;

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'At least one ingredient or sub-recipe line is required.' });
      return;
    }

    const ctx = await buildRecipeGraphContext(storeId);
    const target = ctx.recRows.find((r) => r.id === recipeId);
    if (!target) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }

    // Circular sub-recipe detection!
    const proposedSubIds = lines
      .map((l: { subRecipeId?: number | null }) => (l.subRecipeId ? Number(l.subRecipeId) : 0))
      .filter((id: number) => id > 0);
    const cycleCheck = detectCircularSubRecipe(recipeId, proposedSubIds, ctx.existingEdges);
    if (cycleCheck.hasCycle) {
      res.status(400).json({
        error: `Circular sub-recipe reference rejected (cycle path: ${cycleCheck.cyclePath.join(' -> ')}).`,
      });
      return;
    }

    const yQty = Math.max(0.01, Number(yieldQty ?? target.yieldQty ?? 1));
    const costEval = calculateRecipeCost({
      recipe: {
        recipeId,
        name: target.name,
        yieldQty: yQty,
        yieldUnitId: target.yieldUnitId,
        wastagePctBps: target.wastagePctBps,
        status: 'draft',
        lines: lines.map((l: Record<string, unknown>) => ({
          rawMaterialId: l.rawMaterialId ? Number(l.rawMaterialId) : null,
          subRecipeId: l.subRecipeId ? Number(l.subRecipeId) : null,
          quantity: Number(l.quantity),
          unitId: Number(l.unitId),
          wastageAllowanceBps: Number(l.wastageAllowanceBps ?? 0),
          isOptional: Boolean(l.isOptional),
        })),
      },
      rawMaterialMap: ctx.rawMaterialMap,
      subRecipeMap: ctx.subRecipeMap,
      conversions: ctx.convRows,
      unitMap: ctx.unitMap,
    });

    const existingVers = ctx.verRows.filter((v) => v.recipeId === recipeId);
    const nextVersionNumber = existingVers.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const created = await db.transaction(async (tx) => {
      const [ver] = await tx
        .insert(recipeVersions)
        .values({
          recipeId,
          versionNumber: nextVersionNumber,
          status: 'draft',
          yieldQty: yQty,
          estimatedCostPaise: costEval.unitRecipeCostPaise ?? 0,
          costStatus: costEval.costStatus === 'verified' ? 'verified' : 'incomplete',
          notes: notes?.trim() || null,
        })
        .returning();

      for (const l of lines) {
        await tx.insert(recipeIngredients).values({
          recipeVersionId: ver.id,
          rawMaterialId: l.rawMaterialId ? Number(l.rawMaterialId) : null,
          subRecipeId: l.subRecipeId ? Number(l.subRecipeId) : null,
          ingredientId: l.ingredientId ? Number(l.ingredientId) : null,
          quantity: Math.max(0.0001, Number(l.quantity)),
          unitId: Number(l.unitId),
          wastageAllowanceBps: Math.max(0, Math.round(Number(l.wastageAllowanceBps ?? 0))),
          isOptional: Boolean(l.isOptional),
          prepStage: l.prepStage?.trim() || null,
        });
      }
      return ver;
    });

    res.status(201).json({ version: created, costPreview: costEval });
  } catch (err) {
    console.error('POST /admin/recipes/:id/versions failed:', err);
    res.status(400).json({ error: 'Failed to create recipe version.' });
  }
});

adminMenuErpRouter.patch('/recipes/:id/status', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const recipeId = Number(req.params.id);
    const { status, versionId } = req.body as { status: string; versionId?: number };
    const ALLOWED = new Set(['draft', 'under_review', 'approved', 'active', 'archived']);
    if (!ALLOWED.has(status)) {
      res.status(400).json({ error: 'Invalid recipe status.' });
      return;
    }

    if (['approved', 'active'].includes(status)) {
      const canApprove =
        req.authUser!.roles.includes('owner_super_admin') || req.authUser!.permissions.includes('recipes:approve');
      if (!canApprove) {
        res.status(403).json({ error: 'Approving or activating a recipe requires recipes:approve permission.' });
        return;
      }
    }

    const [rec] = await db
      .select()
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.storeId, storeId)));
    if (!rec) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }

    const vers = await db
      .select()
      .from(recipeVersions)
      .where(eq(recipeVersions.recipeId, recipeId))
      .orderBy(desc(recipeVersions.versionNumber));
    const targetVer = versionId ? vers.find((v) => v.id === Number(versionId)) : vers[0];
    if (!targetVer) {
      res.status(400).json({ error: 'Cannot change status: recipe has no version.' });
      return;
    }

    // Prevent approving/activating empty or circular recipes
    if (['approved', 'active'].includes(status)) {
      const lines = await db.select().from(recipeIngredients).where(eq(recipeIngredients.recipeVersionId, targetVer.id));
      if (lines.length === 0) {
        res.status(400).json({ error: 'Cannot approve an empty recipe with zero ingredients.' });
        return;
      }
      const ctx = await buildRecipeGraphContext(storeId);
      const subIds = lines.map((l) => l.subRecipeId).filter((id): id is number => id != null);
      const cycle = detectCircularSubRecipe(recipeId, subIds, ctx.existingEdges);
      if (cycle.hasCycle) {
        res.status(400).json({ error: `Cannot approve recipe: circular sub-recipe detected (${cycle.cyclePath.join(' -> ')}).` });
        return;
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(recipeVersions)
        .set({
          status,
          approvedBy: ['approved', 'active'].includes(status) ? req.authUser!.id : targetVer.approvedBy,
          approvedAt: ['approved', 'active'].includes(status) ? new Date() : targetVer.approvedAt,
        })
        .where(eq(recipeVersions.id, targetVer.id));

      await tx
        .update(recipes)
        .set({
          status,
          activeVersionId: ['approved', 'active'].includes(status) ? targetVer.id : rec.activeVersionId,
          updatedAt: new Date(),
        })
        .where(eq(recipes.id, recipeId));
    });

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: `recipe_status_${status}`,
      entityType: 'recipe',
      entityId: recipeId,
      afterJson: { status, versionId: targetVer.id },
      ipAddress: req.ip,
    });
    res.json({ ok: true, status, versionId: targetVer.id });
  } catch (err) {
    console.error('PATCH /admin/recipes/:id/status failed:', err);
    res.status(400).json({ error: 'Failed to update recipe status.' });
  }
});

// ============================================================================
// T411 — PREPARATION SOP MANAGEMENT & KDS APPROVED SOP QUICK VIEW
// ============================================================================

adminMenuErpRouter.get('/sops', requirePermission('sop:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [sopRows, verRows, stepRows, prodRows] = await Promise.all([
      db.select().from(preparationSops).where(eq(preparationSops.storeId, storeId)).orderBy(desc(preparationSops.updatedAt)),
      db.select().from(sopVersions).orderBy(desc(sopVersions.versionNumber)),
      db.select().from(sopSteps).orderBy(asc(sopSteps.stepNumber)),
      db.select({ id: products.id, name: products.name, sku: products.sku }).from(products).where(eq(products.storeId, storeId)),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    res.json({
      sops: sopRows.map((s) => ({
        ...s,
        productName: s.productId ? prodMap.get(s.productId)?.name ?? '' : '',
        productSku: s.productId ? prodMap.get(s.productId)?.sku ?? '' : '',
        draftBanner: s.isAiDraft && !['approved', 'active'].includes(s.status)
          ? 'DRAFT — KITCHEN SUPERVISOR APPROVAL REQUIRED'
          : null,
        versions: verRows
          .filter((v) => v.sopId === s.id)
          .map((v) => ({
            ...v,
            steps: stepRows.filter((st) => st.sopVersionId === v.id),
          })),
      })),
    });
  } catch (err) {
    console.error('GET /admin/sops failed:', err);
    res.status(500).json({ error: 'Failed to load Preparation SOPs.' });
  }
});

adminMenuErpRouter.post('/sops', requirePermission('sop:write'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const b = req.body;
    if (!b.title?.trim()) {
      res.status(400).json({ error: 'SOP title is required.' });
      return;
    }
    const code = b.code?.trim().toUpperCase() || `SOP-${crypto.randomInt(1000, 9999)}`;
    const isAiDraft = Boolean(b.isAiDraft);

    const created = await db.transaction(async (tx) => {
      const [sop] = await tx
        .insert(preparationSops)
        .values({
          storeId,
          code,
          title: b.title.trim(),
          productId: b.productId ? Number(b.productId) : null,
          variantId: b.variantId ? Number(b.variantId) : null,
          recipeVersionId: b.recipeVersionId ? Number(b.recipeVersionId) : null,
          kitchenStation: b.kitchenStation || 'main_kitchen',
          status: 'draft', // Always starts as draft until explicitly approved!
          isAiDraft,
        })
        .returning();

      const [ver] = await tx
        .insert(sopVersions)
        .values({
          sopId: sop.id,
          versionNumber: 1,
          status: 'draft',
          isAiDraft,
          requiredEquipmentJson: Array.isArray(b.requiredEquipment) ? b.requiredEquipment : [],
          prepChecklistJson: Array.isArray(b.prepChecklist) ? b.prepChecklist : [],
          ingredientPrepNotes: b.ingredientPrepNotes?.trim() || null,
          cookingInstructions: b.cookingInstructions?.trim() || null,
          presentationInstructions: b.presentationInstructions?.trim() || null,
          packagingInstructions: b.packagingInstructions?.trim() || null,
          qualityCheckpointsJson: Array.isArray(b.qualityCheckpoints) ? b.qualityCheckpoints : [],
          cleaningRequirements: b.cleaningRequirements?.trim() || null,
          foodSafetyChecks: b.foodSafetyChecks?.trim() || null,
          allergenHandlingNotes: b.allergenHandlingNotes?.trim() || null,
          photoUrlsJson: Array.isArray(b.photoUrls) ? b.photoUrls : [],
          videoUrl: b.videoUrl?.trim() || null,
          createdBy: req.authUser!.id,
        })
        .returning();

      if (Array.isArray(b.steps)) {
        for (let i = 0; i < b.steps.length; i++) {
          const st = b.steps[i];
          if (!st?.title?.trim()) continue;
          await tx.insert(sopSteps).values({
            sopVersionId: ver.id,
            stepNumber: Number(st.stepNumber ?? i + 1),
            title: String(st.title).trim(),
            description: String(st.description || '').trim(),
            durationSecs: st.durationSecs ? Number(st.durationSecs) : null,
            equipment: st.equipment?.trim() || null,
            imageUrl: st.imageUrl?.trim() || null,
            qualityCheckpoint: st.qualityCheckpoint?.trim() || null,
          });
        }
      }

      await tx
        .update(preparationSops)
        .set({ currentVersionId: ver.id })
        .where(eq(preparationSops.id, sop.id));

      return { sop: { ...sop, currentVersionId: ver.id }, version: ver };
    });

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'create',
      entityType: 'preparation_sop',
      entityId: created.sop.id,
      afterJson: created.sop,
      ipAddress: req.ip,
    });
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /admin/sops failed:', err);
    res.status(400).json({ error: 'Failed to create Preparation SOP.' });
  }
});

adminMenuErpRouter.post('/sops/:id/versions', requirePermission('sop:write'), async (req: AuthRequest, res) => {
  try {
    const sopId = Number(req.params.id);
    const [sop] = await db
      .select()
      .from(preparationSops)
      .where(and(eq(preparationSops.id, sopId), eq(preparationSops.storeId, req.authUser!.storeId)));
    if (!sop) {
      res.status(404).json({ error: 'SOP not found.' });
      return;
    }
    const existingVers = await db.select().from(sopVersions).where(eq(sopVersions.sopId, sopId));
    const nextNum = existingVers.reduce((m, v) => Math.max(m, v.versionNumber), 0) + 1;
    const b = req.body;

    const ver = await db.transaction(async (tx) => {
      const [v] = await tx
        .insert(sopVersions)
        .values({
          sopId,
          versionNumber: nextNum,
          status: 'draft',
          isAiDraft: Boolean(b.isAiDraft),
          requiredEquipmentJson: Array.isArray(b.requiredEquipment) ? b.requiredEquipment : [],
          prepChecklistJson: Array.isArray(b.prepChecklist) ? b.prepChecklist : [],
          ingredientPrepNotes: b.ingredientPrepNotes?.trim() || null,
          cookingInstructions: b.cookingInstructions?.trim() || null,
          presentationInstructions: b.presentationInstructions?.trim() || null,
          packagingInstructions: b.packagingInstructions?.trim() || null,
          qualityCheckpointsJson: Array.isArray(b.qualityCheckpoints) ? b.qualityCheckpoints : [],
          cleaningRequirements: b.cleaningRequirements?.trim() || null,
          foodSafetyChecks: b.foodSafetyChecks?.trim() || null,
          allergenHandlingNotes: b.allergenHandlingNotes?.trim() || null,
          photoUrlsJson: Array.isArray(b.photoUrls) ? b.photoUrls : [],
          videoUrl: b.videoUrl?.trim() || null,
          createdBy: req.authUser!.id,
        })
        .returning();

      if (Array.isArray(b.steps)) {
        for (let i = 0; i < b.steps.length; i++) {
          const st = b.steps[i];
          if (!st?.title?.trim()) continue;
          await tx.insert(sopSteps).values({
            sopVersionId: v.id,
            stepNumber: Number(st.stepNumber ?? i + 1),
            title: String(st.title).trim(),
            description: String(st.description || '').trim(),
            durationSecs: st.durationSecs ? Number(st.durationSecs) : null,
            equipment: st.equipment?.trim() || null,
            imageUrl: st.imageUrl?.trim() || null,
            qualityCheckpoint: st.qualityCheckpoint?.trim() || null,
          });
        }
      }
      return v;
    });

    res.status(201).json({ version: ver });
  } catch (err) {
    console.error('POST /admin/sops/:id/versions failed:', err);
    res.status(400).json({ error: 'Failed to create SOP version.' });
  }
});

adminMenuErpRouter.patch('/sops/:id/status', requirePermission('sop:write'), async (req: AuthRequest, res) => {
  try {
    const sopId = Number(req.params.id);
    const { status, versionId } = req.body as { status: string; versionId?: number };
    const ALLOWED = new Set(['draft', 'under_review', 'approved', 'active', 'archived']);
    if (!ALLOWED.has(status)) {
      res.status(400).json({ error: 'Invalid SOP status.' });
      return;
    }
    if (['approved', 'active'].includes(status)) {
      const canApprove =
        req.authUser!.roles.includes('owner_super_admin') || req.authUser!.permissions.includes('sop:approve');
      if (!canApprove) {
        res.status(403).json({ error: 'SOP approval requires sop:approve permission.' });
        return;
      }
    }

    const vers = await db
      .select()
      .from(sopVersions)
      .where(eq(sopVersions.sopId, sopId))
      .orderBy(desc(sopVersions.versionNumber));
    const target = versionId ? vers.find((v) => v.id === Number(versionId)) : vers[0];
    if (!target) {
      res.status(404).json({ error: 'SOP version not found.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(sopVersions)
        .set({
          status,
          approvedBy: ['approved', 'active'].includes(status) ? req.authUser!.id : target.approvedBy,
          approvedAt: ['approved', 'active'].includes(status) ? new Date() : target.approvedAt,
        })
        .where(eq(sopVersions.id, target.id));
      await tx
        .update(preparationSops)
        .set({
          status,
          currentVersionId: ['approved', 'active'].includes(status) ? target.id : undefined,
          updatedAt: new Date(),
        })
        .where(eq(preparationSops.id, sopId));
    });

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: `sop_status_${status}`,
      entityType: 'preparation_sop',
      entityId: sopId,
      afterJson: { status, versionId: target.id },
      ipAddress: req.ip,
    });
    res.json({ ok: true, status, versionId: target.id });
  } catch (err) {
    console.error('PATCH /admin/sops/:id/status failed:', err);
    res.status(400).json({ error: 'Failed to update SOP status.' });
  }
});

// KDS Approved SOP Quick View (strictly zero pricing/cost exposure; returns ONLY approved/active SOPs)
adminMenuErpRouter.get(
  '/kds/sops',
  requireAnyPermission(['kds:manage', 'sop:read']),
  async (req: AuthRequest, res) => {
    try {
      const storeId = req.authUser!.storeId;
      const productId = req.query.productId ? Number(req.query.productId) : null;
      const sopRows = await db
        .select()
        .from(preparationSops)
        .where(eq(preparationSops.storeId, storeId));

      const approvedSops = sopRows.filter(
        (s) => ['approved', 'active'].includes(s.status) && (!productId || s.productId === productId),
      );
      const versionIds = approvedSops.map((s) => s.currentVersionId).filter((id): id is number => id != null);

      const [verRows, stepRows, prodRows] = await Promise.all([
        versionIds.length > 0 ? db.select().from(sopVersions).where(inArray(sopVersions.id, versionIds)) : Promise.resolve([]),
        versionIds.length > 0
          ? db.select().from(sopSteps).where(inArray(sopSteps.sopVersionId, versionIds)).orderBy(asc(sopSteps.stepNumber))
          : Promise.resolve([]),
        db.select({ id: products.id, name: products.name }).from(products).where(eq(products.storeId, storeId)),
      ]);
      const prodMap = new Map(prodRows.map((p) => [p.id, p.name]));
      const verMap = new Map(verRows.map((v) => [v.id, v]));

      res.json({
        sops: approvedSops.map((s) => {
          const v = s.currentVersionId ? verMap.get(s.currentVersionId) : null;
          return {
            id: s.id,
            code: s.code,
            title: s.title,
            productId: s.productId,
            productName: s.productId ? prodMap.get(s.productId) ?? '' : '',
            kitchenStation: s.kitchenStation,
            versionNumber: v?.versionNumber ?? 1,
            requiredEquipment: v?.requiredEquipmentJson ?? [],
            prepChecklist: v?.prepChecklistJson ?? [],
            ingredientPrepNotes: v?.ingredientPrepNotes ?? null,
            cookingInstructions: v?.cookingInstructions ?? null,
            presentationInstructions: v?.presentationInstructions ?? null,
            packagingInstructions: v?.packagingInstructions ?? null,
            qualityCheckpoints: v?.qualityCheckpointsJson ?? [],
            foodSafetyChecks: v?.foodSafetyChecks ?? null,
            allergenHandlingNotes: v?.allergenHandlingNotes ?? null,
            steps: v ? stepRows.filter((st) => st.sopVersionId === v.id) : [],
          };
        }),
      });
    } catch (err) {
      console.error('GET /admin/kds/sops failed:', err);
      res.status(500).json({ error: 'Failed to load approved KDS SOPs.' });
    }
  },
);

// ============================================================================
// T412 — AUTOMATED FOOD COSTING & PROFIT MARGIN ENGINE ENDPOINT
// ============================================================================

adminMenuErpRouter.get('/costing/analysis', requirePermission('costing:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [ctx, prodRows, varRows, comboRows, comboCompRows, taxRows] = await Promise.all([
      buildRecipeGraphContext(storeId),
      db
        .select()
        .from(products)
        .where(and(eq(products.storeId, storeId), eq(products.isArchived, false)))
        .orderBy(asc(products.displayOrder)),
      db.select().from(productVariants).where(eq(productVariants.isActive, true)),
      db.select().from(combos).where(eq(combos.storeId, storeId)),
      db.select().from(comboComponents),
      db.select().from(taxConfigurations).where(and(eq(taxConfigurations.storeId, storeId), eq(taxConfigurations.isActive, true))),
    ]);

    const defaultTax = taxRows[0];
    const taxRateBps = defaultTax?.rateBps ?? 0;

    // Evaluate all recipe costs
    const recipeCostById = new Map<number, ReturnType<typeof calculateRecipeCost>>();
    for (const r of ctx.recRows) {
      const node = ctx.subRecipeMap.get(r.id);
      if (node) {
        recipeCostById.set(
          r.id,
          calculateRecipeCost({
            recipe: node,
            rawMaterialMap: ctx.rawMaterialMap,
            subRecipeMap: ctx.subRecipeMap,
            conversions: ctx.convRows,
            unitMap: ctx.unitMap,
          }),
        );
      }
    }

    const productAnalyses = [];
    const productUnitCostLookup = new Map<number, { status: 'verified' | 'COST_INCOMPLETE'; costPaise: number | null; reason?: string }>();

    for (const p of prodRows) {
      const prodVars = varRows.filter((v) => v.productId === p.id);
      const baseRecipe = ctx.recRows.find((r) => r.productId === p.id && r.variantId == null);
      const baseCost = baseRecipe ? recipeCostById.get(baseRecipe.id) ?? null : null;

      const baseAnalysis = calculateProductCosting({
        productId: p.id,
        variantId: null,
        name: p.name,
        variantLabel: null,
        sellingPricePaise: p.sellingPricePaise,
        packagingCostPaise: p.packagingCostPaise,
        variableCostPaise: p.variableCostPaise,
        targetMarginBps: p.targetMarginBps,
        taxRateBps,
        taxInclusive: p.taxInclusive || Boolean(defaultTax?.isInclusive),
        recipeCost: baseCost,
        hasApprovedRecipe: Boolean(baseRecipe && ['approved', 'active'].includes(baseRecipe.status)),
      });
      productAnalyses.push(baseAnalysis);
      productUnitCostLookup.set(p.id, {
        status: baseAnalysis.costStatus,
        costPaise: baseAnalysis.totalProductCostPaise,
        reason: baseAnalysis.missingReasons[0],
      });

      // Evaluate each variant separately (never auto 2x!)
      for (const v of prodVars) {
        const varRecipe = ctx.recRows.find((r) => r.productId === p.id && r.variantId === v.id) || null;
        const varCost = varRecipe ? recipeCostById.get(varRecipe.id) ?? null : null;
        productAnalyses.push(
          calculateProductCosting({
            productId: p.id,
            variantId: v.id,
            name: p.name,
            variantLabel: v.label,
            sellingPricePaise: v.pricePaise,
            packagingCostPaise: p.packagingCostPaise,
            variableCostPaise: p.variableCostPaise,
            targetMarginBps: p.targetMarginBps,
            taxRateBps,
            taxInclusive: p.taxInclusive || Boolean(defaultTax?.isInclusive),
            recipeCost: varCost,
            hasApprovedRecipe: Boolean(varRecipe && ['approved', 'active'].includes(varRecipe.status)),
          }),
        );
      }
    }

    const comboAnalyses = comboRows.map((c) => {
      const comps = comboCompRows.filter((cc) => cc.comboId === c.id);
      return calculateComboCosting({
        comboId: c.id,
        name: c.name,
        regularCombinedPaise: c.regularCombinedPaise,
        offerPricePaise: c.offerPricePaise,
        packagingCostPaise: c.packagingCostPaise,
        components: comps.map((cc) => {
          const lookup = cc.productId ? productUnitCostLookup.get(cc.productId) : null;
          return {
            componentName: cc.componentName,
            productId: cc.productId,
            quantity: cc.quantity,
            unitProductCostPaise: lookup?.costPaise ?? null,
            costStatus: lookup?.status ?? 'COST_INCOMPLETE',
            reason: lookup?.reason || (!cc.productId ? `Component "${cc.componentName}" is not linked to a product.` : undefined),
          };
        }),
      });
    });

    const verifiedCount = productAnalyses.filter((a) => a.costStatus === 'verified').length;
    const incompleteCount = productAnalyses.filter((a) => a.costStatus === 'COST_INCOMPLETE').length;
    const lowMarginAlerts = productAnalyses.filter((a) => a.isLowMarginAlert);

    res.json({
      summary: {
        totalItemsEvaluated: productAnalyses.length,
        verifiedCostItems: verifiedCount,
        costIncompleteItems: incompleteCount,
        lowMarginAlertsCount: lowMarginAlerts.length,
        combosEvaluated: comboAnalyses.length,
        taxRateBps,
      },
      products: productAnalyses,
      combos: comboAnalyses,
      lowMarginAlerts,
    });
  } catch (err) {
    console.error('GET /admin/costing/analysis failed:', err);
    res.status(500).json({ error: 'Failed to compute food costing analysis.' });
  }
});

// ============================================================================
// T413 — ADD-ONS UPDATE/DELETE & ENHANCED COMBO COMPONENTS UPDATE
// ============================================================================

adminMenuErpRouter.patch('/addons/groups/:id', requirePermission('catalog:write'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(addonGroups).where(eq(addonGroups.id, id));
    if (!before) {
      res.status(404).json({ error: 'Add-on group not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(addonGroups)
      .set({
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        description: b.description !== undefined ? b.description : before.description,
        minSelect: b.minSelect !== undefined ? Number(b.minSelect) : before.minSelect,
        maxSelect: b.maxSelect !== undefined ? Number(b.maxSelect) : before.maxSelect,
        isRequired: b.isRequired !== undefined ? Boolean(b.isRequired) : before.isRequired,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
      })
      .where(eq(addonGroups.id, id))
      .returning();
    broadcastEvent('public', 'catalog:updated', { type: 'addon_group', id });
    res.json({ group: updated });
  } catch (err) {
    console.error('PATCH /admin/addons/groups/:id failed:', err);
    res.status(400).json({ error: 'Failed to update add-on group.' });
  }
});

adminMenuErpRouter.delete('/addons/groups/:id', requirePermission('catalog:write'), async (req, res) => {
  try {
    await db.delete(addonGroups).where(eq(addonGroups.id, Number(req.params.id)));
    broadcastEvent('public', 'catalog:updated', { type: 'addon_group_deleted' });
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /admin/addons/groups/:id failed:', err);
    res.status(400).json({ error: 'Failed to delete add-on group.' });
  }
});

adminMenuErpRouter.patch('/addons/:id', requirePermission('catalog:write'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(addons).where(eq(addons.id, id));
    if (!before) {
      res.status(404).json({ error: 'Add-on not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(addons)
      .set({
        name: b.name !== undefined ? String(b.name).trim() : before.name,
        pricePaise: b.pricePaise !== undefined ? Math.max(0, Math.round(Number(b.pricePaise))) : before.pricePaise,
        dietary: b.dietary ?? before.dietary,
        rawMaterialId: b.rawMaterialId !== undefined ? (b.rawMaterialId ? Number(b.rawMaterialId) : null) : before.rawMaterialId,
        consumptionQty: b.consumptionQty !== undefined ? (b.consumptionQty ? Number(b.consumptionQty) : null) : before.consumptionQty,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
      })
      .where(eq(addons.id, id))
      .returning();
    broadcastEvent('public', 'catalog:updated', { type: 'addon', id });
    res.json({ addon: updated });
  } catch (err) {
    console.error('PATCH /admin/addons/:id failed:', err);
    res.status(400).json({ error: 'Failed to update add-on.' });
  }
});

adminMenuErpRouter.delete('/addons/:id', requirePermission('catalog:write'), async (req, res) => {
  try {
    await db.delete(addons).where(eq(addons.id, Number(req.params.id)));
    broadcastEvent('public', 'catalog:updated', { type: 'addon_deleted' });
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /admin/addons/:id failed:', err);
    res.status(400).json({ error: 'Failed to delete add-on.' });
  }
});

// ============================================================================
// T414 — BRANCH-WISE PRICING & PRODUCT AVAILABILITY (WITH BRANCH AUTHZ)
// ============================================================================

adminMenuErpRouter.get('/branches', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (user.roles.includes('owner_super_admin')) {
      const rows = await db.select().from(stores).orderBy(asc(stores.id));
      res.json({ branches: rows });
      return;
    }
    const assigned = await db.select({ storeId: userRoles.storeId }).from(userRoles).where(eq(userRoles.userId, user.id));
    const storeIds = [...new Set([user.storeId, ...assigned.map((a) => a.storeId)])];
    const rows = await db.select().from(stores).where(inArray(stores.id, storeIds)).orderBy(asc(stores.id));
    res.json({ branches: rows });
  } catch (err) {
    console.error('GET /admin/branches failed:', err);
    res.status(500).json({ error: 'Failed to load branches.' });
  }
});

adminMenuErpRouter.get('/branch-prices', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = await resolveAuthorizedStoreId(req, req.query.storeId);
    const [rows, prodRows, varRows] = await Promise.all([
      db.select().from(branchPrices).where(eq(branchPrices.storeId, storeId)).orderBy(desc(branchPrices.updatedAt)),
      db.select({ id: products.id, name: products.name, sku: products.sku, sellingPricePaise: products.sellingPricePaise }).from(products),
      db.select({ id: productVariants.id, label: productVariants.label }).from(productVariants),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const varMap = new Map(varRows.map((v) => [v.id, v.label]));
    res.json({
      storeId,
      pricingPrecedence: [
        '1. Branch + Variant + Channel Override',
        '2. Branch + Variant All-Channels Override',
        '3. Branch + Product + Channel Override',
        '4. Branch + Product All-Channels Override',
        '5. Central Variant Channel / Base Price',
        '6. Central Product Channel / Base Price',
      ],
      branchPrices: rows.map((bp) => ({
        ...bp,
        productName: prodMap.get(bp.productId)?.name ?? '',
        productSku: prodMap.get(bp.productId)?.sku ?? '',
        centralPricePaise: prodMap.get(bp.productId)?.sellingPricePaise ?? 0,
        variantLabel: bp.variantId ? varMap.get(bp.variantId) ?? '' : null,
      })),
    });
  } catch (err) {
    const code = (err as Error & { statusCode?: number }).statusCode || 400;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to load branch prices.' });
  }
});

adminMenuErpRouter.post('/branch-prices', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const storeId = await resolveAuthorizedStoreId(req, b.storeId);
    const sellingPaise = Math.max(0, Math.round(Number(b.sellingPricePaise)));
    const regularPaise = Math.max(sellingPaise, Math.round(Number(b.regularPricePaise ?? sellingPaise)));
    if (!b.productId) {
      res.status(400).json({ error: 'productId is required.' });
      return;
    }

    const [created] = await db
      .insert(branchPrices)
      .values({
        storeId,
        productId: Number(b.productId),
        variantId: b.variantId ? Number(b.variantId) : null,
        channel: ['all', 'dine_in', 'takeaway', 'delivery'].includes(b.channel) ? b.channel : 'all',
        regularPricePaise: regularPaise,
        sellingPricePaise: sellingPaise,
        effectiveFrom: b.effectiveFrom ? new Date(b.effectiveFrom) : new Date(),
        effectiveTo: b.effectiveTo ? new Date(b.effectiveTo) : null,
        isActive: b.isActive !== false,
        updatedBy: req.authUser!.id,
      })
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'branch_price_override',
      entityType: 'branch_price',
      entityId: created.id,
      afterJson: created,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'catalog:updated', { type: 'branch_price', storeId, productId: created.productId });
    res.status(201).json({ branchPrice: created });
  } catch (err) {
    const code = (err as Error & { statusCode?: number }).statusCode || 400;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to save branch price override.' });
  }
});

adminMenuErpRouter.delete('/branch-prices/:id', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(branchPrices).where(eq(branchPrices.id, id));
    if (!existing) {
      res.status(404).json({ error: 'Branch price override not found.' });
      return;
    }
    await resolveAuthorizedStoreId(req, existing.storeId);
    await db.delete(branchPrices).where(eq(branchPrices.id, id));
    broadcastEvent('public', 'catalog:updated', { type: 'branch_price_removed', storeId: existing.storeId });
    res.json({ ok: true });
  } catch (err) {
    const code = (err as Error & { statusCode?: number }).statusCode || 400;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to delete branch price.' });
  }
});

adminMenuErpRouter.get('/branch-availability', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = await resolveAuthorizedStoreId(req, req.query.storeId);
    const rows = await db
      .select()
      .from(branchProductAvailability)
      .where(eq(branchProductAvailability.storeId, storeId));
    res.json({ storeId, overrides: rows });
  } catch (err) {
    const code = (err as Error & { statusCode?: number }).statusCode || 400;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to load branch availability.' });
  }
});

adminMenuErpRouter.put('/branch-availability', requirePermission('catalog:write'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const storeId = await resolveAuthorizedStoreId(req, b.storeId);
    const productId = Number(b.productId);
    const variantId = b.variantId ? Number(b.variantId) : null;
    if (!productId) {
      res.status(400).json({ error: 'productId is required.' });
      return;
    }

    const existing = await db
      .select()
      .from(branchProductAvailability)
      .where(and(eq(branchProductAvailability.storeId, storeId), eq(branchProductAvailability.productId, productId)));
    const match = existing.find((e) => (e.variantId ?? null) === variantId);

    let saved;
    if (match) {
      [saved] = await db
        .update(branchProductAvailability)
        .set({
          isVisible: b.isVisible !== undefined ? Boolean(b.isVisible) : match.isVisible,
          isAvailable: b.isAvailable !== undefined ? Boolean(b.isAvailable) : match.isAvailable,
          isOutOfStock: b.isOutOfStock !== undefined ? Boolean(b.isOutOfStock) : match.isOutOfStock,
          availableDineIn: b.availableDineIn !== undefined ? Boolean(b.availableDineIn) : match.availableDineIn,
          availableTakeaway: b.availableTakeaway !== undefined ? Boolean(b.availableTakeaway) : match.availableTakeaway,
          availableDelivery: b.availableDelivery !== undefined ? Boolean(b.availableDelivery) : match.availableDelivery,
          availablePos: b.availablePos !== undefined ? Boolean(b.availablePos) : match.availablePos,
          availableKiosk: b.availableKiosk !== undefined ? Boolean(b.availableKiosk) : match.availableKiosk,
          availableOnline: b.availableOnline !== undefined ? Boolean(b.availableOnline) : match.availableOnline,
          scheduleJson: b.scheduleJson !== undefined ? b.scheduleJson : match.scheduleJson,
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(branchProductAvailability.id, match.id))
        .returning();
    } else {
      [saved] = await db
        .insert(branchProductAvailability)
        .values({
          storeId,
          productId,
          variantId,
          isVisible: b.isVisible !== false,
          isAvailable: b.isAvailable !== false,
          isOutOfStock: Boolean(b.isOutOfStock),
          availableDineIn: b.availableDineIn !== false,
          availableTakeaway: b.availableTakeaway !== false,
          availableDelivery: b.availableDelivery !== false,
          availablePos: b.availablePos !== false,
          availableKiosk: b.availableKiosk !== false,
          availableOnline: b.availableOnline !== false,
          scheduleJson: b.scheduleJson ?? null,
          updatedBy: req.authUser!.id,
        })
        .returning();
    }

    broadcastEvent('public', 'catalog:updated', { type: 'branch_availability', storeId, productId });
    res.json({ override: saved });
  } catch (err) {
    const code = (err as Error & { statusCode?: number }).statusCode || 400;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Failed to save branch availability.' });
  }
});

// ============================================================================
// T405 & T406 — EXCEL BULK IMPORT / EXPORT, DRY-RUN PREVIEW, ATOMIC COMMIT & HISTORY
// ============================================================================

adminMenuErpRouter.get('/import/template', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const type = req.query.type === 'full' ? 'full' : 'simplified';
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    if (type === 'full') {
      const buf = await generateFull16SheetWorkbook(req.authUser!.storeId, 'template');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="711-cafe-16-sheet-menu-template.xlsx"');
      res.send(buf);
      return;
    }
    const buf = await generateSimplifiedTemplate(format);
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="711-cafe-simplified-menu-template.csv"');
    } else {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="711-cafe-simplified-menu-template.xlsx"');
    }
    res.send(buf);
  } catch (err) {
    console.error('GET /admin/import/template failed:', err);
    res.status(500).json({ error: 'Failed to generate Excel template.' });
  }
});

adminMenuErpRouter.get('/export/catalog', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const buf = await generateFull16SheetWorkbook(req.authUser!.storeId, 'export');
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="711-cafe-catalog-export-${dateStamp}.xlsx"`);
    res.send(buf);
  } catch (err) {
    console.error('GET /admin/export/catalog failed:', err);
    res.status(500).json({ error: 'Failed to export catalog workbook.' });
  }
});

adminMenuErpRouter.post(
  '/import/preview',
  requirePermission('catalog:write'),
  memorySpreadsheetUpload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload an .xlsx or .csv file.' });
        return;
      }
      let columnMapping: Record<string, string> | undefined;
      if (typeof req.body.columnMapping === 'string' && req.body.columnMapping.trim()) {
        columnMapping = JSON.parse(req.body.columnMapping);
      }
      const result = await parseAndPreviewImport({
        storeId: req.authUser!.storeId,
        userId: req.authUser!.id,
        fileName: req.file.originalname,
        buffer: req.file.buffer,
        sheetName: typeof req.body.sheetName === 'string' && req.body.sheetName.trim() ? req.body.sheetName.trim() : undefined,
        columnMapping,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse import file.' });
    }
  },
);

adminMenuErpRouter.post(
  '/import/batches/:id/commit',
  requirePermission('catalog:write'),
  async (req: AuthRequest, res) => {
    try {
      const batchId = Number(req.params.id);
      const rowActions = (req.body.rowActions || {}) as Record<string, ImportRowAction>;
      const result = await commitImportBatch({
        storeId: req.authUser!.storeId,
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        batchId,
        rowActions,
        ipAddress: req.ip,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to commit import batch.' });
    }
  },
);

adminMenuErpRouter.get('/import/batches', requirePermission('catalog:read'), async (req: AuthRequest, res) => {
  try {
    const batches = await db
      .select({
        id: importBatches.id,
        batchCode: importBatches.batchCode,
        fileName: importBatches.fileName,
        templateType: importBatches.templateType,
        status: importBatches.status,
        totalRows: importBatches.totalRows,
        validRows: importBatches.validRows,
        createdCount: importBatches.createdCount,
        updatedCount: importBatches.updatedCount,
        skippedCount: importBatches.skippedCount,
        errorCount: importBatches.errorCount,
        duplicateCount: importBatches.duplicateCount,
        committedAt: importBatches.committedAt,
        createdAt: importBatches.createdAt,
      })
      .from(importBatches)
      .where(eq(importBatches.storeId, req.authUser!.storeId))
      .orderBy(desc(importBatches.createdAt))
      .limit(50);
    res.json({ batches });
  } catch (err) {
    console.error('GET /admin/import/batches failed:', err);
    res.status(500).json({ error: 'Failed to load import history.' });
  }
});

adminMenuErpRouter.get(
  '/import/batches/:id/errors.csv',
  requirePermission('catalog:read'),
  async (req: AuthRequest, res) => {
    try {
      const batchId = Number(req.params.id);
      const [batch] = await db
        .select()
        .from(importBatches)
        .where(and(eq(importBatches.id, batchId), eq(importBatches.storeId, req.authUser!.storeId)));
      if (!batch) {
        res.status(404).json({ error: 'Import batch not found.' });
        return;
      }
      const errs = await db
        .select()
        .from(importValidationErrors)
        .where(eq(importValidationErrors.batchId, batchId))
        .orderBy(asc(importValidationErrors.rowNumber));

      const headers = ['sheet_name', 'row_number', 'field_name', 'severity', 'message', 'raw_value'];
      const esc = (v: unknown) => `"${String(sanitizeCellOutput(v)).replace(/"/g, '""')}"`;
      const lines = [
        headers.join(','),
        ...(errs.length > 0
          ? errs.map((e) => [e.sheetName, e.rowNumber, e.fieldName ?? '', e.severity, e.message, e.rawValue ?? ''].map(esc).join(','))
          : ['"No validation errors recorded for this batch"']),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="711-import-errors-${batch.batchCode}.csv"`);
      res.send(lines.join('\n'));
    } catch (err) {
      console.error('GET import error CSV failed:', err);
      res.status(500).json({ error: 'Failed to export error report.' });
    }
  },
);
