// ============================================================================
// 7/11 CAFÉ DIGITAL ERP 1.0 — CENTRAL CATALOG SYNC, PRICING PRECEDENCE & DEDUP
// T406 (5-Class Duplicate Detection), T414 (Branch Pricing Precedence), T415 (Sync)
// ============================================================================

export type PricingChannel = 'all' | 'dine_in' | 'takeaway' | 'delivery';

export interface BranchPriceRecord {
  id: number;
  storeId: number;
  productId: number;
  variantId: number | null;
  channel: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  isActive: boolean;
}

export interface BranchAvailabilityRecord {
  storeId: number;
  productId: number;
  variantId: number | null;
  isVisible: boolean;
  isAvailable: boolean;
  isOutOfStock: boolean;
  availableDineIn: boolean;
  availableTakeaway: boolean;
  availableDelivery: boolean;
  availablePos: boolean;
  availableKiosk: boolean;
  availableOnline: boolean;
  scheduleJson: unknown;
}

export interface CentralProductPricingInput {
  id: number;
  regularPricePaise: number;
  sellingPricePaise: number;
  channelPricingEnabled: boolean;
  dineInPricePaise: number | null;
  takeawayPricePaise: number | null;
  deliveryPricePaise: number | null;
}

export interface CentralVariantPricingInput {
  id: number;
  productId: number;
  pricePaise: number;
  dineInPricePaise: number | null;
  takeawayPricePaise: number | null;
  deliveryPricePaise: number | null;
}

export interface ResolvedPriceResult {
  regularPricePaise: number;
  sellingPricePaise: number;
  sourceTier:
    | 'branch_variant_channel'
    | 'branch_variant_all'
    | 'branch_product_channel'
    | 'branch_product_all'
    | 'central_variant_channel'
    | 'central_variant_base'
    | 'central_product_channel'
    | 'central_product_base';
  branchOverrideId: number | null;
}

/**
 * T414: Explicit, deterministic 6-tier Branch -> Variant -> Channel -> Central pricing precedence:
 * 1. Active branch_prices matching (storeId, productId, variantId, channel)
 * 2. Active branch_prices matching (storeId, productId, variantId, 'all')
 * 3. Active branch_prices matching (storeId, productId, null, channel) [when no variant]
 * 4. Active branch_prices matching (storeId, productId, null, 'all') [when no variant]
 * 5. Central variant channel price (if channelPricingEnabled) -> Central variant base price
 * 6. Central product channel price (if channelPricingEnabled) -> Central product selling price
 */
