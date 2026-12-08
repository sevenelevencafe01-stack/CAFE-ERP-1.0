import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  customerAccounts,
  customerAddresses,
  customerFavorites,
  customers,
  customerSessions,
  orderItemAddons,
  orderItems,
  orders,
  products,
  productVariants,
  branchPrices,
  branchProductAvailability,
  categories,
} from '../../db/schema.ts';
import { ensureSeededStoreId, rateLimit } from '../../middleware/auth.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { resolveEffectiveAvailability, resolveEffectivePrice } from '../services/catalogSyncService.ts';

export const customerAccountRouter = Router();

export interface CustomerAuthRequest extends Request {
  customerAccount?: typeof customerAccounts.$inferSelect;
  customerSessionTokenHash?: string;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createCustomerSession(accountId: number, userAgent: string | undefined) {
  const rawToken = `c711_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(customerSessions).values({
    customerAccountId: accountId,
    tokenHash,
    userAgent: userAgent?.slice(0, 200) || null,
    expiresAt,
  });
  return { token: rawToken, expiresAt };
}

export async function resolveOptionalCustomerAccount(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || !rawToken.startsWith('c711_')) return null;

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const [session] = await db
    .select()
    .from(customerSessions)
    .where(
      and(
        eq(customerSessions.tokenHash, tokenHash),
        isNull(customerSessions.revokedAt),
        gt(customerSessions.expiresAt, now),
      ),
    );
  if (!session) return null;

  const [account] = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, session.customerAccountId));
  return account ? { account, tokenHash } : null;
}

async function requireCustomerAuth(
  req: CustomerAuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const resolved = await resolveOptionalCustomerAccount(req);
    if (!resolved) {
      res.status(401).json({ error: 'Please sign in to your customer account to continue.' });
      return;
    }
    req.customerAccount = resolved.account;
    req.customerSessionTokenHash = resolved.tokenHash;
    next();
  } catch (err) {
    console.error('Customer auth check failed:', err);
    res.status(401).json({ error: 'Invalid or expired session.' });
  }
}

function sanitizeAccount(acc: typeof customerAccounts.$inferSelect) {
  return {
    id: acc.id,
    customerId: acc.customerId,
    email: acc.email,
    phone: acc.phone,
    fullName: acc.fullName,
    emailVerified: acc.emailVerified,
    marketingOptIn: acc.marketingOptIn,
    preferredBranchId: acc.preferredBranchId,
    createdAt: acc.createdAt,
  };
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address is required').max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{8,16}$/, 'Enter a valid mobile number')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  marketingOptIn: z.boolean().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  recipientName: z.string().trim().min(2).max(120),
  mobileNumber: z.string().trim().regex(/^[+\d\s-]{8,16}$/, 'Enter a valid mobile number'),
  flatHouseNo: z.string().trim().min(1, 'Flat / House No. is required').max(80),
  building: z.string().trim().max(120).optional().default(''),
  street: z.string().trim().min(2, 'Street / Road is required').max(160),
  landmark: z.string().trim().max(120).optional().default(''),
  areaName: z.string().trim().min(2, 'Locality / Area is required').max(100),
  city: z.string().trim().min(2).max(80).default('Pune'),
  state: z.string().trim().min(2).max(80).default('Maharashtra'),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit Indian PIN code'),
  deliveryInstructions: z.string().trim().max(250).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

// POST /api/v1/public/customer/register
customerAccountRouter.post('/register', rateLimit(20, 60_000), async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
      return;
    }

    const storeId = await ensureSeededStoreId();
    const emailNorm = parsed.data.email.toLowerCase();
    const existing = await db
      .select()
      .from(customerAccounts)
      .where(eq(customerAccounts.email, emailNorm));
    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const cleanPhone = parsed.data.phone?.trim() || '';
    let customerId: number | null = null;
    if (cleanPhone) {
      const [existingCust] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.storeId, storeId), eq(customers.phone, cleanPhone)));
      if (existingCust) {
        customerId = existingCust.id;
      } else {
        const [newCust] = await db
          .insert(customers)
          .values({
            storeId,
            name: parsed.data.fullName,
            phone: cleanPhone,
            email: emailNorm,
          })
          .returning();
        customerId = newCust.id;
      }
    } else {
      const [newCust] = await db
        .insert(customers)
        .values({
          storeId,
          name: parsed.data.fullName,
          phone: `email:${emailNorm}`,
          email: emailNorm,
        })
        .returning();
      customerId = newCust.id;
    }

    const [account] = await db
      .insert(customerAccounts)
      .values({
        storeId,
        customerId,
        email: emailNorm,
        phone: cleanPhone || null,
        fullName: parsed.data.fullName,
        passwordHash: hashPassword(parsed.data.password),
        marketingOptIn: Boolean(parsed.data.marketingOptIn),
        preferredBranchId: storeId,
        lastLoginAt: new Date(),
      })
      .returning();

    const session = await createCustomerSession(account.id, req.headers['user-agent']);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: sanitizeAccount(account),
    });
  } catch (err) {
    console.error('POST /public/customer/register failed:', err);
    res.status(500).json({ error: 'Unable to create customer account.' });
  }
});

// POST /api/v1/public/customer/login
customerAccountRouter.post('/login', rateLimit(30, 60_000), async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const [account] = await db
      .select()
      .from(customerAccounts)
      .where(eq(customerAccounts.email, emailNorm));

    if (!account || !verifyPassword(parsed.data.password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await db
      .update(customerAccounts)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(customerAccounts.id, account.id));

    const session = await createCustomerSession(account.id, req.headers['user-agent']);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: sanitizeAccount(account),
    });
  } catch (err) {
    console.error('POST /public/customer/login failed:', err);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

// POST /api/v1/public/customer/google-login (Firebase Auth verified token -> customer session)
customerAccountRouter.post('/google-login', rateLimit(30, 60_000), async (req, res) => {
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded || !decoded.email) {
      res.status(401).json({ error: 'Invalid Google sign-in token.' });
      return;
    }

    const storeId = await ensureSeededStoreId();
    const emailNorm = decoded.email.toLowerCase();
    let [account] = await db
      .select()
      .from(customerAccounts)
      .where(or(eq(customerAccounts.firebaseUid, decoded.uid), eq(customerAccounts.email, emailNorm)));

    if (!account) {
      const [newCust] = await db
        .insert(customers)
        .values({
          storeId,
          name: decoded.name || emailNorm.split('@')[0],
          phone: `email:${emailNorm}`,
          email: emailNorm,
        })
        .returning();

      [account] = await db
        .insert(customerAccounts)
        .values({
          storeId,
          customerId: newCust.id,
          email: emailNorm,
          fullName: decoded.name || emailNorm.split('@')[0],
          firebaseUid: decoded.uid,
          emailVerified: true,
          preferredBranchId: storeId,
          lastLoginAt: new Date(),
        })
        .returning();
    } else {
      [account] = await db
        .update(customerAccounts)
        .set({
          firebaseUid: account.firebaseUid || decoded.uid,
          emailVerified: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(customerAccounts.id, account.id))
        .returning();
    }

    const session = await createCustomerSession(account.id, req.headers['user-agent']);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      account: sanitizeAccount(account),
    });
  } catch (err) {
    console.error('POST /public/customer/google-login failed:', err);
    res.status(401).json({ error: 'Google sign-in verification failed.' });
  }
});

// POST /api/v1/public/customer/logout
customerAccountRouter.post('/logout', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  if (req.customerSessionTokenHash) {
    await db
      .update(customerSessions)
      .set({ revokedAt: new Date() })
      .where(eq(customerSessions.tokenHash, req.customerSessionTokenHash));
  }
  res.json({ ok: true });
});

// GET /api/v1/public/customer/me
customerAccountRouter.get('/me', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  res.json({ account: sanitizeAccount(req.customerAccount!) });
});

// PATCH /api/v1/public/customer/profile
customerAccountRouter.patch('/profile', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().regex(/^[+\d\s-]{8,16}$/).optional().or(z.literal('')),
      marketingOptIn: z.boolean().optional(),
      preferredBranchId: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update.' });
      return;
    }

    const acc = req.customerAccount!;
    const [updated] = await db
      .update(customerAccounts)
      .set({
        fullName: parsed.data.fullName ?? acc.fullName,
        phone: parsed.data.phone !== undefined ? parsed.data.phone || null : acc.phone,
        marketingOptIn:
          parsed.data.marketingOptIn !== undefined ? parsed.data.marketingOptIn : acc.marketingOptIn,
        preferredBranchId: parsed.data.preferredBranchId ?? acc.preferredBranchId,
        updatedAt: new Date(),
      })
      .where(eq(customerAccounts.id, acc.id))
      .returning();

    res.json({ account: sanitizeAccount(updated) });
  } catch (err) {
    console.error('PATCH /public/customer/profile failed:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// ===================== SAVED ADDRESSES (STRICT OWNERSHIP) =====================

customerAccountRouter.get('/addresses', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const acc = req.customerAccount!;
  const rows = await db
    .select()
    .from(customerAddresses)
    .where(eq(customerAddresses.customerAccountId, acc.id))
    .orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.createdAt));
  res.json({ addresses: rows });
});

customerAccountRouter.post('/addresses', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address details.' });
      return;
    }
    const acc = req.customerAccount!;
    const d = parsed.data;
    const composedLine = [d.flatHouseNo, d.building, d.street, d.areaName, d.city, d.state, d.pinCode]
      .filter(Boolean)
      .join(', ');

    if (d.isDefault) {
      await db
        .update(customerAddresses)
        .set({ isDefault: false })
        .where(eq(customerAddresses.customerAccountId, acc.id));
    }

    let customerId = acc.customerId;
    if (!customerId) {
      const [cust] = await db
        .insert(customers)
        .values({
          storeId: acc.storeId,
          name: acc.fullName,
          phone: acc.phone || `email:${acc.email}`,
          email: acc.email,
        })
        .returning();
      customerId = cust.id;
      await db
        .update(customerAccounts)
        .set({ customerId })
        .where(eq(customerAccounts.id, acc.id));
    }

    const [created] = await db
      .insert(customerAddresses)
      .values({
        customerId,
        customerAccountId: acc.id,
        label: d.label,
        recipientName: d.recipientName,
        mobileNumber: d.mobileNumber,
        flatHouseNo: d.flatHouseNo,
        building: d.building || null,
        street: d.street,
        addressLine: composedLine,
        landmark: d.landmark || null,
        areaName: d.areaName,
        city: d.city,
        state: d.state,
        pinCode: d.pinCode,
        deliveryInstructions: d.deliveryInstructions || null,
        isDefault: Boolean(d.isDefault),
      })
      .returning();

    res.status(201).json({ address: created });
  } catch (err) {
    console.error('POST /public/customer/addresses failed:', err);
    res.status(500).json({ error: 'Unable to save address.' });
  }
});

customerAccountRouter.patch('/addresses/:id', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const acc = req.customerAccount!;
    const [existing] = await db
      .select()
      .from(customerAddresses)
      .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerAccountId, acc.id)));
    if (!existing) {
      res.status(404).json({ error: 'Address not found.' });
      return;
    }

    const parsed = addressSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address fields.' });
      return;
    }
    const d = parsed.data;
    if (d.isDefault) {
      await db
        .update(customerAddresses)
        .set({ isDefault: false })
        .where(eq(customerAddresses.customerAccountId, acc.id));
    }

    const flatHouseNo = d.flatHouseNo ?? existing.flatHouseNo ?? '';
    const building = d.building ?? existing.building ?? '';
    const street = d.street ?? existing.street ?? '';
    const areaName = d.areaName ?? existing.areaName ?? '';
    const city = d.city ?? existing.city ?? 'Pune';
    const state = d.state ?? existing.state ?? 'Maharashtra';
    const pinCode = d.pinCode ?? existing.pinCode;

    const [updated] = await db
      .update(customerAddresses)
      .set({
        label: d.label ?? existing.label,
        recipientName: d.recipientName ?? existing.recipientName,
        mobileNumber: d.mobileNumber ?? existing.mobileNumber,
        flatHouseNo: flatHouseNo || null,
        building: building || null,
        street: street || null,
        addressLine: [flatHouseNo, building, street, areaName, city, state, pinCode].filter(Boolean).join(', '),
        landmark: d.landmark !== undefined ? d.landmark || null : existing.landmark,
        areaName: areaName || null,
        city,
        state,
        pinCode,
        deliveryInstructions:
          d.deliveryInstructions !== undefined ? d.deliveryInstructions || null : existing.deliveryInstructions,
        isDefault: d.isDefault !== undefined ? d.isDefault : existing.isDefault,
      })
      .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerAccountId, acc.id)))
      .returning();

    res.json({ address: updated });
  } catch (err) {
    console.error('PATCH /public/customer/addresses/:id failed:', err);
    res.status(500).json({ error: 'Unable to update address.' });
  }
});

customerAccountRouter.delete('/addresses/:id', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const id = Number(req.params.id);
  const acc = req.customerAccount!;
  const deleted = await db
    .delete(customerAddresses)
    .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerAccountId, acc.id)))
    .returning();
  if (deleted.length === 0) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  res.json({ ok: true });
});

// ===================== FAVORITES =====================

customerAccountRouter.get('/favorites', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const acc = req.customerAccount!;
  const favRows = await db
    .select({
      id: customerFavorites.id,
      productId: customerFavorites.productId,
      createdAt: customerFavorites.createdAt,
      productName: products.name,
      productSlug: products.slug,
      sellingPricePaise: products.sellingPricePaise,
      primaryImageUrl: products.primaryImageUrl,
      dietary: products.dietary,
      isAvailable: products.isAvailable,
      isActive: products.isActive,
    })
    .from(customerFavorites)
    .innerJoin(products, eq(customerFavorites.productId, products.id))
    .where(eq(customerFavorites.customerAccountId, acc.id))
    .orderBy(desc(customerFavorites.createdAt));

  res.json({ favorites: favRows });
});

customerAccountRouter.post('/favorites', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const productId = Number(req.body?.productId || 0);
  if (!productId) {
    res.status(400).json({ error: 'productId is required.' });
    return;
  }
  const [prod] = await db.select().from(products).where(eq(products.id, productId));
  if (!prod || !prod.isActive || prod.isArchived) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  await db
    .insert(customerFavorites)
    .values({ customerAccountId: req.customerAccount!.id, productId })
    .onConflictDoNothing();
  res.status(201).json({ ok: true, productId });
});

customerAccountRouter.delete('/favorites/:productId', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const productId = Number(req.params.productId || 0);
  await db
    .delete(customerFavorites)
    .where(
      and(
        eq(customerFavorites.customerAccountId, req.customerAccount!.id),
        eq(customerFavorites.productId, productId),
      ),
    );
  res.json({ ok: true });
});

// ===================== CUSTOMER ORDERS & LIVE-VALIDATED REORDER =====================

customerAccountRouter.get('/orders', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  const acc = req.customerAccount!;
  const conds = [eq(orders.customerAccountId, acc.id)];
  if (acc.customerId) {
    conds.push(eq(orders.customerId, acc.customerId));
  }
  const orderRows = await db
    .select()
    .from(orders)
    .where(or(...conds))
    .orderBy(desc(orders.placedAt))
    .limit(50);

  const enriched = await Promise.all(
    orderRows.map(async (ord) => {
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      return {
        id: ord.id,
        orderNumber: ord.orderNumber,
        trackingToken: ord.trackingToken,
        channel: ord.channel,
        orderSource: ord.orderSource,
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        paymentMethodLabel: ord.paymentMethodLabel,
        pickupToken: ord.pickupToken,
        netPayablePaise: ord.netPayablePaise,
        placedAt: ord.placedAt,
        items: items.map((i) => ({
          id: i.id,
          productId: i.productId,
          variantId: i.variantId,
          productName: i.productNameSnapshot,
          variantName: i.variantLabelSnapshot,
          quantity: i.quantity,
          unitPricePaise: i.unitPricePaise,
          lineSubtotalPaise: i.lineSubtotalPaise,
        })),
      };
    }),
  );

  res.json({ orders: enriched });
});

// POST /api/v1/public/customer/orders/:id/reorder — NEVER reuses stale historical prices
customerAccountRouter.post('/orders/:id/reorder', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const acc = req.customerAccount!;
    const channel =
      typeof req.body?.channel === 'string' && ['dine_in', 'takeaway', 'delivery'].includes(req.body.channel)
        ? (req.body.channel as 'dine_in' | 'takeaway' | 'delivery')
        : 'takeaway';

    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId));
    if (
      !ord ||
      (ord.customerAccountId !== acc.id && (!acc.customerId || ord.customerId !== acc.customerId))
    ) {
      res.status(404).json({ error: 'Order not found in your account.' });
      return;
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    const storeId = ord.storeId;

    const [allBranchPrices, allBranchAvail] = await Promise.all([
      db.select().from(branchPrices).where(and(eq(branchPrices.storeId, storeId), eq(branchPrices.isActive, true))),
      db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, storeId)),
    ]);
    const branchAvailMap = new Map(
      allBranchAvail.filter((a) => a.variantId == null).map((a) => [a.productId, a]),
    );

    const readyItems: Array<{
      productId: number;
      variantId: number | null;
      productName: string;
      variantName: string | null;
      imageUrl: string | null;
      unitPricePaise: number;
      previousUnitPricePaise: number;
      priceChanged: boolean;
      quantity: number;
      addons: Array<{ addonId: number; name: string; pricePaise: number }>;
      specialInstructions?: string;
    }> = [];

    const skippedItems: Array<{ productName: string; reason: string }> = [];

    for (const item of items) {
      if (!item.productId) {
        skippedItems.push({ productName: item.productNameSnapshot, reason: 'No longer linked to catalog' });
        continue;
      }
      const [prod] = await db.select().from(products).where(eq(products.id, item.productId));
      if (!prod || !prod.isActive || prod.isArchived) {
        skippedItems.push({ productName: item.productNameSnapshot, reason: 'Item discontinued or inactive' });
        continue;
      }
      const [cat] = await db.select().from(categories).where(eq(categories.id, prod.categoryId));
      if (!cat || !cat.isActive) {
        skippedItems.push({ productName: prod.name, reason: 'Category inactive' });
        continue;
      }
      const avail = resolveEffectiveAvailability({
        product: prod,
        category: cat,
        branchOverride: branchAvailMap.get(prod.id) ?? null,
      });
      if (!avail.isVisible || !avail.isAvailable) {
        skippedItems.push({ productName: prod.name, reason: 'Currently out of stock' });
        continue;
      }

      let variantObj: typeof productVariants.$inferSelect | null = null;
      if (item.variantId) {
        const [v] = await db.select().from(productVariants).where(eq(productVariants.id, item.variantId));
        if (!v || !v.isActive || !v.isAvailable) {
          skippedItems.push({
            productName: `${prod.name} (${item.variantLabelSnapshot || 'variant'})`,
            reason: 'Selected portion is unavailable',
          });
          continue;
        }
        variantObj = v;
      }

      const livePrice = resolveEffectivePrice({
        storeId,
        channel,
        product: prod,
        variant: variantObj,
        branchPrices: allBranchPrices,
      });

      const oldAddons = await db
        .select()
        .from(orderItemAddons)
        .where(eq(orderItemAddons.orderItemId, item.id));

      readyItems.push({
        productId: prod.id,
        variantId: variantObj?.id ?? null,
        productName: prod.name,
        variantName: variantObj?.label ?? null,
        imageUrl: prod.primaryImageUrl,
        unitPricePaise: livePrice.sellingPricePaise,
        previousUnitPricePaise: item.unitPricePaise,
        priceChanged: livePrice.sellingPricePaise !== item.unitPricePaise,
        quantity: item.quantity,
        addons: oldAddons
          .filter((a) => a.addonId != null)
          .map((a) => ({ addonId: a.addonId!, name: a.addonNameSnapshot, pricePaise: a.unitPricePaise })),
        specialInstructions: item.specialInstructions || undefined,
      });
    }

    res.json({
      items: readyItems,
      skippedItems,
      anyPriceChanged: readyItems.some((i) => i.priceChanged),
    });
  } catch (err) {
    console.error('POST /public/customer/orders/:id/reorder failed:', err);
    res.status(500).json({ error: 'Unable to validate reorder items.' });
  }
});
