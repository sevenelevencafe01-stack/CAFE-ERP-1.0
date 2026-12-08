import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { asc, eq } from 'drizzle-orm';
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
  menuSections,
  preparationSops,
  productImages,
  productPrices,
  products,
  productVariants,
  rawMaterials,
  recipeIngredients,
  recipes,
  recipeVersions,
  sopSteps,
  sopVersions,
  unitConversions,
  units,
} from '../../db/schema.ts';
import { writeAuditLog } from '../../middleware/auth.ts';
import { broadcastEvent } from '../realtime.ts';
import {
  classifyDuplicateCandidate,
  type DuplicateClassification,
  type ExistingCatalogSignature,
  normalizeMenuToken,
} from './catalogSyncService.ts';

// ============================================================================
// 7/11 CAFÉ DIGITAL ERP 1.0 — ADVANCED EXCEL BULK IMPORT & EXPORT ENGINE (T405)
// - Safe ExcelJS workbook engine (zero macros, formula-injection protected)
// - Full 16-Sheet Enterprise ERP Template & Export
// - Simplified 16-Column Menu Import Template (.xlsx & .csv)
// - 11-Step Dry-Run Preview, Duplicate Detection, Error CSV & Atomic Commit
// ============================================================================

export const FULL_16_SHEET_NAMES = [
  'Instructions',
  'Menu Sections',
  'Categories',
  'Products',
  'Product Variants',
  'Product Images',
  'Raw Materials',
  'Units of Measurement',
  'Ingredients',
  'Recipe BOM',
  'Preparation SOP',
  'Add-ons',
  'Combos',
  'Branch Pricing',
  'Availability',
  'Validation Rules',
] as const;

export const SIMPLIFIED_COLUMNS = [
  'category_name',
  'subcategory_name',
  'product_code',
  'product_name',
  'variant_name',
  'portion_size',
  'regular_price',
  'selling_price',
  'food_type',
  'short_description',
  'prep_time_minutes',
  'kitchen_station',
  'is_available',
  'is_featured',
  'tags',
  'image_filename_or_url',
] as const;

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Neutralize Excel formula injection on export (OWASP CSV/Spreadsheet Formula Injection defense).
 */
export function sanitizeCellOutput(value: unknown): string | number | boolean {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const s = String(value ?? '');
  if (FORMULA_TRIGGER_RE.test(s)) {
    return `'${s}`;
  }
  return s;
}

/**
 * Sanitize incoming spreadsheet cell text and flag formula-injection attempts.
 */
export function sanitizeCellInput(value: unknown): { text: string; hadFormulaPrefix: boolean } {
  let raw = '';
  if (value && typeof value === 'object' && 'text' in (value as Record<string, unknown>)) {
    raw = String((value as Record<string, unknown>).text ?? '');
  } else if (value && typeof value === 'object' && 'result' in (value as Record<string, unknown>)) {
    raw = String((value as Record<string, unknown>).result ?? '');
  } else {
    raw = String(value ?? '');
  }
  const trimmed = raw.trim();
  if (FORMULA_TRIGGER_RE.test(trimmed)) {
    return { text: trimmed.replace(/^[=+\-@\t\r]+/, '').trim(), hadFormulaPrefix: true };
  }
  return { text: trimmed, hadFormulaPrefix: false };
}

