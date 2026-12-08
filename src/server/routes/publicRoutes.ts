import { Router } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  addonGroups,
  addons,
  branchPrices,
  branchProductAvailability,
  categories,
  cmsPages,
  comboComponents,
  combos,
  deliveryZones,
  diningTables,
  heroSlides,
  offers,
  orderDiscounts,
  orderItemAddons,
  orderItems,
  orders,
  orderStatusHistory,
  productAddonGroups,
  productImages,
  products,
  productVariants,
  seoMetadata,
  serviceChannels,
  stores,
  taxConfigurations,
  websiteSections,
} from '../../db/schema.ts';
import { ensureSeededStoreId, rateLimit } from '../../middleware/auth.ts';
import {
  resolveEffectiveAvailability,
  resolveEffectivePrice,
  sanitizePublicProduct,
  type PricingChannel,
} from '../services/catalogSyncService.ts';
import {
  calculateServerCartQuote,
  checkDeliveryServiceability,
  placeCustomerOrder,
} from '../services/orderEngine.ts';
import { getStorePaymentCapabilities, processPaymentWebhook } from '../services/paymentProviderService.ts';
import { ensurePhase005Defaults } from '../services/qrRedirectService.ts';
import { resolveOptionalCustomerAccount } from './customerAccountRoutes.ts';

export const publicRouter = Router();

const cartItemSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive().nullable().optional(),
  quantity: z.number().int().min(1).max(50),
  addonIds: z.array(z.number().int().positive()).optional(),
  specialInstructions: z.string().max(300).optional(),
});

const deliveryInputSchema = z.object({
  pinCode: z.string().max(12).optional(),
  areaName: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  subtotalPaise: z.number().int().min(0).optional(),
});

const quoteSchema = z.object({
  channel: z.enum(['dine_in', 'takeaway', 'delivery']),
  items: z.array(cartItemSchema).min(1),
  couponCode: z.string().max(50).nullable().optional(),
  delivery: deliveryInputSchema.optional(),
});

const placeOrderSchema = z.object({
  channel: z.enum(['dine_in', 'takeaway', 'delivery']),
  orderSource: z.enum(['website', 'qr_menu', 'qr_table', 'pwa', 'pos', 'mobile_app', 'kiosk']).optional(),
  items: z.array(cartItemSchema).min(1),
  couponCode: z.string().max(50).nullable().optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(24).optional(),
  tableId: z.number().int().positive().nullable().optional(),
  tableQrToken: z.string().max(120).nullable().optional(),
  scheduledPickupAt: z.string().nullable().optional(),
  deliveryAddress: z
    .object({
      addressLine: z.string().min(4).max(300),
      landmark: z.string().max(160).optional(),
      pinCode: z.string().min(4).max(12),
      areaName: z.string().max(120).optional(),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
    })
    .nullable()
    .optional(),
  specialInstructions: z.string().max(400).optional(),
});

// GET /api/v1/public/settings
publicRouter.get('/settings', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    await ensurePhase005Defaults(storeId);
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
    const [tax] = await db
      .select()
      .from(taxConfigurations)
      .where(and(eq(taxConfigurations.storeId, storeId), eq(taxConfigurations.isActive, true)));

    res.json({
      business: store
        ? {
            id: store.id,
            slug: store.slug || 'baner-pune',
            name: store.name,
            fullName: store.fullName,
            phone: store.phone,
            whatsapp: store.whatsapp,
            address: store.address,
            website: store.website,
            instagram: store.instagram,
            facebook: store.facebook,
            mapsSearch: store.mapsSearch,
            googleBusinessUrl: store.googleBusinessUrl,
            googleReviewUrl: store.googleReviewUrl,
            openingHours: store.openingHoursJson,
            analyticsConfig: store.analyticsConfigJson,
            timezone: store.timezone,
            currency: store.currency,
            isOpen: store.isOpen,
            temporaryClosureMessage: store.temporaryClosureMessage,
            hasConfiguredCoordinates: store.latitude != null && store.longitude != null,
          }
        : null,
      tax: tax
        ? {
            name: tax.name,
            rateBps: tax.rateBps,
            cgstBps: tax.cgstBps,
            sgstBps: tax.sgstBps,
            isInclusive: tax.isInclusive,
            approvedByOwner: tax.approvedByOwner,
          }
        : { name: 'Tax Exempt (0%)', rateBps: 0, cgstBps: 0, sgstBps: 0, isInclusive: false, approvedByOwner: false },
      paymentPolicy: {
        onlineGatewayEnabled: false,
        dineIn: 'Pay at Billing Counter',
        takeaway: 'Pay at Pickup Counter',
        delivery: 'Cash on Delivery (COD)',
      },
    });
  } catch (err) {
    console.error('GET /public/settings failed:', err);
    res.status(500).json({ error: 'Unable to load store settings.' });
  }
});

