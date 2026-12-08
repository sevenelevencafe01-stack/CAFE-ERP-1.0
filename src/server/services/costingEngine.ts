// ============================================================================
// 7/11 CAFÉ DIGITAL ERP 1.0 — AUTOMATED FOOD COSTING, UOM & BOM ENGINE
// T408 (Unit Conversions), T410 (Circular Sub-Recipe Guard), T412 (Costing)
// Strict rules:
// - Decimal-safe BigInt micro-paise arithmetic (1 paise = 10,000 micro-paise)
// - Missing ingredient cost or invalid unit conversion => COST_INCOMPLETE (never 0!)
// - Zero selling price handled safely (never NaN / Infinity)
// - Never assumes Full = 2x Half
// ============================================================================

export interface UnitRow {
  id: number;
  code: string;
  name: string;
  unitType: string;
}

export interface UnitConversionRow {
  fromUnitId: number;
  toUnitId: number;
  multiplier: number;
}

export interface RawMaterialCostInput {
  id: number;
  code: string;
  name: string;
  purchaseUnitId: number;
  consumptionUnitId: number;
  conversionFactor: number;
  purchaseRatePaise: number;
  costPerConsumptionUnitPaise: number;
  wastageAllowanceBps: number;
}

export interface RecipeLineInput {
  id?: number;
  rawMaterialId: number | null;
  subRecipeId: number | null;
  ingredientId?: number | null;
  quantity: number;
  unitId: number;
  wastageAllowanceBps?: number;
  isOptional?: boolean;
}

export interface RecipeGraphNode {
  recipeId: number;
  name: string;
  yieldQty: number;
  yieldUnitId: number | null;
  wastagePctBps: number;
  status: string;
  lines: RecipeLineInput[];
}

export interface UnitConversionResult {
  ok: boolean;
  convertedQty: number;
  multiplier: number;
  error?: string;
}

export interface RecipeLineCostBreakdown {
  rawMaterialId: number | null;
  subRecipeId: number | null;
  name: string;
  quantity: number;
  unitId: number;
  unitCode: string;
  convertedToConsumptionQty: number | null;
  wastageAllowanceBps: number;
  lineCostPaise: number | null;
  status: 'verified' | 'COST_INCOMPLETE';
  reason?: string;
}

export interface RecipeCostResult {
  recipeId: number;
  costStatus: 'verified' | 'COST_INCOMPLETE';
  missingReasons: string[];
  rawIngredientCostPaise: number | null;
  wastageAdjustedBatchCostPaise: number | null;
  unitRecipeCostPaise: number | null;
  yieldQty: number;
  wastagePctBps: number;
  lines: RecipeLineCostBreakdown[];
}

export interface ProductCostingAnalysis {
  productId: number;
  variantId: number | null;
  name: string;
  variantLabel: string | null;
  costStatus: 'verified' | 'COST_INCOMPLETE';
  missingReasons: string[];
  hasApprovedRecipe: boolean;
  recipeId: number | null;
  sellingPricePaise: number;
  netSellingPricePaise: number;
  taxRateBps: number;
  taxInclusive: boolean;
  ingredientCostPaise: number | null;
  packagingCostPaise: number;
  variableCostPaise: number;
  totalProductCostPaise: number | null;
  grossProfitPaise: number | null;
  foodCostPct: number | null;
  grossMarginPct: number | null;
  targetMarginBps: number;
  targetMarginPct: number;
  isLowMarginAlert: boolean;
}

export interface ComboCostingAnalysis {
  comboId: number;
  name: string;
  costStatus: 'verified' | 'COST_INCOMPLETE';
  missingReasons: string[];
  regularCombinedPaise: number;
  offerPricePaise: number;
  packagingCostPaise: number;
  componentsCostPaise: number | null;
  totalComboCostPaise: number | null;
  grossProfitPaise: number | null;
  foodCostPct: number | null;
  grossMarginPct: number | null;
  componentBreakdown: Array<{
    componentName: string;
    productId: number | null;
    quantity: number;
    unitCostPaise: number | null;
    lineCostPaise: number | null;
    costStatus: 'verified' | 'COST_INCOMPLETE';
    reason?: string;
  }>;
}