function slugify(val: string): string {
  return val
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function styleHeaderRow(ws: ExcelJS.Worksheet) {
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF321508' }, // Deep Roast Espresso
    };
    cell.font = {
      bold: true,
      color: { argb: 'FFFFF5E9' }, // Cream White
      size: 11,
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
}

function setAutoWidths(ws: ExcelJS.Worksheet, headers: readonly string[]) {
  ws.columns = headers.map((h) => ({
    header: h,
    key: h,
    width: Math.max(16, Math.min(38, h.length + 6)),
  }));
}

/**
 * Generate the full 16-sheet ERP workbook (.xlsx) for either Template Download or Live Catalog Export.
 */
export async function generateFull16SheetWorkbook(
  storeId: number,
  mode: 'template' | 'export',
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = '7/11 Café Digital ERP 1.0';
  wb.created = new Date();

  const [
    sections,
    cats,
    prods,
    vars,
    imgs,
    mats,
    unitRows,
    convRows,
    ingRows,
    recRows,
    recVers,
    recIngs,
    sopRows,
    sopVers,
    stepRows,
    addGrpRows,
    addonRows,
    comboRows,
    comboCompRows,
    bPriceRows,
    bAvailRows,
  ] =
    mode === 'export'
      ? await Promise.all([
          db.select().from(menuSections).where(eq(menuSections.storeId, storeId)).orderBy(asc(menuSections.displayOrder)),
          db.select().from(categories).where(eq(categories.storeId, storeId)).orderBy(asc(categories.displayOrder)),
          db.select().from(products).where(eq(products.storeId, storeId)).orderBy(asc(products.displayOrder)),
          db.select().from(productVariants).orderBy(asc(productVariants.displayOrder)),
          db.select().from(productImages).orderBy(asc(productImages.sortOrder)),
          db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)).orderBy(asc(rawMaterials.name)),
          db.select().from(units).orderBy(asc(units.code)),
          db.select().from(unitConversions),
          db.select().from(ingredients).where(eq(ingredients.storeId, storeId)).orderBy(asc(ingredients.name)),
          db.select().from(recipes).where(eq(recipes.storeId, storeId)).orderBy(asc(recipes.name)),
          db.select().from(recipeVersions),
          db.select().from(recipeIngredients),
          db.select().from(preparationSops).where(eq(preparationSops.storeId, storeId)),
          db.select().from(sopVersions),
          db.select().from(sopSteps).orderBy(asc(sopSteps.stepNumber)),
          db.select().from(addonGroups).where(eq(addonGroups.storeId, storeId)),
          db.select().from(addons),
          db.select().from(combos).where(eq(combos.storeId, storeId)).orderBy(asc(combos.displayOrder)),
          db.select().from(comboComponents),
          db.select().from(branchPrices).where(eq(branchPrices.storeId, storeId)),
          db.select().from(branchProductAvailability).where(eq(branchProductAvailability.storeId, storeId)),
        ])
      : [
          await db.select().from(menuSections).where(eq(menuSections.storeId, storeId)).orderBy(asc(menuSections.displayOrder)),
          [],
          [],
          [],
          [],
          [],
          await db.select().from(units).orderBy(asc(units.code)),
          await db.select().from(unitConversions),
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
        ];

  const catMap = new Map(cats.map((c) => [c.id, c]));
  const prodMap = new Map(prods.map((p) => [p.id, p]));
  const varMap = new Map(vars.map((v) => [v.id, v]));
  const unitMap = new Map(unitRows.map((u) => [u.id, u]));
  const matMap = new Map(mats.map((m) => [m.id, m]));
  const secMap = new Map(sections.map((s) => [s.id, s]));

  // 1. Instructions
  const wsInst = wb.addWorksheet('Instructions');
  setAutoWidths(wsInst, ['Section', 'Guideline', 'Notes']);
  styleHeaderRow(wsInst);
  wsInst.addRows([
    ['Workbook Overview', '7/11 Café Digital ERP 1.0 — 16-Sheet Central Menu & BOM Master Workbook', `Mode: ${mode.toUpperCase()}`],
    ['Currency & Prices', 'Enter prices in INR (e.g. 120 or 120.50). System converts to integer paise safely.', 'Never enter negative prices.'],
    ['Variants / Portions', 'Use Product Variants sheet for Half/Full or Small/Medium/Large. Full is NOT auto-computed as 2x Half.', 'Each variant must have its own explicit price.'],
    ['Duplicate Safety', 'Import always runs Dry-Run Preview first and classifies duplicates before atomic DB commit.', 'Existing historical orders are never altered.'],
    ['Formula Safety', 'Cells starting with =, +, -, @ are rejected/sanitized to prevent spreadsheet formula injection.', 'Plain values only.'],
    ['Recipes & SOPs', 'Imported Recipes and SOPs always start as DRAFT until reviewed & approved by Owner/Supervisor.', 'No unapproved recipe triggers live stock deduction.'],
  ]);

  // 2. Menu Sections
  const wsSec = wb.addWorksheet('Menu Sections');
  setAutoWidths(wsSec, ['code', 'name', 'description', 'display_order', 'is_active']);
  styleHeaderRow(wsSec);
  for (const s of sections) {
    wsSec.addRow([sanitizeCellOutput(s.code), sanitizeCellOutput(s.name), sanitizeCellOutput(s.description || ''), s.displayOrder, s.isActive]);
  }

  // 3. Categories
  const wsCat = wb.addWorksheet('Categories');
  setAutoWidths(wsCat, ['code', 'name', 'slug', 'menu_section_code', 'parent_category_name', 'kitchen_station', 'display_order', 'is_active', 'available_dine_in', 'available_takeaway', 'available_delivery']);
  styleHeaderRow(wsCat);
  for (const c of cats) {
    wsCat.addRow([
      sanitizeCellOutput(c.code || ''),
      sanitizeCellOutput(c.name),
      sanitizeCellOutput(c.slug),
      sanitizeCellOutput(c.menuSectionId ? secMap.get(c.menuSectionId)?.code || c.menuGroup : c.menuGroup),
      sanitizeCellOutput(c.parentId ? catMap.get(c.parentId)?.name || '' : ''),
      sanitizeCellOutput(c.kitchenStation || 'main_kitchen'),
      c.displayOrder,
      c.isActive,
      c.availableDineIn,
      c.availableTakeaway,
      c.availableDelivery,
    ]);
  }

  // 4. Products
  const wsProd = wb.addWorksheet('Products');
  setAutoWidths(wsProd, [
    'product_code',
    'sku',
    'barcode',
    'product_name',
    'display_name',
    'category_name',
    'product_type',
    'food_type',
    'spice_level',
    'kitchen_station',
    'regular_price',
    'selling_price',
    'packaging_cost',
    'variable_cost',
    'target_margin_pct',
    'prep_time_minutes',
    'is_available',
    'is_featured',
    'is_active',
    'short_description',
    'tags',
    'image_url',
  ]);
  styleHeaderRow(wsProd);
  for (const p of prods) {
    wsProd.addRow([
      sanitizeCellOutput(p.productCode || p.sku),
      sanitizeCellOutput(p.sku),
      sanitizeCellOutput(p.barcode || ''),
      sanitizeCellOutput(p.name),
      sanitizeCellOutput(p.displayName || p.name),
      sanitizeCellOutput(catMap.get(p.categoryId)?.name || ''),
      sanitizeCellOutput(p.productType || 'standard'),
      sanitizeCellOutput(p.dietary),
      sanitizeCellOutput(p.spiceLevel || 'none'),
      sanitizeCellOutput(p.kitchenStation || 'main_kitchen'),
      Number((p.regularPricePaise / 100).toFixed(2)),
      Number((p.sellingPricePaise / 100).toFixed(2)),
      Number((p.packagingCostPaise / 100).toFixed(2)),
      Number((p.variableCostPaise / 100).toFixed(2)),
      Number((p.targetMarginBps / 100).toFixed(2)),
      p.prepTimeMins ?? '',
      p.isAvailable,
      p.isFeatured,
      p.isActive,
      sanitizeCellOutput(p.description || ''),
      sanitizeCellOutput(Array.isArray(p.tagsJson) ? (p.tagsJson as string[]).join(', ') : ''),
      sanitizeCellOutput(p.primaryImageUrl || ''),
    ]);
  }

  // 5. Product Variants
  const wsVar = wb.addWorksheet('Product Variants');
  setAutoWidths(wsVar, ['product_sku', 'product_name', 'variant_label', 'variant_sku', 'portion_qty', 'measurement_unit', 'selling_price', 'dine_in_price', 'takeaway_price', 'delivery_price', 'prep_time_minutes', 'is_default', 'is_available', 'display_order']);
  styleHeaderRow(wsVar);
  for (const v of vars) {
    const p = prodMap.get(v.productId);
    if (!p) continue;
    wsVar.addRow([
      sanitizeCellOutput(p.sku),
      sanitizeCellOutput(p.name),
      sanitizeCellOutput(v.label),
      sanitizeCellOutput(v.sku || ''),
      v.portionQty ?? '',
      sanitizeCellOutput(v.measurementUnit || ''),
      Number((v.pricePaise / 100).toFixed(2)),
      v.dineInPricePaise != null ? Number((v.dineInPricePaise / 100).toFixed(2)) : '',
      v.takeawayPricePaise != null ? Number((v.takeawayPricePaise / 100).toFixed(2)) : '',
      v.deliveryPricePaise != null ? Number((v.deliveryPricePaise / 100).toFixed(2)) : '',
      v.prepTimeMins ?? '',
      v.isDefault,
      v.isAvailable,
      v.displayOrder,
    ]);
  }

  // 6. Product Images
  const wsImg = wb.addWorksheet('Product Images');
  setAutoWidths(wsImg, ['product_sku', 'product_name', 'image_url', 'alt_text', 'sort_order', 'is_primary']);
  styleHeaderRow(wsImg);
  for (const img of imgs) {
    const p = prodMap.get(img.productId);
    if (!p) continue;
    wsImg.addRow([
      sanitizeCellOutput(p.sku),
      sanitizeCellOutput(p.name),
      sanitizeCellOutput(img.imageUrl),
      sanitizeCellOutput(img.altText || p.name),
      img.sortOrder,
      img.isPrimary,
    ]);
  }

  // 7. Raw Materials
  const wsRm = wb.addWorksheet('Raw Materials');
  setAutoWidths(wsRm, ['code', 'name', 'category', 'purchase_unit', 'consumption_unit', 'conversion_factor', 'purchase_rate_inr', 'wastage_pct', 'min_stock', 'reorder_level', 'storage_location', 'shelf_life_days', 'is_active']);
  styleHeaderRow(wsRm);
  for (const m of mats) {
    wsRm.addRow([
      sanitizeCellOutput(m.code),
      sanitizeCellOutput(m.name),
      sanitizeCellOutput(m.category),
      sanitizeCellOutput(unitMap.get(m.purchaseUnitId)?.code || ''),
      sanitizeCellOutput(unitMap.get(m.consumptionUnitId)?.code || ''),
      m.conversionFactor,
      Number((m.purchaseRatePaise / 100).toFixed(2)),
      Number((m.wastageAllowanceBps / 100).toFixed(2)),
      m.minStockQty,
      m.reorderLevelQty,
      sanitizeCellOutput(m.storageLocation || ''),
      m.shelfLifeDays ?? '',
      m.isActive,
    ]);
  }

  // 8. Units of Measurement
  const wsUom = wb.addWorksheet('Units of Measurement');
  setAutoWidths(wsUom, ['unit_code', 'unit_name', 'unit_type', 'converts_to', 'multiplier']);
  styleHeaderRow(wsUom);
  for (const u of unitRows) {
    const convs = convRows.filter((c) => c.fromUnitId === u.id);
    if (convs.length === 0) {
      wsUom.addRow([sanitizeCellOutput(u.code), sanitizeCellOutput(u.name), sanitizeCellOutput(u.unitType), '', '']);
    } else {
      for (const c of convs) {
        wsUom.addRow([
          sanitizeCellOutput(u.code),
          sanitizeCellOutput(u.name),
          sanitizeCellOutput(u.unitType),
          sanitizeCellOutput(unitMap.get(c.toUnitId)?.code || ''),
          c.multiplier,
        ]);
      }
    }
  }

  // 9. Ingredients
  const wsIng = wb.addWorksheet('Ingredients');
  setAutoWidths(wsIng, ['code', 'name', 'customer_facing_name', 'category', 'raw_material_code', 'default_unit', 'dietary', 'allergens', 'approval_status']);
  styleHeaderRow(wsIng);
  for (const i of ingRows) {
    wsIng.addRow([
      sanitizeCellOutput(i.code),
      sanitizeCellOutput(i.name),
      sanitizeCellOutput(i.customerFacingName || ''),
      sanitizeCellOutput(i.category),
      sanitizeCellOutput(i.rawMaterialId ? matMap.get(i.rawMaterialId)?.code || '' : ''),
      sanitizeCellOutput(i.defaultUnitId ? unitMap.get(i.defaultUnitId)?.code || '' : ''),
      sanitizeCellOutput(i.dietary),
      sanitizeCellOutput(Array.isArray(i.allergensJson) ? (i.allergensJson as string[]).join(', ') : ''),
      sanitizeCellOutput(i.approvalStatus),
    ]);
  }

  // 10. Recipe BOM
  const wsBom = wb.addWorksheet('Recipe BOM');
  setAutoWidths(wsBom, ['recipe_code', 'recipe_name', 'product_sku', 'recipe_type', 'yield_qty', 'wastage_pct', 'status', 'raw_material_code', 'quantity', 'unit_code', 'prep_stage']);
  styleHeaderRow(wsBom);
  for (const r of recRows) {
    const p = r.productId ? prodMap.get(r.productId) : null;
    const ver = recVers.find((v) => v.id === r.activeVersionId) || recVers.find((v) => v.recipeId === r.id);
    const lines = ver ? recIngs.filter((ri) => ri.recipeVersionId === ver.id) : [];
    for (const l of lines) {
      wsBom.addRow([
        sanitizeCellOutput(r.code || `RCP-${r.id}`),
        sanitizeCellOutput(r.name),
        sanitizeCellOutput(p?.sku || ''),
        sanitizeCellOutput(r.recipeType),
        r.yieldQty,
        Number((r.wastagePctBps / 100).toFixed(2)),
        sanitizeCellOutput(r.status),
        sanitizeCellOutput(l.rawMaterialId ? matMap.get(l.rawMaterialId)?.code || '' : ''),
        l.quantity,
        sanitizeCellOutput(unitMap.get(l.unitId)?.code || ''),
        sanitizeCellOutput(l.prepStage || ''),
      ]);
    }
  }

  // 11. Preparation SOP
  const wsSop = wb.addWorksheet('Preparation SOP');
  setAutoWidths(wsSop, ['sop_code', 'title', 'product_sku', 'kitchen_station', 'status', 'step_number', 'step_title', 'step_description', 'duration_secs', 'equipment', 'quality_checkpoint']);
  styleHeaderRow(wsSop);
  for (const sop of sopRows) {
    const p = sop.productId ? prodMap.get(sop.productId) : null;
    const ver = sopVers.find((v) => v.id === sop.currentVersionId) || sopVers.find((v) => v.sopId === sop.id);
    const steps = ver ? stepRows.filter((s) => s.sopVersionId === ver.id) : [];
    for (const st of steps) {
      wsSop.addRow([
        sanitizeCellOutput(sop.code),
        sanitizeCellOutput(sop.title),
        sanitizeCellOutput(p?.sku || ''),
        sanitizeCellOutput(sop.kitchenStation),
        sanitizeCellOutput(sop.status),
        st.stepNumber,
        sanitizeCellOutput(st.title),
        sanitizeCellOutput(st.description),
        st.durationSecs ?? '',
        sanitizeCellOutput(st.equipment || ''),
        sanitizeCellOutput(st.qualityCheckpoint || ''),
      ]);
    }
  }

  // 12. Add-ons
  const wsAdd = wb.addWorksheet('Add-ons');
  setAutoWidths(wsAdd, ['group_name', 'min_select', 'max_select', 'is_required', 'addon_name', 'price_inr', 'dietary', 'is_active']);
  styleHeaderRow(wsAdd);
  for (const g of addGrpRows) {
    const items = addonRows.filter((a) => a.addonGroupId === g.id);
    for (const a of items) {
      wsAdd.addRow([
        sanitizeCellOutput(g.name),
        g.minSelect,
        g.maxSelect,
        g.isRequired,
        sanitizeCellOutput(a.name),
        Number((a.pricePaise / 100).toFixed(2)),
        sanitizeCellOutput(a.dietary),
        a.isActive,
      ]);
    }
  }

  // 13. Combos
  const wsCombo = wb.addWorksheet('Combos');
  setAutoWidths(wsCombo, ['combo_code', 'combo_name', 'combo_type', 'regular_combined_inr', 'offer_price_inr', 'packaging_cost_inr', 'component_name', 'component_qty', 'is_required', 'is_available']);
  styleHeaderRow(wsCombo);
  for (const c of comboRows) {
    const comps = comboCompRows.filter((cc) => cc.comboId === c.id);
    if (comps.length === 0) {
      wsCombo.addRow([
        sanitizeCellOutput(c.code || `CMB-${c.id}`),
        sanitizeCellOutput(c.name),
        sanitizeCellOutput(c.comboType),
        Number((c.regularCombinedPaise / 100).toFixed(2)),
        Number((c.offerPricePaise / 100).toFixed(2)),
        Number((c.packagingCostPaise / 100).toFixed(2)),
        '',
        '',
        true,
        c.isAvailable,
      ]);
    } else {
      for (const comp of comps) {
        wsCombo.addRow([
          sanitizeCellOutput(c.code || `CMB-${c.id}`),
          sanitizeCellOutput(c.name),
          sanitizeCellOutput(c.comboType),
          Number((c.regularCombinedPaise / 100).toFixed(2)),
          Number((c.offerPricePaise / 100).toFixed(2)),
          Number((c.packagingCostPaise / 100).toFixed(2)),
          sanitizeCellOutput(comp.componentName),
          comp.quantity,
          comp.isRequired,
          c.isAvailable,
        ]);
      }
    }
  }

  // 14. Branch Pricing
  const wsBp = wb.addWorksheet('Branch Pricing');
  setAutoWidths(wsBp, ['store_id', 'product_sku', 'variant_label', 'channel', 'regular_price_inr', 'selling_price_inr', 'effective_from', 'effective_to', 'is_active']);
  styleHeaderRow(wsBp);
  for (const bp of bPriceRows) {
    const p = prodMap.get(bp.productId);
    const v = bp.variantId ? varMap.get(bp.variantId) : null;
    wsBp.addRow([
      bp.storeId,
      sanitizeCellOutput(p?.sku || ''),
      sanitizeCellOutput(v?.label || ''),
      sanitizeCellOutput(bp.channel),
      Number((bp.regularPricePaise / 100).toFixed(2)),
      Number((bp.sellingPricePaise / 100).toFixed(2)),
      bp.effectiveFrom.toISOString(),
      bp.effectiveTo ? bp.effectiveTo.toISOString() : '',
      bp.isActive,
    ]);
  }

  // 15. Availability
  const wsAvail = wb.addWorksheet('Availability');
  setAutoWidths(wsAvail, ['store_id', 'product_sku', 'is_visible', 'is_available', 'is_out_of_stock', 'dine_in', 'takeaway', 'delivery', 'pos', 'kiosk', 'online']);
  styleHeaderRow(wsAvail);
  for (const av of bAvailRows) {
    const p = prodMap.get(av.productId);
    wsAvail.addRow([
      av.storeId,
      sanitizeCellOutput(p?.sku || ''),
      av.isVisible,
      av.isAvailable,
      av.isOutOfStock,
      av.availableDineIn,
      av.availableTakeaway,
      av.availableDelivery,
      av.availablePos,
      av.availableKiosk,
      av.availableOnline,
    ]);
  }

  // 16. Validation Rules
  const wsVal = wb.addWorksheet('Validation Rules');
  setAutoWidths(wsVal, ['Field', 'Allowed Values / Rule', 'Required']);
  styleHeaderRow(wsVal);
  wsVal.addRows([
    ['food_type', 'veg | non-veg | egg | unknown', 'Yes'],
    ['product_type', 'standard | variant_parent | combo | beverage | addon_only', 'No (default: standard)'],
    ['spice_level', 'none | mild | medium | spicy | extra_spicy', 'No (default: none)'],
    ['kitchen_station', 'main_kitchen | chinese_wok | beverage_bar | grill_sandwich | biryani_counter | cold_counter', 'No (default: main_kitchen)'],
    ['regular_price / selling_price', 'Numeric INR >= 0; selling_price <= regular_price recommended', 'Yes'],
    ['is_available / is_featured', 'true | false | yes | no | 1 | 0', 'No (default: true / false)'],
    ['channel', 'all | dine_in | takeaway | delivery', 'No (default: all)'],
    ['recipe_status / sop_status', 'draft | under_review | approved | active | archived (imports always start as draft)', 'Auto'],
  ]);

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Generate the Simplified 16-Column Menu Import Template (.xlsx or .csv).
 */
