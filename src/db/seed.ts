import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  cmsPages,
  comboComponents,
  combos,
  diningTables,
  expenseCategories,
  heroSlides,
  inventoryLocations,
  menuSections,
  paymentModes,
  permissions,
  productImages,
  productPrices,
  products,
  productVariants,
  rolePermissions,
  roles,
  seoMetadata,
  serviceChannels,
  stores,
  taxConfigurations,
  unitConversions,
  units,
} from './schema.ts';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '../server/rbac.ts';
import { rupeesToPaise } from '../lib/money.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_DIR = path.resolve(__dirname, '../../site');

interface SourceMenuCategory {
  id: string;
  name: string;
  group: string;
  image?: string;
}

interface SourceMenuItem {
  id: string;
  name: string;
  category: string;
  dietary?: string;
  image?: string;
  description?: string;
  basePrice?: number;
  offerPrice?: number;
  originalPrice?: number;
  advertisedDiscountPercent?: number;
  calculatedDiscountPercent?: number;
  components?: string[];
  variants?: Array<{ label: string; price: number }>;
  available?: boolean;
  sourcePages?: number[];
  sourcePage?: number;
  verificationStatus?: string;
  displayOrder?: number;
}

interface SourceMenuJson {
  categories: SourceMenuCategory[];
  items: SourceMenuItem[];
}

export interface MigrationAuditSummary {
  storeId: number;
  categoriesImported: number;
  categoriesExisting: number;
  productsImported: number;
  productsExisting: number;
  variantsImported: number;
  combosImported: number;
  totalCategoriesInDb: number;
  totalProductsInDb: number;
  totalCombosInDb: number;
  executedAt: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deterministicToken(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 24);
}