// GET /api/v1/public/service-channels
publicRouter.get('/service-channels', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const [[store], rows, activeZones] = await Promise.all([
      db.select().from(stores).where(eq(stores.id, storeId)),
      db
        .select()
        .from(serviceChannels)
        .where(eq(serviceChannels.storeId, storeId))
        .orderBy(asc(serviceChannels.id)),
      db
        .select({ id: deliveryZones.id })
        .from(deliveryZones)
        .where(and(eq(deliveryZones.storeId, storeId), eq(deliveryZones.isActive, true))),
    ]);

    const hasDeliveryZones = activeZones.length > 0;

    res.json({
      storeOpen: store?.isOpen ?? true,
      storeClosureMessage: store?.temporaryClosureMessage ?? null,
      channels: rows.map((c) => {
        const deliveryBlockedByNoZones = c.channel === 'delivery' && !hasDeliveryZones;
        const effectiveEnabled =
          (store?.isOpen ?? true) && c.isEnabled && !c.isPaused && !deliveryBlockedByNoZones;
        return {
          id: c.id,
          channel: c.channel,
          displayName: c.displayName,
          isEnabled: effectiveEnabled,
          rawEnabled: c.isEnabled,
          isPaused: c.isPaused,
          closureMessage: !(store?.isOpen ?? true)
            ? store?.temporaryClosureMessage || 'Store is temporarily closed.'
            : deliveryBlockedByNoZones
              ? 'Delivery is OFF until store coordinates and delivery zones are configured.'
              : c.closureMessage,
          minOrderPaise: c.minOrderPaise,
          pickupEstimateMins: c.pickupEstimateMins,
          deliveryEstimateMins: c.deliveryEstimateMins,
          allowScheduled: c.allowScheduled,
        };
      }),
    });
  } catch (err) {
    console.error('GET /public/service-channels failed:', err);
    res.status(500).json({ error: 'Unable to load ordering channels.' });
  }
});