export async function generateSimplifiedTemplate(
  format: 'xlsx' | 'csv',
): Promise<Buffer> {
  const sampleRow = [
    'Burgers',
    '',
    'BRG-SAMPLE-01',
    'Sample Paneer Crunch Burger',
    '',
    '1 pc',
    150,
    140,
    'veg',
    'Example row — replace with real menu items before importing.',
    12,
    'grill_sandwich',
    'true',
    'false',
    'bestseller, cafe',
    '/assets/images/food/burgers.jpg',
  ];

  if (format === 'csv') {
    const csvEscape = (v: unknown) => `"${String(sanitizeCellOutput(v)).replace(/"/g, '""')}"`;
    const lines = [
      SIMPLIFIED_COLUMNS.join(','),
      sampleRow.map(csvEscape).join(','),
    ];
    return Buffer.from(lines.join('\n'), 'utf-8');
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = '7/11 Café Digital ERP 1.0';
  const ws = wb.addWorksheet('Menu Import');
  setAutoWidths(ws, SIMPLIFIED_COLUMNS);
  styleHeaderRow(ws);
  ws.addRow(sampleRow);
  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

// ============================================================================
// PARSING, VALIDATION, DRY-RUN PREVIEW & ATOMIC COMMIT
// ============================================================================

export interface ParsedImportRow {
  rowNumber: number;
  sheetName: string;
  categoryName: string;
  subcategoryName: string;
  productCode: string;
  productName: string;
  variantName: string;
  portionSize: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  foodType: string;
  shortDescription: string;
  prepTimeMins: number | null;
  kitchenStation: string;
  isAvailable: boolean;
  isFeatured: boolean;
  tags: string[];
  imageUrl: string;
  errors: Array<{ field: string; message: string; rawValue?: string }>;
  warnings: Array<{ field: string; message: string }>;
  duplicate: {
    classification: DuplicateClassification;
    matchedProductId: number | null;
    matchedProductName: string | null;
    matchedVariantId: number | null;
    reason: string;
    recommendedAction: 'skip' | 'update' | 'create_new' | 'add_variant' | 'owner_review';
  };
  diff?: {
    beforePricePaise?: number;
    afterPricePaise?: number;
    beforeCategory?: string;
    afterCategory?: string;
  };
}

function parseBool(raw: string, fallback: boolean): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (['true', 'yes', 'y', '1', 'active', 'available'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'inactive', 'unavailable'].includes(s)) return false;
  return fallback;
}

function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i++;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) lines.push(row);
      row = [];
      cell = '';
    } else if (ch === '\r') {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) lines.push(row);

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

