import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChefHat,
  Download,
  FlaskConical,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { apiRequest, formatInr, getAuthHeader } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  CurrencyFormatter,
  EmptyState,
  KpiCard,
  ModalDialog,
  StatusBadge,
  Tabs,
  useToast,
} from '../components/ui';

async function downloadAuthedCsv(url: string, fallback: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fallback;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

interface UnitRow {
  id: number;
  code: string;
  name: string;
  unitType: string;
}

interface UnitConversionRow {
  id: number;
  fromUnitId: number;
  toUnitId: number;
  multiplier: number;
  fromUnitCode: string;
  toUnitCode: string;
}

interface RawMaterialRow {
  id: number;
  code: string;
  name: string;
  category: string;
  purchaseUnitId: number;
  consumptionUnitId: number;
  purchaseUnitCode: string;
  consumptionUnitCode: string;
  conversionFactor: number;
  purchaseRatePaise: number;
  costPerConsumptionUnitPaise: number;
  wastageAllowanceBps: number;
  currentStockQty: number;
  reorderLevelQty: number;
  storageLocation: string | null;
  storageInstructions: string | null;
  shelfLifeDays: number | null;
}

interface IngredientRow {
  id: number;
  code: string;
  name: string;
  category: string;
  rawMaterialId: number | null;
  rawMaterialName: string | null;
  defaultUnitId: number | null;
  defaultUnitCode: string | null;
  customerFacingName: string | null;
  allergensJson: string[];
  dietary: string;
  substitutionNotes: string | null;
  approvalStatus: string;
}

interface RecipeRow {
  id: number;
  code: string;
  name: string;
  productId: number | null;
  productName: string;
  variantId: number | null;
  recipeType: string;
  isSubRecipe: boolean;
  yieldQty: number;
  wastagePctBps: number;
  kitchenStation: string;
  status: string;
  activeVersionId: number | null;
  versions: Array<{
    id: number;
    versionNumber: number;
    status: string;
    yieldQty: number;
    estimatedCostPaise: number;
    costStatus: string;
    notes: string | null;
    ingredients: Array<{
      id: number;
      rawMaterialId: number | null;
      rawMaterialName: string;
      subRecipeId: number | null;
      subRecipeName: string;
      quantity: number;
      unitCode: string;
      wastageAllowanceBps: number;
    }>;
  }>;
}

interface SopRow {
  id: number;
  code: string;
  title: string;
  productId: number | null;
  productName: string;
  kitchenStation: string;
  status: string;
  isAiDraft: boolean;
  draftBanner: string | null;
  currentVersionId: number | null;
  versions: Array<{
    id: number;
    versionNumber: number;
    status: string;
    requiredEquipmentJson: string[];
    prepChecklistJson: string[];
    ingredientPrepNotes: string | null;
    cookingInstructions: string | null;
    presentationInstructions: string | null;
    packagingInstructions: string | null;
    qualityCheckpointsJson: string[];
    cleaningRequirements: string | null;
    foodSafetyChecks: string | null;
    allergenHandlingNotes: string | null;
    steps: Array<{
      id: number;
      stepNumber: number;
      title: string;
      description: string;
      durationSecs: number | null;
      equipment: string | null;
      qualityCheckpoint: string | null;
    }>;
  }>;
}

interface ProductCostRow {
  productId: number;
  variantId: number | null;
  name: string;
  variantLabel: string | null;
  costStatus: 'verified' | 'COST_INCOMPLETE';
  missingReasons: string[];
  hasApprovedRecipe: boolean;
  sellingPricePaise: number;
  netSellingPricePaise: number;
  ingredientCostPaise: number | null;
  packagingCostPaise: number;
  variableCostPaise: number;
  totalProductCostPaise: number | null;
  grossProfitPaise: number | null;
  foodCostPct: number | null;
  grossMarginPct: number | null;
  targetMarginPct: number;
  isLowMarginAlert: boolean;
}

interface ComboCostRow {
  comboId: number;
  name: string;
  costStatus: 'verified' | 'COST_INCOMPLETE';
  missingReasons: string[];
  regularCombinedPaise: number;
  offerPricePaise: number;
  packagingCostPaise: number;
  totalComboCostPaise: number | null;
  grossProfitPaise: number | null;
  foodCostPct: number | null;
  grossMarginPct: number | null;
}

type RcsTab = 'materials' | 'ingredients' | 'recipes' | 'sops' | 'costing' | 'approvals';

export function RecipeCostingSopModule() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();

  const canManageInv = hasPermission('inventory:manage');
  const canReadRecipes = hasPermission('recipes:read');
  const canWriteRecipes = hasPermission('recipes:write');
  const canApproveRecipes = hasPermission('recipes:approve');
  const canReadSop = hasPermission('sop:read');
  const canWriteSop = hasPermission('sop:write');
  const canApproveSop = hasPermission('sop:approve');
  const canReadCosting = hasPermission('costing:read');

  const defaultTab: RcsTab = canReadCosting
    ? 'costing'
    : canReadRecipes
      ? 'recipes'
      : canReadSop
        ? 'sops'
        : 'materials';

  const [tab, setTab] = useState<RcsTab>(defaultTab);
  const [loading, setLoading] = useState(false);

  // Reference & Master state
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [conversions, setConversions] = useState<UnitConversionRow[]>([]);
  const [materials, setMaterials] = useState<RawMaterialRow[]>([]);
  const [ingredients, setIngredients] = useState<IngredientRow[]>([]);
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [sops, setSops] = useState<SopRow[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Array<{ id: number; name: string; sku: string }>>([]);
  const [costing, setCosting] = useState<{
    summary: Record<string, number>;
    products: ProductCostRow[];
    combos: ComboCostRow[];
  } | null>(null);

  // Forms: Raw Material, Unit, Conversion, Unit Tester
  const [rmForm, setRmForm] = useState({
    name: '',
    code: '',
    category: 'vegetables',
    purchaseUnitId: '',
    consumptionUnitId: '',
    conversionFactor: '1000',
    purchaseRateRupees: '',
    wastagePct: '0',
    reorderLevelQty: '0',
    shelfLifeDays: '',
    storageLocation: 'Main Kitchen Store',
  });
  const [unitForm, setUnitForm] = useState({ code: '', name: '', unitType: 'count' });
  const [convForm, setConvForm] = useState({ fromUnitId: '', toUnitId: '', multiplier: '' });
  const [testConv, setTestConv] = useState({ quantity: '1', fromUnitId: '', toUnitId: '' });
  const [testConvResult, setTestConvResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Form: Ingredient
  const [ingForm, setIngForm] = useState({
    name: '',
    customerFacingName: '',
    category: 'general',
    rawMaterialId: '',
    defaultUnitId: '',
    dietary: 'veg',
    allergensText: '',
  });

  // Form: Recipe BOM
  const [recForm, setRecForm] = useState({
    name: '',
    productId: '',
    recipeType: 'single_serving',
    yieldQty: '1',
    wastagePct: '0',
    kitchenStation: 'main_kitchen',
    notes: '',
    lines: [{ mode: 'raw' as 'raw' | 'sub', rawMaterialId: '', subRecipeId: '', quantity: '100', unitId: '', wastagePct: '0' }],
  });

  // Form: Preparation SOP
  const [sopForm, setSopForm] = useState({
    title: '',
    productId: '',
    kitchenStation: 'main_kitchen',
    isAiDraft: false,
    requiredEquipment: '',
    prepChecklist: '',
    cookingInstructions: '',
    presentationInstructions: '',
    packagingInstructions: '',
    foodSafetyChecks: '',
    allergenHandlingNotes: '',
    steps: [{ title: '', description: '', durationSecs: '60', equipment: '', qualityCheckpoint: '' }],
  });
  const [printSop, setPrintSop] = useState<SopRow | null>(null);

  // Costing filters
  const [costFilter, setCostFilter] = useState<'all' | 'verified' | 'incomplete' | 'low_margin'>('all');
  const [costSearch, setCostSearch] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const tasks: Array<Promise<void>> = [];

      if (hasPermission('inventory:read')) {
        tasks.push(
          apiRequest<{ units: UnitRow[]; conversions: UnitConversionRow[] }>('/api/v1/admin/units', { auth: true })
            .then((r) => {
              setUnits(r.units);
              setConversions(r.conversions);
            })
            .catch(() => {}),
        );
        tasks.push(
          apiRequest<{ rawMaterials: RawMaterialRow[] }>('/api/v1/admin/raw-materials', { auth: true })
            .then((r) => setMaterials(r.rawMaterials))
            .catch(() => {}),
        );
      }

      if (hasPermission('catalog:read')) {
        tasks.push(
          apiRequest<{ products: Array<{ id: number; name: string; sku: string }> }>(
            '/api/v1/admin/products?page=1&pageSize=200',
            { auth: true },
          )
            .then((r) => setCatalogProducts(r.products))
            .catch(() => {}),
        );
      }

      if (canReadRecipes) {
        tasks.push(
          apiRequest<{ ingredients: IngredientRow[] }>('/api/v1/admin/ingredients', { auth: true })
            .then((r) => setIngredients(r.ingredients))
            .catch(() => {}),
        );
        tasks.push(
          apiRequest<{ recipes: RecipeRow[] }>('/api/v1/admin/recipes', { auth: true })
            .then((r) => setRecipes(r.recipes))
            .catch(() => {}),
        );
      }

      if (canReadSop) {
        tasks.push(
          apiRequest<{ sops: SopRow[] }>('/api/v1/admin/sops', { auth: true })
            .then((r) => setSops(r.sops))
            .catch(() => {}),
        );
      }

      if (canReadCosting) {
        tasks.push(
          apiRequest<{ summary: Record<string, number>; products: ProductCostRow[]; combos: ComboCostRow[] }>(
            '/api/v1/admin/costing/analysis',
            { auth: true },
          )
            .then((r) => setCosting(r))
            .catch(() => {}),
        );
      }

      await Promise.all(tasks);
    } finally {
      setLoading(false);
    }
  }, [hasPermission, canReadRecipes, canReadSop, canReadCosting]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pendingRecipes = recipes.filter((r) => ['draft', 'under_review'].includes(r.status));
  const pendingSops = sops.filter((s) => ['draft', 'under_review'].includes(s.status));
  const pendingIngredients = ingredients.filter((i) => i.approvalStatus !== 'approved');
  const totalPending = pendingRecipes.length + pendingSops.length + pendingIngredients.length;

  const filteredCostingProducts = (costing?.products || []).filter((p) => {
    if (costFilter === 'verified' && p.costStatus !== 'verified') return false;
    if (costFilter === 'incomplete' && p.costStatus !== 'COST_INCOMPLETE') return false;
    if (costFilter === 'low_margin' && !p.isLowMarginAlert) return false;
    if (costSearch.trim()) {
      const q = costSearch.trim().toLowerCase();
      if (!`${p.name} ${p.variantLabel || ''}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#321508]">
            Recipes, BOM, Food Costing &amp; Kitchen SOPs
          </h1>
          <p className="text-xs text-[#795548]">
            Decimal-safe costing engine · Versioned Bills of Materials · Approved Kitchen SOPs · Zero fabricated recipes
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadAll()}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </div>

      {/* Sub-Tabs */}
      <Tabs<RcsTab>
        active={tab}
        onChange={setTab}
        tabs={[
          ...(canReadCosting ? [{ id: 'costing' as RcsTab, label: 'Food Cost & Margins' }] : []),
          ...(hasPermission('inventory:read') ? [{ id: 'materials' as RcsTab, label: 'Raw Materials & Units' }] : []),
          ...(canReadRecipes
            ? [
                { id: 'ingredients' as RcsTab, label: 'Ingredients', count: ingredients.length },
                { id: 'recipes' as RcsTab, label: 'Recipes & BOM', count: recipes.length },
              ]
            : []),
          ...(canReadSop ? [{ id: 'sops' as RcsTab, label: 'Preparation SOPs', count: sops.length }] : []),
          ...(canApproveRecipes || canApproveSop
            ? [{ id: 'approvals' as RcsTab, label: 'Approval Queue', count: totalPending }]
            : []),
        ]}
      />

      {/* ===================== 1. FOOD COST & MARGIN ANALYSIS ===================== */}
      {tab === 'costing' && costing && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard icon={<Calculator className="h-4 w-4" />} label="Items Evaluated" value={String(costing.summary.totalItemsEvaluated ?? 0)} />
            <KpiCard icon={<CheckCircle2 className="h-4 w-4" />} label="Verified Costing" value={String(costing.summary.verifiedCostItems ?? 0)} tone="success" />
            <KpiCard
              icon={<AlertTriangle className="h-4 w-4" />}
              label="COST_INCOMPLETE"
              value={String(costing.summary.costIncompleteItems ?? 0)}
              subtext="Missing recipe or purchase cost"
              tone="warning"
            />
            <KpiCard
              icon={<ChefHat className="h-4 w-4" />}
              label="Low Margin Alerts"
              value={String(costing.summary.lowMarginAlertsCount ?? 0)}
              subtext="Below product target %"
              tone="error"
            />
            <KpiCard
              icon={<Scale className="h-4 w-4" />}
              label="Active Tax Rate"
              value={`${((costing.summary.taxRateBps ?? 0) / 100).toFixed(2)}%`}
              subtext="0% default until configured"
            />
          </div>

          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
            <input
              value={costSearch}
              onChange={(e) => setCostSearch(e.target.value)}
              placeholder="Search product or variant…"
              className="flex-1 min-w-[200px] px-3 py-2 bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl"
            />
            {(
              [
                ['all', 'All Items'],
                ['verified', 'Verified Cost Only'],
                ['incomplete', 'COST_INCOMPLETE'],
                ['low_margin', 'Low Margin Alerts'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCostFilter(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  costFilter === k
                    ? 'bg-[#652900] text-[#FFFFFF]'
                    : 'bg-[#FFF5E9] text-[#321508] border border-[#E7CEB5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0]/75 text-[#321508] sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Product / Variant</th>
                    <th className="px-3 py-2.5 text-right">Selling</th>
                    <th className="px-3 py-2.5 text-right">Ingredient</th>
                    <th className="px-3 py-2.5 text-right">Pack + Var</th>
                    <th className="px-3 py-2.5 text-right">Total Cost</th>
                    <th className="px-3 py-2.5 text-right">Gross Profit</th>
                    <th className="px-3 py-2.5 text-right">Food % / Margin %</th>
                    <th className="px-3 py-2.5">Cost Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]/70">
                  {filteredCostingProducts.slice(0, 120).map((row, idx) => (
                    <tr key={`${row.productId}-${row.variantId ?? 'base'}-${idx}`} className="hover:bg-[#FFF5E9]">
                      <td className="px-3 py-2">
                        <div className="font-bold text-[#321508]">
                          {row.name}
                          {row.variantLabel ? ` (${row.variantLabel})` : ''}
                        </div>
                        {row.missingReasons.length > 0 && (
                          <div className="text-[10px] text-[#B45309] truncate max-w-xs" title={row.missingReasons.join(' | ')}>
                            {row.missingReasons[0]}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">
                        <CurrencyFormatter paise={row.sellingPricePaise} />
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.ingredientCostPaise != null ? formatInr(row.ingredientCostPaise, true) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-[#795548]">
                        {formatInr(row.packagingCostPaise + row.variableCostPaise, true)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-bold text-[#321508]">
                        {row.totalProductCostPaise != null ? formatInr(row.totalProductCostPaise, true) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-bold text-[#166534]">
                        {row.grossProfitPaise != null ? formatInr(row.grossProfitPaise, true) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.foodCostPct != null && row.grossMarginPct != null ? (
                          <span>
                            {row.foodCostPct.toFixed(1)}% /{' '}
                            <strong className={row.isLowMarginAlert ? 'text-[#B91C1C]' : 'text-[#166534]'}>
                              {row.grossMarginPct.toFixed(1)}%
                            </strong>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.costStatus === 'verified' ? (
                          <StatusBadge
                            label={row.isLowMarginAlert ? 'Low Margin' : 'Verified'}
                            tone={row.isLowMarginAlert ? 'error' : 'success'}
                          />
                        ) : (
                          <StatusBadge label="COST_INCOMPLETE" tone="warning" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {costing.combos.length > 0 && (
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
              <h2 className="font-display font-bold text-base text-[#321508]">Combo Costing &amp; Margin Analysis</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                    <tr>
                      <th className="px-3 py-2">Combo</th>
                      <th className="px-3 py-2 text-right">Offer Price</th>
                      <th className="px-3 py-2 text-right">Total Cost</th>
                      <th className="px-3 py-2 text-right">Margin %</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {costing.combos.map((c) => (
                      <tr key={c.comboId}>
                        <td className="px-3 py-2 font-semibold text-[#321508]">{c.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatInr(c.offerPricePaise)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {c.totalComboCostPaise != null ? formatInr(c.totalComboCostPaise, true) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {c.grossMarginPct != null ? `${c.grossMarginPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={c.costStatus === 'verified' ? 'Verified' : 'COST_INCOMPLETE'}
                            tone={c.costStatus === 'verified' ? 'success' : 'warning'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== 2. RAW MATERIALS & UNITS ===================== */}
      {tab === 'materials' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Raw Materials */}
          <div className="lg:col-span-7 space-y-4">
            {canManageInv && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/v1/admin/raw-materials', {
                      method: 'POST',
                      auth: true,
                      body: {
                        name: rmForm.name,
                        code: rmForm.code || undefined,
                        category: rmForm.category,
                        purchaseUnitId: Number(rmForm.purchaseUnitId || units[0]?.id || 1),
                        consumptionUnitId: Number(rmForm.consumptionUnitId || units[0]?.id || 1),
                        conversionFactor: Number(rmForm.conversionFactor || 1),
                        purchaseRatePaise: Math.round(Number(rmForm.purchaseRateRupees || 0) * 100),
                        wastageAllowanceBps: Math.round(Number(rmForm.wastagePct || 0) * 100),
                        reorderLevelQty: Number(rmForm.reorderLevelQty || 0),
                        shelfLifeDays: rmForm.shelfLifeDays ? Number(rmForm.shelfLifeDays) : null,
                        storageLocation: rmForm.storageLocation,
                      },
                    });
                    setRmForm((f) => ({ ...f, name: '', code: '', purchaseRateRupees: '' }));
                    pushToast('Raw material added (0 opening stock until GRN/opening entry).', 'success');
                    void loadAll();
                  } catch (err) {
                    pushToast(err instanceof Error ? err.message : 'Failed to create raw material', 'error');
                  }
                }}
                className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-[#321508]">Add Raw Material</h2>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Download className="h-3 w-3" />}
                    onClick={() =>
                      void downloadAuthedCsv('/api/v1/admin/raw-materials/export.csv', '711-raw-materials.csv').catch(
                        (e) => pushToast(e.message, 'error'),
                      )
                    }
                  >
                    Export CSV
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={rmForm.name}
                    onChange={(e) => setRmForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Material Name (e.g., Paneer)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                  />
                  <input
                    value={rmForm.code}
                    onChange={(e) => setRmForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="Code (auto)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl font-mono"
                  />
                  <select
                    value={rmForm.purchaseUnitId || String(units[0]?.id || '')}
                    onChange={(e) => setRmForm((f) => ({ ...f, purchaseUnitId: e.target.value }))}
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="">Purchase Unit…</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        Buy: {u.code} ({u.name})
                      </option>
                    ))}
                  </select>
                  <select
                    value={rmForm.consumptionUnitId || String(units[0]?.id || '')}
                    onChange={(e) => setRmForm((f) => ({ ...f, consumptionUnitId: e.target.value }))}
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="">Consumption Unit…</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        Use: {u.code} ({u.name})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={rmForm.conversionFactor}
                    onChange={(e) => setRmForm((f) => ({ ...f, conversionFactor: e.target.value }))}
                    placeholder="Conv Factor (e.g. 1000)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={rmForm.purchaseRateRupees}
                    onChange={(e) => setRmForm((f) => ({ ...f, purchaseRateRupees: e.target.value }))}
                    placeholder="Purchase Rate (₹)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={rmForm.wastagePct}
                    onChange={(e) => setRmForm((f) => ({ ...f, wastagePct: e.target.value }))}
                    placeholder="Wastage %"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    type="number"
                    value={rmForm.shelfLifeDays}
                    onChange={(e) => setRmForm((f) => ({ ...f, shelfLifeDays: e.target.value }))}
                    placeholder="Shelf Life (days)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Save Raw Material
                </Button>
              </form>
            )}

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                    <tr>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2">Units &amp; Conv</th>
                      <th className="px-3 py-2 text-right">Purchase Rate</th>
                      <th className="px-3 py-2 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {materials.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-8 text-center text-[#795548]">
                          No raw materials configured yet. Add real kitchen supplies to enable food costing.
                        </td>
                      </tr>
                    ) : (
                      materials.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-2">
                            <div className="font-bold text-[#321508]">{m.name}</div>
                            <div className="text-[11px] font-mono text-[#795548]">{m.code}</div>
                          </td>
                          <td className="px-3 py-2">
                            1 {m.purchaseUnitCode} = {m.conversionFactor} {m.consumptionUnitCode}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#652900]">
                            {m.purchaseRatePaise > 0 ? formatInr(m.purchaseRatePaise, true) : 'Unset'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {m.currentStockQty} {m.consumptionUnitCode}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Units & Conversion Tester */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#321508]">Live Unit Conversion Tester</h2>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={testConv.quantity}
                  onChange={(e) => setTestConv((c) => ({ ...c, quantity: e.target.value }))}
                  className="px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <select
                  value={testConv.fromUnitId}
                  onChange={(e) => setTestConv((c) => ({ ...c, fromUnitId: e.target.value }))}
                  className="px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="">From…</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code}
                    </option>
                  ))}
                </select>
                <select
                  value={testConv.toUnitId}
                  onChange={(e) => setTestConv((c) => ({ ...c, toUnitId: e.target.value }))}
                  className="px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="">To…</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                variant="primary"
                size="sm"
                fullWidth
                disabled={!testConv.fromUnitId || !testConv.toUnitId}
                onClick={async () => {
                  try {
                    const res = await apiRequest<{ ok: boolean; convertedQty: number }>('/api/v1/admin/units/convert', {
                      method: 'POST',
                      auth: true,
                      body: {
                        quantity: Number(testConv.quantity),
                        fromUnitId: Number(testConv.fromUnitId),
                        toUnitId: Number(testConv.toUnitId),
                      },
                    });
                    const toCode = units.find((u) => u.id === Number(testConv.toUnitId))?.code || '';
                    setTestConvResult({ ok: true, text: `Result: ${res.convertedQty} ${toCode}` });
                  } catch (err) {
                    setTestConvResult({
                      ok: false,
                      text: err instanceof Error ? err.message : 'Incompatible units rejected.',
                    });
                  }
                }}
              >
                Convert Quantity
              </Button>
              {testConvResult && (
                <div
                  className={`p-2.5 rounded-xl font-semibold ${
                    testConvResult.ok
                      ? 'bg-[#ECFDF3] text-[#166534] border border-[#BBF7D0]'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                  }`}
                >
                  {testConvResult.text}
                </div>
              )}
            </div>

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#321508]">Units &amp; Conversion Rules</h2>
              <div className="flex flex-wrap gap-1.5">
                {units.map((u) => (
                  <span
                    key={u.id}
                    className="px-2.5 py-1 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] font-semibold"
                  >
                    {u.code} <span className="text-[#795548] font-normal">({u.unitType})</span>
                  </span>
                ))}
              </div>
              {conversions.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-[#E7CEB5]">
                  {conversions.map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-1">
                      <span>
                        1 <strong>{c.fromUnitCode}</strong> = <strong>{c.multiplier}</strong> {c.toUnitCode}
                      </span>
                      {canManageInv && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/v1/admin/unit-conversions/${c.id}`, { method: 'DELETE', auth: true });
                            void loadAll();
                          }}
                          className="text-[#B91C1C] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canManageInv && (
                <div className="pt-2 border-t border-[#E7CEB5] space-y-2">
                  <div className="font-bold text-[#652900]">Add Custom Unit / Conversion</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={unitForm.code}
                      onChange={(e) => setUnitForm((f) => ({ ...f, code: e.target.value }))}
                      placeholder="Code (tray)"
                      className="px-2 py-1.5 border border-[#E7CEB5] rounded-lg"
                    />
                    <input
                      value={unitForm.name}
                      onChange={(e) => setUnitForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Name"
                      className="px-2 py-1.5 border border-[#E7CEB5] rounded-lg"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (!unitForm.code || !unitForm.name) return;
                        await apiRequest('/api/v1/admin/units', { method: 'POST', auth: true, body: unitForm });
                        setUnitForm({ code: '', name: '', unitType: 'count' });
                        void loadAll();
                      }}
                    >
                      + Unit
                    </Button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <select
                      value={convForm.fromUnitId}
                      onChange={(e) => setConvForm((f) => ({ ...f, fromUnitId: e.target.value }))}
                      className="px-2 py-1.5 border border-[#E7CEB5] rounded-lg"
                    >
                      <option value="">From</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.code}
                        </option>
                      ))}
                    </select>
                    <select
                      value={convForm.toUnitId}
                      onChange={(e) => setConvForm((f) => ({ ...f, toUnitId: e.target.value }))}
                      className="px-2 py-1.5 border border-[#E7CEB5] rounded-lg"
                    >
                      <option value="">To</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.001"
                      value={convForm.multiplier}
                      onChange={(e) => setConvForm((f) => ({ ...f, multiplier: e.target.value }))}
                      placeholder="×"
                      className="px-2 py-1.5 border border-[#E7CEB5] rounded-lg"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (!convForm.fromUnitId || !convForm.toUnitId || !convForm.multiplier) return;
                        await apiRequest('/api/v1/admin/unit-conversions', {
                          method: 'POST',
                          auth: true,
                          body: {
                            fromUnitId: Number(convForm.fromUnitId),
                            toUnitId: Number(convForm.toUnitId),
                            multiplier: Number(convForm.multiplier),
                          },
                        });
                        setConvForm({ fromUnitId: '', toUnitId: '', multiplier: '' });
                        void loadAll();
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== 3. INGREDIENT MASTER ===================== */}
      {tab === 'ingredients' && (
        <div className="space-y-4">
          {canWriteRecipes && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/v1/admin/ingredients', {
                    method: 'POST',
                    auth: true,
                    body: {
                      name: ingForm.name,
                      customerFacingName: ingForm.customerFacingName || null,
                      category: ingForm.category,
                      rawMaterialId: ingForm.rawMaterialId ? Number(ingForm.rawMaterialId) : null,
                      defaultUnitId: ingForm.defaultUnitId ? Number(ingForm.defaultUnitId) : null,
                      dietary: ingForm.dietary,
                      allergens: ingForm.allergensText
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  });
                  setIngForm({
                    name: '',
                    customerFacingName: '',
                    category: 'general',
                    rawMaterialId: '',
                    defaultUnitId: '',
                    dietary: 'veg',
                    allergensText: '',
                  });
                  pushToast('Ingredient created as draft for approval.', 'success');
                  void loadAll();
                } catch (err) {
                  pushToast(err instanceof Error ? err.message : 'Failed to create ingredient', 'error');
                }
              }}
              className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs"
            >
              <h2 className="font-display font-bold text-base text-[#321508]">
                Add Ingredient (Separating Customer-Facing Name vs Internal Raw Material)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  required
                  value={ingForm.name}
                  onChange={(e) => setIngForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Internal Ingredient Name *"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <input
                  value={ingForm.customerFacingName}
                  onChange={(e) => setIngForm((f) => ({ ...f, customerFacingName: e.target.value }))}
                  placeholder="Customer-Facing Label (Optional)"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <select
                  value={ingForm.rawMaterialId}
                  onChange={(e) => setIngForm((f) => ({ ...f, rawMaterialId: e.target.value }))}
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="">Link Confidential Raw Material…</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
                <select
                  value={ingForm.dietary}
                  onChange={(e) => setIngForm((f) => ({ ...f, dietary: e.target.value }))}
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="veg">Veg</option>
                  <option value="non-veg">Non-Veg</option>
                  <option value="egg">Egg</option>
                  <option value="unknown">Unspecified</option>
                </select>
                <input
                  value={ingForm.allergensText}
                  onChange={(e) => setIngForm((f) => ({ ...f, allergensText: e.target.value }))}
                  placeholder="Allergens (dairy, nuts, gluten)"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                />
              </div>
              <Button type="submit" variant="primary" size="sm">
                Create Draft Ingredient
              </Button>
            </form>
          )}

          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                  <tr>
                    <th className="px-3 py-2.5">Ingredient</th>
                    <th className="px-3 py-2.5">Customer-Facing Label</th>
                    <th className="px-3 py-2.5">Linked Raw Material</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]/70">
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-[#795548]">
                        No ingredients recorded yet.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((i) => (
                      <tr key={i.id}>
                        <td className="px-3 py-2 font-bold text-[#321508]">
                          {i.name} <span className="font-mono text-[#795548] font-normal">({i.code})</span>
                        </td>
                        <td className="px-3 py-2">{i.customerFacingName || '— (Internal Only)'}</td>
                        <td className="px-3 py-2 text-[#795548]">{i.rawMaterialName || 'Unlinked'}</td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={i.approvalStatus}
                            tone={i.approvalStatus === 'approved' ? 'success' : 'warning'}
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          {i.approvalStatus !== 'approved' && canApproveRecipes && (
                            <Button
                              variant="success"
                              size="sm"
                              onClick={async () => {
                                await apiRequest(`/api/v1/admin/ingredients/${i.id}`, {
                                  method: 'PATCH',
                                  auth: true,
                                  body: { approvalStatus: 'approved' },
                                });
                                pushToast(`Approved ingredient "${i.name}".`, 'success');
                                void loadAll();
                              }}
                            >
                              Approve
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 4. RECIPES & BOM VERSIONS ===================== */}
      {tab === 'recipes' && (
        <div className="space-y-4">
          {canWriteRecipes && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/v1/admin/recipes', {
                    method: 'POST',
                    auth: true,
                    body: {
                      name: recForm.name,
                      productId: recForm.recipeType === 'sub_recipe' ? null : Number(recForm.productId || 0) || null,
                      recipeType: recForm.recipeType,
                      isSubRecipe: recForm.recipeType === 'sub_recipe',
                      yieldQty: Number(recForm.yieldQty || 1),
                      wastagePctBps: Math.round(Number(recForm.wastagePct || 0) * 100),
                      kitchenStation: recForm.kitchenStation,
                      notes: recForm.notes,
                      ingredients: recForm.lines
                        .filter((l) => (l.mode === 'raw' ? Boolean(l.rawMaterialId) : Boolean(l.subRecipeId)))
                        .map((l) => ({
                          rawMaterialId: l.mode === 'raw' ? Number(l.rawMaterialId) : null,
                          subRecipeId: l.mode === 'sub' ? Number(l.subRecipeId) : null,
                          quantity: Number(l.quantity),
                          unitId: Number(l.unitId || units[0]?.id || 1),
                          wastageAllowanceBps: Math.round(Number(l.wastagePct || 0) * 100),
                        })),
                    },
                  });
                  setRecForm({
                    name: '',
                    productId: '',
                    recipeType: 'single_serving',
                    yieldQty: '1',
                    wastagePct: '0',
                    kitchenStation: 'main_kitchen',
                    notes: '',
                    lines: [{ mode: 'raw', rawMaterialId: '', subRecipeId: '', quantity: '100', unitId: '', wastagePct: '0' }],
                  });
                  pushToast('Draft Recipe BOM created. Submit for Owner/Chef approval to activate.', 'success');
                  void loadAll();
                } catch (err) {
                  pushToast(err instanceof Error ? err.message : 'Failed to create recipe', 'error');
                }
              }}
              className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs"
            >
              <h2 className="font-display font-bold text-base text-[#321508]">
                Author Versioned Recipe BOM (Always Starts as Draft)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  required
                  value={recForm.name}
                  onChange={(e) => setRecForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Recipe Name *"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                />
                <select
                  value={recForm.recipeType}
                  onChange={(e) => setRecForm((f) => ({ ...f, recipeType: e.target.value }))}
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="single_serving">Single Serving Recipe</option>
                  <option value="batch">Batch Recipe</option>
                  <option value="sub_recipe">Sub-Recipe / Base Gravy / Sauce</option>
                </select>
                {recForm.recipeType !== 'sub_recipe' && (
                  <select
                    required
                    value={recForm.productId}
                    onChange={(e) => setRecForm((f) => ({ ...f, productId: e.target.value }))}
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="">Link Catalog Product *</option>
                    {catalogProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="number"
                  step="0.1"
                  value={recForm.yieldQty}
                  onChange={(e) => setRecForm((f) => ({ ...f, yieldQty: e.target.value }))}
                  placeholder="Yield Qty"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <input
                  type="number"
                  step="0.5"
                  value={recForm.wastagePct}
                  onChange={(e) => setRecForm((f) => ({ ...f, wastagePct: e.target.value }))}
                  placeholder="Recipe Wastage %"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <input
                  value={recForm.notes}
                  onChange={(e) => setRecForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Version Notes"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#652900]">BOM Lines (Raw Materials or Sub-Recipes)</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setRecForm((f) => ({
                        ...f,
                        lines: [
                          ...f.lines,
                          { mode: 'raw', rawMaterialId: '', subRecipeId: '', quantity: '50', unitId: '', wastagePct: '0' },
                        ],
                      }))
                    }
                  >
                    + Add Line
                  </Button>
                </div>
                {recForm.lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <select
                      value={line.mode}
                      onChange={(e) =>
                        setRecForm((f) => ({
                          ...f,
                          lines: f.lines.map((l, i) =>
                            i === idx ? { ...l, mode: e.target.value as 'raw' | 'sub' } : l,
                          ),
                        }))
                      }
                      className="px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    >
                      <option value="raw">Raw Material</option>
                      <option value="sub">Sub-Recipe</option>
                    </select>
                    {line.mode === 'raw' ? (
                      <select
                        value={line.rawMaterialId}
                        onChange={(e) =>
                          setRecForm((f) => ({
                            ...f,
                            lines: f.lines.map((l, i) => (i === idx ? { ...l, rawMaterialId: e.target.value } : l)),
                          }))
                        }
                        className="sm:col-span-2 px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                      >
                        <option value="">Pick Raw Material…</option>
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.consumptionUnitCode})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={line.subRecipeId}
                        onChange={(e) =>
                          setRecForm((f) => ({
                            ...f,
                            lines: f.lines.map((l, i) => (i === idx ? { ...l, subRecipeId: e.target.value } : l)),
                          }))
                        }
                        className="sm:col-span-2 px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                      >
                        <option value="">Pick Sub-Recipe…</option>
                        {recipes
                          .filter((r) => r.isSubRecipe)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                      </select>
                    )}
                    <input
                      type="number"
                      step="0.01"
                      value={line.quantity}
                      onChange={(e) =>
                        setRecForm((f) => ({
                          ...f,
                          lines: f.lines.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                        }))
                      }
                      placeholder="Qty"
                      className="px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <select
                      value={line.unitId}
                      onChange={(e) =>
                        setRecForm((f) => ({
                          ...f,
                          lines: f.lines.map((l, i) => (i === idx ? { ...l, unitId: e.target.value } : l)),
                        }))
                      }
                      className="px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    >
                      <option value="">Unit…</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.5"
                      value={line.wastagePct}
                      onChange={(e) =>
                        setRecForm((f) => ({
                          ...f,
                          lines: f.lines.map((l, i) => (i === idx ? { ...l, wastagePct: e.target.value } : l)),
                        }))
                      }
                      placeholder="Waste %"
                      className="px-2 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <Button type="submit" variant="primary" size="sm">
                Save Draft Recipe (v1)
              </Button>
            </form>
          )}

          <div className="space-y-3">
            {recipes.length === 0 ? (
              <EmptyState
                title="No Recipes Created Yet"
                description="No assumed or fabricated recipes exist. Author real kitchen Bills of Materials above and approve them to unlock live food costing."
              />
            ) : (
              recipes.map((r) => (
                <div key={r.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#321508]">
                        {r.name}{' '}
                        <span className="font-mono text-[11px] font-normal text-[#795548]">({r.code})</span>
                      </div>
                      <div className="text-[11px] text-[#795548]">
                        {r.productName} · Yield: {r.yieldQty} · Wastage: {(r.wastagePctBps / 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={r.status}
                        tone={['approved', 'active'].includes(r.status) ? 'success' : 'warning'}
                      />
                      {canApproveRecipes && !['approved', 'active'].includes(r.status) && (
                        <Button
                          variant="success"
                          size="sm"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/v1/admin/recipes/${r.id}/status`, {
                                method: 'PATCH',
                                auth: true,
                                body: { status: 'active' },
                              });
                              pushToast(`Recipe "${r.name}" approved and activated.`, 'success');
                              void loadAll();
                            } catch (err) {
                              pushToast(err instanceof Error ? err.message : 'Approval blocked', 'error');
                            }
                          }}
                        >
                          Approve &amp; Activate
                        </Button>
                      )}
                    </div>
                  </div>
                  {r.versions[0] && (
                    <div className="p-2.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-1">
                      <div className="font-semibold text-[#652900]">
                        v{r.versions[0].versionNumber} · Cost Status: {r.versions[0].costStatus.toUpperCase()}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.versions[0].ingredients.map((ing) => (
                          <span
                            key={ing.id}
                            className="px-2 py-0.5 rounded-md bg-[#FFFFFF] border border-[#E7CEB5] text-[11px]"
                          >
                            {ing.rawMaterialName || ing.subRecipeName}: <strong>{ing.quantity}</strong> {ing.unitCode}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================== 5. PREPARATION SOPs ===================== */}
      {tab === 'sops' && (
        <div className="space-y-4">
          {canWriteSop && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/v1/admin/sops', {
                    method: 'POST',
                    auth: true,
                    body: {
                      title: sopForm.title,
                      productId: sopForm.productId ? Number(sopForm.productId) : null,
                      kitchenStation: sopForm.kitchenStation,
                      isAiDraft: sopForm.isAiDraft,
                      requiredEquipment: sopForm.requiredEquipment
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                      prepChecklist: sopForm.prepChecklist
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                      cookingInstructions: sopForm.cookingInstructions,
                      presentationInstructions: sopForm.presentationInstructions,
                      packagingInstructions: sopForm.packagingInstructions,
                      foodSafetyChecks: sopForm.foodSafetyChecks,
                      allergenHandlingNotes: sopForm.allergenHandlingNotes,
                      steps: sopForm.steps
                        .filter((s) => s.title.trim())
                        .map((s, idx) => ({
                          stepNumber: idx + 1,
                          title: s.title,
                          description: s.description,
                          durationSecs: s.durationSecs ? Number(s.durationSecs) : null,
                          equipment: s.equipment || null,
                          qualityCheckpoint: s.qualityCheckpoint || null,
                        })),
                    },
                  });
                  setSopForm({
                    title: '',
                    productId: '',
                    kitchenStation: 'main_kitchen',
                    isAiDraft: false,
                    requiredEquipment: '',
                    prepChecklist: '',
                    cookingInstructions: '',
                    presentationInstructions: '',
                    packagingInstructions: '',
                    foodSafetyChecks: '',
                    allergenHandlingNotes: '',
                    steps: [{ title: '', description: '', durationSecs: '60', equipment: '', qualityCheckpoint: '' }],
                  });
                  pushToast('Draft Preparation SOP created. Kitchen Supervisor approval required before KDS visibility.', 'success');
                  void loadAll();
                } catch (err) {
                  pushToast(err instanceof Error ? err.message : 'Failed to create SOP', 'error');
                }
              }}
              className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs"
            >
              <h2 className="font-display font-bold text-base text-[#321508]">
                Create Preparation SOP (KDS Visible Only After Approval)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={sopForm.title}
                  onChange={(e) => setSopForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="SOP Title (e.g., Veg Hakka Noodles Wok Prep) *"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                />
                <select
                  value={sopForm.productId}
                  onChange={(e) => setSopForm((f) => ({ ...f, productId: e.target.value }))}
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="">Link Product (Optional)</option>
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  value={sopForm.requiredEquipment}
                  onChange={(e) => setSopForm((f) => ({ ...f, requiredEquipment: e.target.value }))}
                  placeholder="Equipment (comma-separated: Wok, Ladle)"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <input
                  value={sopForm.foodSafetyChecks}
                  onChange={(e) => setSopForm((f) => ({ ...f, foodSafetyChecks: e.target.value }))}
                  placeholder="Food Safety / Core Temp Checks"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
                <input
                  value={sopForm.allergenHandlingNotes}
                  onChange={(e) => setSopForm((f) => ({ ...f, allergenHandlingNotes: e.target.value }))}
                  placeholder="Allergen Handling Notes"
                  className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#652900]">Step-by-Step Kitchen Instructions</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSopForm((f) => ({
                        ...f,
                        steps: [
                          ...f.steps,
                          { title: '', description: '', durationSecs: '60', equipment: '', qualityCheckpoint: '' },
                        ],
                      }))
                    }
                  >
                    + Add Step
                  </Button>
                </div>
                {sopForm.steps.map((st, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <input
                      value={st.title}
                      onChange={(e) =>
                        setSopForm((f) => ({
                          ...f,
                          steps: f.steps.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                        }))
                      }
                      placeholder={`Step ${idx + 1} Title`}
                      className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <input
                      value={st.description}
                      onChange={(e) =>
                        setSopForm((f) => ({
                          ...f,
                          steps: f.steps.map((s, i) => (i === idx ? { ...s, description: e.target.value } : s)),
                        }))
                      }
                      placeholder="Detailed instruction"
                      className="sm:col-span-2 px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <input
                      type="number"
                      value={st.durationSecs}
                      onChange={(e) =>
                        setSopForm((f) => ({
                          ...f,
                          steps: f.steps.map((s, i) => (i === idx ? { ...s, durationSecs: e.target.value } : s)),
                        }))
                      }
                      placeholder="Secs"
                      className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <input
                      value={st.qualityCheckpoint}
                      onChange={(e) =>
                        setSopForm((f) => ({
                          ...f,
                          steps: f.steps.map((s, i) => (i === idx ? { ...s, qualityCheckpoint: e.target.value } : s)),
                        }))
                      }
                      placeholder="QC Checkpoint"
                      className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#B45309]">
                  <input
                    type="checkbox"
                    checked={sopForm.isAiDraft}
                    onChange={(e) => setSopForm((f) => ({ ...f, isAiDraft: e.target.checked }))}
                  />
                  Mark as AI-Assisted Draft (adds mandatory Supervisor Approval warning banner)
                </label>
                <Button type="submit" variant="primary" size="sm">
                  Save Draft SOP
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {sops.length === 0 ? (
              <EmptyState
                title="No Preparation SOPs Yet"
                description="Author standardized kitchen procedures above. Approved SOPs automatically appear in KDS Quick View."
              />
            ) : (
              sops.map((s) => (
                <div key={s.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-2.5 text-xs">
                  {s.draftBanner && (
                    <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] font-bold flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{s.draftBanner}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#321508]">
                        {s.title} <span className="font-mono text-[11px] font-normal text-[#795548]">({s.code})</span>
                      </div>
                      <div className="text-[11px] text-[#795548]">
                        {s.productName || 'General Kitchen SOP'} · Station: {s.kitchenStation}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={s.status}
                        tone={['approved', 'active'].includes(s.status) ? 'success' : 'warning'}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Printer className="h-3 w-3" />}
                        onClick={() => setPrintSop(s)}
                      >
                        Print Sheet
                      </Button>
                      {canApproveSop && !['approved', 'active'].includes(s.status) && (
                        <Button
                          variant="success"
                          size="sm"
                          onClick={async () => {
                            await apiRequest(`/api/v1/admin/sops/${s.id}/status`, {
                              method: 'PATCH',
                              auth: true,
                              body: { status: 'active' },
                            });
                            pushToast(`SOP "${s.title}" approved for KDS Quick View.`, 'success');
                            void loadAll();
                          }}
                        >
                          Approve for KDS
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================== 6. CONSOLIDATED APPROVAL QUEUE ===================== */}
      {tab === 'approvals' && (
        <div className="space-y-4 text-xs">
          {totalPending === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6 text-[#166534]" />}
              title="All Clear — Zero Pending Approvals"
              description="All draft Recipes, Preparation SOPs, and Ingredients have been reviewed."
            />
          ) : (
            <div className="space-y-3">
              {pendingRecipes.map((r) => (
                <div
                  key={`rec-${r.id}`}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <StatusBadge label="Recipe BOM" tone="info" />
                    <div className="font-bold text-sm text-[#321508] mt-1">{r.name}</div>
                    <div className="text-[#795548]">{r.productName}</div>
                  </div>
                  {canApproveRecipes && (
                    <Button
                      variant="success"
                      size="sm"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/v1/admin/recipes/${r.id}/status`, {
                            method: 'PATCH',
                            auth: true,
                            body: { status: 'active' },
                          });
                          pushToast(`Approved recipe "${r.name}".`, 'success');
                          void loadAll();
                        } catch (err) {
                          pushToast(err instanceof Error ? err.message : 'Approval blocked', 'error');
                        }
                      }}
                    >
                      Approve Recipe
                    </Button>
                  )}
                </div>
              ))}
              {pendingSops.map((s) => (
                <div
                  key={`sop-${s.id}`}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <StatusBadge label="Preparation SOP" tone="warning" />
                    <div className="font-bold text-sm text-[#321508] mt-1">{s.title}</div>
                    <div className="text-[#795548]">Station: {s.kitchenStation}</div>
                  </div>
                  {canApproveSop && (
                    <Button
                      variant="success"
                      size="sm"
                      onClick={async () => {
                        await apiRequest(`/api/v1/admin/sops/${s.id}/status`, {
                          method: 'PATCH',
                          auth: true,
                          body: { status: 'active' },
                        });
                        pushToast(`Approved SOP "${s.title}".`, 'success');
                        void loadAll();
                      }}
                    >
                      Approve SOP
                    </Button>
                  )}
                </div>
              ))}
              {pendingIngredients.map((i) => (
                <div
                  key={`ing-${i.id}`}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <StatusBadge label="Ingredient" tone="neutral" />
                    <div className="font-bold text-sm text-[#321508] mt-1">{i.name}</div>
                    <div className="text-[#795548]">Customer Label: {i.customerFacingName || 'Internal only'}</div>
                  </div>
                  {canApproveRecipes && (
                    <Button
                      variant="success"
                      size="sm"
                      onClick={async () => {
                        await apiRequest(`/api/v1/admin/ingredients/${i.id}`, {
                          method: 'PATCH',
                          auth: true,
                          body: { approvalStatus: 'approved' },
                        });
                        pushToast(`Approved ingredient "${i.name}".`, 'success');
                        void loadAll();
                      }}
                    >
                      Approve Ingredient
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Printable SOP Modal */}
      <ModalDialog
        open={Boolean(printSop)}
        onClose={() => setPrintSop(null)}
        title={printSop ? `SOP Sheet · ${printSop.title}` : 'SOP Sheet'}
        subtitle={printSop ? `${printSop.code} · Station: ${printSop.kitchenStation}` : undefined}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end gap-2 no-print">
            <Button variant="outline" size="sm" onClick={() => setPrintSop(null)}>
              Close
            </Button>
            <Button variant="primary" size="sm" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>
              Print Kitchen SOP
            </Button>
          </div>
        }
      >
        {printSop && (
          <div className="space-y-4 text-xs">
            {printSop.draftBanner && (
              <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] font-bold">
                {printSop.draftBanner}
              </div>
            )}
            {printSop.versions[0] && (
              <>
                {printSop.versions[0].requiredEquipmentJson.length > 0 && (
                  <div>
                    <div className="font-bold text-[#652900] uppercase text-[11px]">Required Equipment</div>
                    <p>{printSop.versions[0].requiredEquipmentJson.join(', ')}</p>
                  </div>
                )}
                {printSop.versions[0].steps.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-[#652900] uppercase text-[11px]">Preparation Steps</div>
                    {printSop.versions[0].steps.map((st) => (
                      <div key={st.id} className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]">
                        <div className="font-bold text-[#321508]">
                          Step {st.stepNumber}: {st.title}
                          {st.durationSecs ? ` (${st.durationSecs}s)` : ''}
                        </div>
                        <p className="mt-1 text-[#321508]">{st.description}</p>
                        {st.qualityCheckpoint && (
                          <p className="mt-1 text-[#166534] font-semibold">QC: {st.qualityCheckpoint}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {printSop.versions[0].foodSafetyChecks && (
                  <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#BBF7D0]">
                    <strong>Food Safety Checks:</strong> {printSop.versions[0].foodSafetyChecks}
                  </div>
                )}
                {printSop.versions[0].allergenHandlingNotes && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                    <strong>Allergen Handling:</strong> {printSop.versions[0].allergenHandlingNotes}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
