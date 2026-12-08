import crypto from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  addons,
  billOrderReferences,
  bills,
  branchPrices,
  branchProductAvailability,
  categories,
  comboComponents,
  combos,
  customers,
  customerAddresses,
  deliveryRateSlabs,
  deliveryZones,
  diningTables,
  notifications,
  offers,
  orderDiscounts,
  orderItemAddons,
  orderItems,
  orders,
  orderStatusHistory,
  products,
  productVariants,
  rawMaterials,
  recipeIngredients,
  recipes,
  recipeVersions,
  serviceChannels,
  stockMovements,
  stockReservations,
  stores,
  tableSessions,
  taxConfigurations,
} from '../../db/schema.ts';
import { applyBps, haversineStraightLineKm } from '../../lib/money.ts';
import { broadcastEvent } from '../realtime.ts';
import { resolveEffectiveAvailability, resolveEffectivePrice } from './catalogSyncService.ts';
import { recordInitialPaymentAttempt } from './paymentProviderService.ts';

export type OrderChannel = 'dine_in' | 'takeaway' | 'delivery';

export interface CartItemInput {
  productId: number;
  variantId?: number | null;
  quantity: number;
  addonIds?: number[];
  specialInstructions?: string;
}

export interface DeliveryCheckInput {
  pinCode?: string;
  areaName?: string;
  latitude?: number | null;
  longitude?: number | null;
  subtotalPaise?: number;
}

export interface DeliveryCheckResult {
  serviceable: boolean;
  reason: string;
  zoneId: number | null;
  zoneName: string | null;
  deliveryChargePaise: number;
  minOrderPaise: number;
  freeDeliveryThresholdPaise: number | null;
  distanceKm: number | null;
  distanceType: 'straight_line' | 'zone_match' | null;
  distanceDisclosure: string | null;
}