export function resolveEffectivePrice(params: {
  storeId: number;
  channel: PricingChannel;
  product: CentralProductPricingInput;
  variant?: CentralVariantPricingInput | null;
  branchPrices: BranchPriceRecord[];
  now?: Date;
}): ResolvedPriceResult {
  const now = params.now ?? new Date();
  const activeOverrides = params.branchPrices
    .filter(
      (bp) =>
        bp.isActive &&
        bp.storeId === params.storeId &&
        bp.productId === params.product.id &&
        bp.effectiveFrom <= now &&
        (!bp.effectiveTo || bp.effectiveTo >= now),
    )
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());

  if (params.variant) {
    // Tier 1: Branch + Variant + Channel
    if (params.channel !== 'all') {
      const t1 = activeOverrides.find(
        (bp) => bp.variantId === params.variant!.id && bp.channel === params.channel,
      );
      if (t1) {
        return {
          regularPricePaise: t1.regularPricePaise,
          sellingPricePaise: t1.sellingPricePaise,
          sourceTier: 'branch_variant_channel',
          branchOverrideId: t1.id,
        };
      }
    }
    // Tier 2: Branch + Variant + All
    const t2 = activeOverrides.find((bp) => bp.variantId === params.variant!.id && bp.channel === 'all');
    if (t2) {
      return {
        regularPricePaise: t2.regularPricePaise,
        sellingPricePaise: t2.sellingPricePaise,
        sourceTier: 'branch_variant_all',
        branchOverrideId: t2.id,
      };
    }

    // Tier 5: Central Variant Channel / Base
    if (params.product.channelPricingEnabled && params.channel !== 'all') {
      const chPrice =
        params.channel === 'dine_in'
          ? params.variant.dineInPricePaise
          : params.channel === 'takeaway'
            ? params.variant.takeawayPricePaise
            : params.variant.deliveryPricePaise;
      if (chPrice != null) {
        return {
          regularPricePaise: Math.max(chPrice, params.variant.pricePaise),
          sellingPricePaise: chPrice,
          sourceTier: 'central_variant_channel',
          branchOverrideId: null,
        };
      }
    }

    return {
      regularPricePaise: params.variant.pricePaise,
      sellingPricePaise: params.variant.pricePaise,
      sourceTier: 'central_variant_base',
      branchOverrideId: null,
    };
  }

  // Tier 3: Branch + Product + Channel
  if (params.channel !== 'all') {
    const t3 = activeOverrides.find((bp) => bp.variantId == null && bp.channel === params.channel);
    if (t3) {
      return {
        regularPricePaise: t3.regularPricePaise,
        sellingPricePaise: t3.sellingPricePaise,
        sourceTier: 'branch_product_channel',
        branchOverrideId: t3.id,
      };
    }
  }

  // Tier 4: Branch + Product + All
  const t4 = activeOverrides.find((bp) => bp.variantId == null && bp.channel === 'all');
  if (t4) {
    return {
      regularPricePaise: t4.regularPricePaise,
      sellingPricePaise: t4.sellingPricePaise,
      sourceTier: 'branch_product_all',
      branchOverrideId: t4.id,
    };
  }

  // Tier 6: Central Product Channel / Base
  if (params.product.channelPricingEnabled && params.channel !== 'all') {
    const chPrice =
      params.channel === 'dine_in'
        ? params.product.dineInPricePaise
        : params.channel === 'takeaway'
          ? params.product.takeawayPricePaise
          : params.product.deliveryPricePaise;
    if (chPrice != null) {
      return {
        regularPricePaise: Math.max(chPrice, params.product.regularPricePaise),
        sellingPricePaise: chPrice,
        sourceTier: 'central_product_channel',
        branchOverrideId: null,
      };
    }
  }

  return {
    regularPricePaise: params.product.regularPricePaise,
    sellingPricePaise: params.product.sellingPricePaise,
    sourceTier: 'central_product_base',
    branchOverrideId: null,
  };
}

/**
 * T414 & T415: Merge branch-level availability with central product & category availability.
 */
export function resolveEffectiveAvailability(params: {
  product: {
    isActive: boolean;
    isArchived: boolean;
    isAvailable: boolean;
    availableDineIn: boolean;
    availableTakeaway: boolean;
    availableDelivery: boolean;
    availablePos: boolean;
    availableKiosk: boolean;
    availableOnline: boolean;
  };
  category: {
    isActive: boolean;
    availableDineIn: boolean;
    availableTakeaway: boolean;
    availableDelivery: boolean;
  };
  branchOverride?: BranchAvailabilityRecord | null;
}) {
  const { product, category, branchOverride } = params;
  const baseActive = product.isActive && !product.isArchived && category.isActive;
  const isVisible = baseActive && (branchOverride ? branchOverride.isVisible : true);
  const isOutOfStock = branchOverride ? branchOverride.isOutOfStock : false;
  const isAvailable =
    baseActive &&
    product.isAvailable &&
    !isOutOfStock &&
    (branchOverride ? branchOverride.isAvailable : true);

  return {
    isVisible,
    isAvailable,
    isOutOfStock,
    availableDineIn:
      isAvailable &&
      product.availableDineIn &&
      category.availableDineIn &&
      (branchOverride ? branchOverride.availableDineIn : true),
    availableTakeaway:
      isAvailable &&
      product.availableTakeaway &&
      category.availableTakeaway &&
      (branchOverride ? branchOverride.availableTakeaway : true),
    availableDelivery:
      isAvailable &&
      product.availableDelivery &&
      category.availableDelivery &&
      (branchOverride ? branchOverride.availableDelivery : true),
    availablePos: isAvailable && product.availablePos && (branchOverride ? branchOverride.availablePos : true),
    availableKiosk:
      isAvailable && product.availableKiosk && (branchOverride ? branchOverride.availableKiosk : true),
    availableOnline:
      isAvailable && product.availableOnline && (branchOverride ? branchOverride.availableOnline : true),
  };
}