const MICRO_SCALE = 10_000n;

function toMicroBigInt(val: number): bigint {
  if (!Number.isFinite(val)) return 0n;
  return BigInt(Math.round(val * 10_000));
}

function roundHalfUpDivide(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) return 0n;
  const sign = (numerator < 0n) !== (denominator < 0n) ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;
  return sign * ((absNum + absDen / 2n) / absDen);
}

/**
 * T408: Safe unit conversion supporting exact match, direct, inverse, and BFS up to 3 hops.
 * Rejects incompatible unit pairs (e.g. kg -> ml without an explicit configured conversion).
 */
export function convertQuantity(
  quantity: number,
  fromUnitId: number,
  toUnitId: number,
  conversions: UnitConversionRow[],
  unitMap?: Map<number, UnitRow>,
): UnitConversionResult {
  if (!Number.isFinite(quantity) || quantity < 0) {
    return { ok: false, convertedQty: 0, multiplier: 0, error: 'Quantity must be a non-negative finite number.' };
  }
  if (fromUnitId === toUnitId) {
    return { ok: true, convertedQty: quantity, multiplier: 1 };
  }

  // Build undirected weighted graph (from -> to: *m, to -> from: /m)
  const adj = new Map<number, Array<{ to: number; factor: number }>>();
  const addEdge = (u: number, v: number, factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const list = adj.get(u) ?? [];
    list.push({ to: v, factor });
    adj.set(u, list);
  };

  for (const c of conversions) {
    addEdge(c.fromUnitId, c.toUnitId, c.multiplier);
    addEdge(c.toUnitId, c.fromUnitId, 1 / c.multiplier);
  }

  const visited = new Set<number>([fromUnitId]);
  const queue: Array<{ unitId: number; mult: number; depth: number }> = [{ unitId: fromUnitId, mult: 1, depth: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= 3) continue;
    for (const edge of adj.get(cur.unitId) ?? []) {
      const nextMult = cur.mult * edge.factor;
      if (edge.to === toUnitId) {
        return {
          ok: true,
          convertedQty: Number((quantity * nextMult).toFixed(6)),
          multiplier: nextMult,
        };
      }
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push({ unitId: edge.to, mult: nextMult, depth: cur.depth + 1 });
      }
    }
  }

  const fromLabel = unitMap?.get(fromUnitId)?.code ?? `unit#${fromUnitId}`;
  const toLabel = unitMap?.get(toUnitId)?.code ?? `unit#${toUnitId}`;
  return {
    ok: false,
    convertedQty: 0,
    multiplier: 0,
    error: `Incompatible units: no conversion configured from "${fromLabel}" to "${toLabel}".`,
  };
}

/**
 * T410: Detect circular sub-recipe references using DFS.
 * Returns { hasCycle, cyclePath } if adding proposedChildSubRecipeIds to rootRecipeId would form a cycle.
 */
export function detectCircularSubRecipe(
  rootRecipeId: number,
  proposedChildSubRecipeIds: number[],
  existingEdges: Map<number, number[]>,
): { hasCycle: boolean; cyclePath: number[] } {
  const graph = new Map<number, number[]>();
  for (const [k, v] of existingEdges.entries()) {
    graph.set(k, [...v]);
  }
  graph.set(rootRecipeId, [...new Set(proposedChildSubRecipeIds.filter((id) => id > 0))]);

  const path: number[] = [];
  const state = new Map<number, 'visiting' | 'visited'>();

  const dfs = (node: number): number[] | null => {
    state.set(node, 'visiting');
    path.push(node);

    for (const next of graph.get(node) ?? []) {
      if (next === node) {
        return [node, next];
      }
      const st = state.get(next);
      if (st === 'visiting') {
        const idx = path.indexOf(next);
        return [...path.slice(idx), next];
      }
      if (!st) {
        const found = dfs(next);
        if (found) return found;
      }
    }

    path.pop();
    state.set(node, 'visited');
    return null;
  };

  const cycle = dfs(rootRecipeId);
  return { hasCycle: cycle !== null, cyclePath: cycle ?? [] };
}