export async function checkDeliveryServiceability(
  storeId: number,
  input: DeliveryCheckInput,
): Promise<DeliveryCheckResult> {
  const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
  const [channel] = await db
    .select()
    .from(serviceChannels)
    .where(and(eq(serviceChannels.storeId, storeId), eq(serviceChannels.channel, 'delivery')));

  if (!store || !store.isOpen) {
    return {
      serviceable: false,
      reason: store?.temporaryClosureMessage || 'Store is currently closed.',
      zoneId: null,
      zoneName: null,
      deliveryChargePaise: 0,
      minOrderPaise: 0,
      freeDeliveryThresholdPaise: null,
      distanceKm: null,
      distanceType: null,
      distanceDisclosure: null,
    };
  }

  if (!channel || !channel.isEnabled || channel.isPaused) {
    return {
      serviceable: false,
      reason: channel?.closureMessage || 'Delivery is currently unavailable.',
      zoneId: null,
      zoneName: null,
      deliveryChargePaise: 0,
      minOrderPaise: 0,
      freeDeliveryThresholdPaise: null,
      distanceKm: null,
      distanceType: null,
      distanceDisclosure: null,
    };
  }

  const zones = await db
    .select()
    .from(deliveryZones)
    .where(and(eq(deliveryZones.storeId, storeId), eq(deliveryZones.isActive, true)));

  if (zones.length === 0) {
    return {
      serviceable: false,
      reason: 'No delivery zones have been configured yet.',
      zoneId: null,
      zoneName: null,
      deliveryChargePaise: 0,
      minOrderPaise: channel.minOrderPaise,
      freeDeliveryThresholdPaise: null,
      distanceKm: null,
      distanceType: null,
      distanceDisclosure: null,
    };
  }

  const pin = (input.pinCode || '').trim();
  const area = (input.areaName || '').trim().toLowerCase();

  // Check blocked zones first
  for (const z of zones.filter((zone) => zone.isBlocked || zone.zoneType === 'blocked')) {
    const blockedPins = Array.isArray(z.pinCodesJson) ? (z.pinCodesJson as string[]) : [];
    const blockedAreas = Array.isArray(z.areasJson)
      ? (z.areasJson as string[]).map((a) => a.toLowerCase())
      : [];
    if ((pin && blockedPins.includes(pin)) || (area && blockedAreas.some((b) => area.includes(b)))) {
      return {
        serviceable: false,
        reason: `Delivery is restricted in ${z.name}.`,
        zoneId: null,
        zoneName: z.name,
        deliveryChargePaise: 0,
        minOrderPaise: 0,
        freeDeliveryThresholdPaise: null,
        distanceKm: null,
        distanceType: null,
        distanceDisclosure: null,
      };
    }
  }

  let straightLineKm: number | null = null;
  if (
    store.latitude != null &&
    store.longitude != null &&
    input.latitude != null &&
    input.longitude != null
  ) {
    straightLineKm = haversineStraightLineKm(
      store.latitude,
      store.longitude,
      input.latitude,
      input.longitude,
    );
  }

  const activeZones = zones.filter((z) => !z.isBlocked && z.zoneType !== 'blocked');
  let matchedZone: (typeof activeZones)[number] | null = null;
  let distanceType: 'straight_line' | 'zone_match' = 'zone_match';

  // Match radius zone if coordinates provided and store origin configured
  if (straightLineKm != null) {
    const radiusZone = activeZones.find(
      (z) => z.zoneType === 'radius' && z.radiusKm != null && straightLineKm! <= z.radiusKm,
    );
    if (radiusZone) {
      matchedZone = radiusZone;
      distanceType = 'straight_line';
    }
  }

  // Fallback / PIN / Area match
  if (!matchedZone) {
    for (const z of activeZones) {
      const pins = Array.isArray(z.pinCodesJson) ? (z.pinCodesJson as string[]) : [];
      const areas = Array.isArray(z.areasJson)
        ? (z.areasJson as string[]).map((a) => a.toLowerCase())
        : [];
      if ((pin && pins.includes(pin)) || (area && areas.some((a) => area.includes(a)))) {
        matchedZone = z;
        distanceType = straightLineKm != null ? 'straight_line' : 'zone_match';
        break;
      }
    }
  }

  if (!matchedZone) {
    return {
      serviceable: false,
      reason: 'Sorry, this address is outside our approved Baner delivery zones.',
      zoneId: null,
      zoneName: null,
      deliveryChargePaise: 0,
      minOrderPaise: channel.minOrderPaise,
      freeDeliveryThresholdPaise: null,
      distanceKm: straightLineKm,
      distanceType: straightLineKm != null ? 'straight_line' : null,
      distanceDisclosure:
        straightLineKm != null
          ? `${straightLineKm} km straight-line distance from café (not road distance).`
          : null,
    };
  }

  let chargePaise = matchedZone.baseChargePaise;
  let minOrderPaise = Math.max(channel.minOrderPaise, matchedZone.minOrderPaise);
  let freeThresholdPaise = matchedZone.freeDeliveryThresholdPaise;

  if (straightLineKm != null) {
    const slabs = await db
      .select()
      .from(deliveryRateSlabs)
      .where(eq(deliveryRateSlabs.deliveryZoneId, matchedZone.id));
    const slab = slabs.find((s) => straightLineKm! >= s.minKm && straightLineKm! <= s.maxKm);
    if (slab) {
      chargePaise = slab.chargePaise;
      minOrderPaise = Math.max(minOrderPaise, slab.minOrderPaise);
      if (slab.freeThresholdPaise != null) freeThresholdPaise = slab.freeThresholdPaise;
    }
  }

  const subtotal = input.subtotalPaise ?? 0;
  if (freeThresholdPaise != null && subtotal >= freeThresholdPaise) {
    chargePaise = 0;
  }

  return {
    serviceable: true,
    reason: `Delivery available in ${matchedZone.name}.`,
    zoneId: matchedZone.id,
    zoneName: matchedZone.name,
    deliveryChargePaise: chargePaise,
    minOrderPaise,
    freeDeliveryThresholdPaise: freeThresholdPaise,
    distanceKm: straightLineKm,
    distanceType,
    distanceDisclosure:
      straightLineKm != null
        ? `${straightLineKm} km straight-line distance from café (straight-line estimate, not road distance).`
        : 'Matched via approved delivery PIN code / area.',
  };
}