// GET /api/v1/public/categories
publicRouter.get('/categories', async (req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const group = typeof req.query.group === 'string' ? req.query.group : undefined;
    const rows = await db
      .select()
      .from(categories)
      .where(and(eq(categories.storeId, storeId), eq(categories.isActive, true)))
      .orderBy(asc(categories.displayOrder), asc(categories.id));

    const filtered = group
      ? rows.filter((c) =>
          group === 'combos' ? ['combos', 'breakfast'].includes(c.menuGroup) : c.menuGroup === group,
        )
      : rows;

    res.json({ categories: filtered });
  } catch (err) {
    console.error('GET /public/categories failed:', err);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

// GET /api/v1/public/products
publicRouter.get('/products', async (req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const categorySlug = typeof req.query.category === 'string' ? req.query.category : '';
    const group = typeof req.query.group === 'string' ? req.query.group : '';
    const diet = typeof req.query.diet === 'string' ? req.query.diet : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const featured = req.query.featured === 'true';

    const activeCats = await db
      .select()
      .from(categories)
      .where(and(eq(categories.storeId, storeId), eq(categories.isActive, true)))
      .orderBy(asc(categories.displayOrder));
    const catMap = new Map(activeCats.map((c) => [c.id, c]));

    const prodRows = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.storeId, storeId),
          eq(products.isActive, true),
          eq(products.isArchived, false),
        ),
      )
      .orderBy(asc(products.displayOrder), asc(products.id));

    const channelParam =
      typeof req.query.channel === 'string' && ['all', 'dine_in', 'takeaway', 'delivery'].includes(req.query.channel)
        ? (req.query.channel as PricingChannel)
        : 'all';

    const prodIds = prodRows.map((p) => p.id);
    const [allVariants, allImages, allProdAddonLinks, allAddonGroups, allAddons, allBranchPrices, allBranchAvail] =
      await Promise.all([
        prodIds.length > 0
          ? db
              .select()
              .from(productVariants)
              .where(and(inArray(productVariants.productId, prodIds), eq(productVariants.isActive, true)))
              .orderBy(asc(productVariants.displayOrder))
          : Promise.resolve([]),
        prodIds.length > 0
          ? db
              .select()
              .from(productImages)
              .where(inArray(productImages.productId, prodIds))
              .orderBy(asc(productImages.sortOrder))
          : Promise.resolve([]),
        prodIds.length > 0
          ? db.select().from(productAddonGroups).where(inArray(productAddonGroups.productId, prodIds))
          : Promise.resolve([]),
        db
          .select()
          .from(addonGroups)
          .where(and(eq(addonGroups.storeId, storeId), eq(addonGroups.isActive, true)))
          .orderBy(asc(addonGroups.displayOrder)),
        db.select().from(addons).where(eq(addons.isActive, true)).orderBy(asc(addons.displayOrder)),
        db.select().from(branchPrices).where(and(eq(branchPrices.storeId, storeId), eq(branchPrices.isActive, true))),
        db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, storeId)),
      ]);

    const branchAvailMap = new Map(
      allBranchAvail.filter((a) => a.variantId == null).map((a) => [a.productId, a]),
    );

    const variantsByProd = new Map<number, typeof allVariants>();
    for (const v of allVariants) {
      const list = variantsByProd.get(v.productId) ?? [];
      list.push(v);
      variantsByProd.set(v.productId, list);
    }

    const imagesByProd = new Map<number, typeof allImages>();
    for (const img of allImages) {
      const list = imagesByProd.get(img.productId) ?? [];
      list.push(img);
      imagesByProd.set(img.productId, list);
    }

    const addonsByGroup = new Map<number, typeof allAddons>();
    for (const a of allAddons) {
      const list = addonsByGroup.get(a.addonGroupId) ?? [];
      list.push(a);
      addonsByGroup.set(a.addonGroupId, list);
    }

    const groupMap = new Map(allAddonGroups.map((g) => [g.id, { ...g, addons: addonsByGroup.get(g.id) ?? [] }]));
    const addonGroupsByProd = new Map<number, Array<(typeof allAddonGroups)[number] & { addons: typeof allAddons }>>();
    for (const link of allProdAddonLinks) {
      const grp = groupMap.get(link.addonGroupId);
      if (grp) {
        const list = addonGroupsByProd.get(link.productId) ?? [];
        list.push(grp);
        addonGroupsByProd.set(link.productId, list);
      }
    }

    const enriched = prodRows
      .filter((p) => {
        const cat = catMap.get(p.categoryId);
        if (!cat) return false;
        const avail = resolveEffectiveAvailability({
          product: p,
          category: cat,
          branchOverride: branchAvailMap.get(p.id) ?? null,
        });
        if (!avail.isVisible) return false;
        if (categorySlug && cat.slug !== categorySlug) return false;
        if (group) {
          const matchGroup =
            group === 'combos' ? ['combos', 'breakfast'].includes(cat.menuGroup) : cat.menuGroup === group;
          if (!matchGroup) return false;
        }
        if (diet && p.dietary !== diet) return false;
        if (featured && !p.isFeatured) return false;
        if (search) {
          const hay = `${p.name} ${p.description || ''} ${cat.name} ${Array.isArray(p.componentsJson) ? (p.componentsJson as string[]).join(' ') : ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((p) => {
        const cat = catMap.get(p.categoryId)!;
        const avail = resolveEffectiveAvailability({
          product: p,
          category: cat,
          branchOverride: branchAvailMap.get(p.id) ?? null,
        });
        const effPrice = resolveEffectivePrice({
          storeId,
          channel: channelParam,
          product: p,
          branchPrices: allBranchPrices,
        });
        const prodVars = (variantsByProd.get(p.id) ?? []).map((v) => {
          const vPrice = resolveEffectivePrice({
            storeId,
            channel: channelParam,
            product: p,
            variant: v,
            branchPrices: allBranchPrices,
          });
          return {
            ...v,
            pricePaise: vPrice.sellingPricePaise,
            priceSourceTier: vPrice.sourceTier,
          };
        });

        return sanitizePublicProduct({
          ...p,
          regularPricePaise: effPrice.regularPricePaise,
          sellingPricePaise: effPrice.sellingPricePaise,
          priceSourceTier: effPrice.sourceTier,
          isAvailable: avail.isAvailable,
          isOutOfStock: avail.isOutOfStock,
          availableDineIn: avail.availableDineIn,
          availableTakeaway: avail.availableTakeaway,
          availableDelivery: avail.availableDelivery,
          availablePos: avail.availablePos,
          availableKiosk: avail.availableKiosk,
          availableOnline: avail.availableOnline,
          categorySlug: cat.slug,
          categoryName: cat.name,
          menuGroup: cat.menuGroup,
          variants: prodVars,
          images: imagesByProd.get(p.id) ?? [],
          addonGroups: addonGroupsByProd.get(p.id) ?? [],
        });
      });

    res.json({
      categories: activeCats,
      products: enriched,
      total: enriched.length,
    });
  } catch (err) {
    console.error('GET /public/products failed:', err);
    res.status(500).json({ error: 'Unable to load menu products.' });
  }
});

// GET /api/v1/public/products/:slug
publicRouter.get('/products/:slug', async (req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const channelParam: PricingChannel =
      typeof req.query.channel === 'string' && ['all', 'dine_in', 'takeaway', 'delivery'].includes(req.query.channel)
        ? (req.query.channel as PricingChannel)
        : 'all';

    const [prod] = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.storeId, storeId),
          eq(products.slug, req.params.slug),
          eq(products.isActive, true),
          eq(products.isArchived, false),
        ),
      );
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [catRows, variants, images, bPrices, bAvail, prodAddonLinks, allAddonGroups, allAddons, relatedRows] =
      await Promise.all([
        db.select().from(categories).where(eq(categories.id, prod.categoryId)),
        db
          .select()
          .from(productVariants)
          .where(and(eq(productVariants.productId, prod.id), eq(productVariants.isActive, true)))
          .orderBy(asc(productVariants.displayOrder)),
        db.select().from(productImages).where(eq(productImages.productId, prod.id)).orderBy(asc(productImages.sortOrder)),
        db
          .select()
          .from(branchPrices)
          .where(and(eq(branchPrices.storeId, storeId), eq(branchPrices.productId, prod.id), eq(branchPrices.isActive, true))),
        db
          .select()
          .from(branchProductAvailability)
          .where(and(eq(branchProductAvailability.storeId, storeId), eq(branchProductAvailability.productId, prod.id))),
        db.select().from(productAddonGroups).where(eq(productAddonGroups.productId, prod.id)),
        db.select().from(addonGroups).where(and(eq(addonGroups.storeId, storeId), eq(addonGroups.isActive, true))),
        db.select().from(addons).where(eq(addons.isActive, true)).orderBy(asc(addons.displayOrder)),
        db
          .select()
          .from(products)
          .where(
            and(
              eq(products.storeId, storeId),
              eq(products.categoryId, prod.categoryId),
              eq(products.isActive, true),
              eq(products.isArchived, false),
            ),
          )
          .limit(6),
      ]);

    const cat = catRows[0];
    const avail = cat
      ? resolveEffectiveAvailability({
          product: prod,
          category: cat,
          branchOverride: bAvail.find((a) => a.variantId == null) ?? null,
        })
      : {
          isVisible: true,
          isAvailable: prod.isAvailable,
          isOutOfStock: !prod.isAvailable,
          availableDineIn: prod.availableDineIn,
          availableTakeaway: prod.availableTakeaway,
          availableDelivery: prod.availableDelivery,
          availablePos: prod.availablePos,
          availableKiosk: prod.availableKiosk,
          availableOnline: prod.availableOnline,
        };

    const effPrice = resolveEffectivePrice({
      storeId,
      channel: channelParam,
      product: prod,
      branchPrices: bPrices,
    });

    const enrichedVariants = variants.map((v) => {
      const vp = resolveEffectivePrice({
        storeId,
        channel: channelParam,
        product: prod,
        variant: v,
        branchPrices: bPrices,
      });
      return { ...v, pricePaise: vp.sellingPricePaise };
    });

    const linkedGroupIds = new Set(prodAddonLinks.map((l) => l.addonGroupId));
    const attachedAddonGroups = allAddonGroups
      .filter((g) => linkedGroupIds.has(g.id))
      .map((g) => ({
        ...g,
        addons: allAddons.filter((a) => a.addonGroupId === g.id),
      }));

    res.json({
      product: sanitizePublicProduct({
        ...prod,
        regularPricePaise: effPrice.regularPricePaise,
        sellingPricePaise: effPrice.sellingPricePaise,
        isAvailable: avail.isAvailable,
        availableDineIn: avail.availableDineIn,
        availableTakeaway: avail.availableTakeaway,
        availableDelivery: avail.availableDelivery,
        categoryName: cat?.name || 'Menu',
        categorySlug: cat?.slug || 'menu',
        menuGroup: cat?.menuGroup || 'cafe',
        variants: enrichedVariants,
        images,
        addonGroups: attachedAddonGroups,
      }),
      relatedProducts: relatedRows
        .filter((r) => r.id !== prod.id)
        .slice(0, 4)
        .map((r) =>
          sanitizePublicProduct({
            ...r,
            categoryName: cat?.name || 'Menu',
            categorySlug: cat?.slug || 'menu',
            variants: [],
            images: [],
            addonGroups: [],
          }),
        ),
    });
  } catch (err) {
    console.error('GET /public/products/:slug failed:', err);
    res.status(500).json({ error: 'Unable to load product details.' });
  }
});

// GET /api/v1/public/combos
publicRouter.get('/combos', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const comboRows = await db
      .select()
      .from(combos)
      .where(and(eq(combos.storeId, storeId), eq(combos.isActive, true)))
      .orderBy(asc(combos.displayOrder));
    const comboIds = comboRows.map((c) => c.id);
    const compRows =
      comboIds.length > 0
        ? await db.select().from(comboComponents).where(inArray(comboComponents.comboId, comboIds))
        : [];
    const compMap = new Map<number, typeof compRows>();
    for (const comp of compRows) {
      const list = compMap.get(comp.comboId) ?? [];
      list.push(comp);
      compMap.set(comp.comboId, list);
    }
    res.json({
      combos: comboRows.map((c) => ({ ...c, components: compMap.get(c.id) ?? [] })),
    });
  } catch (err) {
    console.error('GET /public/combos failed:', err);
    res.status(500).json({ error: 'Unable to load combo offers.' });
  }
});

// GET /api/v1/public/offers
publicRouter.get('/offers', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const now = new Date();
    const rows = await db
      .select()
      .from(offers)
      .where(and(eq(offers.storeId, storeId), eq(offers.isActive, true)));

    const active = rows.filter(
      (o) => (!o.validFrom || now >= o.validFrom) && (!o.validTo || now <= o.validTo),
    );
    res.json({ offers: active });
  } catch (err) {
    console.error('GET /public/offers failed:', err);
    res.status(500).json({ error: 'Unable to load offers.' });
  }
});

// GET /api/v1/public/hero
publicRouter.get('/hero', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const now = new Date();
    const rows = await db
      .select()
      .from(heroSlides)
      .where(
        and(
          eq(heroSlides.storeId, storeId),
          eq(heroSlides.status, 'published'),
          eq(heroSlides.isActive, true),
        ),
      )
      .orderBy(asc(heroSlides.displayOrder), asc(heroSlides.id));

    const active = rows.filter(
      (s) => (!s.validFrom || now >= s.validFrom) && (!s.validTo || now <= s.validTo),
    );
    res.json({ slides: active });
  } catch (err) {
    console.error('GET /public/hero failed:', err);
    res.status(500).json({ error: 'Unable to load hero slides.' });
  }
});

// GET /api/v1/public/pages/:slug
publicRouter.get('/pages/:slug', async (req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const [page] = await db
      .select()
      .from(cmsPages)
      .where(
        and(
          eq(cmsPages.storeId, storeId),
          eq(cmsPages.slug, req.params.slug),
          eq(cmsPages.status, 'published'),
        ),
      );
    const [seo] = await db
      .select()
      .from(seoMetadata)
      .where(and(eq(seoMetadata.storeId, storeId), eq(seoMetadata.routePath, `/${req.params.slug}/`)));
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    res.json({ page, seo: seo ?? null });
  } catch (err) {
    console.error('GET /public/pages/:slug failed:', err);
    res.status(500).json({ error: 'Unable to load page.' });
  }
});

// GET /api/v1/public/tables
publicRouter.get('/tables', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const rows = await db
      .select({
        id: diningTables.id,
        code: diningTables.code,
        name: diningTables.name,
        capacity: diningTables.capacity,
        area: diningTables.area,
      })
      .from(diningTables)
      .where(and(eq(diningTables.storeId, storeId), eq(diningTables.isActive, true)))
      .orderBy(asc(diningTables.code));
    res.json({ tables: rows });
  } catch (err) {
    console.error('GET /public/tables failed:', err);
    res.status(500).json({ error: 'Unable to load dining tables.' });
  }
});

// GET /api/v1/public/tables/verify/:qrToken
publicRouter.get('/tables/verify/:qrToken', async (req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const [table] = await db
      .select({
        id: diningTables.id,
        code: diningTables.code,
        name: diningTables.name,
        area: diningTables.area,
      })
      .from(diningTables)
      .where(
        and(
          eq(diningTables.storeId, storeId),
          eq(diningTables.qrToken, req.params.qrToken),
          eq(diningTables.isActive, true),
        ),
      );
    if (!table) {
      res.status(404).json({ error: 'Invalid or inactive table QR code.' });
      return;
    }
    res.json({ table });
  } catch (err) {
    console.error('GET /public/tables/verify failed:', err);
    res.status(500).json({ error: 'Unable to verify table.' });
  }
});

// POST /api/v1/public/delivery/check
publicRouter.post('/delivery/check', rateLimit(60, 60_000), async (req, res) => {
  try {
    const parsed = deliveryInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delivery location input.', details: parsed.error.flatten() });
      return;
    }
    const storeId = await ensureSeededStoreId();
    const result = await checkDeliveryServiceability(storeId, parsed.data);
    res.json(result);
  } catch (err) {
    console.error('POST /public/delivery/check failed:', err);
    res.status(500).json({ error: 'Unable to check delivery serviceability.' });
  }
});

// POST /api/v1/public/cart/quote
publicRouter.post('/cart/quote', rateLimit(90, 60_000), async (req, res) => {
  try {
    const parsed = quoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart quote request.', details: parsed.error.flatten() });
      return;
    }
    const storeId = await ensureSeededStoreId();
    const quote = await calculateServerCartQuote({
      storeId,
      channel: parsed.data.channel,
      items: parsed.data.items,
      couponCode: parsed.data.couponCode,
      delivery: parsed.data.delivery,
    });
    res.json(quote);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to calculate cart quote.';
    res.status(400).json({ error: message });
  }
});

// GET /api/v1/public/branches
publicRouter.get('/branches', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    await ensurePhase005Defaults(storeId);
    const activeStores = await db.select().from(stores).where(eq(stores.isActive, true));
    const allChannels = await db.select().from(serviceChannels);
    const allZones = await db.select().from(deliveryZones).where(eq(deliveryZones.isActive, true));

    res.json({
      branches: activeStores.map((s) => ({
        id: s.id,
        code: s.code,
        slug: s.slug || 'baner-pune',
        name: s.name,
        fullName: s.fullName,
        phone: s.phone,
        whatsapp: s.whatsapp,
        address: s.address,
        mapsSearch: s.mapsSearch,
        googleBusinessUrl: s.googleBusinessUrl,
        googleReviewUrl: s.googleReviewUrl,
        openingHours: s.openingHoursJson || [],
        isOpen: s.isOpen,
        temporaryClosureMessage: s.temporaryClosureMessage,
        hasConfiguredCoordinates: s.latitude != null && s.longitude != null,
        deliveryZoneCount: allZones.filter((z) => z.storeId === s.id).length,
        channels: allChannels.filter((c) => c.storeId === s.id),
      })),
    });
  } catch (err) {
    console.error('GET /public/branches failed:', err);
    res.status(500).json({ error: 'Unable to load branches.' });
  }
});

// GET /api/v1/public/cms/sections
publicRouter.get('/cms/sections', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    await ensurePhase005Defaults(storeId);
    const rows = await db
      .select()
      .from(websiteSections)
      .where(and(eq(websiteSections.storeId, storeId), eq(websiteSections.status, 'published')))
      .orderBy(asc(websiteSections.displayOrder), asc(websiteSections.id));
    res.json({ sections: rows });
  } catch (err) {
    console.error('GET /public/cms/sections failed:', err);
    res.status(500).json({ error: 'Unable to load website sections.' });
  }
});

// GET /api/v1/public/payments/methods
publicRouter.get('/payments/methods', async (_req, res) => {
  try {
    const storeId = await ensureSeededStoreId();
    const methods = await getStorePaymentCapabilities(storeId);
    res.json({ methods });
  } catch (err) {
    console.error('GET /public/payments/methods failed:', err);
    res.status(500).json({ error: 'Unable to load payment capabilities.' });
  }
});

// POST /api/v1/public/payments/webhook/:provider — Strict signature & configuration enforcement
publicRouter.post('/payments/webhook/:provider', rateLimit(60, 60_000), async (req, res) => {
  const signatureHeader =
    (typeof req.headers['x-webhook-signature'] === 'string' && req.headers['x-webhook-signature']) ||
    (typeof req.headers['x-razorpay-signature'] === 'string' && req.headers['x-razorpay-signature']) ||
    undefined;

  const result = await processPaymentWebhook({
    provider: req.params.provider,
    rawBody: JSON.stringify(req.body ?? {}),
    signatureHeader,
    payload: (req.body as Record<string, unknown>) || {},
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true, orderId: result.orderId });
});

// POST /api/v1/public/cart/revalidate — Explicit branch/channel switch cart safety check
publicRouter.post('/cart/revalidate', rateLimit(90, 60_000), async (req, res) => {
  try {
    const schema = z.object({
      channel: z.enum(['dine_in', 'takeaway', 'delivery']),
      items: z.array(
        z.object({
          productId: z.number().int().positive(),
          variantId: z.number().int().positive().nullable().optional(),
          clientUnitPricePaise: z.number().int().min(0).optional(),
          quantity: z.number().int().min(1).max(50),
        }),
      ),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart revalidation payload.' });
      return;
    }

    const storeId = await ensureSeededStoreId();
    const prodIds = [...new Set(parsed.data.items.map((i) => i.productId))];
    const [prodRows, catRows, varRows, bPrices, bAvail] = await Promise.all([
      prodIds.length > 0 ? db.select().from(products).where(inArray(products.id, prodIds)) : Promise.resolve([]),
      db.select().from(categories).where(eq(categories.storeId, storeId)),
      prodIds.length > 0 ? db.select().from(productVariants).where(inArray(productVariants.productId, prodIds)) : Promise.resolve([]),
      db.select().from(branchPrices).where(and(eq(branchPrices.storeId, storeId), eq(branchPrices.isActive, true))),
      db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, storeId)),
    ]);

    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const varMap = new Map(varRows.map((v) => [v.id, v]));
    const bAvailMap = new Map(bAvail.filter((a) => a.variantId == null).map((a) => [a.productId, a]));

    const validItems: Array<{
      productId: number;
      variantId: number | null;
      productName: string;
      liveUnitPricePaise: number;
      priceChanged: boolean;
    }> = [];
    const affectedItems: Array<{ productId: number; productName: string; reason: string }> = [];

    for (const item of parsed.data.items) {
      const prod = prodMap.get(item.productId);
      if (!prod || !prod.isActive || prod.isArchived) {
        affectedItems.push({ productId: item.productId, productName: prod?.name || `#${item.productId}`, reason: 'Product no longer available' });
        continue;
      }
      const cat = catMap.get(prod.categoryId);
      if (!cat || !cat.isActive) {
        affectedItems.push({ productId: prod.id, productName: prod.name, reason: 'Category inactive' });
        continue;
      }
      const avail = resolveEffectiveAvailability({
        product: prod,
        category: cat,
        branchOverride: bAvailMap.get(prod.id) ?? null,
      });
      const channelOk =
        (parsed.data.channel === 'dine_in' && avail.availableDineIn) ||
        (parsed.data.channel === 'takeaway' && avail.availableTakeaway) ||
        (parsed.data.channel === 'delivery' && avail.availableDelivery);

      if (!avail.isVisible || !avail.isAvailable || !channelOk) {
        affectedItems.push({
          productId: prod.id,
          productName: prod.name,
          reason: `Unavailable for ${parsed.data.channel.replace('_', ' ')}`,
        });
        continue;
      }

      let variantObj: (typeof varRows)[number] | null = null;
      if (item.variantId != null) {
        const v = varMap.get(item.variantId);
        if (!v || v.productId !== prod.id || !v.isActive || !v.isAvailable) {
          affectedItems.push({ productId: prod.id, productName: prod.name, reason: 'Selected portion unavailable' });
          continue;
        }
        variantObj = v;
      }

      const live = resolveEffectivePrice({
        storeId,
        channel: parsed.data.channel,
        product: prod,
        variant: variantObj,
        branchPrices: bPrices,
      });
      validItems.push({
        productId: prod.id,
        variantId: variantObj?.id ?? null,
        productName: prod.name,
        liveUnitPricePaise: live.sellingPricePaise,
        priceChanged:
          item.clientUnitPricePaise !== undefined && item.clientUnitPricePaise !== live.sellingPricePaise,
      });
    }

    res.json({
      validItems,
      affectedItems,
      hasPriceChanges: validItems.some((v) => v.priceChanged),
      hasUnavailableItems: affectedItems.length > 0,
    });
  } catch (err) {
    console.error('POST /public/cart/revalidate failed:', err);
    res.status(500).json({ error: 'Unable to revalidate cart.' });
  }
});