/**
 * T412: Calculate exact batch and per-unit recipe cost using BigInt micro-paise arithmetic.
 * Strictly marks COST_INCOMPLETE when any required ingredient lacks a valid cost or unit conversion.
 */
export function calculateRecipeCost(params: {
  recipe: RecipeGraphNode;
  rawMaterialMap: Map<number, RawMaterialCostInput>;
  subRecipeMap: Map<number, RecipeGraphNode>;
  conversions: UnitConversionRow[];
  unitMap: Map<number, UnitRow>;
  visitedStack?: Set<number>;
}): RecipeCostResult {
  const { recipe, rawMaterialMap, subRecipeMap, conversions, unitMap } = params;
  const visited = new Set<number>(params.visitedStack ?? []);
  const missingReasons: string[] = [];
  const lineBreakdowns: RecipeLineCostBreakdown[] = [];

  if (visited.has(recipe.recipeId)) {
    return {
      recipeId: recipe.recipeId,
      costStatus: 'COST_INCOMPLETE',
      missingReasons: [`Circular sub-recipe reference detected at recipe #${recipe.recipeId}.`],
      rawIngredientCostPaise: null,
      wastageAdjustedBatchCostPaise: null,
      unitRecipeCostPaise: null,
      yieldQty: recipe.yieldQty,
      wastagePctBps: recipe.wastagePctBps,
      lines: [],
    };
  }
  visited.add(recipe.recipeId);

  if (!recipe.lines || recipe.lines.length === 0) {
    return {
      recipeId: recipe.recipeId,
      costStatus: 'COST_INCOMPLETE',
      missingReasons: ['Recipe has no ingredients defined.'],
      rawIngredientCostPaise: null,
      wastageAdjustedBatchCostPaise: null,
      unitRecipeCostPaise: null,
      yieldQty: recipe.yieldQty,
      wastagePctBps: recipe.wastagePctBps,
      lines: [],
    };
  }

  if (!Number.isFinite(recipe.yieldQty) || recipe.yieldQty <= 0) {
    return {
      recipeId: recipe.recipeId,
      costStatus: 'COST_INCOMPLETE',
      missingReasons: ['Recipe yield quantity must be greater than zero.'],
      rawIngredientCostPaise: null,
      wastageAdjustedBatchCostPaise: null,
      unitRecipeCostPaise: null,
      yieldQty: recipe.yieldQty,
      wastagePctBps: recipe.wastagePctBps,
      lines: [],
    };
  }

  let totalRawMicroPaise = 0n;
  let incomplete = false;

  for (const line of recipe.lines) {
    const unitCode = unitMap.get(line.unitId)?.code ?? `unit#${line.unitId}`;

    if (line.subRecipeId) {
      const subNode = subRecipeMap.get(line.subRecipeId);
      if (!subNode) {
        incomplete = true;
        const reason = `Sub-recipe #${line.subRecipeId} not found.`;
        missingReasons.push(reason);
        lineBreakdowns.push({
          rawMaterialId: null,
          subRecipeId: line.subRecipeId,
          name: `Sub-Recipe #${line.subRecipeId}`,
          quantity: line.quantity,
          unitId: line.unitId,
          unitCode,
          convertedToConsumptionQty: null,
          wastageAllowanceBps: line.wastageAllowanceBps ?? 0,
          lineCostPaise: null,
          status: 'COST_INCOMPLETE',
          reason,
        });
        continue;
      }

      const subCost = calculateRecipeCost({
        recipe: subNode,
        rawMaterialMap,
        subRecipeMap,
        conversions,
        unitMap,
        visitedStack: visited,
      });

      if (subCost.costStatus !== 'verified' || subCost.unitRecipeCostPaise == null) {
        incomplete = true;
        const reason = `Sub-recipe "${subNode.name}" is COST_INCOMPLETE (${subCost.missingReasons[0] || 'missing cost'}).`;
        missingReasons.push(reason);
        lineBreakdowns.push({
          rawMaterialId: null,
          subRecipeId: line.subRecipeId,
          name: subNode.name,
          quantity: line.quantity,
          unitId: line.unitId,
          unitCode,
          convertedToConsumptionQty: null,
          wastageAllowanceBps: line.wastageAllowanceBps ?? 0,
          lineCostPaise: null,
          status: 'COST_INCOMPLETE',
          reason,
        });
        continue;
      }

      let convertedQty = line.quantity;
      if (subNode.yieldUnitId && subNode.yieldUnitId !== line.unitId) {
        const conv = convertQuantity(line.quantity, line.unitId, subNode.yieldUnitId, conversions, unitMap);
        if (!conv.ok) {
          incomplete = true;
          missingReasons.push(`Sub-recipe "${subNode.name}": ${conv.error}`);
          lineBreakdowns.push({
            rawMaterialId: null,
            subRecipeId: line.subRecipeId,
            name: subNode.name,
            quantity: line.quantity,
            unitId: line.unitId,
            unitCode,
            convertedToConsumptionQty: null,
            wastageAllowanceBps: line.wastageAllowanceBps ?? 0,
            lineCostPaise: null,
            status: 'COST_INCOMPLETE',
            reason: conv.error,
          });
          continue;
        }
        convertedQty = conv.convertedQty;
      }

      const lineWastageBps = BigInt(Math.max(0, Math.round(line.wastageAllowanceBps ?? 0)));
      const qtyMicro = toMicroBigInt(convertedQty);
      const baseMicroPaise = qtyMicro * BigInt(subCost.unitRecipeCostPaise);
      const adjustedMicroPaise = roundHalfUpDivide(baseMicroPaise * (10_000n + lineWastageBps), 10_000n);
      totalRawMicroPaise += adjustedMicroPaise;

      lineBreakdowns.push({
        rawMaterialId: null,
        subRecipeId: line.subRecipeId,
        name: subNode.name,
        quantity: line.quantity,
        unitId: line.unitId,
        unitCode,
        convertedToConsumptionQty: convertedQty,
        wastageAllowanceBps: Number(lineWastageBps),
        lineCostPaise: Number(roundHalfUpDivide(adjustedMicroPaise, MICRO_SCALE)),
        status: 'verified',
      });
      continue;
    }

    if (!line.rawMaterialId) {
      incomplete = true;
      const reason = 'Recipe line is missing both rawMaterialId and subRecipeId.';
      missingReasons.push(reason);
      lineBreakdowns.push({
        rawMaterialId: null,
        subRecipeId: null,
        name: 'Unlinked Ingredient',
        quantity: line.quantity,
        unitId: line.unitId,
        unitCode,
        convertedToConsumptionQty: null,
        wastageAllowanceBps: line.wastageAllowanceBps ?? 0,
        lineCostPaise: null,
        status: 'COST_INCOMPLETE',
        reason,
      });
      continue;
    }

    const rm = rawMaterialMap.get(line.rawMaterialId);
    if (!rm) {
      incomplete = true;
      const reason = `Raw material #${line.rawMaterialId} not found.`;
      missingReasons.push(reason);
      lineBreakdowns.push({
        rawMaterialId: line.rawMaterialId,
        subRecipeId: null,
        name: `Material #${line.rawMaterialId}`,
        quantity: line.quantity,
        unitId: line.unitId,
        unitCode,
        convertedToConsumptionQty: null,
        wastageAllowanceBps: line.wastageAllowanceBps ?? 0,
        lineCostPaise: null,
        status: 'COST_INCOMPLETE',
        reason,
      });
      continue;
    }

    // Derive authoritative consumption unit cost in micro-paise
    // Prefer exact purchaseRatePaise / conversionFactor when purchaseRatePaise > 0 so sub-paise unit costs (e.g. ₹0.40/g) don't round to 0!
    let unitCostMicroPaise = 0n;
    if (rm.purchaseRatePaise > 0 && rm.conversionFactor > 0) {
      const convMicro = toMicroBigInt(rm.conversionFactor);
      unitCostMicroPaise = roundHalfUpDivide(
        BigInt(rm.purchaseRatePaise) * MICRO_SCALE * MICRO_SCALE,
        convMicro,
      );
    } else if (rm.costPerConsumptionUnitPaise > 0) {
      unitCostMicroPaise = BigInt(rm.costPerConsumptionUnitPaise) * MICRO_SCALE;
    }

    if (unitCostMicroPaise <= 0n) {
      incomplete = true;
      const reason = `Raw material "${rm.name}" has no verified purchase cost (cost is 0).`;
      missingReasons.push(reason);
      lineBreakdowns.push({
        rawMaterialId: rm.id,
        subRecipeId: null,
        name: rm.name,
        quantity: line.quantity,
        unitId: line.unitId,
        unitCode,
        convertedToConsumptionQty: null,
        wastageAllowanceBps: line.wastageAllowanceBps ?? rm.wastageAllowanceBps ?? 0,
        lineCostPaise: null,
        status: 'COST_INCOMPLETE',
        reason,
      });
      continue;
    }

    const conv = convertQuantity(line.quantity, line.unitId, rm.consumptionUnitId, conversions, unitMap);
    if (!conv.ok) {
      incomplete = true;
      const reason = `${rm.name}: ${conv.error}`;
      missingReasons.push(reason);
      lineBreakdowns.push({
        rawMaterialId: rm.id,
        subRecipeId: null,
        name: rm.name,
        quantity: line.quantity,
        unitId: line.unitId,
        unitCode,
        convertedToConsumptionQty: null,
        wastageAllowanceBps: line.wastageAllowanceBps ?? rm.wastageAllowanceBps ?? 0,
        lineCostPaise: null,
        status: 'COST_INCOMPLETE',
        reason,
      });
      continue;
    }

    const effectiveLineWastageBps = BigInt(
      Math.max(0, Math.round(line.wastageAllowanceBps ?? rm.wastageAllowanceBps ?? 0)),
    );
    const qtyMicro = toMicroBigInt(conv.convertedQty);
    // qtyMicro (1e4) * unitCostMicroPaise (1e4 paise) / 1e4 = micro-paise (1e4 paise)
    const baseLineMicroPaise = roundHalfUpDivide(qtyMicro * unitCostMicroPaise, MICRO_SCALE);
    const adjustedLineMicroPaise = roundHalfUpDivide(
      baseLineMicroPaise * (10_000n + effectiveLineWastageBps),
      10_000n,
    );

    totalRawMicroPaise += adjustedLineMicroPaise;
    lineBreakdowns.push({
      rawMaterialId: rm.id,
      subRecipeId: null,
      name: rm.name,
      quantity: line.quantity,
      unitId: line.unitId,
      unitCode,
      convertedToConsumptionQty: conv.convertedQty,
      wastageAllowanceBps: Number(effectiveLineWastageBps),
      lineCostPaise: Number(roundHalfUpDivide(adjustedLineMicroPaise, MICRO_SCALE)),
      status: 'verified',
    });
  }

  if (incomplete) {
    return {
      recipeId: recipe.recipeId,
      costStatus: 'COST_INCOMPLETE',
      missingReasons,
      rawIngredientCostPaise: null,
      wastageAdjustedBatchCostPaise: null,
      unitRecipeCostPaise: null,
      yieldQty: recipe.yieldQty,
      wastagePctBps: recipe.wastagePctBps,
      lines: lineBreakdowns,
    };
  }

  const recipeWastageBps = BigInt(Math.max(0, Math.round(recipe.wastagePctBps || 0)));
  const wastageAdjustedMicro = roundHalfUpDivide(totalRawMicroPaise * (10_000n + recipeWastageBps), 10_000n);
  const yieldMicro = toMicroBigInt(recipe.yieldQty);
  const unitRecipeMicro = roundHalfUpDivide(wastageAdjustedMicro * MICRO_SCALE, yieldMicro);

  return {
    recipeId: recipe.recipeId,
    costStatus: 'verified',
    missingReasons: [],
    rawIngredientCostPaise: Number(roundHalfUpDivide(totalRawMicroPaise, MICRO_SCALE)),
    wastageAdjustedBatchCostPaise: Number(roundHalfUpDivide(wastageAdjustedMicro, MICRO_SCALE)),
    unitRecipeCostPaise: Number(roundHalfUpDivide(unitRecipeMicro, MICRO_SCALE)),
    yieldQty: recipe.yieldQty,
    wastagePctBps: recipe.wastagePctBps,
    lines: lineBreakdowns,
  };
}