export async function calculateServerCartQuote(params: {
  storeId: number;
  channel: OrderChannel;
  items: CartItemInput[];
  couponCode?: string | null;
  delivery?: DeliveryCheckInput;
}) {
  const [store] = await db.select().from(stores).where(eq(stores.id, params.storeId));
  if (!store || !store.isOpen) {
    throw new Error(store?.temporaryClosureMessage || 'Seven Eleven Café is currently closed for orders.');
  }

  const [channelCfg] = await db
    .select()
    .from(serviceChannels)
    .where(and(eq(serviceChannels.storeId, params.storeId), eq(serviceChannels.channel, params.channel)));

  if (!channelCfg || !channelCfg.isEnabled || channelCfg.isPaused) {
    throw new Error(
      channelCfg?.closureMessage || `${params.channel.replace('_', ' ')} ordering is currently unavailable.`,
    );
  }

  if (!params.items || params.items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const productIds = [...new Set(params.items.map((i) => i.productId))];
  const prodRows = await db.select().from(products).where(inArray(products.id, productIds));
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const catIds = [...new Set(prodRows.map((p) => p.categoryId))];
  const catRows = catIds.length > 0 ? await db.select().from(categories).where(inArray(categories.id, catIds)) : [];
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const variantIds = params.items.map((i) => i.variantId).filter((id): id is number => id != null);
  const varRows =
    variantIds.length > 0
      ? await db.select().from(productVariants).where(inArray(productVariants.id, variantIds))
      : [];
  const varMap = new Map(varRows.map((v) => [v.id, v]));

  const allAddonIds = [...new Set(params.items.flatMap((i) => i.addonIds ?? []))];
  const addonRows =
    allAddonIds.length > 0 ? await db.select().from(addons).where(inArray(addons.id, allAddonIds)) : [];
  const addonMap = new Map(addonRows.map((a) => [a.id, a]));

  const [comboRows, storeBranchPrices, storeBranchAvail] = await Promise.all([
    db.select().from(combos).where(eq(combos.storeId, params.storeId)),
    db.select().from(branchPrices).where(and(eq(branchPrices.storeId, params.storeId), eq(branchPrices.isActive, true))),
    db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, params.storeId)),
  ]);
  const comboByProductId = new Map(comboRows.filter((c) => c.productId != null).map((c) => [c.productId!, c]));
  const branchAvailByProd = new Map(
    storeBranchAvail.filter((a) => a.variantId == null).map((a) => [a.productId, a]),
  );

  let grossPaise = 0;
  let addonsPaise = 0;

  const resolvedLines: Array<{
    productId: number;
    categoryId: number;
    variantId: number | null;
    comboId: number | null;
    productName: string;
    variantLabel: string | null;
    unitPricePaise: number;
    quantity: number;
    lineSubtotalPaise: number;
    specialInstructions: string | null;
    addons: Array<{ addonId: number; name: string; unitPricePaise: number; quantity: number; lineTotalPaise: number }>;
  }> = [];

  for (const item of params.items) {
    const qty = Math.max(1, Math.min(50, Math.floor(item.quantity)));
    const prod = prodMap.get(item.productId);
    if (!prod || !prod.isActive || prod.isArchived) {
      throw new Error(`Product "${prod?.name || item.productId}" is currently unavailable.`);
    }

    const cat = catMap.get(prod.categoryId);
    if (!cat || !cat.isActive) {
      throw new Error(`Category for "${prod.name}" is inactive.`);
    }

    const avail = resolveEffectiveAvailability({
      product: prod,
      category: cat,
      branchOverride: branchAvailByProd.get(prod.id) ?? null,
    });

    if (!avail.isVisible || !avail.isAvailable) {
      throw new Error(`Product "${prod.name}" is currently out of stock or unavailable.`);
    }

    if (
      (params.channel === 'dine_in' && !avail.availableDineIn) ||
      (params.channel === 'takeaway' && !avail.availableTakeaway) ||
      (params.channel === 'delivery' && !avail.availableDelivery)
    ) {
      throw new Error(`"${prod.name}" is not available for ${params.channel.replace('_', ' ')}.`);
    }

    let variantObj: (typeof varRows)[number] | null = null;
    let variantLabel: string | null = null;
    let resolvedVariantId: number | null = null;

    if (item.variantId != null) {
      const variant = varMap.get(item.variantId);
      if (!variant || variant.productId !== prod.id || !variant.isActive || !variant.isAvailable) {
        throw new Error(`Invalid or unavailable price option selected for "${prod.name}".`);
      }
      variantObj = variant;
      resolvedVariantId = variant.id;
      variantLabel = variant.label;
    }

    const resolvedPrice = resolveEffectivePrice({
      storeId: params.storeId,
      channel: params.channel,
      product: prod,
      variant: variantObj,
      branchPrices: storeBranchPrices,
    });
    const unitPricePaise = resolvedPrice.sellingPricePaise;

    const lineSubtotalPaise = unitPricePaise * qty;
    grossPaise += lineSubtotalPaise;

    const resolvedAddons: Array<{
      addonId: number;
      name: string;
      unitPricePaise: number;
      quantity: number;
      lineTotalPaise: number;
    }> = [];

    for (const addonId of item.addonIds ?? []) {
      const addon = addonMap.get(addonId);
      if (addon && addon.isActive) {
        const addonLineTotal = addon.pricePaise * qty;
        addonsPaise += addonLineTotal;
        resolvedAddons.push({
          addonId: addon.id,
          name: addon.name,
          unitPricePaise: addon.pricePaise,
          quantity: qty,
          lineTotalPaise: addonLineTotal,
        });
      }
    }

    const comboMatch = comboByProductId.get(prod.id);
    resolvedLines.push({
      productId: prod.id,
      categoryId: prod.categoryId,
      variantId: resolvedVariantId,
      comboId: comboMatch?.id ?? null,
      productName: prod.name,
      variantLabel,
      unitPricePaise,
      quantity: qty,
      lineSubtotalPaise,
      specialInstructions: item.specialInstructions?.trim() || null,
      addons: resolvedAddons,
    });
  }

  const subtotalBeforeDiscount = grossPaise + addonsPaise;

  // Coupon / Offer evaluation (single best non-stacking offer)
  let discountPaise = 0;
  let appliedOffer: { offerId: number; name: string; couponCode: string | null; discountPaise: number } | null = null;
  let couponError: string | null = null;

  if (params.couponCode && params.couponCode.trim()) {
    const codeUpper = params.couponCode.trim().toUpperCase();
    const activeOffers = await db
      .select()
      .from(offers)
      .where(and(eq(offers.storeId, params.storeId), eq(offers.isActive, true)));

    const matched = activeOffers.find((o) => (o.code || '').toUpperCase() === codeUpper);
    const now = new Date();
    if (!matched) {
      couponError = 'Coupon code not found or inactive.';
    } else if (matched.validFrom && now < matched.validFrom) {
      couponError = 'This coupon is not active yet.';
    } else if (matched.validTo && now > matched.validTo) {
      couponError = 'This coupon has expired.';
    } else if (matched.usageLimit != null && matched.usageCount >= matched.usageLimit) {
      couponError = 'This coupon has reached its usage limit.';
    } else if (
      Array.isArray(matched.applicableChannelsJson) &&
      !(matched.applicableChannelsJson as string[]).includes(params.channel)
    ) {
      couponError = `This coupon is not valid for ${params.channel.replace('_', ' ')} orders.`;
    } else if (subtotalBeforeDiscount < matched.minOrderPaise) {
      couponError = `Minimum order of ₹${Math.ceil(matched.minOrderPaise / 100)} required for this coupon.`;
    } else {
      let eligibleBase = subtotalBeforeDiscount;
      if (matched.targetProductId) {
        eligibleBase = resolvedLines
          .filter((l) => l.productId === matched.targetProductId)
          .reduce((sum, l) => sum + l.lineSubtotalPaise, 0);
      } else if (matched.targetCategoryId) {
        eligibleBase = resolvedLines
          .filter((l) => l.categoryId === matched.targetCategoryId)
          .reduce((sum, l) => sum + l.lineSubtotalPaise, 0);
      }

      if (eligibleBase <= 0) {
        couponError = 'No eligible items in cart for this offer.';
      } else {
        let calc =
          matched.discountBps > 0
            ? applyBps(eligibleBase, matched.discountBps)
            : matched.discountPaise;
        if (matched.maxDiscountPaise != null && calc > matched.maxDiscountPaise) {
          calc = matched.maxDiscountPaise;
        }
        calc = Math.min(calc, eligibleBase);
        discountPaise = calc;
        appliedOffer = {
          offerId: matched.id,
          name: matched.name,
          couponCode: matched.code,
          discountPaise: calc,
        };
      }
    }
  }

  // Delivery zone check & charges
  let deliveryChargePaise = 0;
  let deliveryResult: DeliveryCheckResult | null = null;
  if (params.channel === 'delivery') {
    deliveryResult = await checkDeliveryServiceability(params.storeId, {
      ...(params.delivery || {}),
      subtotalPaise: subtotalBeforeDiscount - discountPaise,
    });
    if (!deliveryResult.serviceable) {
      throw new Error(deliveryResult.reason);
    }
    if (subtotalBeforeDiscount < deliveryResult.minOrderPaise) {
      throw new Error(
        `Minimum order for delivery is ₹${Math.ceil(deliveryResult.minOrderPaise / 100)}.`,
      );
    }
    deliveryChargePaise = deliveryResult.deliveryChargePaise;
  } else if (channelCfg.minOrderPaise > 0 && subtotalBeforeDiscount < channelCfg.minOrderPaise) {
    throw new Error(
      `Minimum order for ${channelCfg.displayName} is ₹${Math.ceil(channelCfg.minOrderPaise / 100)}.`,
    );
  }

  // Configurable tax calculation (0% by default until owner/accountant updates tax_configurations)
  const [defaultTax] = await db
    .select()
    .from(taxConfigurations)
    .where(and(eq(taxConfigurations.storeId, params.storeId), eq(taxConfigurations.isActive, true)));

  const taxableBase = Math.max(0, subtotalBeforeDiscount - discountPaise);
  let taxPaise = 0;
  let taxName = defaultTax?.name || 'Tax Exempt (0%)';
  let taxRateBps = defaultTax?.rateBps ?? 0;

  if (defaultTax && defaultTax.rateBps > 0) {
    if (defaultTax.isInclusive) {
      taxPaise = Math.round((taxableBase * defaultTax.rateBps) / (10000 + defaultTax.rateBps));
    } else {
      taxPaise = applyBps(taxableBase, defaultTax.rateBps);
    }
  }

  const netPayablePaise =
    taxableBase + deliveryChargePaise + (defaultTax?.isInclusive ? 0 : taxPaise);

  const paymentMethodLabel =
    params.channel === 'delivery'
      ? 'Cash on Delivery (COD)'
      : params.channel === 'dine_in'
        ? 'Pay at Billing Counter'
        : 'Pay at Pickup Counter';

  return {
    channel: params.channel,
    paymentMethodLabel,
    items: resolvedLines,
    grossPaise,
    addonsPaise,
    discountPaise,
    deliveryChargePaise,
    taxPaise,
    taxName,
    taxRateBps,
    taxInclusive: defaultTax?.isInclusive ?? false,
    netPayablePaise,
    appliedOffer,
    couponError,
    delivery: deliveryResult,
  };
}