/**
 * Strip confidential internal costing & operational fields before returning product payloads to public clients.
 */
export function sanitizePublicProduct<T extends Record<string, unknown>>(prod: T): Omit<
  T,
  'packagingCostPaise' | 'variableCostPaise' | 'targetMarginBps'
> {
  const copy = { ...prod };
  delete copy.packagingCostPaise;
  delete copy.variableCostPaise;
  delete copy.targetMarginBps;
  return copy;
}

// ============================================================================
// T406 — ADVANCED 5-CLASS DUPLICATE DETECTION ENGINE
// ============================================================================

export type DuplicateClassification =
  | 'exact_duplicate'
  | 'possible_duplicate'
  | 'conflicting_record'
  | 'different_valid_variant'
  | 'different_valid_product';

export interface DuplicateCheckCandidate {
  productCode?: string | null;
  sku?: string | null;
  name: string;
  categoryName: string;
  variantName?: string | null;
  portionSize?: string | null;
  sellingPricePaise: number;
  isCombo?: boolean;
}

export interface ExistingCatalogSignature {
  id: number;
  productCode: string | null;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  sellingPricePaise: number;
  variants: Array<{ id: number; label: string; pricePaise: number }>;
}

export interface DuplicateCheckResult {
  classification: DuplicateClassification;
  matchedProductId: number | null;
  matchedProductName: string | null;
  matchedVariantId: number | null;
  reason: string;
  recommendedAction: 'skip' | 'update' | 'create_new' | 'add_variant' | 'owner_review';
}