/**
 * T412: Compute product/variant profitability safely (handles 0 selling price, tax-inclusive extraction,
 * packaging + variable costs, COST_INCOMPLETE, and low-margin alert flagging).
 */
export function calculateProductCosting(params: {
  productId: number;
  variantId?: number | null;
  name: string;
  variantLabel?: string | null;
  sellingPricePaise: number;
  packagingCostPaise: number;
  variableCostPaise: number;
  targetMarginBps: number;
  taxRateBps: number;
  taxInclusive: boolean;
  recipeCost: RecipeCostResult | null;
  hasApprovedRecipe: boolean;
}): ProductCostingAnalysis {
  const selling = Math.max(0, Math.round(params.sellingPricePaise || 0));
  const packaging = Math.max(0, Math.round(params.packagingCostPaise || 0));
  const variable = Math.max(0, Math.round(params.variableCostPaise || 0));
  const taxRateBps = Math.max(0, Math.round(params.taxRateBps || 0));
  const targetMarginBps = Math.max(0, Math.min(10000, Math.round(params.targetMarginBps ?? 6000)));
  const targetMarginPct = Number((targetMarginBps / 100).toFixed(2));

  // Net selling price = selling price excluding tax (when taxInclusive & taxRateBps > 0)
  let netSellingPricePaise = selling;
  if (params.taxInclusive && taxRateBps > 0 && selling > 0) {
    netSellingPricePaise = Number(
      roundHalfUpDivide(BigInt(selling) * 10_000n, BigInt(10_000 + taxRateBps)),
    );
  }

  if (!params.recipeCost) {
    return {
      productId: params.productId,
      variantId: params.variantId ?? null,
      name: params.name,
      variantLabel: params.variantLabel ?? null,
      costStatus: 'COST_INCOMPLETE',
      missingReasons: ['No recipe BOM configured for this item.'],
      hasApprovedRecipe: false,
      recipeId: null,
      sellingPricePaise: selling,
      netSellingPricePaise,
      taxRateBps,
      taxInclusive: params.taxInclusive,
      ingredientCostPaise: null,
      packagingCostPaise: packaging,
      variableCostPaise: variable,
      totalProductCostPaise: null,
      grossProfitPaise: null,
      foodCostPct: null,
      grossMarginPct: null,
      targetMarginBps,
      targetMarginPct,
      isLowMarginAlert: false,
    };
  }

  if (params.recipeCost.costStatus !== 'verified' || params.recipeCost.unitRecipeCostPaise == null) {
    return {
      productId: params.productId,
      variantId: params.variantId ?? null,
      name: params.name,
      variantLabel: params.variantLabel ?? null,
      costStatus: 'COST_INCOMPLETE',
      missingReasons: params.recipeCost.missingReasons,
      hasApprovedRecipe: params.hasApprovedRecipe,
      recipeId: params.recipeCost.recipeId,
      sellingPricePaise: selling,
      netSellingPricePaise,
      taxRateBps,
      taxInclusive: params.taxInclusive,
      ingredientCostPaise: null,
      packagingCostPaise: packaging,
      variableCostPaise: variable,
      totalProductCostPaise: null,
      grossProfitPaise: null,
      foodCostPct: null,
      grossMarginPct: null,
      targetMarginBps,
      targetMarginPct,
      isLowMarginAlert: false,
    };
  }

  const ingredientCostPaise = params.recipeCost.unitRecipeCostPaise;
  const totalProductCostPaise = ingredientCostPaise + packaging + variable;
  const grossProfitPaise = netSellingPricePaise - totalProductCostPaise;

  // Handle zero selling price cleanly without NaN / Infinity
  let foodCostPct: number | null = null;
  let grossMarginPct: number | null = null;
  let isLowMarginAlert = false;

  if (netSellingPricePaise > 0) {
    foodCostPct = Number(((totalProductCostPaise / netSellingPricePaise) * 100).toFixed(2));
    grossMarginPct = Number(((grossProfitPaise / netSellingPricePaise) * 100).toFixed(2));
    isLowMarginAlert = grossMarginPct < targetMarginPct;
  } else {
    // 0 selling price is safe (null percentages) and triggers alert if total cost > 0
    isLowMarginAlert = totalProductCostPaise > 0;
  }

  return {
    productId: params.productId,
    variantId: params.variantId ?? null,
    name: params.name,
    variantLabel: params.variantLabel ?? null,
    costStatus: 'verified',
    missingReasons: [],
    hasApprovedRecipe: params.hasApprovedRecipe,
    recipeId: params.recipeCost.recipeId,
    sellingPricePaise: selling,
    netSellingPricePaise,
    taxRateBps,
    taxInclusive: params.taxInclusive,
    ingredientCostPaise,
    packagingCostPaise: packaging,
    variableCostPaise: variable,
    totalProductCostPaise,
    grossProfitPaise,
    foodCostPct,
    grossMarginPct,
    targetMarginBps,
    targetMarginPct,
    isLowMarginAlert,
  };
}