/**
 * Resolve approved recipe ingredients for an order (including combo components).
 * Only approved recipes trigger automatic reservation or inventory deduction.
 */
async function getApprovedOrderIngredientRequirements(orderId: number): Promise<Map<number, number>> {
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const requirements = new Map<number, number>();

  const addReq = (rawMaterialId: number, qty: number) => {
    if (qty <= 0) return;
    requirements.set(rawMaterialId, (requirements.get(rawMaterialId) ?? 0) + qty);
  };

  for (const item of items) {
    // Expand combo components into actual product recipes rather than virtual combo raw materials
    const targetProducts: Array<{ productId: number; variantId: number | null; qty: number }> = [];
    if (item.comboId) {
      const comps = await db
        .select()
        .from(comboComponents)
        .where(eq(comboComponents.comboId, item.comboId));
      for (const comp of comps) {
        if (comp.productId) {
          targetProducts.push({
            productId: comp.productId,
            variantId: comp.variantId,
            qty: comp.quantity * item.quantity,
          });
        }
      }
    } else if (item.productId) {
      targetProducts.push({
        productId: item.productId,
        variantId: item.variantId,
        qty: item.quantity,
      });
    }

    for (const target of targetProducts) {
      const recipeRows = await db
        .select()
        .from(recipes)
        .where(eq(recipes.productId, target.productId));
      const matchedRecipe =
        recipeRows.find((r) => target.variantId != null && r.variantId === target.variantId) ||
        recipeRows.find((r) => r.variantId == null);

      if (matchedRecipe?.activeVersionId) {
        const [ver] = await db
          .select()
          .from(recipeVersions)
          .where(
            and(
              eq(recipeVersions.id, matchedRecipe.activeVersionId),
              eq(recipeVersions.status, 'approved'),
            ),
          );
        if (ver) {
          const ings = await db
            .select()
            .from(recipeIngredients)
            .where(eq(recipeIngredients.recipeVersionId, ver.id));
          const yieldQty = matchedRecipe.yieldQty > 0 ? matchedRecipe.yieldQty : 1;
          const wastageFactor = 1 + matchedRecipe.wastagePctBps / 10000;
          for (const ing of ings) {
            if (ing.rawMaterialId != null) {
              addReq(ing.rawMaterialId, (ing.quantity / yieldQty) * wastageFactor * target.qty);
            }
          }
        }
      }
    }

    // Add-on ingredient consumption
    const itemAddons = await db
      .select()
      .from(orderItemAddons)
      .where(eq(orderItemAddons.orderItemId, item.id));
    for (const ia of itemAddons) {
      if (ia.addonId) {
        const [addonRow] = await db.select().from(addons).where(eq(addons.id, ia.addonId));
        if (addonRow?.rawMaterialId && addonRow.consumptionQty) {
          addReq(addonRow.rawMaterialId, addonRow.consumptionQty * ia.quantity);
        }
      }
    }
  }

  return requirements;
}

