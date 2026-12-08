import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { cmsPages, diningTables, qrRedirects, seoMetadata, stores, websiteSections } from '../../db/schema.ts';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'g.page',
  'maps.app.goo.gl',
  'www.google.com',
  'google.com',
  'maps.google.com',
  'search.google.com',
  'www.instagram.com',
  'instagram.com',
  'www.facebook.com',
  'facebook.com',
  'wa.me',
  'www.sevenelevencafe.com',
  'sevenelevencafe.com',
]);

export interface SafeUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  reason?: string;
}

/**
 * Validates QR redirect destinations against strict open-redirect & XSS/SSRF rules.
 * - Allows internal relative paths starting with `/` (blocking `//` protocol-relative URLs and control chars).
 * - Allows `https://` URLs ONLY to approved Google Business / Maps / Review / official brand hosts.
 * - Explicitly blocks `javascript:`, `data:`, `vbscript:`, `http://`, localhost/private IPs, and arbitrary hosts.
 */
export function validateSafeQrDestination(rawUrl: string): SafeUrlValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', reason: 'Destination URL is required.' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return { valid: false, normalizedUrl: '', reason: 'Invalid control characters in destination URL.' };
  }

  // Safe internal relative path
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
      return { valid: false, normalizedUrl: '', reason: 'Protocol-relative redirect paths are not permitted.' };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  // External URL must be HTTPS on an approved host
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalizedUrl: '', reason: 'Destination must be an internal path (starting with /) or a valid HTTPS URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      reason: `Unsafe protocol "${parsed.protocol}" rejected. Only internal paths or HTTPS URLs are allowed.`,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { valid: false, normalizedUrl: '', reason: 'Private/loopback hosts are not permitted.' };
  }

  if (!ALLOWED_EXTERNAL_HOSTS.has(host)) {
    return {
      valid: false,
      normalizedUrl: '',
      reason: `External host "${host}" is not on the approved Google Business / Maps / official brand allowlist.`,
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

const DEFAULT_WEBSITE_SECTIONS = [
  {
    sectionKey: 'hero',
    title: 'Hero Spotlight',
    subtitle: 'Full-width editorial hero slider managed from CMS',
    displayOrder: 1,
    isVisible: true,
    status: 'published',
  },
  {
    sectionKey: 'explore_menu',
    title: 'Explore Our Menu',
    subtitle: 'Visual category shortcuts into Café, Breakfast, Chinese, Biryani & Combos',
    displayOrder: 2,
    isVisible: true,
    status: 'published',
  },
  {
    sectionKey: 'value_combos',
    title: "Today's Value Combos",
    subtitle: 'Curated breakfast and meal combinations in INR',
    displayOrder: 3,
    isVisible: true,
    status: 'published',
  },
  {
    sectionKey: 'popular_picks',
    title: 'Popular Picks at 7/11 Café',
    subtitle: 'Featured dishes & barista favorites synced from Central Menu Master',
    displayOrder: 4,
    isVisible: true,
    status: 'published',
  },
  {
    sectionKey: 'ordering_modes',
    title: 'How You Can Order',
    subtitle: 'Live status of Dine-In QR, Takeaway Counter & Delivery channels',
    displayOrder: 5,
    isVisible: true,
    status: 'published',
  },
  {
    sectionKey: 'visit_baner',
    title: 'Visit Us in Baner, Pune & QR Table Ordering',
    subtitle: 'Verified address, phone, Google Maps directions, PDF menu & QR scan card',
    displayOrder: 6,
    isVisible: true,
    status: 'published',
  },
];

const DEFAULT_LEGAL_AND_CMS_PAGES = [
  {
    slug: 'terms',
    title: 'Terms & Conditions (Draft — Pending Owner / Legal Review)',
    status: 'published',
    contentJson: {
      isDraftPolicy: true,
      disclaimer:
        'DRAFT POLICY — Pending owner and legal review before final commercial publication.',
      sections: [
        {
          heading: '1. Scope of Service',
          body: 'This website enables guests to browse the live menu and place Dine-In or Takeaway orders (and Delivery when enabled by management) for Seven Eleven Café & Chinese, Baner, Pune.',
        },
        {
          heading: '2. Menu Pricing & Availability',
          body: 'All menu prices are listed in Indian Rupees (INR) and verified on our server at checkout. Item availability and branch pricing may change without prior notice; any cart price change is clearly shown before order confirmation.',
        },
        {
          heading: '3. Order Settlement',
          body: 'Orders are currently settled offline at the billing/pickup counter (Cash or Counter UPI) unless an online payment gateway is explicitly enabled and confirmed.',
        },
      ],
    },
  },
  {
    slug: 'refund-policy',
    title: 'Refund & Cancellation Policy (Draft — Pending Owner / Legal Review)',
    status: 'published',
    contentJson: {
      isDraftPolicy: true,
      disclaimer:
        'DRAFT POLICY — Pending owner and legal review before final commercial publication.',
      sections: [
        {
          heading: '1. Order Cancellation',
          body: 'Orders may be cancelled prior to kitchen preparation by contacting our Baner outlet immediately at +91 9322783432 with your Order Number.',
        },
        {
          heading: '2. Quality Concerns & Adjustments',
          body: 'If an item is missing or prepared incorrectly, please notify our manager on duty immediately so we can prepare a replacement or record an approved adjustment/refund.',
        },
        {
          heading: '3. Settlement Mode',
          body: 'Because orders are settled offline at the counter, any approved refund is issued at the counter and logged in our immutable audit ledger.',
        },
      ],
    },
  },
  {
    slug: 'delivery-policy',
    title: 'Delivery & Pickup Policy (Draft — Pending Owner / Legal Review)',
    status: 'published',
    contentJson: {
      isDraftPolicy: true,
      disclaimer:
        'DRAFT POLICY — Pending owner and legal review before final commercial publication.',
      sections: [
        {
          heading: '1. Current Channel Availability',
          body: 'Dine-In (QR Table Ordering) and Takeaway (Counter Pickup) are currently active at our Baner, Pune outlet. Home Delivery remains OFF until verified store coordinates and approved delivery zones are configured by store management.',
        },
        {
          heading: '2. Future Delivery Zones & Charges',
          body: 'Once Delivery is enabled, serviceability and delivery charges will be validated automatically by PIN code, area, or straight-line distance slab before order confirmation.',
        },
      ],
    },
  },
  {
    slug: 'faq',
    title: 'Frequently Asked Questions',
    status: 'published',
    contentJson: {
      isDraftPolicy: false,
      items: [
        {
          q: 'How does QR Table Ordering work at 7/11 Café?',
          a: 'Scan the QR code placed on your table to open our live digital menu with your table pre-selected. Your order goes straight to our kitchen display and you can settle the consolidated bill at the counter.',
        },
        {
          q: 'Can I place a Takeaway order without creating an account?',
          a: 'Yes. Guest checkout is supported for both Dine-In and Takeaway. Creating an optional customer account lets you save addresses, mark favorite dishes, and reorder faster.',
        },
        {
          q: 'Why is Home Delivery currently marked OFF?',
          a: 'We keep Home Delivery turned OFF until our outlet owner finalizes verified Baner delivery zones and rates, ensuring every delivery promise is accurate.',
        },
        {
          q: 'Are menu prices on the website the same as the café?',
          a: 'Yes. All prices are loaded in real time from our Central Menu Master in INR and revalidated on the server at checkout.',
        },
        {
          q: 'How do I pay for my order?',
          a: 'Currently you settle offline at our billing or pickup counter via Cash or Counter UPI. Online payment gateway options will only appear once live merchant credentials are activated.',
        },
      ],
    },
  },
];

let commerceDefaultsSeeded = false;

export async function ensurePhase005Defaults(storeId: number): Promise<void> {
  if (commerceDefaultsSeeded) return;

  // 1. Ensure Baner store slug & default opening hours (non-destructive: only fills NULL fields)
  const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
  if (store) {
    const patch: Record<string, unknown> = {};
    if (!store.slug) patch.slug = 'baner-pune';
    if (!store.openingHoursJson) {
      patch.openingHoursJson = [
        { day: 'Monday – Sunday', hours: 'Hours pending owner verification (call +91 9322783432)' },
      ];
    }
    if (!store.googleBusinessUrl && store.mapsSearch) {
      patch.googleBusinessUrl = store.mapsSearch;
    }
    if (Object.keys(patch).length > 0) {
      await db.update(stores).set(patch).where(eq(stores.id, storeId));
    }
  }

  // 2. Seed default website_sections (idempotent)
  for (const sec of DEFAULT_WEBSITE_SECTIONS) {
    await db
      .insert(websiteSections)
      .values({ storeId, ...sec })
      .onConflictDoNothing();
  }

  // 3. Seed default CMS pages (idempotent)
  for (const pg of DEFAULT_LEGAL_AND_CMS_PAGES) {
    await db
      .insert(cmsPages)
      .values({
        storeId,
        slug: pg.slug,
        title: pg.title,
        status: pg.status,
        contentJson: pg.contentJson,
      })
      .onConflictDoNothing();
  }

  // 4. Seed permanent QR redirect codes (general_menu, branch, review, and existing dining tables)
  const mapsUrl =
    store?.mapsSearch ||
    'https://www.google.com/maps/search/?api=1&query=Seven+Eleven+Cafe+Chinese+Baner+Pune+411045';

  const baseQrs = [
    {
      code: 'menu',
      qrType: 'general_menu',
      title: 'General Digital Menu QR',
      targetType: 'internal_path',
      targetUrl: '/menu/?source=qr_menu',
      tableId: null as number | null,
    },
    {
      code: 'baner',
      qrType: 'branch',
      title: 'Baner Pune Flagship Branch QR',
      targetType: 'internal_path',
      targetUrl: '/branch/baner-pune/?source=qr_branch',
      tableId: null as number | null,
    },
    {
      code: 'review',
      qrType: 'review',
      title: 'Google Business & Reviews QR (Editable by Admin)',
      targetType: 'google_review',
      targetUrl: store?.googleReviewUrl || mapsUrl,
      tableId: null as number | null,
    },
  ];

  for (const q of baseQrs) {
    await db
      .insert(qrRedirects)
      .values({ storeId, ...q, isActive: true })
      .onConflictDoNothing();
  }

  const tables = await db
    .select()
    .from(diningTables)
    .where(and(eq(diningTables.storeId, storeId), eq(diningTables.isActive, true)))
    .orderBy(asc(diningTables.code));

  for (const t of tables) {
    const code = t.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    await db
      .insert(qrRedirects)
      .values({
        storeId,
        code: `table-${code}`,
        qrType: 'table',
        title: `Dine-In ${t.name} (${t.code})`,
        targetType: 'internal_path',
        targetUrl: `/menu/?channel=dine_in&tableToken=${encodeURIComponent(t.qrToken)}&source=qr_table`,
        tableId: t.id,
        isActive: true,
      })
      .onConflictDoNothing();
  }

  // 5. Seed baseline SEO metadata (idempotent)
  const defaultSeo = [
    {
      routePath: '/',
      title: 'Seven Eleven Café & Chinese | Baner, Pune — Order Fresh Café & Chinese',
      description:
        'Order fresh coffee, breakfast bites, Indo-Chinese starters, wok noodles, dum biryani, and value combos at Seven Eleven Café & Chinese in Baner, Pune.',
      ogImageUrl: '/assets/images/hero/hero-1.webp',
    },
    {
      routePath: '/menu/',
      title: 'Digital Menu | Seven Eleven Café & Chinese, Baner Pune',
      description:
        'Explore 150+ freshly prepared café beverages, snacks, Chinese kitchen specialties, biryani, and combos with live INR pricing.',
      ogImageUrl: '/assets/images/hero/hero-2.webp',
    },
    {
      routePath: '/offers/',
      title: 'Today’s Offers & Value Combos | Seven Eleven Café & Chinese',
      description:
        'Discover active combo deals and promotions at Seven Eleven Café & Chinese, Baner, Pune.',
      ogImageUrl: '/assets/images/food/cover.webp',
    },
    {
      routePath: '/locate-us/',
      title: 'Locate Us — Baner, Pune Outlet | Seven Eleven Café & Chinese',
      description:
        'Find Seven Eleven Café & Chinese near Ganraj Chowk, Baner, Pune with Google Maps directions, phone, and live service channels.',
      ogImageUrl: '/assets/images/hero/hero-5.webp',
    },
  ];
  for (const s of defaultSeo) {
    await db
      .insert(seoMetadata)
      .values({ storeId, ...s })
      .onConflictDoNothing();
  }

  commerceDefaultsSeeded = true;
}

export async function resolveQrRedirectCode(code: string) {
  const cleanCode = String(code || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (!cleanCode) return null;

  const [row] = await db
    .select()
    .from(qrRedirects)
    .where(and(eq(qrRedirects.code, cleanCode), eq(qrRedirects.isActive, true)));

  if (!row) return null;

  const check = validateSafeQrDestination(row.targetUrl);
  if (!check.valid) return null;

  await db
    .update(qrRedirects)
    .set({
      scanCount: sql`${qrRedirects.scanCount} + 1`,
      lastScannedAt: new Date(),
    })
    .where(eq(qrRedirects.id, row.id));

  return {
    ...row,
    safeTargetUrl: check.normalizedUrl,
  };
}