/**
 * T412 & T413: Calculate combo cost & margin from component product recipe costs + combo packaging.
 */
export function calculateComboCosting(params: {
  comboId: number;
  name: string;
  regularCombinedPaise: number;
  offerPricePaise: number;
  packagingCostPaise: number;
  components: Array<{
    componentName: string;
    productId: number | null;
    quantity: number;
    unitProductCostPaise: number | null;
    costStatus: 'verified' | 'COST_INCOMPLETE';
    reason?: string;
  }>;
}): ComboCostingAnalysis {
  const missingReasons: string[] = [];
  let incomplete = params.components.length === 0;
  if (params.components.length === 0) {
    missingReasons.push('Combo has no linked components.');
  }

  let componentsTotal = 0;
  const breakdown = params.components.map((c) => {
    if (c.costStatus !== 'verified' || c.unitProductCostPaise == null) {
      incomplete = true;
      const reason = c.reason || `Component "${c.componentName}" has COST_INCOMPLETE.`;
      missingReasons.push(reason);
      return {
        componentName: c.componentName,
        productId: c.productId,
        quantity: c.quantity,
        unitCostPaise: null,
        lineCostPaise: null,
        costStatus: 'COST_INCOMPLETE' as const,
        reason,
      };
    }
    const lineCost = Math.round(c.unitProductCostPaise * Math.max(1, c.quantity));
    componentsTotal += lineCost;
    return {
      componentName: c.componentName,
      productId: c.productId,
      quantity: c.quantity,
      unitCostPaise: c.unitProductCostPaise,
      lineCostPaise: lineCost,
      costStatus: 'verified' as const,
    };
  });

  const packaging = Math.max(0, Math.round(params.packagingCostPaise || 0));
  const offer = Math.max(0, Math.round(params.offerPricePaise || 0));

  if (incomplete) {
    return {
      comboId: params.comboId,
      name: params.name,
      costStatus: 'COST_INCOMPLETE',
      missingReasons,
      regularCombinedPaise: params.regularCombinedPaise,
      offerPricePaise: offer,
      packagingCostPaise: packaging,
      componentsCostPaise: null,
      totalComboCostPaise: null,
      grossProfitPaise: null,
      foodCostPct: null,
      grossMarginPct: null,
      componentBreakdown: breakdown,
    };
  }

  const totalComboCostPaise = componentsTotal + packaging;
  const grossProfitPaise = offer - totalComboCostPaise;
  const foodCostPct = offer > 0 ? Number(((totalComboCostPaise / offer) * 100).toFixed(2)) : null;
  const grossMarginPct = offer > 0 ? Number(((grossProfitPaise / offer) * 100).toFixed(2)) : null;

  return {
    comboId: params.comboId,
    name: params.name,
    costStatus: 'verified',
    missingReasons: [],
    regularCombinedPaise: params.regularCombinedPaise,
    offerPricePaise: offer,
    packagingCostPaise: packaging,
    componentsCostPaise: componentsTotal,
    totalComboCostPaise,
    grossProfitPaise,
    foodCostPct,
    grossMarginPct,
    componentBreakdown: breakdown,
  };
}