export function normalizeMenuToken(val: string | null | undefined): string {
  return (val || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeMenuToken(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeMenuToken(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter++;
  }
  const union = ta.size + tb.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * T406: Classify an incoming product/variant row against existing DB catalog into one of 5 exact classes:
 * - exact_duplicate: Same product code/SKU or same name + category + variant + price
 * - conflicting_record: Same code/SKU with different name/category, OR same name+category+variant with different price
 * - different_valid_variant: Same product name + category, but distinct valid portion/variant label (e.g. Half vs Full)
 * - possible_duplicate: High lexical similarity (e.g. minor spelling/spacing/synonym difference) in same category or identical name in another category
 * - different_valid_product: Distinct valid menu item (including distinct pairs like "Veg Wrap" vs "Mix Veg Wrap" or "Veg Manchurian" vs "Veg Manchurian Gravy")
 */
export function classifyDuplicateCandidate(
  candidate: DuplicateCheckCandidate,
  existingCatalog: ExistingCatalogSignature[],
): DuplicateCheckResult {
  const normName = normalizeMenuToken(candidate.name);
  const normCat = normalizeMenuToken(candidate.categoryName);
  const normVariant = normalizeMenuToken(candidate.variantName || candidate.portionSize);
  const normCode = normalizeMenuToken(candidate.productCode);
  const normSku = normalizeMenuToken(candidate.sku);

  // 1. Check Product Code / SKU match first
  if (normCode || normSku) {
    const codeMatch = existingCatalog.find(
      (ex) =>
        (normCode && normalizeMenuToken(ex.productCode) === normCode) ||
        (normSku && normalizeMenuToken(ex.sku) === normSku),
    );
    if (codeMatch) {
      const sameName = normalizeMenuToken(codeMatch.name) === normName;
      const sameCat = !normCat || normalizeMenuToken(codeMatch.categoryName) === normCat;

      if (!sameName || !sameCat) {
        return {
          classification: 'conflicting_record',
          matchedProductId: codeMatch.id,
          matchedProductName: codeMatch.name,
          matchedVariantId: null,
          reason: `Product code/SKU matches existing "${codeMatch.name}" (${codeMatch.categoryName}), but name or category conflicts.`,
          recommendedAction: 'owner_review',
        };
      }

      if (normVariant) {
        const varMatch = codeMatch.variants.find((v) => normalizeMenuToken(v.label) === normVariant);
        if (varMatch) {
          if (varMatch.pricePaise === candidate.sellingPricePaise) {
            return {
              classification: 'exact_duplicate',
              matchedProductId: codeMatch.id,
              matchedProductName: codeMatch.name,
              matchedVariantId: varMatch.id,
              reason: `Exact match on code/SKU, variant "${varMatch.label}", and price ₹${(varMatch.pricePaise / 100).toFixed(2)}.`,
              recommendedAction: 'skip',
            };
          }
          return {
            classification: 'conflicting_record',
            matchedProductId: codeMatch.id,
            matchedProductName: codeMatch.name,
            matchedVariantId: varMatch.id,
            reason: `Variant "${varMatch.label}" price differs (DB ₹${(varMatch.pricePaise / 100).toFixed(2)} vs Import ₹${(candidate.sellingPricePaise / 100).toFixed(2)}).`,
            recommendedAction: 'update',
          };
        }
        return {
          classification: 'different_valid_variant',
          matchedProductId: codeMatch.id,
          matchedProductName: codeMatch.name,
          matchedVariantId: null,
          reason: `New portion/variant "${candidate.variantName || candidate.portionSize}" for existing product "${codeMatch.name}".`,
          recommendedAction: 'add_variant',
        };
      }

      if (codeMatch.sellingPricePaise === candidate.sellingPricePaise) {
        return {
          classification: 'exact_duplicate',
          matchedProductId: codeMatch.id,
          matchedProductName: codeMatch.name,
          matchedVariantId: null,
          reason: `Exact match on code/SKU, name, category, and price ₹${(codeMatch.sellingPricePaise / 100).toFixed(2)}.`,
          recommendedAction: 'skip',
        };
      }
      return {
        classification: 'conflicting_record',
        matchedProductId: codeMatch.id,
        matchedProductName: codeMatch.name,
        matchedVariantId: null,
        reason: `Code/SKU matches "${codeMatch.name}" but price differs (DB ₹${(codeMatch.sellingPricePaise / 100).toFixed(2)} vs Import ₹${(candidate.sellingPricePaise / 100).toFixed(2)}).`,
        recommendedAction: 'update',
      };
    }
  }

  // 2. Check Exact Name + Category Match
  const exactNameMatches = existingCatalog.filter((ex) => normalizeMenuToken(ex.name) === normName);
  const sameCatMatch = exactNameMatches.find((ex) => normalizeMenuToken(ex.categoryName) === normCat);

  if (sameCatMatch) {
    if (normVariant) {
      const varMatch = sameCatMatch.variants.find((v) => normalizeMenuToken(v.label) === normVariant);
      if (varMatch) {
        if (varMatch.pricePaise === candidate.sellingPricePaise) {
          return {
            classification: 'exact_duplicate',
            matchedProductId: sameCatMatch.id,
            matchedProductName: sameCatMatch.name,
            matchedVariantId: varMatch.id,
            reason: `Exact duplicate of "${sameCatMatch.name}" — ${varMatch.label} at ₹${(varMatch.pricePaise / 100).toFixed(2)}.`,
            recommendedAction: 'skip',
          };
        }
        return {
          classification: 'conflicting_record',
          matchedProductId: sameCatMatch.id,
          matchedProductName: sameCatMatch.name,
          matchedVariantId: varMatch.id,
          reason: `Existing variant "${varMatch.label}" has different price (DB ₹${(varMatch.pricePaise / 100).toFixed(2)} vs Import ₹${(candidate.sellingPricePaise / 100).toFixed(2)}).`,
          recommendedAction: 'update',
        };
      }
      return {
        classification: 'different_valid_variant',
        matchedProductId: sameCatMatch.id,
        matchedProductName: sameCatMatch.name,
        matchedVariantId: null,
        reason: `Distinct valid variant "${candidate.variantName || candidate.portionSize}" for "${sameCatMatch.name}".`,
        recommendedAction: 'add_variant',
      };
    }

    if (sameCatMatch.sellingPricePaise === candidate.sellingPricePaise) {
      return {
        classification: 'exact_duplicate',
        matchedProductId: sameCatMatch.id,
        matchedProductName: sameCatMatch.name,
        matchedVariantId: null,
        reason: `Exact duplicate of "${sameCatMatch.name}" in "${sameCatMatch.categoryName}" at ₹${(sameCatMatch.sellingPricePaise / 100).toFixed(2)}.`,
        recommendedAction: 'skip',
      };
    }

    return {
      classification: 'conflicting_record',
      matchedProductId: sameCatMatch.id,
      matchedProductName: sameCatMatch.name,
      matchedVariantId: null,
      reason: `Same name & category as "${sameCatMatch.name}" but price differs (DB ₹${(sameCatMatch.sellingPricePaise / 100).toFixed(2)} vs Import ₹${(candidate.sellingPricePaise / 100).toFixed(2)}).`,
      recommendedAction: 'update',
    };
  }

  // 3. Same exact name in a DIFFERENT category => possible_duplicate (owner review)
  if (exactNameMatches.length > 0) {
    const other = exactNameMatches[0];
    return {
      classification: 'possible_duplicate',
      matchedProductId: other.id,
      matchedProductName: other.name,
      matchedVariantId: null,
      reason: `Same product name exists in category "${other.categoryName}". Verify whether this is a valid cross-category listing or duplicate.`,
      recommendedAction: 'owner_review',
    };
  }

  // 4. Lexical near-duplicate check within same category (excluding known distinct modifiers like gravy/dry/paneer/cheese/mix/indian/chicken)
  const DISTINCT_MODIFIERS = new Set([
    'gravy',
    'dry',
    'mix',
    'paneer',
    'cheese',
    'indian',
    'chicken',
    'egg',
    'veg',
    'schezwan',
    'double',
    'triple',
    'special',
    'peri',
    'butter',
    'masala',
    'grilled',
    'cold',
    'hot',
    'iced',
  ]);

  for (const ex of existingCatalog) {
    if (normCat && normalizeMenuToken(ex.categoryName) !== normCat) continue;
    const exNorm = normalizeMenuToken(ex.name);
    const sim = tokenJaccardSimilarity(normName, exNorm);
    if (sim >= 0.75 && normName !== exNorm) {
      const aTokens = new Set(normName.split(' ').filter(Boolean));
      const bTokens = new Set(exNorm.split(' ').filter(Boolean));
      const diffTokens = [...aTokens].filter((t) => !bTokens.has(t)).concat([...bTokens].filter((t) => !aTokens.has(t)));
      // If the difference is a meaningful culinary modifier (e.g., Gravy, Paneer, Mix, Indian), it's a different valid product!
      const hasDistinctCulinaryModifier = diffTokens.some((t) => DISTINCT_MODIFIERS.has(t));
      if (!hasDistinctCulinaryModifier) {
        return {
          classification: 'possible_duplicate',
          matchedProductId: ex.id,
          matchedProductName: ex.name,
          matchedVariantId: null,
          reason: `Very similar to existing "${ex.name}" in "${ex.categoryName}" (${Math.round(sim * 100)}% match). Requires owner review.`,
          recommendedAction: 'owner_review',
        };
      }
    }
  }

  return {
    classification: 'different_valid_product',
    matchedProductId: null,
    matchedProductName: null,
    matchedVariantId: null,
    reason: 'New valid menu product.',
    recommendedAction: 'create_new',
  };
}