export async function handleOrderInventoryTransition(params: {
  storeId: number;
  orderId: number;
  toStatus: string;
  actorUserId: number;
}) {
  const [order] = await db.select().from(orders).where(eq(orders.id, params.orderId));
  if (!order) return;

  if (params.toStatus === 'accepted') {
    // Reserve stock for approved recipes (idempotent — skips if already reserved)
    const existingRes = await db
      .select()
      .from(stockReservations)
      .where(and(eq(stockReservations.orderId, order.id), eq(stockReservations.status, 'reserved')));
    if (existingRes.length > 0) return;

    const reqs = await getApprovedOrderIngredientRequirements(order.id);
    if (reqs.size === 0) return;

    await db.transaction(async (tx) => {
      for (const [rawMaterialId, qty] of reqs.entries()) {
        await tx.insert(stockReservations).values({
          storeId: params.storeId,
          orderId: order.id,
          rawMaterialId,
          quantity: qty,
          status: 'reserved',
        });
        await tx
          .update(rawMaterials)
          .set({
            reservedStockQty: sql`${rawMaterials.reservedStockQty} + ${qty}`,
            updatedAt: new Date(),
          })
          .where(eq(rawMaterials.id, rawMaterialId));
      }
    });
  } else if (params.toStatus === 'preparing' && !order.inventoryConsumed) {
    // Post actual recipe consumption once (no double deduction!)
    const reqs = await getApprovedOrderIngredientRequirements(order.id);
    await db.transaction(async (tx) => {
      // Release any reservations into consumed
      const activeRes = await tx
        .select()
        .from(stockReservations)
        .where(and(eq(stockReservations.orderId, order.id), eq(stockReservations.status, 'reserved')));
      for (const res of activeRes) {
        await tx
          .update(stockReservations)
          .set({ status: 'consumed', updatedAt: new Date() })
          .where(eq(stockReservations.id, res.id));
        await tx
          .update(rawMaterials)
          .set({
            reservedStockQty: sql`GREATEST(0, ${rawMaterials.reservedStockQty} - ${res.quantity})`,
          })
          .where(eq(rawMaterials.id, res.rawMaterialId));
      }

      for (const [rawMaterialId, qty] of reqs.entries()) {
        const [rm] = await tx.select().from(rawMaterials).where(eq(rawMaterials.id, rawMaterialId));
        if (!rm) continue;
        const deduct = Math.min(rm.currentStockQty, qty); // Prevent unintended negative stock
        if (deduct > 0) {
          await tx
            .update(rawMaterials)
            .set({
              currentStockQty: sql`GREATEST(0, ${rawMaterials.currentStockQty} - ${deduct})`,
              updatedAt: new Date(),
            })
            .where(eq(rawMaterials.id, rawMaterialId));
          await tx.insert(stockMovements).values({
            storeId: params.storeId,
            rawMaterialId,
            movementType: 'recipe_consumption',
            quantityDelta: -deduct,
            unitCostPaise: rm.costPerConsumptionUnitPaise,
            referenceType: 'order',
            referenceId: order.id,
            notes: `Approved BOM deduction for order ${order.orderNumber}`,
            createdBy: params.actorUserId,
          });
        }
      }

      await tx
        .update(orders)
        .set({ inventoryConsumed: true, updatedAt: new Date() })
        .where(eq(orders.id, order.id));
    });
  } else if (params.toStatus === 'cancelled' || params.toStatus === 'rejected') {
    // Release unused reservations upon cancellation
    const activeRes = await db
      .select()
      .from(stockReservations)
      .where(and(eq(stockReservations.orderId, order.id), eq(stockReservations.status, 'reserved')));
    if (activeRes.length > 0) {
      await db.transaction(async (tx) => {
        for (const res of activeRes) {
          await tx
            .update(stockReservations)
            .set({ status: 'released', updatedAt: new Date() })
            .where(eq(stockReservations.id, res.id));
          await tx
            .update(rawMaterials)
            .set({
              reservedStockQty: sql`GREATEST(0, ${rawMaterials.reservedStockQty} - ${res.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(rawMaterials.id, res.rawMaterialId));
        }
      });
    }
  }
}

export async function placeCustomerOrder(params: {
  storeId: number;
  idempotencyKey: string;
  channel: OrderChannel;
  orderSource?: string;
  customerAccountId?: number | null;
  items: CartItemInput[];
  couponCode?: string | null;
  customerName?: string;
  customerPhone?: string;
  tableId?: number | null;
  tableQrToken?: string | null;
  scheduledPickupAt?: string | null;
  deliveryAddress?: {
    addressLine: string;
    landmark?: string;
    pinCode: string;
    areaName?: string;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  specialInstructions?: string;
}) {
  // 1. Idempotency check
  const existing = await db
    .select()
    .from(orders)
    .where(eq(orders.idempotencyKey, params.idempotencyKey));
  if (existing.length > 0) {
    return { order: existing[0], deduplicated: true };
  }

  // 2. Validate channel-specific inputs
  let resolvedTableId: number | null = null;
  let resolvedTableSessionId: number | null = null;
  let pickupToken: string | null = null;

  if (params.channel === 'dine_in') {
    let tableRow;
    if (params.tableQrToken) {
      [tableRow] = await db
        .select()
        .from(diningTables)
        .where(
          and(
            eq(diningTables.storeId, params.storeId),
            eq(diningTables.qrToken, params.tableQrToken),
            eq(diningTables.isActive, true),
          ),
        );
    } else if (params.tableId) {
      [tableRow] = await db
        .select()
        .from(diningTables)
        .where(
          and(
            eq(diningTables.storeId, params.storeId),
            eq(diningTables.id, params.tableId),
            eq(diningTables.isActive, true),
          ),
        );
    }
    if (!tableRow) {
      throw new Error('Please select a valid active dining table for Dine-In ordering.');
    }
    resolvedTableId = tableRow.id;
  } else if (params.channel === 'takeaway') {
    if (!params.customerName?.trim() || !params.customerPhone?.trim()) {
      throw new Error('Customer name and mobile number are required for Takeaway orders.');
    }
    pickupToken = `T-${crypto.randomInt(100, 999)}`;
  } else if (params.channel === 'delivery') {
    if (
      !params.customerName?.trim() ||
      !params.customerPhone?.trim() ||
      !params.deliveryAddress?.addressLine?.trim() ||
      !params.deliveryAddress?.pinCode?.trim()
    ) {
      throw new Error('Customer name, mobile number, delivery address, and PIN code are required.');
    }
  }

  // 3. Authoritative server-side quote
  const quote = await calculateServerCartQuote({
    storeId: params.storeId,
    channel: params.channel,
    items: params.items,
    couponCode: params.couponCode,
    delivery: params.deliveryAddress
      ? {
          pinCode: params.deliveryAddress.pinCode,
          areaName: params.deliveryAddress.areaName,
          latitude: params.deliveryAddress.latitude,
          longitude: params.deliveryAddress.longitude,
        }
      : undefined,
  });

  // 4. Transactional Order + Customer + Table Session + Bill creation
  const createdOrder = await db.transaction(async (tx) => {
    let customerId: number | null = null;
    if (params.customerPhone?.trim()) {
      const cleanPhone = params.customerPhone.trim();
      const existingCust = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.storeId, params.storeId), eq(customers.phone, cleanPhone)));
      if (existingCust.length > 0) {
        customerId = existingCust[0].id;
      } else {
        const [newCust] = await tx
          .insert(customers)
          .values({
            storeId: params.storeId,
            name: params.customerName?.trim() || 'Guest',
            phone: cleanPhone,
          })
          .returning();
        customerId = newCust.id;
      }

      if (params.channel === 'delivery' && params.deliveryAddress) {
        await tx.insert(customerAddresses).values({
          customerId,
          addressLine: params.deliveryAddress.addressLine.trim(),
          landmark: params.deliveryAddress.landmark?.trim() || null,
          pinCode: params.deliveryAddress.pinCode.trim(),
          areaName: params.deliveryAddress.areaName?.trim() || null,
          latitude: params.deliveryAddress.latitude ?? null,
          longitude: params.deliveryAddress.longitude ?? null,
          isDefault: true,
        });
      }
    }

    // Group multiple dine-in orders under an open table session
    if (params.channel === 'dine_in' && resolvedTableId) {
      const openSessions = await tx
        .select()
        .from(tableSessions)
        .where(and(eq(tableSessions.tableId, resolvedTableId), eq(tableSessions.status, 'open')));
      if (openSessions.length > 0) {
        resolvedTableSessionId = openSessions[0].id;
      } else {
        const [newSession] = await tx
          .insert(tableSessions)
          .values({
            storeId: params.storeId,
            tableId: resolvedTableId,
            sessionToken: crypto.randomBytes(24).toString('hex'),
            status: 'open',
          })
          .returning();
        resolvedTableSessionId = newSession.id;
      }
    }

    const now = new Date();
    const dateStamp = now
      .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      .replace(/-/g, '');
    const seqSuffix = crypto.randomInt(1000, 9999);
    const orderNumber = `711-${dateStamp}-${seqSuffix}`;
    const trackingToken = crypto.randomBytes(24).toString('hex');

    const [orderRow] = await tx
      .insert(orders)
      .values({
        storeId: params.storeId,
        orderNumber,
        trackingToken,
        idempotencyKey: params.idempotencyKey,
        channel: params.channel,
        orderSource: params.orderSource || 'website',
        status: 'new',
        paymentStatus: 'unpaid',
        paymentMethodLabel: quote.paymentMethodLabel,
        customerId,
        customerAccountId: params.customerAccountId ?? null,
        customerName: params.customerName?.trim() || (params.channel === 'dine_in' ? 'Dine-In Guest' : null),
        customerPhone: params.customerPhone?.trim() || null,
        tableId: resolvedTableId,
        tableSessionId: resolvedTableSessionId,
        pickupToken,
        scheduledPickupAt: params.scheduledPickupAt ? new Date(params.scheduledPickupAt) : null,
        deliveryAddressJson: params.deliveryAddress ?? null,
        deliveryZoneId: quote.delivery?.zoneId ?? null,
        deliveryDistanceKm: quote.delivery?.distanceKm ?? null,
        deliveryDistanceType: quote.delivery?.distanceType ?? null,
        specialInstructions: params.specialInstructions?.trim() || null,
        grossPaise: quote.grossPaise,
        addonsPaise: quote.addonsPaise,
        discountPaise: quote.discountPaise,
        deliveryChargePaise: quote.deliveryChargePaise,
        taxPaise: quote.taxPaise,
        netPayablePaise: quote.netPayablePaise,
        paidPaise: 0,
        refundPaise: 0,
      })
      .returning();

    for (const line of quote.items) {
      const [oi] = await tx
        .insert(orderItems)
        .values({
          orderId: orderRow.id,
          productId: line.productId,
          variantId: line.variantId,
          comboId: line.comboId,
          productNameSnapshot: line.productName,
          variantLabelSnapshot: line.variantLabel,
          unitPricePaise: line.unitPricePaise,
          quantity: line.quantity,
          lineSubtotalPaise: line.lineSubtotalPaise,
          specialInstructions: line.specialInstructions,
        })
        .returning();

      for (const a of line.addons) {
        await tx.insert(orderItemAddons).values({
          orderItemId: oi.id,
          addonId: a.addonId,
          addonNameSnapshot: a.name,
          unitPricePaise: a.unitPricePaise,
          quantity: a.quantity,
          lineTotalPaise: a.lineTotalPaise,
        });
      }
    }

    if (quote.appliedOffer) {
      await tx.insert(orderDiscounts).values({
        orderId: orderRow.id,
        offerId: quote.appliedOffer.offerId,
        offerNameSnapshot: quote.appliedOffer.name,
        couponCode: quote.appliedOffer.couponCode,
        discountPaise: quote.appliedOffer.discountPaise,
      });
      await tx
        .update(offers)
        .set({ usageCount: sql`${offers.usageCount} + 1` })
        .where(eq(offers.id, quote.appliedOffer.offerId));
    }

    await tx.insert(orderStatusHistory).values({
      orderId: orderRow.id,
      fromStatus: null,
      toStatus: 'new',
      note: `Order placed via ${params.channel.replace('_', ' ')}`,
    });

    // Attach to a consolidated table bill (if dine-in session already has an open bill) or create single bill
    let targetBillId: number | null = null;
    if (resolvedTableSessionId) {
      const existingBills = await tx
        .select()
        .from(bills)
        .where(eq(bills.tableSessionId, resolvedTableSessionId));
      if (existingBills.length > 0) {
        const b = existingBills[0];
        targetBillId = b.id;
        const newNet = b.netBillPaise + quote.netPayablePaise;
        const newOutstanding = Math.max(0, newNet - b.paidPaise + b.refundPaise);
        await tx
          .update(bills)
          .set({
            billType: 'consolidated_table',
            grossPaise: b.grossPaise + quote.grossPaise,
            addonsPaise: b.addonsPaise + quote.addonsPaise,
            discountPaise: b.discountPaise + quote.discountPaise,
            deliveryChargePaise: b.deliveryChargePaise + quote.deliveryChargePaise,
            taxPaise: b.taxPaise + quote.taxPaise,
            netBillPaise: newNet,
            outstandingPaise: newOutstanding,
            paymentStatus: b.paidPaise > 0 && newOutstanding > 0 ? 'partially_paid' : b.paymentStatus,
            updatedAt: new Date(),
          })
          .where(eq(bills.id, b.id));
      }
    }

    if (!targetBillId) {
      const billNumber = `BILL-${dateStamp}-${crypto.randomInt(1000, 9999)}`;
      const [newBill] = await tx
        .insert(bills)
        .values({
          storeId: params.storeId,
          billNumber,
          tableSessionId: resolvedTableSessionId,
          billType: resolvedTableSessionId ? 'consolidated_table' : 'single_order',
          grossPaise: quote.grossPaise,
          addonsPaise: quote.addonsPaise,
          discountPaise: quote.discountPaise,
          deliveryChargePaise: quote.deliveryChargePaise,
          taxPaise: quote.taxPaise,
          netBillPaise: quote.netPayablePaise,
          paidPaise: 0,
          refundPaise: 0,
          outstandingPaise: quote.netPayablePaise,
          paymentStatus: 'unpaid',
        })
        .returning();
      targetBillId = newBill.id;
    }

    await tx.insert(billOrderReferences).values({
      billId: targetBillId,
      orderId: orderRow.id,
    });

    await tx.insert(notifications).values({
      storeId: params.storeId,
      roleCode: 'restaurant_manager',
      title: `New ${params.channel.replace('_', ' ')} order ${orderNumber}`,
      message: `${quote.items.length} item(s) · Net ₹${(quote.netPayablePaise / 100).toFixed(2)}`,
      entityType: 'order',
      entityId: orderRow.id,
    });

    return orderRow;
  });

  await recordInitialPaymentAttempt({
    storeId: params.storeId,
    orderId: createdOrder.id,
    channel: params.channel,
    amountPaise: createdOrder.netPayablePaise,
    idempotencyKey: params.idempotencyKey,
  });

  broadcastEvent('admin', 'order:created', {
    orderId: createdOrder.id,
    orderNumber: createdOrder.orderNumber,
    channel: createdOrder.channel,
    netPayablePaise: createdOrder.netPayablePaise,
  });

  return { order: createdOrder, deduplicated: false };
}