// POST /api/v1/public/orders
publicRouter.post('/orders', rateLimit(30, 60_000), async (req, res) => {
  try {
    const parsed = placeOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check required order fields.', details: parsed.error.flatten() });
      return;
    }
    const headerKey = req.headers['idempotency-key'];
    const idempotencyKey =
      (typeof headerKey === 'string' && headerKey.trim()) ||
      `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const storeId = await ensureSeededStoreId();
    const optionalCustomer = await resolveOptionalCustomerAccount(req);
    const { order, deduplicated } = await placeCustomerOrder({
      storeId,
      idempotencyKey,
      customerAccountId: optionalCustomer?.account.id ?? null,
      ...parsed.data,
    });

    res.status(deduplicated ? 200 : 201).json({
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        trackingToken: order.trackingToken,
        channel: order.channel,
        orderSource: order.orderSource,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethodLabel: order.paymentMethodLabel,
        pickupToken: order.pickupToken,
        netPayablePaise: order.netPayablePaise,
        placedAt: order.placedAt,
      },
      deduplicated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Order could not be placed.';
    res.status(400).json({ error: message });
  }
});

// GET /api/v1/public/order-tracking/:token
publicRouter.get('/order-tracking/:token', rateLimit(90, 60_000), async (req, res) => {
  try {
    const token = req.params.token?.trim();
    if (!token || token.length < 16) {
      res.status(400).json({ error: 'Invalid tracking token.' });
      return;
    }

    const [order] = await db.select().from(orders).where(eq(orders.trackingToken, token));
    if (!order) {
      res.status(404).json({ error: 'Order not found. Please check your tracking token.' });
      return;
    }

    const [items, discounts, history, tableRow] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db.select().from(orderDiscounts).where(eq(orderDiscounts.orderId, order.id)),
      db
        .select({
          fromStatus: orderStatusHistory.fromStatus,
          toStatus: orderStatusHistory.toStatus,
          note: orderStatusHistory.note,
          changedAt: orderStatusHistory.changedAt,
        })
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, order.id))
        .orderBy(asc(orderStatusHistory.changedAt)),
      order.tableId
        ? db
            .select({ code: diningTables.code, name: diningTables.name })
            .from(diningTables)
            .where(eq(diningTables.id, order.tableId))
        : Promise.resolve([]),
    ]);

    const itemIds = items.map((i) => i.id);
    const addonRows =
      itemIds.length > 0
        ? await db.select().from(orderItemAddons).where(inArray(orderItemAddons.orderItemId, itemIds))
        : [];
    const addonsByItem = new Map<number, typeof addonRows>();
    for (const a of addonRows) {
      const list = addonsByItem.get(a.orderItemId) ?? [];
      list.push(a);
      addonsByItem.set(a.orderItemId, list);
    }

    // Strictly scoped to this single order — never exposes other table bills or customer phone PII
    res.json({
      order: {
        orderNumber: order.orderNumber,
        trackingToken: order.trackingToken,
        channel: order.channel,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethodLabel: order.paymentMethodLabel,
        pickupToken: order.pickupToken,
        table: tableRow[0] ?? null,
        grossPaise: order.grossPaise,
        addonsPaise: order.addonsPaise,
        discountPaise: order.discountPaise,
        deliveryChargePaise: order.deliveryChargePaise,
        taxPaise: order.taxPaise,
        netPayablePaise: order.netPayablePaise,
        paidPaise: order.paidPaise,
        specialInstructions: order.specialInstructions,
        placedAt: order.placedAt,
        items: items.map((i) => ({ ...i, addons: addonsByItem.get(i.id) ?? [] })),
        discounts,
        history,
      },
    });
  } catch (err) {
    console.error('GET /public/order-tracking failed:', err);
    res.status(500).json({ error: 'Unable to load order tracking.' });
  }
});

// GET /api/v1/public/openapi.json
publicRouter.get('/openapi.json', (_req, res) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: '7/11 Café Digital ERP 1.0 API',
      version: '1.0.0',
      description:
        'Versioned REST API for Seven Eleven Café & Chinese dynamic storefront and 8-role Restaurant ERP. All monetary values use integer paise (INR, Asia/Kolkata).',
    },
    servers: [{ url: '/api/v1' }],
    paths: {
      '/public/settings': { get: { summary: 'Get store profile, tax config, and offline payment policy' } },
      '/public/service-channels': { get: { summary: 'Get live Dine-In, Takeaway, and Delivery ON/OFF status' } },
      '/public/categories': { get: { summary: 'List active categories' } },
      '/public/products': { get: { summary: 'List active products with variants, images, and add-ons' } },
      '/public/products/{slug}': { get: { summary: 'Get single product detail' } },
      '/public/combos': { get: { summary: 'List active combos and included components' } },
      '/public/offers': { get: { summary: 'List active public offers' } },
      '/public/hero': { get: { summary: 'List published hero slides' } },
      '/public/pages/{slug}': { get: { summary: 'Get published CMS page and SEO metadata' } },
      '/public/delivery/check': { post: { summary: 'Validate delivery zone, PIN, and straight-line distance slab' } },
      '/public/cart/quote': { post: { summary: 'Authoritative backend cart pricing, offer, delivery, and tax quote' } },
      '/public/orders': { post: { summary: 'Place idempotent guest order with server revalidation' } },
      '/public/order-tracking/{token}': { get: { summary: 'Track single order via cryptographic token' } },
      '/admin/dashboard': { get: { summary: 'Real-time DB-queried restaurant KPIs and charts (Bearer Auth)' } },
      '/admin/products': { get: { summary: 'Product Master list' }, post: { summary: 'Create product' } },
      '/admin/categories': { get: { summary: 'Category Master list' }, post: { summary: 'Create category' } },
      '/admin/prices': { get: { summary: 'Price & Variant Master + history' }, post: { summary: 'Schedule/update price' } },
      '/admin/offers': { get: { summary: 'Offers & Coupons Master' }, post: { summary: 'Create offer' } },
      '/admin/combos': { get: { summary: 'Combo Master' }, post: { summary: 'Create combo' } },
      '/admin/orders': { get: { summary: 'Central Order Management' } },
      '/admin/orders/{id}/transition': { post: { summary: 'Validated order status transition + BOM inventory sync' } },
      '/admin/kds': { get: { summary: 'Sanitized Kitchen Order Display queue (no financial PII)' } },
      '/admin/payments': { get: { summary: 'Manual payment & refund ledger' }, post: { summary: 'Post manual payment' } },
      '/admin/suppliers': { get: { summary: 'Supplier Master' }, post: { summary: 'Create supplier' } },
      '/admin/raw-materials': { get: { summary: 'Raw Material Master' }, post: { summary: 'Create raw material' } },
      '/admin/purchases': { get: { summary: 'Purchase Requests & Orders' }, post: { summary: 'Create PO' } },
      '/admin/goods-receipts': { get: { summary: 'GRN List' }, post: { summary: 'Create GRN' } },
      '/admin/goods-receipts/{id}/post': { post: { summary: 'Transactionally post GRN into stock ledger (once)' } },
      '/admin/inventory': { get: { summary: 'Stock balances, alerts, and movement ledger' } },
      '/admin/recipes': { get: { summary: 'Recipe & BOM Master' }, post: { summary: 'Create draft recipe' } },
      '/admin/recipes/{id}/approve': { post: { summary: 'Approve recipe version for automatic stock deduction' } },
      '/admin/expenses': { get: { summary: 'Operational Expense Management' } },
      '/admin/reports': { get: { summary: '19 operational reports with CSV export' } },
      '/admin/tables': { get: { summary: 'Dining Table Master & QR code generator' } },
      '/admin/delivery-zones': { get: { summary: 'Delivery Zone & Rate Slab Master' } },
      '/admin/service-channels': { get: { summary: 'Global Order Channel ON/OFF Management' } },
      '/admin/hero': { get: { summary: 'Hero Slider CMS Management' } },
      '/admin/cms': { get: { summary: 'Website CMS & SEO Management' } },
      '/admin/users': { get: { summary: 'Staff & 8-Role RBAC Management' } },
      '/admin/settings': { get: { summary: 'Store Profile, Tax & Offline Payment Mode Settings' } },
      '/admin/audit-logs': { get: { summary: 'Immutable Admin Audit Trail' } },
    },
  });
});