export async function parseAndPreviewImport(params: {
  storeId: number;
  userId: number;
  fileName: string;
  buffer: Buffer;
  sheetName?: string;
  columnMapping?: Record<string, string>;
}) {
  const { storeId, userId, fileName, buffer, sheetName, columnMapping } = params;
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_IMPORT_BYTES) {
    throw new Error('File exceeds maximum allowed size of 10 MB.');
  }

  const ext = fileName.toLowerCase().split('.').pop() || '';
  if (ext === 'xlsm' || ext === 'xlsb') {
    throw new Error('Macro-enabled Excel files (.xlsm/.xlsb) are blocked for security. Please upload .xlsx or .csv.');
  }
  if (!['xlsx', 'csv'].includes(ext)) {
    throw new Error('Unsupported file format. Only .xlsx and .csv files are allowed.');
  }

  let rawRows: Array<Record<string, unknown>> = [];
  let detectedSheets: string[] = [];
  let selectedSheet = sheetName || 'CSV';
  let detectedHeaders: string[] = [];

  if (ext === 'xlsx') {
    // Verify ZIP magic bytes (PK\x03\x04) so spoofed files fail fast
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error('Invalid .xlsx file signature. Please upload a genuine Excel .xlsx workbook.');
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<ExcelJS.Xlsx['load']>[0]);
    detectedSheets = wb.worksheets.map((w) => w.name);
    const targetSheet =
      (sheetName && wb.getWorksheet(sheetName)) ||
      wb.getWorksheet('Products') ||
      wb.getWorksheet('Menu Import') ||
      wb.worksheets.find((w) => w.name !== 'Instructions' && w.rowCount > 1) ||
      wb.worksheets[0];

    if (!targetSheet) {
      throw new Error('Workbook contains no readable worksheets.');
    }
    selectedSheet = targetSheet.name;

    const headerRow = targetSheet.getRow(1);
    const colToHeader = new Map<number, string>();
    headerRow.eachCell((cell, colNumber) => {
      const h = sanitizeCellInput(cell.value).text.toLowerCase().replace(/\s+/g, '_');
      if (h) {
        colToHeader.set(colNumber, h);
        detectedHeaders.push(h);
      }
    });

    targetSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const rec: Record<string, unknown> = {};
      let hasData = false;
      colToHeader.forEach((header, colNumber) => {
        const val = row.getCell(colNumber).value;
        if (val != null && String(val).trim() !== '') hasData = true;
        rec[header] = val;
      });
      if (hasData) {
        rec.__rowNumber = rowNumber;
        rawRows.push(rec);
      }
    });
  } else {
    const csvText = buffer.toString('utf-8');
    const parsed = parseCsvRows(csvText);
    detectedSheets = ['CSV'];
    selectedSheet = 'CSV';
    if (parsed.length > 0) {
      detectedHeaders = Object.keys(parsed[0]);
    }
    rawRows = parsed.map((r, idx) => ({ ...r, __rowNumber: idx + 2 }));
  }

  // Load current DB catalog for duplicate classification & diffs
  const [catRows, prodRows, varRows] = await Promise.all([
    db.select().from(categories).where(eq(categories.storeId, storeId)),
    db.select().from(products).where(eq(products.storeId, storeId)),
    db.select().from(productVariants),
  ]);
  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const existingSignatures: ExistingCatalogSignature[] = prodRows
    .filter((p) => !p.isArchived)
    .map((p) => ({
      id: p.id,
      productCode: p.productCode,
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId,
      categoryName: catMap.get(p.categoryId)?.name ?? '',
      sellingPricePaise: p.sellingPricePaise,
      variants: varRows
        .filter((v) => v.productId === p.id && v.isActive)
        .map((v) => ({ id: v.id, label: v.label, pricePaise: v.pricePaise })),
    }));

  const getField = (row: Record<string, unknown>, targetKey: string, aliases: string[] = []) => {
    const mapped = columnMapping?.[targetKey];
    if (mapped && row[mapped] !== undefined) return row[mapped];
    if (row[targetKey] !== undefined) return row[targetKey];
    for (const alias of aliases) {
      if (row[alias] !== undefined) return row[alias];
    }
    return '';
  };

  const parsedRows: ParsedImportRow[] = [];
  const validationErrorsToPersist: Array<{
    sheetName: string;
    rowNumber: number;
    fieldName: string;
    severity: 'error' | 'warning' | 'conflict';
    message: string;
    rawValue?: string;
  }> = [];

  const seenInFileKeys = new Set<string>();
  const ALLOWED_FOOD_TYPES = new Set(['veg', 'non-veg', 'egg', 'unknown']);

  for (let idx = 0; idx < rawRows.length; idx++) {
    const r = rawRows[idx];
    const rowNumber = Number(r.__rowNumber || idx + 2);
    const errors: Array<{ field: string; message: string; rawValue?: string }> = [];
    const warnings: Array<{ field: string; message: string }> = [];

    const readSafe = (field: string, aliases: string[] = []) => {
      const rawVal = getField(r, field, aliases);
      const { text, hadFormulaPrefix } = sanitizeCellInput(rawVal);
      if (hadFormulaPrefix) {
        warnings.push({
          field,
          message: `Formula-like prefix stripped from "${field}" for spreadsheet security.`,
        });
        validationErrorsToPersist.push({
          sheetName: selectedSheet,
          rowNumber,
          fieldName: field,
          severity: 'warning',
          message: `Formula prefix sanitized in column "${field}".`,
          rawValue: String(rawVal ?? '').slice(0, 120),
        });
      }
      return text;
    };

    const categoryName = readSafe('category_name', ['category']);
    const subcategoryName = readSafe('subcategory_name', ['subcategory']);
    const productCode = readSafe('product_code', ['sku', 'code']);
    const productName = readSafe('product_name', ['name', 'item_name']);
    const variantName = readSafe('variant_name', ['variant', 'variant_label']);
    const portionSize = readSafe('portion_size', ['portion', 'size']);
    const regRaw = readSafe('regular_price', ['mrp', 'price']);
    const sellRaw = readSafe('selling_price', ['price', 'offer_price']);
    const foodTypeRaw = readSafe('food_type', ['dietary', 'veg_nonveg']).toLowerCase() || 'unknown';
    const shortDescription = readSafe('short_description', ['description']);
    const prepRaw = readSafe('prep_time_minutes', ['prep_time_mins', 'prep_time']);
    const kitchenStation = readSafe('kitchen_station', ['station']) || 'main_kitchen';
    const availRaw = readSafe('is_available', ['available']);
    const featRaw = readSafe('is_featured', ['featured']);
    const tagsRaw = readSafe('tags');
    const imageUrl = readSafe('image_filename_or_url', ['image_url', 'image']);

    if (!categoryName) {
      errors.push({ field: 'category_name', message: 'Category name is required.' });
    }
    if (!productName) {
      errors.push({ field: 'product_name', message: 'Product name is required.' });
    }

    const sellNum = Number(sellRaw || regRaw);
    const regNum = Number(regRaw || sellRaw);
    if (!Number.isFinite(sellNum) || sellNum < 0) {
      errors.push({
        field: 'selling_price',
        message: 'Selling price must be a non-negative number in INR.',
        rawValue: sellRaw,
      });
    }
    if (!Number.isFinite(regNum) || regNum < 0) {
      errors.push({
        field: 'regular_price',
        message: 'Regular price must be a non-negative number in INR.',
        rawValue: regRaw,
      });
    }

    const foodTypeNormalized =
      foodTypeRaw === 'nonveg' || foodTypeRaw === 'non veg'
        ? 'non-veg'
        : ALLOWED_FOOD_TYPES.has(foodTypeRaw)
          ? foodTypeRaw
          : 'unknown';
    if (foodTypeRaw && !ALLOWED_FOOD_TYPES.has(foodTypeNormalized)) {
      warnings.push({
        field: 'food_type',
        message: `Unrecognized food_type "${foodTypeRaw}" defaulted to "unknown".`,
      });
    }

    const prepTimeMins = prepRaw ? Math.max(0, Math.round(Number(prepRaw))) : null;
    if (prepRaw && (Number.isNaN(Number(prepRaw)) || Number(prepRaw) < 0)) {
      errors.push({ field: 'prep_time_minutes', message: 'Prep time must be a positive integer.', rawValue: prepRaw });
    }

    const sellingPricePaise = Number.isFinite(sellNum) && sellNum >= 0 ? Math.round(sellNum * 100) : 0;
    const regularPricePaise =
      Number.isFinite(regNum) && regNum >= 0 ? Math.max(sellingPricePaise, Math.round(regNum * 100)) : sellingPricePaise;

    // In-file duplicate check
    const fileKey = `${normalizeMenuToken(categoryName)}::${normalizeMenuToken(productName)}::${normalizeMenuToken(variantName || portionSize)}`;
    if (productName && seenInFileKeys.has(fileKey)) {
      warnings.push({
        field: 'product_name',
        message: 'Duplicate row detected within the uploaded file itself.',
      });
    }
    seenInFileKeys.add(fileKey);

    const duplicate = classifyDuplicateCandidate(
      {
        productCode: productCode || null,
        sku: productCode || null,
        name: productName,
        categoryName,
        variantName: variantName || null,
        portionSize: portionSize || null,
        sellingPricePaise,
      },
      existingSignatures,
    );

    const matchedProd = duplicate.matchedProductId
      ? existingSignatures.find((e) => e.id === duplicate.matchedProductId)
      : null;

    if (duplicate.classification === 'conflicting_record' || duplicate.classification === 'possible_duplicate') {
      validationErrorsToPersist.push({
        sheetName: selectedSheet,
        rowNumber,
        fieldName: 'product_name',
        severity: 'conflict',
        message: `[${duplicate.classification}] ${duplicate.reason}`,
        rawValue: productName,
      });
    }

    for (const err of errors) {
      validationErrorsToPersist.push({
        sheetName: selectedSheet,
        rowNumber,
        fieldName: err.field,
        severity: 'error',
        message: err.message,
        rawValue: err.rawValue,
      });
    }

    parsedRows.push({
      rowNumber,
      sheetName: selectedSheet,
      categoryName,
      subcategoryName,
      productCode,
      productName,
      variantName,
      portionSize,
      regularPricePaise,
      sellingPricePaise,
      foodType: foodTypeNormalized,
      shortDescription,
      prepTimeMins,
      kitchenStation,
      isAvailable: parseBool(availRaw, true),
      isFeatured: parseBool(featRaw, false),
      tags: tagsRaw
        ? tagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      imageUrl,
      errors,
      warnings,
      duplicate,
      diff: matchedProd
        ? {
            beforePricePaise: matchedProd.sellingPricePaise,
            afterPricePaise: sellingPricePaise,
            beforeCategory: matchedProd.categoryName,
            afterCategory: categoryName,
          }
        : undefined,
    });
  }

  const validRows = parsedRows.filter((r) => r.errors.length === 0).length;
  const errorCount = parsedRows.filter((r) => r.errors.length > 0).length;
  const duplicateCount = parsedRows.filter((r) =>
    ['exact_duplicate', 'possible_duplicate', 'conflicting_record'].includes(r.duplicate.classification),
  ).length;

  const batchCode = `IMP-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
  const [batch] = await db
    .insert(importBatches)
    .values({
      storeId,
      batchCode,
      fileName: fileName.slice(0, 180),
      templateType: detectedSheets.length >= 10 ? 'full_16_sheet' : 'simplified',
      status: 'previewed',
      totalRows: parsedRows.length,
      validRows,
      errorCount,
      duplicateCount,
      previewPayloadJson: {
        selectedSheet,
        detectedSheets,
        detectedHeaders,
        rows: parsedRows,
      },
      createdBy: userId,
    })
    .returning();

  if (validationErrorsToPersist.length > 0) {
    await db.insert(importValidationErrors).values(
      validationErrorsToPersist.map((ve) => ({
        batchId: batch.id,
        sheetName: ve.sheetName,
        rowNumber: ve.rowNumber,
        fieldName: ve.fieldName,
        severity: ve.severity,
        message: ve.message,
        rawValue: ve.rawValue ?? null,
      })),
    );
  }

  return {
    batch,
    selectedSheet,
    detectedSheets,
    detectedHeaders,
    summary: {
      totalRows: parsedRows.length,
      validRows,
      errorCount,
      duplicateCount,
      newProducts: parsedRows.filter(
        (r) => r.errors.length === 0 && r.duplicate.classification === 'different_valid_product',
      ).length,
      newVariants: parsedRows.filter(
        (r) => r.errors.length === 0 && r.duplicate.classification === 'different_valid_variant',
      ).length,
      exactDuplicates: parsedRows.filter((r) => r.duplicate.classification === 'exact_duplicate').length,
      possibleDuplicates: parsedRows.filter((r) => r.duplicate.classification === 'possible_duplicate').length,
      conflicts: parsedRows.filter((r) => r.duplicate.classification === 'conflicting_record').length,
    },
    rows: parsedRows,
  };
}

export type ImportRowAction = 'skip' | 'create_new' | 'update' | 'add_variant';

/**
 * Atomic PostgreSQL transaction commit for a previewed Import Batch (T405).
 */
export async function commitImportBatch(params: {
  storeId: number;
  userId: number;
  userEmail: string;
  batchId: number;
  rowActions?: Record<string, ImportRowAction>;
  ipAddress?: string;
}) {
  const { storeId, userId, userEmail, batchId, rowActions = {}, ipAddress } = params;
  const [batch] = await db.select().from(importBatches).where(eq(importBatches.id, batchId));
  if (!batch || batch.storeId !== storeId) {
    throw new Error('Import batch not found.');
  }
  if (batch.status === 'committed') {
    throw new Error('This import batch has already been committed.');
  }

  const payload = batch.previewPayloadJson as { rows?: ParsedImportRow[] } | null;
  const rows = payload?.rows ?? [];

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const diffItems: Array<{ rowNumber: number; action: string; name: string; id?: number }> = [];

  await db.transaction(async (tx) => {
    const existingCats = await tx.select().from(categories).where(eq(categories.storeId, storeId));
    const catByName = new Map(existingCats.map((c) => [normalizeMenuToken(c.name), c]));

    for (const row of rows) {
      if (row.errors.length > 0) {
        skippedCount++;
        continue;
      }

      const defaultAction: ImportRowAction =
        row.duplicate.recommendedAction === 'owner_review'
          ? 'skip'
          : row.duplicate.recommendedAction;
      const action: ImportRowAction = rowActions[String(row.rowNumber)] || defaultAction;

      if (action === 'skip') {
        skippedCount++;
        continue;
      }

      // Ensure category exists
      const normCat = normalizeMenuToken(row.categoryName);
      let cat = catByName.get(normCat);
      if (!cat) {
        const slug = `${slugify(row.categoryName)}-${crypto.randomBytes(2).toString('hex')}`;
        const [newCat] = await tx
          .insert(categories)
          .values({
            storeId,
            name: row.categoryName,
            slug,
            menuGroup: 'cafe',
            kitchenStation: row.kitchenStation || 'main_kitchen',
            displayOrder: existingCats.length + 10,
            isActive: true,
          })
          .returning();
        cat = newCat;
        catByName.set(normCat, newCat);
      }

      if (action === 'update' && row.duplicate.matchedProductId) {
        if (row.duplicate.matchedVariantId) {
          await tx
            .update(productVariants)
            .set({
              pricePaise: row.sellingPricePaise,
              isAvailable: row.isAvailable,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, row.duplicate.matchedVariantId));
          await tx.insert(productPrices).values({
            productId: row.duplicate.matchedProductId,
            variantId: row.duplicate.matchedVariantId,
            channel: 'all',
            regularPricePaise: row.regularPricePaise,
            sellingPricePaise: row.sellingPricePaise,
            changedBy: userId,
          });
        } else {
          await tx
            .update(products)
            .set({
              regularPricePaise: row.regularPricePaise,
              sellingPricePaise: row.sellingPricePaise,
              description: row.shortDescription || undefined,
              dietary: row.foodType,
              prepTimeMins: row.prepTimeMins ?? undefined,
              kitchenStation: row.kitchenStation || undefined,
              isAvailable: row.isAvailable,
              isFeatured: row.isFeatured,
              tagsJson: row.tags.length > 0 ? row.tags : undefined,
              updatedAt: new Date(),
            })
            .where(eq(products.id, row.duplicate.matchedProductId));
          await tx.insert(productPrices).values({
            productId: row.duplicate.matchedProductId,
            channel: 'all',
            regularPricePaise: row.regularPricePaise,
            sellingPricePaise: row.sellingPricePaise,
            changedBy: userId,
          });
        }
        updatedCount++;
        diffItems.push({
          rowNumber: row.rowNumber,
          action: 'updated',
          name: row.productName,
          id: row.duplicate.matchedProductId,
        });
      } else if (action === 'add_variant' && row.duplicate.matchedProductId) {
        const [newVar] = await tx
          .insert(productVariants)
          .values({
            productId: row.duplicate.matchedProductId,
            label: row.variantName || row.portionSize || 'Variant',
            pricePaise: row.sellingPricePaise,
            isAvailable: row.isAvailable,
            isActive: true,
          })
          .returning();
        createdCount++;
        diffItems.push({
          rowNumber: row.rowNumber,
          action: 'variant_created',
          name: `${row.productName} (${newVar.label})`,
          id: newVar.id,
        });
      } else {
        // create_new
        const sku =
          row.productCode?.trim() ||
          `711-IMP-${Date.now().toString().slice(-5)}-${crypto.randomInt(100, 999)}`;
        const slug = `${slugify(row.productName)}-${crypto.randomBytes(2).toString('hex')}`;
        const [newProd] = await tx
          .insert(products)
          .values({
            storeId,
            productCode: row.productCode || sku,
            sku,
            name: row.productName,
            displayName: row.productName,
            slug,
            categoryId: cat.id,
            description: row.shortDescription || null,
            dietary: row.foodType,
            kitchenStation: row.kitchenStation || 'main_kitchen',
            tagsJson: row.tags,
            primaryImageUrl: row.imageUrl || null,
            regularPricePaise: row.regularPricePaise,
            sellingPricePaise: row.sellingPricePaise,
            prepTimeMins: row.prepTimeMins,
            isAvailable: row.isAvailable,
            isFeatured: row.isFeatured,
            isActive: true,
          })
          .returning();

        if (row.imageUrl) {
          await tx.insert(productImages).values({
            productId: newProd.id,
            imageUrl: row.imageUrl,
            altText: newProd.name,
            sortOrder: 1,
            isPrimary: true,
          });
        }

        if (row.variantName || row.portionSize) {
          await tx.insert(productVariants).values({
            productId: newProd.id,
            label: row.variantName || row.portionSize,
            pricePaise: row.sellingPricePaise,
            isDefault: true,
            isAvailable: row.isAvailable,
            isActive: true,
          });
        }

        await tx.insert(productPrices).values({
          productId: newProd.id,
          channel: 'all',
          regularPricePaise: row.regularPricePaise,
          sellingPricePaise: row.sellingPricePaise,
          changedBy: userId,
        });

        createdCount++;
        diffItems.push({
          rowNumber: row.rowNumber,
          action: 'created',
          name: newProd.name,
          id: newProd.id,
        });
      }
    }

    await tx
      .update(importBatches)
      .set({
        status: 'committed',
        createdCount,
        updatedCount,
        skippedCount,
        diffSummaryJson: diffItems,
        committedBy: userId,
        committedAt: new Date(),
      })
      .where(eq(importBatches.id, batchId));
  });

  await writeAuditLog({
    storeId,
    actorUserId: userId,
    actorEmail: userEmail,
    action: 'excel_import_committed',
    entityType: 'import_batch',
    entityId: batchId,
    afterJson: { batchCode: batch.batchCode, createdCount, updatedCount, skippedCount },
    ipAddress,
  });

  broadcastEvent('public', 'catalog:updated', { type: 'bulk_import', batchId });

  return {
    batchId,
    batchCode: batch.batchCode,
    status: 'committed',
    createdCount,
    updatedCount,
    skippedCount,
    diffItems,
  };
}