export async function runIdempotentSeed(): Promise<MigrationAuditSummary> {
  const businessPath = path.join(SITE_DIR, 'assets/data/business.json');
  const menuPath = path.join(SITE_DIR, 'assets/data/menu.json');

  const business = JSON.parse(fs.readFileSync(businessPath, 'utf-8')) as Record<string, string | null>;
  const menuJson = JSON.parse(fs.readFileSync(menuPath, 'utf-8')) as SourceMenuJson;

  // 1. Default Store (idempotent by code)
  const existingStores = await db.select().from(stores).where(eq(stores.code, 'SEVEN-ELEVEN-BANER'));
  let storeId: number;
  if (existingStores.length > 0) {
    storeId = existingStores[0].id;
  } else {
    const [inserted] = await db
      .insert(stores)
      .values({
        code: 'SEVEN-ELEVEN-BANER',
        name: business.name || '7/11 Café & Chinese',
        fullName: business.fullName || 'Seven Eleven Cafe & Chinese',
        phone: business.phone || '+91 9322783432',
        whatsapp: business.whatsapp || 'https://wa.me/919322783432',
        address:
          business.address ||
          'Seven Eleven Cafe & Chinese, Near City Care Medical, Ganraj Chowk, Mhalunge Road, Baner, Pune – 411045, Maharashtra, India.',
        website: business.website || 'https://www.sevenelevencafe.com/',
        instagram: business.instagram || 'https://www.instagram.com/sevenelevencafeandchinese/',
        facebook: business.facebook || 'https://www.facebook.com/sevenelevencafeandchinese/',
        mapsSearch: business.mapsSearch || null,
        latitude: null,
        longitude: null,
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        isOpen: true,
      })
      .returning();
    storeId = inserted.id;
  }

  // 2. Permissions & 8 ERP Roles
  const permIdByCode = new Map<string, number>();
  for (const p of ALL_PERMISSIONS) {
    await db
      .insert(permissions)
      .values(p)
      .onConflictDoNothing({ target: permissions.code });
    const [row] = await db.select().from(permissions).where(eq(permissions.code, p.code));
    if (row) permIdByCode.set(p.code, row.id);
  }

  for (const r of ROLE_DEFINITIONS) {
    await db
      .insert(roles)
      .values({ code: r.code, name: r.name, description: r.description })
      .onConflictDoNothing({ target: roles.code });
    const [roleRow] = await db.select().from(roles).where(eq(roles.code, r.code));
    if (roleRow) {
      for (const permCode of r.permissions) {
        const permId = permIdByCode.get(permCode);
        if (permId) {
          await db
            .insert(rolePermissions)
            .values({ roleId: roleRow.id, permissionId: permId })
            .onConflictDoNothing();
        }
      }
    }
  }

  // 3. Global Service Channels (Delivery OFF by default until verified location & zones configured)
  const channelDefaults = [
    {
      channel: 'dine_in',
      displayName: 'Dine-In',
      isEnabled: true,
      isPaused: false,
      closureMessage: null,
      minOrderPaise: 0,
    },
    {
      channel: 'takeaway',
      displayName: 'Takeaway',
      isEnabled: true,
      isPaused: false,
      closureMessage: null,
      minOrderPaise: 0,
    },
    {
      channel: 'delivery',
      displayName: 'Delivery',
      isEnabled: false,
      isPaused: false,
      closureMessage: 'Delivery activates once the café verifies store coordinates and delivery zones.',
      minOrderPaise: 0,
    },
  ];
  for (const ch of channelDefaults) {
    await db
      .insert(serviceChannels)
      .values({ storeId, ...ch })
      .onConflictDoNothing();
  }

  // 4. Default Tax Configuration (0% until owner/accountant approves)
  const existingTaxes = await db.select().from(taxConfigurations).where(eq(taxConfigurations.storeId, storeId));
  let defaultTaxId: number | null = existingTaxes[0]?.id ?? null;
  if (existingTaxes.length === 0) {
    const [taxRow] = await db
      .insert(taxConfigurations)
      .values({
        storeId,
        name: 'Tax Exempt (0% — Pending Owner/Accountant Setup)',
        rateBps: 0,
        cgstBps: 0,
        sgstBps: 0,
        isInclusive: false,
        isDefault: true,
        isActive: true,
        approvedByOwner: false,
      })
      .returning();
    defaultTaxId = taxRow.id;
  }

  // 5. Offline Payment Modes (NO payment gateway)
  const modeDefaults = [
    { code: 'cash', name: 'Cash', isEnabled: true, displayOrder: 1 },
    { code: 'manual_upi', name: 'Manual UPI (Verified at Counter)', isEnabled: true, displayOrder: 2 },
  ];
  for (const m of modeDefaults) {
    await db
      .insert(paymentModes)
      .values({ storeId, ...m })
      .onConflictDoNothing();
  }

  // 6. Units, Conversions, Inventory Location & Expense Categories
  const unitDefs = [
    { code: 'kg', name: 'Kilogram', unitType: 'weight' },
    { code: 'g', name: 'Gram', unitType: 'weight' },
    { code: 'l', name: 'Litre', unitType: 'volume' },
    { code: 'ml', name: 'Millilitre', unitType: 'volume' },
    { code: 'pcs', name: 'Piece', unitType: 'count' },
    { code: 'pkt', name: 'Packet', unitType: 'count' },
    { code: 'bottle', name: 'Bottle', unitType: 'count' },
    { code: 'box', name: 'Box', unitType: 'count' },
  ];
  const unitIdByCode = new Map<string, number>();
  for (const u of unitDefs) {
    await db.insert(units).values(u).onConflictDoNothing({ target: units.code });
    const [uRow] = await db.select().from(units).where(eq(units.code, u.code));
    if (uRow) unitIdByCode.set(u.code, uRow.id);
  }
  const convPairs: Array<[string, string, number]> = [
    ['kg', 'g', 1000],
    ['g', 'kg', 0.001],
    ['l', 'ml', 1000],
    ['ml', 'l', 0.001],
  ];
  for (const [fromCode, toCode, mult] of convPairs) {
    const fromId = unitIdByCode.get(fromCode);
    const toId = unitIdByCode.get(toCode);
    if (fromId && toId) {
      await db
        .insert(unitConversions)
        .values({ fromUnitId: fromId, toUnitId: toId, multiplier: mult })
        .onConflictDoNothing();
    }
  }

  await db
    .insert(inventoryLocations)
    .values({ storeId, code: 'MAIN-KITCHEN', name: 'Main Kitchen Store', isDefault: true })
    .onConflictDoNothing();

  const defaultExpenseCats = [
    'Local Vegetables & Dairy',
    'Gas & Electricity',
    'Staff & Wages',
    'Packaging & Disposables',
    'Rent & Maintenance',
    'Miscellaneous Operations',
  ];
  for (const name of defaultExpenseCats) {
    await db.insert(expenseCategories).values({ storeId, name, isActive: true }).onConflictDoNothing();
  }

  // 7. Dining Tables (T-01 to T-08)
  for (let i = 1; i <= 8; i++) {
    const code = `T-${String(i).padStart(2, '0')}`;
    await db
      .insert(diningTables)
      .values({
        storeId,
        code,
        name: `Table ${String(i).padStart(2, '0')}`,
        capacity: i <= 4 ? 4 : 6,
        area: 'Main Café Dining',
        qrToken: deterministicToken(`711-cafe-table-${code}`),
        isActive: true,
      })
      .onConflictDoNothing();
  }

  // 8. Hero Slides (preserving all 5 original cinematic hero images)
  const existingHero = await db.select().from(heroSlides).where(eq(heroSlides.storeId, storeId));
  if (existingHero.length === 0) {
    const slides = [
      {
        desktopImageUrl: '/assets/images/hero/hero-1.webp',
        mobileImageUrl: '/assets/images/hero/hero-1-small.webp',
        eyebrow: 'WELCOME TO 7/11 CAFÉ & CHINESE',
        heading: 'Great Taste. Every Bite.',
        subheading:
          'Your favourite destination for delicious café bites, flavourful Chinese dishes, aromatic biryani and refreshing beverages in Baner, Pune.',
        ctaText: 'Explore Our Menu',
        ctaDestination: '/menu/',
        displayOrder: 1,
      },
      {
        desktopImageUrl: '/assets/images/hero/hero-2.webp',
        mobileImageUrl: '/assets/images/hero/hero-2-small.webp',
        eyebrow: 'CAFÉ CLASSICS & GRILL FAVOURITES',
        heading: 'Golden, Grilled & Comforting.',
        subheading: 'Cheesy sandwiches, garlic bread, burgers, wraps and crisp café pairings made fresh to order.',
        ctaText: 'Browse Café Menu',
        ctaDestination: '/menu/cafe/',
        displayOrder: 2,
      },
      {
        desktopImageUrl: '/assets/images/hero/hero-3.webp',
        mobileImageUrl: '/assets/images/hero/hero-3-small.webp',
        eyebrow: 'WOK-TOSSED CHINESE DELIGHTS',
        heading: 'Bold Flavour in Every Forkful.',
        subheading: 'Fried rice, hakka noodles, schezwan specials, crispy starters and hot soups.',
        ctaText: 'Browse Chinese Menu',
        ctaDestination: '/menu/chinese/',
        displayOrder: 3,
      },
      {
        desktopImageUrl: '/assets/images/hero/hero-4.webp',
        mobileImageUrl: '/assets/images/hero/hero-4-small.webp',
        eyebrow: 'AROMATIC DUM BIRYANI',
        heading: 'Hearty, Aromatic & Satisfying.',
        subheading: 'Chicken Dum Biryani, Veg Biryani, Paneer Biryani and 1 KG bulk party orders.',
        ctaText: 'Browse Biryani Menu',
        ctaDestination: '/menu/biryani/',
        displayOrder: 4,
      },
      {
        desktopImageUrl: '/assets/images/hero/hero-5.webp',
        mobileImageUrl: '/assets/images/hero/hero-5-small.webp',
        eyebrow: 'BETTER TOGETHER',
        heading: 'Perfectly Paired Combos.',
        subheading: 'Breakfast & tea-time combos, burger & pizza pairings, and café beverage combos.',
        ctaText: 'Explore Combo Offers',
        ctaDestination: '/menu/combos/',
        displayOrder: 5,
      },
    ];
    for (const s of slides) {
      await db.insert(heroSlides).values({
        storeId,
        mediaType: 'image',
        ...s,
        overlayOpacityBps: 6500,
        slideDurationMs: 3000,
        autoplay: true,
        status: 'published',
        isActive: true,
      });
    }
  }

  // 9. CMS Pages & SEO Metadata
  const defaultPages = [
    {
      slug: 'about',
      title: 'About Seven Eleven Café & Chinese',
      contentJson: {
        eyebrow: 'A LITTLE CAFÉ. A LOT TO LOVE.',
        headline: 'Welcome to Seven Eleven.',
        paragraphs: [
          'Some days call for a cosy coffee break. Others call for a big bowl of noodles, a cheesy sandwich or a plate of dum biryani.',
          'At Seven Eleven Café & Chinese, we bring your favourites together under one roof, right here near Ganraj Chowk, Baner, Pune.',
        ],
      },
    },
    {
      slug: 'contact',
      title: 'Visit Seven Eleven Café & Chinese',
      contentJson: {
        address:
          business.address ||
          'Seven Eleven Cafe & Chinese, Near City Care Medical, Ganraj Chowk, Mhalunge Road, Baner, Pune – 411045, Maharashtra, India.',
        phone: business.phone || '+91 9322783432',
        whatsapp: business.whatsapp || 'https://wa.me/919322783432',
        instagram: business.instagram || 'https://www.instagram.com/sevenelevencafeandchinese/',
        facebook: business.facebook || 'https://www.facebook.com/sevenelevencafeandchinese/',
      },
    },
  ];
  for (const pg of defaultPages) {
    await db
      .insert(cmsPages)
      .values({ storeId, slug: pg.slug, title: pg.title, contentJson: pg.contentJson, status: 'published' })
      .onConflictDoNothing();
  }

  await db
    .insert(seoMetadata)
    .values({
      storeId,
      routePath: '/',
      title: '7/11 Café & Chinese | Café, Chinese & Biryani in Baner, Pune',
      description:
        'Explore café bites, Chinese rice and noodles, dum biryani, coffee and combo offers at Seven Eleven Cafe & Chinese near Ganraj Chowk, Baner, Pune.',
      ogImageUrl: '/assets/images/hero/hero-5.webp',
    })
    .onConflictDoNothing();

  // 9b. Idempotent Menu Sections (linked to existing menu groups)
  const defaultSections = [
    { code: 'cafe', name: 'Café Food & Beverages', description: 'Cold coffee, shakes, sandwiches, burgers, pizzas, wraps & fries', displayOrder: 1 },
    { code: 'chinese', name: 'Chinese Cuisine', description: 'Veg & Non-Veg rice, noodles, starters & hot soups', displayOrder: 2 },
    { code: 'biryani', name: 'Dum Biryani', description: 'Single servings and 1 KG Dum Biryani specials', displayOrder: 3 },
    { code: 'breakfast', name: 'Breakfast & Tea-Time', description: 'Morning & evening tea-time pairings', displayOrder: 4 },
    { code: 'combos', name: 'Combo Offers', description: 'Value meal and beverage combo pairings', displayOrder: 5 },
  ];
  const sectionIdByCode = new Map<string, number>();
  for (const sec of defaultSections) {
    await db
      .insert(menuSections)
      .values({ storeId, ...sec, isActive: true })
      .onConflictDoNothing();
    const [secRow] = await db.select().from(menuSections).where(eq(menuSections.code, sec.code));
    if (secRow) sectionIdByCode.set(sec.code, secRow.id);
  }

  // 10. Idempotent Migration of 22 Categories
  let categoriesImported = 0;
  let categoriesExisting = 0;
  const categoryIdBySourceKey = new Map<string, number>();

  for (let idx = 0; idx < menuJson.categories.length; idx++) {
    const cat = menuJson.categories[idx];
    const existing = await db.select().from(categories).where(eq(categories.sourceKey, cat.id));
    if (existing.length > 0) {
      categoriesExisting++;
      categoryIdBySourceKey.set(cat.id, existing[0].id);
      if (!existing[0].menuSectionId) {
        const secId = sectionIdByCode.get(cat.group || 'cafe') ?? null;
        if (secId) {
          await db
            .update(categories)
            .set({ menuSectionId: secId, code: existing[0].code || `CAT-${String(idx + 1).padStart(2, '0')}` })
            .where(eq(categories.id, existing[0].id));
        }
      }
    } else {
      const [inserted] = await db
        .insert(categories)
        .values({
          storeId,
          sourceKey: cat.id,
          code: `CAT-${String(idx + 1).padStart(2, '0')}`,
          name: cat.name,
          slug: cat.id,
          menuGroup: cat.group || 'cafe',
          menuSectionId: sectionIdByCode.get(cat.group || 'cafe') ?? null,
          kitchenStation:
            cat.group === 'chinese'
              ? 'chinese_wok'
              : cat.group === 'biryani'
                ? 'biryani_counter'
                : 'cafe_bar',
          imageUrl: cat.image || null,
          bannerUrl: cat.image || null,
          displayOrder: idx + 1,
          isActive: true,
          availableDineIn: true,
          availableTakeaway: true,
          availableDelivery: true,
        })
        .returning();
      categoriesImported++;
      categoryIdBySourceKey.set(cat.id, inserted.id);
    }
  }

  // 11. Idempotent Migration of 154 Products, Variants, Images & 18 Combos
  let productsImported = 0;
  let productsExisting = 0;
  let variantsImported = 0;
  let combosImported = 0;

  const productIdByNameLower = new Map<string, number>();

  for (let idx = 0; idx < menuJson.items.length; idx++) {
    const item = menuJson.items[idx];
    const catId = categoryIdBySourceKey.get(item.category);
    if (!catId) continue;

    const existing = await db.select().from(products).where(eq(products.sourceKey, item.id));
    if (existing.length > 0) {
      productsExisting++;
      productIdByNameLower.set(existing[0].name.toLowerCase(), existing[0].id);
      continue;
    }

    const catObj = menuJson.categories.find((c) => c.id === item.category);
    const isCombo = ['breakfast-combos', 'meal-combos', 'beverage-combos'].includes(item.category);
    const sellingRupees = item.offerPrice ?? item.basePrice ?? item.variants?.[0]?.price ?? 0;
    const regularRupees = item.originalPrice ?? sellingRupees;
    const sellingPaise = rupeesToPaise(sellingRupees);
    const regularPaise = rupeesToPaise(regularRupees);
    const primaryImage = item.image || catObj?.image || null;
    const sku = `711-${String(idx + 1).padStart(4, '0')}`;
    const slug = `${slugify(item.name)}-${item.id}`.slice(0, 120);

    const [prod] = await db
      .insert(products)
      .values({
        storeId,
        sourceKey: item.id,
        sku,
        name: item.name,
        slug,
        categoryId: catId,
        description:
          item.description ||
          (item.components?.length ? item.components.join(' + ') : null),
        dietary: item.dietary || 'unknown',
        primaryImageUrl: primaryImage,
        defaultUnit: item.name.includes('1 KG') ? '1 KG' : 'serving',
        regularPricePaise: regularPaise,
        sellingPricePaise: sellingPaise,
        channelPricingEnabled: false,
        taxConfigId: defaultTaxId,
        isComboProduct: isCombo,
        isFeatured: ['Grill Cheese Sandwich', 'Chicken Dum Biryani', 'Oreo Shake'].includes(item.name),
        isAvailable: item.available !== false,
        isActive: true,
        isArchived: false,
        availableDineIn: true,
        availableTakeaway: true,
        availableDelivery: true,
        displayOrder: item.displayOrder ?? idx + 1,
        sourcePagesJson: item.sourcePages ?? (item.sourcePage ? [item.sourcePage] : null),
        verificationStatus: item.verificationStatus || 'verified',
        componentsJson: item.components ?? null,
      })
      .returning();

    productsImported++;
    productIdByNameLower.set(prod.name.toLowerCase(), prod.id);

    if (primaryImage) {
      await db.insert(productImages).values({
        productId: prod.id,
        imageUrl: primaryImage,
        altText: `${item.name} — Seven Eleven Café & Chinese`,
        sortOrder: 1,
        isPrimary: true,
      });
    }

    // Price History Baseline
    await db.insert(productPrices).values({
      productId: prod.id,
      channel: 'all',
      regularPricePaise: regularPaise,
      sellingPricePaise: sellingPaise,
      isActive: true,
    });

    // Variants (preserve exact unlabeled option order from menu.json)
    if (item.variants && item.variants.length > 0) {
      for (let vIdx = 0; vIdx < item.variants.length; vIdx++) {
        const v = item.variants[vIdx];
        const vPaise = rupeesToPaise(v.price);
        await db.insert(productVariants).values({
          productId: prod.id,
          sourceKey: `${item.id}-v${vIdx + 1}`,
          label: v.label,
          sku: `${sku}-V${vIdx + 1}`,
          pricePaise: vPaise,
          isDefault: vIdx === 0,
          isActive: true,
          displayOrder: vIdx + 1,
        });
        variantsImported++;
      }
    }

    // Combo Master record for the 18 printed combos
    if (isCombo) {
      const existingCombo = await db.select().from(combos).where(eq(combos.sourceKey, item.id));
      if (existingCombo.length === 0) {
        const savingPaise = Math.max(0, regularPaise - sellingPaise);
        const discrepancyNote =
          item.advertisedDiscountPercent != null &&
          item.calculatedDiscountPercent != null &&
          Math.abs(item.advertisedDiscountPercent - item.calculatedDiscountPercent) > 0.6
            ? `Printed ${item.advertisedDiscountPercent}% vs calculated ${item.calculatedDiscountPercent}% — pending owner review`
            : null;

        const [comboRow] = await db
          .insert(combos)
          .values({
            storeId,
            sourceKey: item.id,
            productId: prod.id,
            categoryId: catId,
            name: item.name,
            slug,
            imageUrl: primaryImage,
            regularCombinedPaise: regularPaise,
            offerPricePaise: sellingPaise,
            savingPaise,
            advertisedDiscountPct: item.advertisedDiscountPercent ?? null,
            calculatedDiscountPct: item.calculatedDiscountPercent ?? null,
            discrepancyNote,
            isAvailable: true,
            isActive: true,
            displayOrder: item.displayOrder ?? idx + 1,
          })
          .returning();
        combosImported++;

        const comps = item.components ?? [];
        for (const compName of comps) {
          const matchedProdId = productIdByNameLower.get(compName.toLowerCase()) ?? null;
          await db.insert(comboComponents).values({
            comboId: comboRow.id,
            productId: matchedProdId,
            componentName: compName,
            quantity: 1,
          });
        }
      }
    }
  }

  const [{ count: totalCats }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(categories);
  const [{ count: totalProds }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products);
  const [{ count: totalCombos }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(combos);

  return {
    storeId,
    categoriesImported,
    categoriesExisting,
    productsImported,
    productsExisting,
    variantsImported,
    combosImported,
    totalCategoriesInDb: totalCats,
    totalProductsInDb: totalProds,
    totalCombosInDb: totalCombos,
    executedAt: new Date().toISOString(),
  };
}
