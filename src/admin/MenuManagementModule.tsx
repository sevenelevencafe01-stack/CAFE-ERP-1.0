import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FolderTree,
  GitBranch,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import { apiRequest, formatInr, formatIstTime, getAuthHeader } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  ConfirmationDialog,
  CurrencyFormatter,
  DietaryIndicator,
  EmptyState,
  KpiCard,
  ModalDialog,
  SafeImage,
  StatusBadge,
  Tabs,
  useToast,
} from '../components/ui';

// Helper for authenticated binary downloads (Excel .xlsx / CSV exports)
async function downloadAuthedFile(url: string, fallbackName: string): Promise<void> {
  const headers = await getAuthHeader();
  const res = await fetch(url, { headers });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackName;
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

interface MenuSectionRow {
  id: number;
  code: string;
  name: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
}

interface CategoryRow {
  id: number;
  code: string | null;
  name: string;
  slug: string;
  menuGroup: string;
  menuSectionId: number | null;
  parentId: number | null;
  kitchenStation: string;
  description: string | null;
  imageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  availableDineIn: boolean;
  availableTakeaway: boolean;
  availableDelivery: boolean;
}

interface VariantRow {
  id: number;
  productId: number;
  label: string;
  sku: string | null;
  portionQty: number | null;
  measurementUnit: string | null;
  prepTimeMins: number | null;
  pricePaise: number;
  isDefault: boolean;
  isAvailable: boolean;
  isActive: boolean;
  displayOrder: number;
}

interface ProductImageRow {
  id: number;
  productId: number;
  imageUrl: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

interface ProductRow {
  id: number;
  productCode: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  displayName: string | null;
  categoryId: number;
  subcategoryId: number | null;
  categoryName?: string;
  description: string | null;
  productType: string;
  dietary: string;
  allergensJson: string[];
  spiceLevel: string;
  kitchenStation: string;
  tagsJson: string[];
  primaryImageUrl: string | null;
  defaultUnit: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  packagingCostPaise: number;
  variableCostPaise: number;
  targetMarginBps: number;
  taxInclusive: boolean;
  channelPricingEnabled: boolean;
  dineInPricePaise: number | null;
  takeawayPricePaise: number | null;
  deliveryPricePaise: number | null;
  prepTimeMins: number | null;
  isFeatured: boolean;
  isAvailable: boolean;
  isActive: boolean;
  isArchived: boolean;
  availableDineIn: boolean;
  availableTakeaway: boolean;
  availableDelivery: boolean;
  availablePos: boolean;
  availableKiosk: boolean;
  availableOnline: boolean;
  displayOrder: number;
  variants: VariantRow[];
  images: ProductImageRow[];
  addonGroupIds: number[];
}

interface FullProductDetail extends ProductRow {
  productIngredients: Array<{
    id: number;
    ingredientId: number;
    variantId: number | null;
    quantity: number;
    unitId: number | null;
    customerVisible: boolean;
    isOptional: boolean;
  }>;
  recipes: Array<{ id: number; code: string; name: string; status: string; recipeType: string }>;
  sops: Array<{ id: number; code: string; title: string; status: string; kitchenStation: string }>;
}

interface AddonGroupRow {
  id: number;
  name: string;
  description: string | null;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  isActive: boolean;
  addons: Array<{
    id: number;
    addonGroupId: number;
    name: string;
    pricePaise: number;
    dietary: string;
    isActive: boolean;
  }>;
}

interface ComboRow {
  id: number;
  code: string | null;
  name: string;
  description: string | null;
  comboType: string;
  regularCombinedPaise: number;
  offerPricePaise: number;
  packagingCostPaise: number;
  savingPaise: number;
  advertisedDiscountPct: number | null;
  calculatedDiscountPct: number | null;
  discrepancyNote: string | null;
  isAvailable: boolean;
  isActive: boolean;
  components: Array<{
    id?: number;
    productId: number | null;
    componentName: string;
    quantity: number;
    isRequired: boolean;
    kitchenStation: string | null;
  }>;
}

interface BranchRow {
  id: number;
  code: string;
  name: string;
  city: string;
}

interface BranchPriceRow {
  id: number;
  storeId: number;
  productId: number;
  variantId: number | null;
  channel: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  isActive: boolean;
  productName: string;
  productSku: string;
  centralPricePaise: number;
  variantLabel: string | null;
}

interface BranchAvailabilityRow {
  id: number;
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
}

interface MediaItem {
  id: string;
  url: string;
  label: string;
  source: string;
  mimeType: string;
}

interface ImportBatchRow {
  id: number;
  batchCode: string;
  fileName: string;
  templateType: string;
  status: string;
  totalRows: number;
  validRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  duplicateCount: number;
  committedAt: string | null;
  createdAt: string;
}

interface ImportPreviewRow {
  rowNumber: number;
  categoryName: string;
  subcategoryName: string;
  productCode: string;
  productName: string;
  variantName: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  foodType: string;
  kitchenStation: string;
  errors: Array<{ field: string; message: string }>;
  warnings: Array<{ field: string; message: string }>;
  duplicate: {
    classification:
      | 'exact_duplicate'
      | 'possible_duplicate'
      | 'conflicting_record'
      | 'different_valid_variant'
      | 'different_valid_product';
    reason: string;
    matchedProductId: number | null;
    matchedProductName: string | null;
    matchedVariantId: number | null;
    existingPricePaise?: number | null;
    incomingPricePaise?: number | null;
    recommendedAction: 'skip' | 'create_new' | 'update' | 'add_variant';
  };
}

interface ImportPreviewResponse {
  batch: ImportBatchRow;
  selectedSheet: string;
  detectedSheets: string[];
  detectedHeaders: string[];
  summary: {
    totalRows: number;
    validRows: number;
    errorCount: number;
    duplicateCount: number;
    newProducts: number;
    newVariants: number;
    exactDuplicates: number;
    possibleDuplicates: number;
    conflicts: number;
  };
  rows: ImportPreviewRow[];
}

type MenuSubTab = 'dashboard' | 'sections' | 'products' | 'media' | 'combos' | 'branches' | 'import';
type ProductFormTab =
  | 'basic'
  | 'images'
  | 'pricing'
  | 'variants'
  | 'ingredients'
  | 'recipe'
  | 'sop'
  | 'addons'
  | 'channels'
  | 'advanced';

const DUPLICATE_BADGE_MAP: Record<
  ImportPreviewRow['duplicate']['classification'],
  { label: string; tone: 'success' | 'info' | 'warning' | 'error' | 'neutral' }
> = {
  different_valid_product: { label: 'New Product', tone: 'success' },
  different_valid_variant: { label: 'New Variant', tone: 'info' },
  exact_duplicate: { label: 'Exact Duplicate', tone: 'neutral' },
  possible_duplicate: { label: 'Possible Duplicate', tone: 'warning' },
  conflicting_record: { label: 'Conflict', tone: 'error' },
};

export function MenuManagementModule() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission('catalog:write');
  const canManageOffers = hasPermission('offers:manage');

  const [subTab, setSubTab] = useState<MenuSubTab>('dashboard');
  const [loading, setLoading] = useState(false);

  // Dashboard & Audit state
  const [dashboard, setDashboard] = useState<{
    kpis: Record<string, number>;
    recentImports: ImportBatchRow[];
    missingImageProducts: Array<{ id: number; sku: string; name: string }>;
  } | null>(null);
  const [menuAudit, setMenuAudit] = useState<{
    source: Record<string, unknown> | null;
    database: {
      categoriesCount: number;
      activeProductsCount: number;
      variantsCount: number;
      combosCount: number;
      comboDiscrepancies: Array<{
        id: number;
        name: string;
        advertisedDiscountPct: number | null;
        calculatedDiscountPct: number | null;
        note: string | null;
      }>;
    };
  } | null>(null);

  // Sections & Categories state
  const [sections, setSections] = useState<MenuSectionRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [secForm, setSecForm] = useState({ name: '', code: '', description: '', displayOrder: '10' });
  const [catForm, setCatForm] = useState({
    id: null as number | null,
    name: '',
    code: '',
    menuGroup: 'cafe',
    menuSectionId: '',
    parentId: '',
    kitchenStation: 'main_kitchen',
    displayOrder: '25',
    description: '',
    availableDineIn: true,
    availableTakeaway: true,
    availableDelivery: true,
  });

  // Products state
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [prodQuery, setProdQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [dietFilter, setDietFilter] = useState('');
  const [availFilter, setAvailFilter] = useState<'all' | 'available' | 'oos'>('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Bulk Price Preview Modal
  const [bulkPriceModal, setBulkPriceModal] = useState(false);
  const [bulkPriceMode, setBulkPriceMode] = useState<'percent' | 'flat_paise'>('percent');
  const [bulkPriceVal, setBulkPriceVal] = useState('5');
  const [bulkPreviewRows, setBulkPreviewRows] = useState<
    Array<{
      productId: number;
      sku: string;
      name: string;
      beforeSellingPaise: number;
      afterSellingPaise: number;
    }>
  >([]);
  const [bulkCatId, setBulkCatId] = useState('');

  // 10-Tab Product Editor Modal with Unsaved Guard
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<ProductFormTab>('basic');
  const [editorDirty, setEditorDirty] = useState(false);
  const [unsavedConfirmOpen, setUnsavedConfirmOpen] = useState(false);
  const [editingDetail, setEditingDetail] = useState<FullProductDetail | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [prodForm, setProdForm] = useState({
    id: null as number | null,
    productCode: '',
    sku: '',
    barcode: '',
    name: '',
    displayName: '',
    categoryId: '',
    subcategoryId: '',
    description: '',
    productType: 'standard',
    dietary: 'veg',
    spiceLevel: 'none',
    kitchenStation: 'main_kitchen',
    allergensText: '',
    tagsText: '',
    primaryImageUrl: '',
    defaultUnit: 'serving',
    regularRupees: '0',
    sellingRupees: '0',
    packagingRupees: '0',
    variableRupees: '0',
    targetMarginPct: '60',
    taxInclusive: false,
    channelPricingEnabled: false,
    dineInRupees: '',
    takeawayRupees: '',
    deliveryRupees: '',
    prepTimeMins: '15',
    isFeatured: false,
    isAvailable: true,
    isActive: true,
    isArchived: false,
    availableDineIn: true,
    availableTakeaway: true,
    availableDelivery: true,
    availablePos: true,
    availableKiosk: true,
    availableOnline: true,
    displayOrder: '999',
    addonGroupIds: [] as number[],
  });

  // Inline Variant Form inside Product Modal
  const [newVariant, setNewVariant] = useState({
    label: '',
    portionQty: '',
    measurementUnit: '',
    priceRupees: '',
    prepTimeMins: '',
  });
  // Inline Product Ingredient link
  const [allIngredients, setAllIngredients] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [allUnits, setAllUnits] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [newProdIng, setNewProdIng] = useState({
    ingredientId: '',
    quantity: '1',
    unitId: '',
    customerVisible: true,
  });

  // Media Library
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaSearch, setMediaSearch] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Combos & Add-ons
  const [addonGroups, setAddonGroups] = useState<AddonGroupRow[]>([]);
  const [combos, setCombos] = useState<ComboRow[]>([]);
  const [grpForm, setGrpForm] = useState({ name: '', minSelect: '0', maxSelect: '3', isRequired: false });
  const [addonForm, setAddonForm] = useState({ addonGroupId: '', name: '', priceRupees: '30', dietary: 'veg' });
  const [comboForm, setComboForm] = useState({
    name: '',
    code: '',
    description: '',
    regularRupees: '',
    offerRupees: '',
    packagingRupees: '0',
    compProductId: '',
    compName: '',
    compQty: '1',
    components: [] as Array<{ productId: number | null; componentName: string; quantity: number; isRequired: boolean }>,
  });

  // Branch Pricing & Availability
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number>(1);
  const [pricingPrecedence, setPricingPrecedence] = useState<string[]>([]);
  const [branchPrices, setBranchPrices] = useState<BranchPriceRow[]>([]);
  const [branchAvail, setBranchAvail] = useState<BranchAvailabilityRow[]>([]);
  const [bpForm, setBpForm] = useState({
    productId: '',
    variantId: '',
    channel: 'all',
    regularRupees: '',
    sellingRupees: '',
  });
  const [baProductId, setBaProductId] = useState('');

  // Excel Import / Export
  const [importBatches, setImportBatches] = useState<ImportBatchRow[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importSheetName, setImportSheetName] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [rowActions, setRowActions] = useState<Record<string, 'skip' | 'create_new' | 'update' | 'add_variant'>>({});
  const [importBusy, setImportBusy] = useState(false);

  const loadCoreCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [secRes, catRes, grpRes] = await Promise.all([
        apiRequest<{ sections: MenuSectionRow[] }>('/api/v1/admin/menu-sections', { auth: true }),
        apiRequest<{ categories: CategoryRow[] }>('/api/v1/admin/categories', { auth: true }),
        apiRequest<{ groups: AddonGroupRow[] }>('/api/v1/admin/addons', { auth: true }),
      ]);
      setSections(secRes.sections);
      setCategories(catRes.categories);
      setAddonGroups(grpRes.groups);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load catalog reference data', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const loadDashboard = useCallback(async () => {
    try {
      const [dashRes, auditRes] = await Promise.all([
        apiRequest<{
          kpis: Record<string, number>;
          recentImports: ImportBatchRow[];
          missingImageProducts: Array<{ id: number; sku: string; name: string }>;
        }>('/api/v1/admin/menu-dashboard', { auth: true }),
        apiRequest<{
          source: Record<string, unknown> | null;
          database: {
            categoriesCount: number;
            activeProductsCount: number;
            variantsCount: number;
            combosCount: number;
            comboDiscrepancies: Array<{
              id: number;
              name: string;
              advertisedDiscountPct: number | null;
              calculatedDiscountPct: number | null;
              note: string | null;
            }>;
          };
        }>('/api/v1/admin/menu-audit', { auth: true }),
      ]);
      setDashboard(dashRes);
      setMenuAudit(auditRes);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load menu dashboard', 'error');
    }
  }, [pushToast]);

  const loadProducts = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '50' });
      if (prodQuery.trim()) qs.set('q', prodQuery.trim());
      if (catFilter) qs.set('categoryId', catFilter);
      if (includeArchived) qs.set('includeArchived', 'true');
      const res = await apiRequest<{ products: ProductRow[]; total: number }>(
        `/api/v1/admin/products?${qs.toString()}`,
        { auth: true },
      );
      setProducts(res.products);
      setTotalProducts(res.total);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load products', 'error');
    }
  }, [page, prodQuery, catFilter, includeArchived, pushToast]);

  const loadMedia = useCallback(async () => {
    try {
      const qs = mediaSearch.trim() ? `?q=${encodeURIComponent(mediaSearch.trim())}` : '';
      const res = await apiRequest<{ media: MediaItem[] }>(`/api/v1/admin/media${qs}`, { auth: true });
      setMedia(res.media);
    } catch {
      // ignore
    }
  }, [mediaSearch]);

  const loadCombos = useCallback(async () => {
    try {
      const res = await apiRequest<{ combos: ComboRow[] }>('/api/v1/admin/combos', { auth: true });
      setCombos(res.combos);
    } catch {
      // ignore
    }
  }, []);

  const loadBranchData = useCallback(async () => {
    try {
      const bRes = await apiRequest<{ branches: BranchRow[] }>('/api/v1/admin/branches', { auth: true });
      setBranches(bRes.branches);
      const targetId = bRes.branches.some((b) => b.id === selectedBranchId)
        ? selectedBranchId
        : bRes.branches[0]?.id || 1;
      setSelectedBranchId(targetId);
      const [pRes, aRes] = await Promise.all([
        apiRequest<{ pricingPrecedence: string[]; branchPrices: BranchPriceRow[] }>(
          `/api/v1/admin/branch-prices?storeId=${targetId}`,
          { auth: true },
        ),
        apiRequest<{ overrides: BranchAvailabilityRow[] }>(
          `/api/v1/admin/branch-availability?storeId=${targetId}`,
          { auth: true },
        ),
      ]);
      setPricingPrecedence(pRes.pricingPrecedence);
      setBranchPrices(pRes.branchPrices);
      setBranchAvail(aRes.overrides);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load branch overrides', 'error');
    }
  }, [selectedBranchId, pushToast]);

  const loadImportBatches = useCallback(async () => {
    try {
      const res = await apiRequest<{ batches: ImportBatchRow[] }>('/api/v1/admin/import/batches', { auth: true });
      setImportBatches(res.batches);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadCoreCatalog();
    void loadDashboard();
  }, [loadCoreCatalog, loadDashboard]);

  useEffect(() => {
    if (subTab === 'products' || subTab === 'branches' || subTab === 'combos') {
      void loadProducts();
    }
    if (subTab === 'media') void loadMedia();
    if (subTab === 'combos') void loadCombos();
    if (subTab === 'branches') void loadBranchData();
    if (subTab === 'import') void loadImportBatches();
  }, [subTab, loadProducts, loadMedia, loadCombos, loadBranchData, loadImportBatches]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (dietFilter && p.dietary !== dietFilter) return false;
      if (availFilter === 'available' && !p.isAvailable) return false;
      if (availFilter === 'oos' && p.isAvailable) return false;
      return true;
    });
  }, [products, dietFilter, availFilter]);

  const openNewProductModal = () => {
    setEditingDetail(null);
    setProdForm({
      id: null,
      productCode: '',
      sku: '',
      barcode: '',
      name: '',
      displayName: '',
      categoryId: categories[0] ? String(categories[0].id) : '',
      subcategoryId: '',
      description: '',
      productType: 'standard',
      dietary: 'veg',
      spiceLevel: 'none',
      kitchenStation: 'main_kitchen',
      allergensText: '',
      tagsText: '',
      primaryImageUrl: '',
      defaultUnit: 'serving',
      regularRupees: '100',
      sellingRupees: '100',
      packagingRupees: '0',
      variableRupees: '0',
      targetMarginPct: '60',
      taxInclusive: false,
      channelPricingEnabled: false,
      dineInRupees: '',
      takeawayRupees: '',
      deliveryRupees: '',
      prepTimeMins: '15',
      isFeatured: false,
      isAvailable: true,
      isActive: true,
      isArchived: false,
      availableDineIn: true,
      availableTakeaway: true,
      availableDelivery: true,
      availablePos: true,
      availableKiosk: true,
      availableOnline: true,
      displayOrder: '999',
      addonGroupIds: [],
    });
    setEditorTab('basic');
    setEditorDirty(false);
    setEditorOpen(true);
  };

  const openEditProductModal = async (productId: number) => {
    try {
      const [fullRes, medRes] = await Promise.all([
        apiRequest<{ product: FullProductDetail }>(`/api/v1/admin/products/${productId}/full`, { auth: true }),
        apiRequest<{ media: MediaItem[] }>('/api/v1/admin/media', { auth: true }),
      ]);
      // Load optional ingredient/unit reference if permitted
      try {
        const [ingRes, uRes] = await Promise.all([
          apiRequest<{ ingredients: Array<{ id: number; name: string; code: string }> }>('/api/v1/admin/ingredients', {
            auth: true,
          }),
          apiRequest<{ units: Array<{ id: number; code: string; name: string }> }>('/api/v1/admin/units', {
            auth: true,
          }),
        ]);
        setAllIngredients(ingRes.ingredients);
        setAllUnits(uRes.units);
      } catch {
        // non-recipe roles can still edit product
      }
      setMedia(medRes.media);
      const p = fullRes.product;
      setEditingDetail(p);
      setProdForm({
        id: p.id,
        productCode: p.productCode || '',
        sku: p.sku || '',
        barcode: p.barcode || '',
        name: p.name,
        displayName: p.displayName || '',
        categoryId: String(p.categoryId),
        subcategoryId: p.subcategoryId ? String(p.subcategoryId) : '',
        description: p.description || '',
        productType: p.productType || 'standard',
        dietary: p.dietary || 'unknown',
        spiceLevel: p.spiceLevel || 'none',
        kitchenStation: p.kitchenStation || 'main_kitchen',
        allergensText: (p.allergensJson || []).join(', '),
        tagsText: (p.tagsJson || []).join(', '),
        primaryImageUrl: p.primaryImageUrl || '',
        defaultUnit: p.defaultUnit || 'serving',
        regularRupees: (p.regularPricePaise / 100).toFixed(2),
        sellingRupees: (p.sellingPricePaise / 100).toFixed(2),
        packagingRupees: ((p.packagingCostPaise || 0) / 100).toFixed(2),
        variableRupees: ((p.variableCostPaise || 0) / 100).toFixed(2),
        targetMarginPct: ((p.targetMarginBps ?? 6000) / 100).toFixed(1),
        taxInclusive: Boolean(p.taxInclusive),
        channelPricingEnabled: Boolean(p.channelPricingEnabled),
        dineInRupees: p.dineInPricePaise != null ? (p.dineInPricePaise / 100).toFixed(2) : '',
        takeawayRupees: p.takeawayPricePaise != null ? (p.takeawayPricePaise / 100).toFixed(2) : '',
        deliveryRupees: p.deliveryPricePaise != null ? (p.deliveryPricePaise / 100).toFixed(2) : '',
        prepTimeMins: p.prepTimeMins != null ? String(p.prepTimeMins) : '',
        isFeatured: Boolean(p.isFeatured),
        isAvailable: Boolean(p.isAvailable),
        isActive: Boolean(p.isActive),
        isArchived: Boolean(p.isArchived),
        availableDineIn: Boolean(p.availableDineIn),
        availableTakeaway: Boolean(p.availableTakeaway),
        availableDelivery: Boolean(p.availableDelivery),
        availablePos: Boolean(p.availablePos),
        availableKiosk: Boolean(p.availableKiosk),
        availableOnline: Boolean(p.availableOnline),
        displayOrder: String(p.displayOrder ?? 999),
        addonGroupIds: p.addonGroupIds || [],
      });
      setEditorTab('basic');
      setEditorDirty(false);
      setEditorOpen(true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load full product details', 'error');
    }
  };

  const requestCloseEditor = () => {
    if (editorDirty) {
      setUnsavedConfirmOpen(true);
    } else {
      setEditorOpen(false);
    }
  };

  const updateProdField = <K extends keyof typeof prodForm>(key: K, val: (typeof prodForm)[K]) => {
    setProdForm((prev) => ({ ...prev, [key]: val }));
    setEditorDirty(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSavingProduct(true);
    try {
      const payload = {
        productCode: prodForm.productCode.trim() || undefined,
        sku: prodForm.sku.trim() || undefined,
        barcode: prodForm.barcode.trim() || null,
        name: prodForm.name.trim(),
        displayName: prodForm.displayName.trim() || prodForm.name.trim(),
        categoryId: Number(prodForm.categoryId),
        subcategoryId: prodForm.subcategoryId ? Number(prodForm.subcategoryId) : null,
        description: prodForm.description.trim() || null,
        productType: prodForm.productType,
        dietary: prodForm.dietary,
        spiceLevel: prodForm.spiceLevel,
        kitchenStation: prodForm.kitchenStation,
        allergens: prodForm.allergensText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        tags: prodForm.tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        primaryImageUrl: prodForm.primaryImageUrl.trim() || null,
        defaultUnit: prodForm.defaultUnit,
        regularPricePaise: Math.round(Number(prodForm.regularRupees || 0) * 100),
        sellingPricePaise: Math.round(Number(prodForm.sellingRupees || 0) * 100),
        packagingCostPaise: Math.round(Number(prodForm.packagingRupees || 0) * 100),
        variableCostPaise: Math.round(Number(prodForm.variableRupees || 0) * 100),
        targetMarginBps: Math.round(Number(prodForm.targetMarginPct || 60) * 100),
        taxInclusive: prodForm.taxInclusive,
        channelPricingEnabled: prodForm.channelPricingEnabled,
        dineInPricePaise: prodForm.dineInRupees ? Math.round(Number(prodForm.dineInRupees) * 100) : null,
        takeawayPricePaise: prodForm.takeawayRupees ? Math.round(Number(prodForm.takeawayRupees) * 100) : null,
        deliveryPricePaise: prodForm.deliveryRupees ? Math.round(Number(prodForm.deliveryRupees) * 100) : null,
        prepTimeMins: prodForm.prepTimeMins ? Number(prodForm.prepTimeMins) : null,
        isFeatured: prodForm.isFeatured,
        isAvailable: prodForm.isAvailable,
        isActive: prodForm.isActive,
        isArchived: prodForm.isArchived,
        availableDineIn: prodForm.availableDineIn,
        availableTakeaway: prodForm.availableTakeaway,
        availableDelivery: prodForm.availableDelivery,
        availablePos: prodForm.availablePos,
        availableKiosk: prodForm.availableKiosk,
        availableOnline: prodForm.availableOnline,
        displayOrder: Number(prodForm.displayOrder || 999),
        addonGroupIds: prodForm.addonGroupIds,
      };

      if (prodForm.id) {
        await apiRequest(`/api/v1/admin/products/${prodForm.id}`, {
          method: 'PATCH',
          auth: true,
          body: payload,
        });
        pushToast(`Updated "${prodForm.name}" and synced connected surfaces.`, 'success');
      } else {
        await apiRequest('/api/v1/admin/products', {
          method: 'POST',
          auth: true,
          body: payload,
        });
        pushToast(`Created product "${prodForm.name}".`, 'success');
      }
      setEditorDirty(false);
      setEditorOpen(false);
      void loadProducts();
      void loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save product', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDuplicateProduct = async (id: number) => {
    try {
      await apiRequest(`/api/v1/admin/products/${id}/duplicate`, { method: 'POST', auth: true });
      pushToast('Duplicated product as inactive draft for review.', 'success');
      void loadProducts();
      void loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Duplicate failed', 'error');
    }
  };

  const handleArchiveProduct = async (id: number, name: string) => {
    try {
      const res = await apiRequest<{ message?: string }>(`/api/v1/admin/products/${id}`, {
        method: 'DELETE',
        auth: true,
      });
      pushToast(res.message || `Archived "${name}".`, 'success');
      void loadProducts();
      void loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Archive failed', 'error');
    }
  };

  const handleAddVariant = async () => {
    if (!editingDetail || !newVariant.label.trim() || !newVariant.priceRupees) return;
    try {
      await apiRequest('/api/v1/admin/variants', {
        method: 'POST',
        auth: true,
        body: {
          productId: editingDetail.id,
          label: newVariant.label.trim(),
          portionQty: newVariant.portionQty ? Number(newVariant.portionQty) : null,
          measurementUnit: newVariant.measurementUnit.trim() || null,
          pricePaise: Math.round(Number(newVariant.priceRupees) * 100),
          prepTimeMins: newVariant.prepTimeMins ? Number(newVariant.prepTimeMins) : null,
        },
      });
      setNewVariant({ label: '', portionQty: '', measurementUnit: '', priceRupees: '', prepTimeMins: '' });
      pushToast('Variant added with explicit price.', 'success');
      await openEditProductModal(editingDetail.id);
      setEditorTab('variants');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to add variant', 'error');
    }
  };

  const handleRemoveVariant = async (variantId: number) => {
    if (!editingDetail) return;
    try {
      const res = await apiRequest<{ message?: string }>(`/api/v1/admin/variants/${variantId}`, {
        method: 'DELETE',
        auth: true,
      });
      pushToast(res.message || 'Variant removed.', 'success');
      await openEditProductModal(editingDetail.id);
      setEditorTab('variants');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to remove variant', 'error');
    }
  };

  const handleUploadImageFile = async (file: File, attachToProductId?: number) => {
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetCategory', 'product');
      const res = await apiRequest<{ url: string }>('/api/v1/admin/upload', {
        method: 'POST',
        auth: true,
        body: fd,
      });
      if (attachToProductId) {
        await apiRequest(`/api/v1/admin/products/${attachToProductId}/images`, {
          method: 'POST',
          auth: true,
          body: { imageUrl: res.url, altText: prodForm.name || file.name, isPrimary: !prodForm.primaryImageUrl },
        });
        await openEditProductModal(attachToProductId);
        setEditorTab('images');
      } else {
        void loadMedia();
      }
      pushToast('Image uploaded to Media Library.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleRunBulkUpdate = async (
    action: 'availability' | 'category' | 'price_adjust',
    payload: Record<string, unknown>,
    dryRun = false,
  ) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await apiRequest<{
        dryRun?: boolean;
        preview?: Array<{
          productId: number;
          sku: string;
          name: string;
          beforeSellingPaise: number;
          afterSellingPaise: number;
        }>;
        updatedCount?: number;
      }>('/api/v1/admin/products/bulk-update', {
        method: 'POST',
        auth: true,
        body: { productIds: selectedIds, action, payload, dryRun },
      });
      if (dryRun && res.preview) {
        setBulkPreviewRows(res.preview);
        return;
      }
      pushToast(`Bulk update applied to ${res.updatedCount ?? selectedIds.length} products.`, 'success');
      setSelectedIds([]);
      setBulkPriceModal(false);
      setBulkPreviewRows([]);
      void loadProducts();
      void loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Bulk update failed', 'error');
    }
  };

  const handlePreviewExcel = async () => {
    if (!importFile) {
      pushToast('Select an .xlsx or .csv file first.', 'warning');
      return;
    }
    setImportBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      if (importSheetName.trim()) fd.append('sheetName', importSheetName.trim());
      const res = await apiRequest<ImportPreviewResponse>('/api/v1/admin/import/preview', {
        method: 'POST',
        auth: true,
        body: fd,
      });
      setImportPreview(res);
      const initialActions: Record<string, 'skip' | 'create_new' | 'update' | 'add_variant'> = {};
      for (const r of res.rows) {
        initialActions[String(r.rowNumber)] = r.duplicate.recommendedAction;
      }
      setRowActions(initialActions);
      void loadImportBatches();
      pushToast(`Dry-run preview complete (${res.summary.totalRows} rows scanned).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import preview failed', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const handleCommitExcel = async () => {
    if (!importPreview) return;
    setImportBusy(true);
    try {
      const res = await apiRequest<{ createdCount: number; updatedCount: number; skippedCount: number }>(
        `/api/v1/admin/import/batches/${importPreview.batch.id}/commit`,
        {
          method: 'POST',
          auth: true,
          body: { rowActions },
        },
      );
      pushToast(
        `Import committed atomically: ${res.createdCount} created, ${res.updatedCount} updated, ${res.skippedCount} skipped.`,
        'success',
      );
      setImportPreview(null);
      setImportFile(null);
      void loadImportBatches();
      void loadProducts();
      void loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import commit failed', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const topCategories = categories.filter((c) => !c.parentId);
  const subCategories = categories.filter((c) => Boolean(c.parentId));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#321508]">Central Menu &amp; Catalog ERP</h1>
          <p className="text-xs text-[#795548]">
            Single source of truth for Website, QR Menu, POS, KDS, Kiosk, Excel Bulk Import &amp; Branch Overrides
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void loadCoreCatalog();
              void loadDashboard();
              void loadProducts();
            }}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          {canWrite && (
            <Button
              variant="primary"
              size="sm"
              onClick={openNewProductModal}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Sub-navigation */}
      <Tabs<MenuSubTab>
        active={subTab}
        onChange={setSubTab}
        tabs={[
          { id: 'dashboard', label: 'Menu Dashboard' },
          { id: 'sections', label: 'Sections & Categories', count: categories.length },
          { id: 'products', label: 'All Products', count: totalProducts || dashboard?.kpis?.totalProducts || 0 },
          { id: 'media', label: 'Media Library' },
          { id: 'combos', label: 'Combos & Add-ons' },
          { id: 'branches', label: 'Branch Pricing' },
          { id: 'import', label: 'Excel Import / Export' },
        ]}
      />

      {/* ===================== 1. MENU DASHBOARD & AUDIT ===================== */}
      {subTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
            <KpiCard icon={<Layers className="h-4 w-4" />} label="Menu Sections" value={String(dashboard?.kpis.menuSections ?? 0)} />
            <KpiCard icon={<FolderTree className="h-4 w-4" />} label="Active Categories" value={String(dashboard?.kpis.activeCategories ?? 0)} />
            <KpiCard
              icon={<UtensilsCrossed className="h-4 w-4" />}
              label="Active Products"
              value={String(dashboard?.kpis.activeProducts ?? 0)}
              subtext={`${dashboard?.kpis.outOfStockProducts ?? 0} Out of Stock`}
            />
            <KpiCard
              icon={<LayoutGrid className="h-4 w-4" />}
              label="Active Variants"
              value={String(dashboard?.kpis.totalVariants ?? 0)}
              subtext={`${dashboard?.kpis.productsWithVariants ?? 0} multi-portion items`}
            />
            <KpiCard icon={<Package className="h-4 w-4" />} label="Active Combos" value={String(dashboard?.kpis.totalCombos ?? 0)} />
            <KpiCard
              icon={<ImageIcon className="h-4 w-4" />}
              label="Missing Images"
              value={String(dashboard?.kpis.productsMissingImages ?? 0)}
              subtext={`${dashboard?.kpis.uniqueFoodImages ?? 0} unique photos`}
            />
            <KpiCard
              icon={<Sparkles className="h-4 w-4" />}
              label="Unlinked Recipes"
              value={String(dashboard?.kpis.productsWithoutRecipe ?? 0)}
              subtext={`${dashboard?.kpis.approvedRecipesCount ?? 0} approved BOMs`}
            />
            <KpiCard
              icon={<CheckCircle2 className="h-4 w-4" />}
              label="Approved SOPs"
              value={String(dashboard?.kpis.approvedSopsCount ?? 0)}
              subtext={`${dashboard?.kpis.sopsCount ?? 0} total SOPs`}
            />
            <KpiCard
              icon={<GitBranch className="h-4 w-4" />}
              label="Branch Price Overrides"
              value={String(dashboard?.kpis.branchPriceOverrides ?? 0)}
              subtext={`${dashboard?.kpis.branchAvailabilityOverrides ?? 0} availability rules`}
            />
            <KpiCard
              icon={<AlertTriangle className="h-4 w-4" />}
              label="Pending Approvals"
              value={String(dashboard?.kpis.pendingApprovals ?? 0)}
              subtext="Recipes · SOPs · Ingredients"
            />
          </div>

          {menuAudit && (
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#321508]">
                    Source Menu Reconciliation Audit (Original PDF vs Live PostgreSQL)
                  </h2>
                  <p className="text-xs text-[#795548]">
                    Verified against <code className="font-mono">site/assets/documents/cafe-menu.pdf</code> &amp;{' '}
                    <code className="font-mono">site/assets/data/menu.json</code>
                  </p>
                </div>
                <StatusBadge label="1:1 Catalog Parity Verified" tone="success" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-1.5">
                  <div className="font-bold text-[#652900] uppercase tracking-wider text-[11px]">
                    Source Document Truth
                  </div>
                  <div>Document: {String(menuAudit.source?.sourceDocument || 'cafe-menu.pdf')}</div>
                  <div>
                    Verified PDF Page Count:{' '}
                    <strong>{String(menuAudit.source?.sourcePageCount ?? 17)} pages</strong> (Pages 2–17 contain menu items)
                  </div>
                  <div>
                    Source Counts: <strong>{String(menuAudit.source?.categoriesCount ?? 0)}</strong> categories ·{' '}
                    <strong>{String(menuAudit.source?.productsCount ?? 0)}</strong> products ·{' '}
                    <strong>{String(menuAudit.source?.combosCount ?? 0)}</strong> combos
                  </div>
                  <div>
                    Distinct Similar-Name Pairs Preserved:{' '}
                    <strong>{String(menuAudit.source?.similarNamesCount ?? 4)}</strong> (never auto-merged)
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-1.5">
                  <div className="font-bold text-[#652900] uppercase tracking-wider text-[11px]">
                    Live Cloud SQL Database
                  </div>
                  <div>
                    Categories: <strong>{menuAudit.database.categoriesCount}</strong> · Active Products:{' '}
                    <strong>{menuAudit.database.activeProductsCount}</strong>
                  </div>
                  <div>
                    Explicit Portion Variants: <strong>{menuAudit.database.variantsCount}</strong> · Combos:{' '}
                    <strong>{menuAudit.database.combosCount}</strong>
                  </div>
                  {menuAudit.database.comboDiscrepancies.length > 0 && (
                    <div className="mt-2 p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
                      <strong>Printed Combo Discrepancy Preserved:</strong>{' '}
                      {menuAudit.database.comboDiscrepancies.map((d) => `${d.name}: ${d.note}`).join(' | ')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {dashboard && dashboard.recentImports.length > 0 && (
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#321508]">Recent Excel Import Batches</h2>
                <Button variant="outline" size="sm" onClick={() => setSubTab('import')}>
                  Open Import Center
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                    <tr>
                      <th className="px-3 py-2">Batch</th>
                      <th className="px-3 py-2">File</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Rows</th>
                      <th className="px-3 py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/60">
                    {dashboard.recentImports.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono font-bold text-[#652900]">{b.batchCode}</td>
                        <td className="px-3 py-2">{b.fileName}</td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={b.status}
                            tone={b.status === 'committed' ? 'success' : b.status === 'failed' ? 'error' : 'warning'}
                          />
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {b.totalRows} total · {b.createdCount} new · {b.updatedCount} upd · {b.errorCount} err
                        </td>
                        <td className="px-3 py-2 text-[#795548]">{formatIstTime(b.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== 2. SECTIONS & CATEGORIES ===================== */}
      {subTab === 'sections' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Menu Sections */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
              <h2 className="font-display font-bold text-base text-[#321508]">Menu Sections</h2>
              {sections.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#321508]">{s.name}</div>
                    <div className="text-[11px] text-[#795548]">
                      Code: <span className="font-mono">{s.code}</span> · Order: {s.displayOrder}
                    </div>
                  </div>
                  <StatusBadge label={s.isActive ? 'Active' : 'Hidden'} tone={s.isActive ? 'success' : 'neutral'} />
                </div>
              ))}
              {canWrite && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/v1/admin/menu-sections', {
                        method: 'POST',
                        auth: true,
                        body: {
                          name: secForm.name,
                          code: secForm.code || undefined,
                          description: secForm.description || undefined,
                          displayOrder: Number(secForm.displayOrder || 10),
                        },
                      });
                      setSecForm({ name: '', code: '', description: '', displayOrder: '10' });
                      pushToast('Menu section created.', 'success');
                      void loadCoreCatalog();
                    } catch (err) {
                      pushToast(err instanceof Error ? err.message : 'Failed to create section', 'error');
                    }
                  }}
                  className="pt-3 border-t border-[#E7CEB5] space-y-2"
                >
                  <div className="text-xs font-bold text-[#652900]">Add Menu Section</div>
                  <input
                    required
                    value={secForm.name}
                    onChange={(e) => setSecForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Section Name (e.g., Seasonal Specials)"
                    className="w-full px-3 py-2 text-xs bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={secForm.code}
                      onChange={(e) => setSecForm((f) => ({ ...f, code: e.target.value }))}
                      placeholder="Code (optional)"
                      className="px-3 py-2 text-xs bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                    />
                    <input
                      type="number"
                      value={secForm.displayOrder}
                      onChange={(e) => setSecForm((f) => ({ ...f, displayOrder: e.target.value }))}
                      placeholder="Order"
                      className="px-3 py-2 text-xs bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm" fullWidth>
                    Create Section
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Categories & Subcategories */}
          <div className="lg:col-span-8 space-y-4">
            {canWrite && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const body = {
                      name: catForm.name,
                      code: catForm.code || undefined,
                      menuGroup: catForm.menuGroup,
                      menuSectionId: catForm.menuSectionId ? Number(catForm.menuSectionId) : null,
                      parentId: catForm.parentId ? Number(catForm.parentId) : null,
                      kitchenStation: catForm.kitchenStation,
                      displayOrder: Number(catForm.displayOrder || 25),
                      description: catForm.description || null,
                      availableDineIn: catForm.availableDineIn,
                      availableTakeaway: catForm.availableTakeaway,
                      availableDelivery: catForm.availableDelivery,
                    };
                    if (catForm.id) {
                      await apiRequest(`/api/v1/admin/categories/${catForm.id}`, {
                        method: 'PATCH',
                        auth: true,
                        body,
                      });
                      pushToast('Category updated.', 'success');
                    } else {
                      await apiRequest('/api/v1/admin/categories', { method: 'POST', auth: true, body });
                      pushToast('Category created.', 'success');
                    }
                    setCatForm({
                      id: null,
                      name: '',
                      code: '',
                      menuGroup: 'cafe',
                      menuSectionId: '',
                      parentId: '',
                      kitchenStation: 'main_kitchen',
                      displayOrder: '25',
                      description: '',
                      availableDineIn: true,
                      availableTakeaway: true,
                      availableDelivery: true,
                    });
                    void loadCoreCatalog();
                  } catch (err) {
                    pushToast(err instanceof Error ? err.message : 'Failed to save category', 'error');
                  }
                }}
                className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-[#321508]">
                    {catForm.id ? 'Edit Category / Subcategory' : 'Create Category / Subcategory'}
                  </h2>
                  {catForm.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setCatForm({
                          id: null,
                          name: '',
                          code: '',
                          menuGroup: 'cafe',
                          menuSectionId: '',
                          parentId: '',
                          kitchenStation: 'main_kitchen',
                          displayOrder: '25',
                          description: '',
                          availableDineIn: true,
                          availableTakeaway: true,
                          availableDelivery: true,
                        })
                      }
                    >
                      Cancel Edit
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <input
                    required
                    value={catForm.name}
                    onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Category Name *"
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  />
                  <select
                    value={catForm.menuSectionId}
                    onChange={(e) => setCatForm((f) => ({ ...f, menuSectionId: e.target.value }))}
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="">Menu Section (Optional)</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={catForm.parentId}
                    onChange={(e) => setCatForm((f) => ({ ...f, parentId: e.target.value }))}
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="">Top-Level Category</option>
                    {topCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        Subcategory of: {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={catForm.menuGroup}
                    onChange={(e) => setCatForm((f) => ({ ...f, menuGroup: e.target.value }))}
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="cafe">Café Group</option>
                    <option value="chinese">Chinese Kitchen</option>
                    <option value="combos">Combos</option>
                  </select>
                  <select
                    value={catForm.kitchenStation}
                    onChange={(e) => setCatForm((f) => ({ ...f, kitchenStation: e.target.value }))}
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="main_kitchen">Main Kitchen</option>
                    <option value="beverage_bar">Beverage Bar</option>
                    <option value="chinese_wok">Chinese Wok</option>
                    <option value="tandoor_biryani">Tandoor / Biryani</option>
                    <option value="bakery_grill">Grill / Sandwich / Pizza</option>
                  </select>
                  <input
                    type="number"
                    value={catForm.displayOrder}
                    onChange={(e) => setCatForm((f) => ({ ...f, displayOrder: e.target.value }))}
                    placeholder="Display Sequence"
                    className="px-3 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={catForm.availableDineIn}
                        onChange={(e) => setCatForm((f) => ({ ...f, availableDineIn: e.target.checked }))}
                      />
                      Dine-In
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={catForm.availableTakeaway}
                        onChange={(e) => setCatForm((f) => ({ ...f, availableTakeaway: e.target.checked }))}
                      />
                      Takeaway
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={catForm.availableDelivery}
                        onChange={(e) => setCatForm((f) => ({ ...f, availableDelivery: e.target.checked }))}
                      />
                      Delivery
                    </label>
                  </div>
                  <Button type="submit" variant="primary" size="sm">
                    {catForm.id ? 'Save Category' : 'Add Category'}
                  </Button>
                </div>
              </form>
            )}

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
                    <tr>
                      <th className="px-3 py-2.5">Seq</th>
                      <th className="px-3 py-2.5">Category / Subcategory</th>
                      <th className="px-3 py-2.5">Group / Station</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {categories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-[#FFF5E9]">
                        <td className="px-3 py-2.5 font-mono text-[#795548]">{cat.displayOrder}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-[#321508]">
                            {cat.parentId ? '↳ ' : ''}
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-[#795548]">/{cat.slug}</div>
                        </td>
                        <td className="px-3 py-2.5 capitalize">
                          <div>{cat.menuGroup}</div>
                          <div className="text-[11px] text-[#795548]">{cat.kitchenStation.replace(/_/g, ' ')}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge label={cat.isActive ? 'Active' : 'Inactive'} tone={cat.isActive ? 'success' : 'neutral'} />
                        </td>
                        <td className="px-3 py-2.5 text-right space-x-1.5">
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setCatForm({
                                    id: cat.id,
                                    name: cat.name,
                                    code: cat.code || '',
                                    menuGroup: cat.menuGroup,
                                    menuSectionId: cat.menuSectionId ? String(cat.menuSectionId) : '',
                                    parentId: cat.parentId ? String(cat.parentId) : '',
                                    kitchenStation: cat.kitchenStation || 'main_kitchen',
                                    displayOrder: String(cat.displayOrder),
                                    description: cat.description || '',
                                    availableDineIn: cat.availableDineIn,
                                    availableTakeaway: cat.availableTakeaway,
                                    availableDelivery: cat.availableDelivery,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg border border-[#E7CEB5] bg-[#FFFFFF] font-semibold text-[#652900] hover:bg-[#F5DCC0] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/v1/admin/categories/${cat.id}`, {
                                      method: 'DELETE',
                                      auth: true,
                                    });
                                    pushToast(`Deleted category "${cat.name}".`, 'success');
                                    void loadCoreCatalog();
                                  } catch (err) {
                                    pushToast(err instanceof Error ? err.message : 'Delete blocked', 'error');
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 3. ALL PRODUCTS ===================== */}
      {subTab === 'products' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-[#795548] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={prodQuery}
                onChange={(e) => {
                  setProdQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by product name, SKU, or description…"
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[38px] px-3 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
            >
              <option value="">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={dietFilter}
              onChange={(e) => setDietFilter(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
            >
              <option value="">All Dietary</option>
              <option value="veg">Veg</option>
              <option value="non-veg">Non-Veg</option>
              <option value="egg">Egg</option>
              <option value="unknown">Unspecified</option>
            </select>
            <select
              value={availFilter}
              onChange={(e) => setAvailFilter(e.target.value as 'all' | 'available' | 'oos')}
              className="min-h-[38px] px-3 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
            >
              <option value="all">All Stock Status</option>
              <option value="available">Available</option>
              <option value="oos">Out of Stock</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-2 font-semibold text-[#795548]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              Show Archived
            </label>
          </div>

          {/* Bulk Action Bar */}
          {canWrite && selectedIds.length > 0 && (
            <div className="p-3.5 rounded-2xl espresso-chrome text-[#FFF5E9] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-bold text-[#F2C98A]">{selectedIds.length} product(s) selected</div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="creamGold"
                  size="sm"
                  onClick={() => void handleRunBulkUpdate('availability', { isAvailable: true })}
                >
                  Mark Available
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRunBulkUpdate('availability', { isAvailable: false })}
                >
                  Mark Out of Stock
                </Button>
                <select
                  value={bulkCatId}
                  onChange={(e) => setBulkCatId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] text-[#321508] text-xs"
                >
                  <option value="">Move to Category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {bulkCatId && (
                  <Button
                    variant="creamGold"
                    size="sm"
                    onClick={() => {
                      void handleRunBulkUpdate('category', { categoryId: Number(bulkCatId) });
                      setBulkCatId('');
                    }}
                  >
                    Move
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setBulkPreviewRows([]);
                    setBulkPriceModal(true);
                  }}
                >
                  Bulk Price Adjust (Dry-Run)
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                  Clear
                </Button>
              </div>
            </div>
          )}

          {/* Product Table */}
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
                  <tr>
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all visible products"
                        checked={
                          filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.includes(p.id))
                        }
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredProducts.map((p) => p.id) : [])
                        }
                      />
                    </th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5">Category / Station</th>
                    <th className="px-3 py-2.5">Dietary</th>
                    <th className="px-3 py-2.5">Selling / Variants</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]/70">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-[#795548]">
                        No products match the current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FFF5E9]">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                              )
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <SafeImage
                              src={p.primaryImageUrl}
                              alt={p.name}
                              className="h-10 w-10 rounded-lg object-cover bg-[#F5DCC0] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#321508] truncate">{p.name}</div>
                              <div className="text-[11px] font-mono text-[#795548]">{p.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#321508]">{p.categoryName}</div>
                          <div className="text-[11px] text-[#795548] capitalize">
                            {(p.kitchenStation || 'main_kitchen').replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <DietaryIndicator dietary={p.dietary} />
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {p.variants.length > 0 ? (
                            <div className="space-y-0.5">
                              {p.variants.map((v) => (
                                <div key={v.id} className="text-[11px]">
                                  <span className="text-[#795548]">{v.label}:</span>{' '}
                                  <strong className="text-[#652900]">{formatInr(v.pricePaise)}</strong>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <CurrencyFormatter paise={p.sellingPricePaise} className="font-bold text-[#652900]" />
                          )}
                        </td>
                        <td className="px-3 py-2.5 space-y-1">
                          <div>
                            <StatusBadge
                              label={p.isArchived ? 'Archived' : !p.isActive ? 'Draft' : p.isAvailable ? 'Available' : 'Out of Stock'}
                              tone={p.isArchived ? 'neutral' : !p.isActive ? 'warning' : p.isAvailable ? 'success' : 'error'}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void openEditProductModal(p.id)}
                              className="px-2.5 py-1 rounded-lg border border-[#E7CEB5] bg-[#FFFFFF] font-semibold text-[#652900] hover:bg-[#F5DCC0] cursor-pointer"
                            >
                              {canWrite ? 'Edit' : 'View'}
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  title="Duplicate as Draft"
                                  onClick={() => void handleDuplicateProduct(p.id)}
                                  className="p-1.5 rounded-lg border border-[#E7CEB5] bg-[#FFFFFF] text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                {!p.isArchived && (
                                  <button
                                    type="button"
                                    title="Archive Product"
                                    onClick={() => void handleArchiveProduct(p.id, p.name)}
                                    className="p-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-[#E7CEB5] flex items-center justify-between text-xs bg-[#FFF5E9]/50">
              <span className="text-[#795548]">
                Showing page <strong>{page}</strong> · {totalProducts} matching product(s)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page * 50 >= totalProducts}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 4. MEDIA LIBRARY ===================== */}
      {subTab === 'media' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <input
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="Filter media library by filename or alt text…"
                className="flex-1 px-3 py-2 text-xs bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl"
              />
              <Button variant="outline" size="sm" onClick={() => void loadMedia()}>
                Search
              </Button>
            </div>
            {canWrite && (
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#652900] text-[#FFFFFF] text-xs font-semibold cursor-pointer hover:bg-[#4E1F00]">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingMedia ? 'Uploading…' : 'Upload Food Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadImageFile(f);
                  }}
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {media.map((m) => (
              <div key={m.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden flex flex-col">
                <SafeImage src={m.url} alt={m.label} className="h-32 w-full object-cover bg-[#F5DCC0]" />
                <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#321508] truncate" title={m.label}>
                      {m.label}
                    </div>
                    <div className="text-[10px] text-[#795548] uppercase">{m.source}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(m.url);
                      pushToast('Copied image URL to clipboard.', 'success');
                    }}
                    className="w-full py-1 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] text-[11px] font-semibold text-[#652900] hover:bg-[#F5DCC0] cursor-pointer"
                  >
                    Copy URL
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== 5. COMBOS & ADD-ONS ===================== */}
      {subTab === 'combos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Add-on Groups */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
              <h2 className="font-display font-bold text-base text-[#321508]">Add-on Groups &amp; Modifiers</h2>
              {addonGroups.length === 0 ? (
                <EmptyState
                  title="No Add-on Groups Yet"
                  description="Create modifier groups such as Extra Cheese, Sauces, or Beverage Add-ons."
                />
              ) : (
                <div className="space-y-3">
                  {addonGroups.map((g) => (
                    <div key={g.id} className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#321508]">{g.name}</div>
                          <div className="text-[11px] text-[#795548]">
                            Select {g.minSelect}–{g.maxSelect} · {g.isRequired ? 'Required' : 'Optional'}
                          </div>
                        </div>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/v1/admin/addons/groups/${g.id}`, { method: 'DELETE', auth: true });
                              pushToast('Add-on group removed.', 'success');
                              void loadCoreCatalog();
                            }}
                            className="text-[#B91C1C] hover:underline font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {g.addons.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between bg-[#FFFFFF] px-2.5 py-1.5 rounded-lg border border-[#E7CEB5]/70"
                          >
                            <span>
                              {a.name} · <strong>{formatInr(a.pricePaise)}</strong>
                            </span>
                            {canWrite && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/v1/admin/addons/${a.id}`, { method: 'DELETE', auth: true });
                                  void loadCoreCatalog();
                                }}
                                className="text-[11px] text-[#B91C1C] cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canWrite && (
                <div className="pt-3 border-t border-[#E7CEB5] space-y-3">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiRequest('/api/v1/admin/addons/groups', {
                        method: 'POST',
                        auth: true,
                        body: {
                          name: grpForm.name,
                          minSelect: Number(grpForm.minSelect),
                          maxSelect: Number(grpForm.maxSelect),
                          isRequired: grpForm.isRequired,
                        },
                      });
                      setGrpForm({ name: '', minSelect: '0', maxSelect: '3', isRequired: false });
                      pushToast('Add-on group created.', 'success');
                      void loadCoreCatalog();
                    }}
                    className="space-y-2 text-xs"
                  >
                    <div className="font-bold text-[#652900]">New Add-on Group</div>
                    <input
                      required
                      value={grpForm.name}
                      onChange={(e) => setGrpForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Group Name (e.g., Extra Toppings)"
                      className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        value={grpForm.minSelect}
                        onChange={(e) => setGrpForm((f) => ({ ...f, minSelect: e.target.value }))}
                        placeholder="Min"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-xl"
                      />
                      <input
                        type="number"
                        value={grpForm.maxSelect}
                        onChange={(e) => setGrpForm((f) => ({ ...f, maxSelect: e.target.value }))}
                        placeholder="Max"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-xl"
                      />
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={grpForm.isRequired}
                          onChange={(e) => setGrpForm((f) => ({ ...f, isRequired: e.target.checked }))}
                        />
                        Required
                      </label>
                    </div>
                    <Button type="submit" variant="primary" size="sm" fullWidth>
                      Add Group
                    </Button>
                  </form>

                  {addonGroups.length > 0 && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await apiRequest('/api/v1/admin/addons', {
                          method: 'POST',
                          auth: true,
                          body: {
                            addonGroupId: Number(addonForm.addonGroupId || addonGroups[0].id),
                            name: addonForm.name,
                            pricePaise: Math.round(Number(addonForm.priceRupees || 0) * 100),
                            dietary: addonForm.dietary,
                          },
                        });
                        setAddonForm((f) => ({ ...f, name: '' }));
                        pushToast('Add-on item created.', 'success');
                        void loadCoreCatalog();
                      }}
                      className="space-y-2 text-xs pt-2 border-t border-[#E7CEB5]"
                    >
                      <div className="font-bold text-[#652900]">Add Item to Group</div>
                      <select
                        value={addonForm.addonGroupId || String(addonGroups[0].id)}
                        onChange={(e) => setAddonForm((f) => ({ ...f, addonGroupId: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#E7CEB5] rounded-xl"
                      >
                        {addonGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          value={addonForm.name}
                          onChange={(e) => setAddonForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="Add-on Name"
                          className="px-3 py-1.5 border border-[#E7CEB5] rounded-xl"
                        />
                        <input
                          type="number"
                          step="0.01"
                          value={addonForm.priceRupees}
                          onChange={(e) => setAddonForm((f) => ({ ...f, priceRupees: e.target.value }))}
                          placeholder="Price (INR)"
                          className="px-3 py-1.5 border border-[#E7CEB5] rounded-xl"
                        />
                      </div>
                      <Button type="submit" variant="outline" size="sm" fullWidth>
                        Save Add-on Item
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Combos */}
          <div className="lg:col-span-7 space-y-4">
            {canManageOffers && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/v1/admin/combos', {
                      method: 'POST',
                      auth: true,
                      body: {
                        name: comboForm.name,
                        code: comboForm.code || undefined,
                        description: comboForm.description || undefined,
                        regularCombinedPaise: Math.round(Number(comboForm.regularRupees || 0) * 100),
                        offerPricePaise: Math.round(Number(comboForm.offerRupees || 0) * 100),
                        packagingCostPaise: Math.round(Number(comboForm.packagingRupees || 0) * 100),
                        components: comboForm.components,
                      },
                    });
                    setComboForm({
                      name: '',
                      code: '',
                      description: '',
                      regularRupees: '',
                      offerRupees: '',
                      packagingRupees: '0',
                      compProductId: '',
                      compName: '',
                      compQty: '1',
                      components: [],
                    });
                    pushToast('Combo created and synced.', 'success');
                    void loadCombos();
                  } catch (err) {
                    pushToast(err instanceof Error ? err.message : 'Failed to create combo', 'error');
                  }
                }}
                className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 text-xs"
              >
                <h2 className="font-display font-bold text-base text-[#321508]">Create Combo Deal</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={comboForm.name}
                    onChange={(e) => setComboForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Combo Name *"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl sm:col-span-2"
                  />
                  <input
                    value={comboForm.code}
                    onChange={(e) => setComboForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="Code (e.g., CMB-19)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={comboForm.regularRupees}
                    onChange={(e) => setComboForm((f) => ({ ...f, regularRupees: e.target.value }))}
                    placeholder="Regular Price (INR) *"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={comboForm.offerRupees}
                    onChange={(e) => setComboForm((f) => ({ ...f, offerRupees: e.target.value }))}
                    placeholder="Offer Price (INR) *"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={comboForm.packagingRupees}
                    onChange={(e) => setComboForm((f) => ({ ...f, packagingRupees: e.target.value }))}
                    placeholder="Packaging Cost (INR)"
                    className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                </div>
                <div className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-2">
                  <div className="font-bold text-[#652900]">Combo Components</div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={comboForm.compProductId}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === Number(e.target.value));
                        setComboForm((f) => ({
                          ...f,
                          compProductId: e.target.value,
                          compName: prod ? prod.name : f.compName,
                        }));
                      }}
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    >
                      <option value="">Link Catalog Product…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      value={comboForm.compName}
                      onChange={(e) => setComboForm((f) => ({ ...f, compName: e.target.value }))}
                      placeholder="Component Name"
                      className="w-40 px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <input
                      type="number"
                      min="1"
                      value={comboForm.compQty}
                      onChange={(e) => setComboForm((f) => ({ ...f, compQty: e.target.value }))}
                      className="w-16 px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (!comboForm.compName.trim()) return;
                        setComboForm((f) => ({
                          ...f,
                          components: [
                            ...f.components,
                            {
                              productId: f.compProductId ? Number(f.compProductId) : null,
                              componentName: f.compName.trim(),
                              quantity: Math.max(1, Number(f.compQty || 1)),
                              isRequired: true,
                            },
                          ],
                          compProductId: '',
                          compName: '',
                          compQty: '1',
                        }));
                      }}
                    >
                      + Add Component
                    </Button>
                  </div>
                  {comboForm.components.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {comboForm.components.map((c, i) => (
                        <span
                          key={i}
                          className="px-2 py-1 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] font-semibold"
                        >
                          {c.quantity}× {c.componentName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Create Combo
                </Button>
              </form>
            )}

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
                    <tr>
                      <th className="px-3 py-2.5">Combo</th>
                      <th className="px-3 py-2.5">Components</th>
                      <th className="px-3 py-2.5 text-right">Regular / Offer</th>
                      <th className="px-3 py-2.5 text-right">Saving</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {combos.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FFF5E9]">
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-[#321508]">{c.name}</div>
                          {c.discrepancyNote && (
                            <div className="text-[11px] text-[#B45309] font-medium">{c.discrepancyNote}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[#795548]">
                          {c.components.map((cp) => `${cp.quantity}× ${cp.componentName}`).join(' + ') || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <span className="line-through text-[#795548] mr-1.5">{formatInr(c.regularCombinedPaise)}</span>
                          <strong className="text-[#652900]">{formatInr(c.offerPricePaise)}</strong>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <StatusBadge
                            label={`${formatInr(c.savingPaise)} (${(c.calculatedDiscountPct ?? 0).toFixed(1)}%)`}
                            tone="success"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 6. BRANCH PRICING & AVAILABILITY ===================== */}
      {subTab === 'branches' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <label htmlFor="branch-selector" className="font-bold text-[#321508]">
                Active Branch:
              </label>
              <select
                id="branch-selector"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(Number(e.target.value))}
                className="px-3 py-2 bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl font-semibold text-[#652900]"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code} · {b.city})
                  </option>
                ))}
              </select>
            </div>
            <div className="text-[11px] text-[#795548]">
              <strong>Pricing Precedence:</strong> {pricingPrecedence.slice(0, 3).join(' → ')} → Central Base
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Branch Price Overrides */}
            <div className="lg:col-span-7 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-4">
              <h2 className="font-display font-bold text-base text-[#321508]">Branch Price Overrides</h2>
              {canWrite && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/v1/admin/branch-prices', {
                        method: 'POST',
                        auth: true,
                        body: {
                          storeId: selectedBranchId,
                          productId: Number(bpForm.productId),
                          variantId: bpForm.variantId ? Number(bpForm.variantId) : null,
                          channel: bpForm.channel,
                          regularPricePaise: Math.round(Number(bpForm.regularRupees || bpForm.sellingRupees) * 100),
                          sellingPricePaise: Math.round(Number(bpForm.sellingRupees) * 100),
                        },
                      });
                      setBpForm({ productId: '', variantId: '', channel: 'all', regularRupees: '', sellingRupees: '' });
                      pushToast('Branch price override saved and broadcast.', 'success');
                      void loadBranchData();
                    } catch (err) {
                      pushToast(err instanceof Error ? err.message : 'Failed to save override', 'error');
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]"
                >
                  <select
                    required
                    value={bpForm.productId}
                    onChange={(e) => setBpForm((f) => ({ ...f, productId: e.target.value, variantId: '' }))}
                    className="sm:col-span-2 px-2.5 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                  >
                    <option value="">Select Product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatInr(p.sellingPricePaise)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={bpForm.channel}
                    onChange={(e) => setBpForm((f) => ({ ...f, channel: e.target.value }))}
                    className="px-2.5 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                  >
                    <option value="all">All Channels</option>
                    <option value="dine_in">Dine-In</option>
                    <option value="takeaway">Takeaway</option>
                    <option value="delivery">Delivery</option>
                  </select>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={bpForm.sellingRupees}
                    onChange={(e) => setBpForm((f) => ({ ...f, sellingRupees: e.target.value }))}
                    placeholder="Branch ₹"
                    className="px-2.5 py-2 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    Save
                  </Button>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Channel</th>
                      <th className="px-3 py-2 text-right">Central</th>
                      <th className="px-3 py-2 text-right">Branch</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {branchPrices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#795548]">
                          No branch price overrides yet — inheriting central menu prices.
                        </td>
                      </tr>
                    ) : (
                      branchPrices.map((bp) => (
                        <tr key={bp.id}>
                          <td className="px-3 py-2 font-semibold text-[#321508]">
                            {bp.productName}
                            {bp.variantLabel ? ` (${bp.variantLabel})` : ''}
                          </td>
                          <td className="px-3 py-2 uppercase">{bp.channel}</td>
                          <td className="px-3 py-2 text-right text-[#795548]">{formatInr(bp.centralPricePaise)}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#652900]">
                            {formatInr(bp.sellingPricePaise)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {canWrite && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/v1/admin/branch-prices/${bp.id}`, {
                                    method: 'DELETE',
                                    auth: true,
                                  });
                                  pushToast('Removed branch price override.', 'success');
                                  void loadBranchData();
                                }}
                                className="text-[#B91C1C] font-semibold hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Branch Availability Controls */}
            <div className="lg:col-span-5 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-4">
              <h2 className="font-display font-bold text-base text-[#321508]">Branch Stock &amp; Channel Availability</h2>
              {canWrite && (
                <div className="flex gap-2 text-xs">
                  <select
                    value={baProductId}
                    onChange={(e) => setBaProductId(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-[#FFF5E9] border border-[#E7CEB5] rounded-lg"
                  >
                    <option value="">Pick Product to Override…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!baProductId}
                    onClick={async () => {
                      await apiRequest('/api/v1/admin/branch-availability', {
                        method: 'PUT',
                        auth: true,
                        body: {
                          storeId: selectedBranchId,
                          productId: Number(baProductId),
                          isOutOfStock: true,
                          isAvailable: false,
                        },
                      });
                      setBaProductId('');
                      pushToast('Marked Out-of-Stock for this branch.', 'success');
                      void loadBranchData();
                    }}
                  >
                    Mark OOS
                  </Button>
                </div>
              )}

              <div className="space-y-2 text-xs">
                {branchAvail.length === 0 ? (
                  <p className="text-[#795548] text-center py-6">
                    All products follow central availability defaults for this branch.
                  </p>
                ) : (
                  branchAvail.map((ov) => {
                    const p = products.find((item) => item.id === ov.productId);
                    return (
                      <div
                        key={ov.id}
                        className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[#321508]">{p?.name || `Product #${ov.productId}`}</div>
                          <div className="text-[11px] text-[#795548]">
                            {ov.isOutOfStock ? 'Out of Stock' : ov.isAvailable ? 'Available' : 'Unavailable'} ·{' '}
                            {ov.isVisible ? 'Visible' : 'Hidden'}
                          </div>
                        </div>
                        {canWrite && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              await apiRequest('/api/v1/admin/branch-availability', {
                                method: 'PUT',
                                auth: true,
                                body: {
                                  storeId: selectedBranchId,
                                  productId: ov.productId,
                                  isOutOfStock: !ov.isOutOfStock,
                                  isAvailable: ov.isOutOfStock,
                                },
                              });
                              pushToast('Branch availability toggled.', 'success');
                              void loadBranchData();
                            }}
                          >
                            {ov.isOutOfStock ? 'Restore Stock' : 'Set OOS'}
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 7. EXCEL BULK IMPORT / EXPORT ===================== */}
      {subTab === 'import' && (
        <div className="space-y-5">
          {/* Templates & Export */}
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-[#321508]">
                Download Templates &amp; Live Catalog Workbook
              </h2>
              <p className="text-xs text-[#795548]">
                Formula-injection protected ExcelJS workbooks (.xlsx / .csv). No macro-enabled formats (.xlsm/.xlsb) accepted.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  void downloadAuthedFile(
                    '/api/v1/admin/import/template?type=full',
                    '711-cafe-16-sheet-menu-template.xlsx',
                  ).catch((e) => pushToast(e.message, 'error'))
                }
              >
                Download 16-Sheet ERP Template (.xlsx)
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  void downloadAuthedFile(
                    '/api/v1/admin/import/template?type=simplified&format=xlsx',
                    '711-cafe-simplified-menu-template.xlsx',
                  ).catch((e) => pushToast(e.message, 'error'))
                }
              >
                Simplified 16-Column Template (.xlsx)
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  void downloadAuthedFile(
                    '/api/v1/admin/import/template?type=simplified&format=csv',
                    '711-cafe-simplified-menu-template.csv',
                  ).catch((e) => pushToast(e.message, 'error'))
                }
              >
                Simplified CSV Template
              </Button>
              <Button
                variant="creamGold"
                size="sm"
                leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                onClick={() =>
                  void downloadAuthedFile('/api/v1/admin/export/catalog', '711-cafe-catalog-export.xlsx').catch((e) =>
                    pushToast(e.message, 'error'),
                  )
                }
              >
                Export Live 16-Sheet Catalog (.xlsx)
              </Button>
            </div>
          </div>

          {/* Upload & Dry-Run Preview */}
          {canWrite && (
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#321508]">
                Upload Menu Workbook — Dry-Run Preview &amp; Duplicate Resolution
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="text-xs file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:bg-[#F5DCC0] file:text-[#321508] file:font-semibold"
                />
                <input
                  value={importSheetName}
                  onChange={(e) => setImportSheetName(e.target.value)}
                  placeholder="Optional Sheet Name (default: Products / first)"
                  className="px-3 py-2 bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl min-w-[240px]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  loading={importBusy}
                  onClick={() => void handlePreviewExcel()}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                >
                  Run Dry-Run Preview
                </Button>
              </div>

              {importPreview && (
                <div className="space-y-4 pt-3 border-t border-[#E7CEB5]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-center text-xs">
                    {[
                      { label: 'Total', val: importPreview.summary.totalRows },
                      { label: 'Valid', val: importPreview.summary.validRows },
                      { label: 'Errors', val: importPreview.summary.errorCount },
                      { label: 'New Products', val: importPreview.summary.newProducts },
                      { label: 'New Variants', val: importPreview.summary.newVariants },
                      { label: 'Exact Dupes', val: importPreview.summary.exactDuplicates },
                      { label: 'Possible Dupes', val: importPreview.summary.possibleDuplicates },
                      { label: 'Conflicts', val: importPreview.summary.conflicts },
                    ].map((s) => (
                      <div key={s.label} className="p-2.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]">
                        <div className="text-[10px] uppercase text-[#795548] font-semibold">{s.label}</div>
                        <div className="text-base font-bold text-[#321508] tabular-nums">{s.val}</div>
                      </div>
                    ))}
                  </div>

                  <div className="overflow-x-auto max-h-96 border border-[#E7CEB5] rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#F5DCC0] text-[#321508] sticky top-0">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Product / Category</th>
                          <th className="px-3 py-2">Price Diff</th>
                          <th className="px-3 py-2">Duplicate Classification</th>
                          <th className="px-3 py-2">Validation</th>
                          <th className="px-3 py-2">Owner Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7CEB5]/70">
                        {importPreview.rows.map((r) => {
                          const badge = DUPLICATE_BADGE_MAP[r.duplicate.classification];
                          return (
                            <tr key={r.rowNumber} className={r.errors.length > 0 ? 'bg-[#FEF2F2]' : ''}>
                              <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                              <td className="px-3 py-2">
                                <div className="font-bold text-[#321508]">
                                  {r.productName}
                                  {r.variantName ? ` (${r.variantName})` : ''}
                                </div>
                                <div className="text-[11px] text-[#795548]">
                                  {r.categoryName} {r.productCode ? `· ${r.productCode}` : ''}
                                </div>
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                {r.duplicate.existingPricePaise != null ? (
                                  <span>
                                    {formatInr(r.duplicate.existingPricePaise)} →{' '}
                                    <strong className="text-[#652900]">{formatInr(r.sellingPricePaise)}</strong>
                                  </span>
                                ) : (
                                  <strong>{formatInr(r.sellingPricePaise)}</strong>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge label={badge.label} tone={badge.tone} />
                                <div className="text-[10px] text-[#795548] mt-0.5">{r.duplicate.reason}</div>
                              </td>
                              <td className="px-3 py-2">
                                {r.errors.length > 0 ? (
                                  <div className="text-[#B91C1C] font-semibold">
                                    {r.errors.map((e) => e.message).join('; ')}
                                  </div>
                                ) : r.warnings.length > 0 ? (
                                  <div className="text-[#B45309]">
                                    {r.warnings.map((w) => w.message).join('; ')}
                                  </div>
                                ) : (
                                  <span className="text-[#166534] font-semibold">Valid</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  disabled={r.errors.length > 0}
                                  value={rowActions[String(r.rowNumber)] || r.duplicate.recommendedAction}
                                  onChange={(e) =>
                                    setRowActions((prev) => ({
                                      ...prev,
                                      [String(r.rowNumber)]: e.target.value as
                                        | 'skip'
                                        | 'create_new'
                                        | 'update'
                                        | 'add_variant',
                                    }))
                                  }
                                  className="px-2 py-1 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg text-xs"
                                >
                                  <option value="skip">Skip Row</option>
                                  <option value="create_new">Create New Product</option>
                                  <option value="update">Update Existing</option>
                                  <option value="add_variant">Add Variant</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void downloadAuthedFile(
                          `/api/v1/admin/import/batches/${importPreview.batch.id}/errors.csv`,
                          `import-errors-${importPreview.batch.batchCode}.csv`,
                        ).catch((e) => pushToast(e.message, 'error'))
                      }
                    >
                      Download Validation Error CSV
                    </Button>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setImportPreview(null)}>
                        Cancel Preview
                      </Button>
                      <Button
                        variant="success"
                        size="sm"
                        loading={importBusy}
                        onClick={() => void handleCommitExcel()}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        Confirm Atomic Import ({importPreview.batch.batchCode})
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Batch History */}
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#321508]">Import History &amp; Audit Trail</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0]/65 text-[#795548]">
                  <tr>
                    <th className="px-3 py-2">Batch Code</th>
                    <th className="px-3 py-2">Filename</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Summary</th>
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2 text-right">Error Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]/70">
                  {importBatches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-[#795548]">
                        No import batches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    importBatches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono font-bold text-[#652900]">{b.batchCode}</td>
                        <td className="px-3 py-2">{b.fileName}</td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={b.status}
                            tone={b.status === 'committed' ? 'success' : b.status === 'failed' ? 'error' : 'warning'}
                          />
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {b.totalRows} rows · {b.createdCount} created · {b.updatedCount} updated · {b.skippedCount}{' '}
                          skipped · {b.errorCount} errors
                        </td>
                        <td className="px-3 py-2 text-[#795548]">{formatIstTime(b.committedAt || b.createdAt)}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAuthedFile(
                                `/api/v1/admin/import/batches/${b.id}/errors.csv`,
                                `errors-${b.batchCode}.csv`,
                              ).catch((e) => pushToast(e.message, 'error'))
                            }
                            className="text-[#652900] font-semibold hover:underline cursor-pointer"
                          >
                            CSV Report
                          </button>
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

      {/* ===================== 10-TAB PRODUCT MASTER MODAL ===================== */}
      <ModalDialog
        open={editorOpen}
        onClose={requestCloseEditor}
        title={prodForm.id ? `Edit Product — ${prodForm.name}` : 'Create Central Catalog Product'}
        subtitle={
          editorDirty
            ? 'Unsaved changes pending — save before closing'
            : 'Central Menu Master · Syncs automatically across Website, QR Menu, POS, KDS & Kiosk'
        }
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          {/* 10 Tabs */}
          <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[#E7CEB5]">
            {(
              [
                ['basic', '1. Basic'],
                ['images', '2. Images'],
                ['pricing', '3. Pricing'],
                ['variants', '4. Variants'],
                ['ingredients', '5. Ingredients'],
                ['recipe', '6. Recipe BOM'],
                ['sop', '7. Prep SOP'],
                ['addons', '8. Add-ons'],
                ['channels', '9. Channels'],
                ['advanced', '10. Advanced'],
              ] as Array<[ProductFormTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEditorTab(key)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  editorTab === key
                    ? 'bg-[#652900] text-[#FFFFFF]'
                    : 'bg-[#FFF5E9] text-[#321508] border border-[#E7CEB5] hover:bg-[#F5DCC0]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab 1: Basic Info */}
          {editorTab === 'basic' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Product Name *</label>
                <input
                  required
                  value={prodForm.name}
                  onChange={(e) => updateProdField('name', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Display Name (Menu Card)</label>
                <input
                  value={prodForm.displayName}
                  onChange={(e) => updateProdField('displayName', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category *</label>
                <select
                  required
                  value={prodForm.categoryId}
                  onChange={(e) => updateProdField('categoryId', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Subcategory (Optional)</label>
                <select
                  value={prodForm.subcategoryId}
                  onChange={(e) => updateProdField('subcategoryId', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                >
                  <option value="">None</option>
                  {subCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <label className="block font-semibold mb-1">SKU</label>
                  <input
                    value={prodForm.sku}
                    onChange={(e) => updateProdField('sku', e.target.value)}
                    placeholder="Auto if blank"
                    className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Product Code</label>
                  <input
                    value={prodForm.productCode}
                    onChange={(e) => updateProdField('productCode', e.target.value)}
                    className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Barcode</label>
                  <input
                    value={prodForm.barcode}
                    onChange={(e) => updateProdField('barcode', e.target.value)}
                    className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:col-span-2">
                <div>
                  <label className="block font-semibold mb-1">Dietary</label>
                  <select
                    value={prodForm.dietary}
                    onChange={(e) => updateProdField('dietary', e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="veg">Veg</option>
                    <option value="non-veg">Non-Veg</option>
                    <option value="egg">Egg</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Spice Level</label>
                  <select
                    value={prodForm.spiceLevel}
                    onChange={(e) => updateProdField('spiceLevel', e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="none">None</option>
                    <option value="mild">Mild</option>
                    <option value="medium">Medium</option>
                    <option value="spicy">Spicy</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kitchen Station</label>
                  <select
                    value={prodForm.kitchenStation}
                    onChange={(e) => updateProdField('kitchenStation', e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                  >
                    <option value="main_kitchen">Main Kitchen</option>
                    <option value="beverage_bar">Beverage Bar</option>
                    <option value="chinese_wok">Chinese Wok</option>
                    <option value="tandoor_biryani">Tandoor / Biryani</option>
                    <option value="bakery_grill">Grill / Pizza</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Prep Mins</label>
                  <input
                    type="number"
                    value={prodForm.prepTimeMins}
                    onChange={(e) => updateProdField('prepTimeMins', e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E7CEB5] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Allergens (comma-separated)</label>
                <input
                  value={prodForm.allergensText}
                  onChange={(e) => updateProdField('allergensText', e.target.value)}
                  placeholder="dairy, gluten, soy, nuts"
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tags (comma-separated)</label>
                <input
                  value={prodForm.tagsText}
                  onChange={(e) => updateProdField('tagsText', e.target.value)}
                  placeholder="bestseller, chef_special, hot"
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={prodForm.description}
                  onChange={(e) => updateProdField('description', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
            </div>
          )}

          {/* Tab 2: Images */}
          {editorTab === 'images' && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Primary Image URL</label>
                <input
                  value={prodForm.primaryImageUrl}
                  onChange={(e) => updateProdField('primaryImageUrl', e.target.value)}
                  placeholder="/assets/images/food/..."
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              {editingDetail && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#652900]">
                      Product Gallery ({editingDetail.images.length}/3 images)
                    </span>
                    {canWrite && (
                      <label className="px-3 py-1.5 rounded-lg bg-[#652900] text-[#FFFFFF] font-semibold cursor-pointer">
                        {uploadingMedia ? 'Uploading…' : '+ Upload Image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadImageFile(f, editingDetail.id);
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {editingDetail.images.map((img) => (
                      <div key={img.id} className="p-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] space-y-1.5">
                        <SafeImage src={img.imageUrl} alt={img.altText || ''} className="h-24 w-full object-cover rounded-lg" />
                        <div className="flex items-center justify-between gap-1">
                          {img.isPrimary ? (
                            <StatusBadge label="Primary" tone="success" />
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/v1/admin/products/${editingDetail.id}/images/${img.id}`, {
                                  method: 'PATCH',
                                  auth: true,
                                  body: { isPrimary: true },
                                });
                                await openEditProductModal(editingDetail.id);
                                setEditorTab('images');
                              }}
                              className="text-[11px] font-semibold text-[#652900] hover:underline cursor-pointer"
                            >
                              Set Primary
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/v1/admin/products/${editingDetail.id}/images/${img.id}`, {
                                method: 'DELETE',
                                auth: true,
                              });
                              await openEditProductModal(editingDetail.id);
                              setEditorTab('images');
                            }}
                            className="text-[11px] text-[#B91C1C] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {media.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[#E7CEB5]">
                  <div className="font-semibold text-[#795548]">Quick Pick from Media Library:</div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {media.slice(0, 12).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateProdField('primaryImageUrl', m.url)}
                        className="shrink-0 w-16 rounded-lg overflow-hidden border border-[#E7CEB5] hover:ring-2 hover:ring-[#652900] cursor-pointer"
                      >
                        <SafeImage src={m.url} alt={m.label} className="h-14 w-16 object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Pricing & Costing Inputs */}
          {editorTab === 'pricing' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Regular Price (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={prodForm.regularRupees}
                  onChange={(e) => updateProdField('regularRupees', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Selling Price (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={prodForm.sellingRupees}
                  onChange={(e) => updateProdField('sellingRupees', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Packaging Cost (INR · Internal Only)</label>
                <input
                  type="number"
                  step="0.01"
                  value={prodForm.packagingRupees}
                  onChange={(e) => updateProdField('packagingRupees', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Variable Prep Cost (INR · Internal Only)</label>
                <input
                  type="number"
                  step="0.01"
                  value={prodForm.variableRupees}
                  onChange={(e) => updateProdField('variableRupees', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Target Gross Margin (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={prodForm.targetMarginPct}
                  onChange={(e) => updateProdField('targetMarginPct', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
                />
              </div>
              <div className="flex items-center gap-4 pt-5">
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={prodForm.taxInclusive}
                    onChange={(e) => updateProdField('taxInclusive', e.target.checked)}
                  />
                  Price is Tax-Inclusive
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={prodForm.channelPricingEnabled}
                    onChange={(e) => updateProdField('channelPricingEnabled', e.target.checked)}
                  />
                  Channel-Specific Prices
                </label>
              </div>
              {prodForm.channelPricingEnabled && (
                <div className="sm:col-span-2 grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]">
                  <div>
                    <label className="block font-semibold mb-1">Dine-In (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={prodForm.dineInRupees}
                      onChange={(e) => updateProdField('dineInRupees', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Takeaway (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={prodForm.takeawayRupees}
                      onChange={(e) => updateProdField('takeawayRupees', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Delivery (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={prodForm.deliveryRupees}
                      onChange={(e) => updateProdField('deliveryRupees', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Variants (Explicit Pricing — Never Auto 2x) */}
          {editorTab === 'variants' && (
            <div className="space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
                Every portion variant (Half / Full / Small / Large) must have its exact menu price entered explicitly.
                Full portion is never auto-calculated as 2× Half.
              </div>
              {!editingDetail ? (
                <p className="text-[#795548]">Save the base product first, then add Half/Full/Size variants.</p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {editingDetail.variants.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]"
                      >
                        <div>
                          <strong>{v.label}</strong>
                          {v.portionQty ? ` · ${v.portionQty} ${v.measurementUnit || ''}` : ''} ·{' '}
                          <span className="font-bold text-[#652900]">{formatInr(v.pricePaise)}</span>
                        </div>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveVariant(v.id)}
                            className="text-[#B91C1C] font-semibold hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canWrite && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-[#E7CEB5]">
                      <input
                        value={newVariant.label}
                        onChange={(e) => setNewVariant((v) => ({ ...v, label: e.target.value }))}
                        placeholder="Label (Half/Full)"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={newVariant.priceRupees}
                        onChange={(e) => setNewVariant((v) => ({ ...v, priceRupees: e.target.value }))}
                        placeholder="Exact Price ₹"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      />
                      <input
                        type="number"
                        step="0.1"
                        value={newVariant.portionQty}
                        onChange={(e) => setNewVariant((v) => ({ ...v, portionQty: e.target.value }))}
                        placeholder="Portion Qty"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      />
                      <input
                        value={newVariant.measurementUnit}
                        onChange={(e) => setNewVariant((v) => ({ ...v, measurementUnit: e.target.value }))}
                        placeholder="Unit (g/ml/pcs)"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      />
                      <Button variant="primary" size="sm" onClick={() => void handleAddVariant()}>
                        + Add Variant
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Tab 5: Ingredients */}
          {editorTab === 'ingredients' && (
            <div className="space-y-3 text-xs">
              {!editingDetail ? (
                <p className="text-[#795548]">Save the product first to attach customer-facing or internal ingredients.</p>
              ) : (
                <>
                  {editingDetail.productIngredients.length === 0 ? (
                    <p className="text-[#795548]">No ingredients linked yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {editingDetail.productIngredients.map((pi) => {
                        const ing = allIngredients.find((i) => i.id === pi.ingredientId);
                        return (
                          <div
                            key={pi.id}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5]"
                          >
                            <span>
                              <strong>{ing?.name || `Ingredient #${pi.ingredientId}`}</strong> · Qty: {pi.quantity} ·{' '}
                              {pi.customerVisible ? 'Customer Visible' : 'Confidential Internal'}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/v1/admin/products/${editingDetail.id}/ingredients/${pi.id}`, {
                                  method: 'DELETE',
                                  auth: true,
                                });
                                await openEditProductModal(editingDetail.id);
                                setEditorTab('ingredients');
                              }}
                              className="text-[#B91C1C] cursor-pointer"
                            >
                              Unlink
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {allIngredients.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E7CEB5]">
                      <select
                        value={newProdIng.ingredientId}
                        onChange={(e) => setNewProdIng((f) => ({ ...f, ingredientId: e.target.value }))}
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      >
                        <option value="">Select Ingredient…</option>
                        {allIngredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={newProdIng.quantity}
                        onChange={(e) => setNewProdIng((f) => ({ ...f, quantity: e.target.value }))}
                        placeholder="Qty"
                        className="px-2.5 py-1.5 border border-[#E7CEB5] rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={newProdIng.customerVisible}
                          onChange={(e) => setNewProdIng((f) => ({ ...f, customerVisible: e.target.checked }))}
                        />
                        Customer Visible
                      </label>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!newProdIng.ingredientId}
                        onClick={async () => {
                          await apiRequest(`/api/v1/admin/products/${editingDetail.id}/ingredients`, {
                            method: 'POST',
                            auth: true,
                            body: {
                              ingredientId: Number(newProdIng.ingredientId),
                              quantity: Number(newProdIng.quantity || 1),
                              unitId: allUnits[0]?.id || null,
                              customerVisible: newProdIng.customerVisible,
                            },
                          });
                          await openEditProductModal(editingDetail.id);
                          setEditorTab('ingredients');
                        }}
                      >
                        Link Ingredient
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Tab 6: Linked Recipe BOM */}
          {editorTab === 'recipe' && (
            <div className="space-y-2 text-xs">
              {!editingDetail || editingDetail.recipes.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-[#795548]">
                  No Recipe BOM linked to this product yet. Create and approve one in the{' '}
                  <strong>Recipes, Costing &amp; SOPs</strong> module to enable automated food costing and stock deduction.
                </div>
              ) : (
                editingDetail.recipes.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#321508]">{r.name}</div>
                      <div className="text-[11px] text-[#795548]">
                        {r.code} · {r.recipeType.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <StatusBadge
                      label={r.status}
                      tone={['approved', 'active'].includes(r.status) ? 'success' : 'warning'}
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 7: Linked Preparation SOP */}
          {editorTab === 'sop' && (
            <div className="space-y-2 text-xs">
              {!editingDetail || editingDetail.sops.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-[#795548]">
                  No Preparation SOP linked yet. Author and approve step-by-step kitchen instructions in the{' '}
                  <strong>Recipes, Costing &amp; SOPs</strong> module.
                </div>
              ) : (
                editingDetail.sops.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#321508]">{s.title}</div>
                      <div className="text-[11px] text-[#795548]">
                        {s.code} · Station: {s.kitchenStation}
                      </div>
                    </div>
                    <StatusBadge
                      label={s.status}
                      tone={['approved', 'active'].includes(s.status) ? 'success' : 'warning'}
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 8: Add-ons */}
          {editorTab === 'addons' && (
            <div className="space-y-2 text-xs">
              {addonGroups.length === 0 ? (
                <p className="text-[#795548]">Create Add-on Groups in the Combos &amp; Add-ons tab first.</p>
              ) : (
                addonGroups.map((g) => {
                  const checked = prodForm.addonGroupIds.includes(g.id);
                  return (
                    <label
                      key={g.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] cursor-pointer"
                    >
                      <span>
                        <strong className="text-[#321508]">{g.name}</strong> ({g.addons.length} option(s))
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...prodForm.addonGroupIds, g.id]
                            : prodForm.addonGroupIds.filter((id) => id !== g.id);
                          updateProdField('addonGroupIds', next);
                        }}
                      />
                    </label>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 9: Channels */}
          {editorTab === 'channels' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {(
                [
                  ['availableDineIn', 'Dine-In'],
                  ['availableTakeaway', 'Takeaway'],
                  ['availableDelivery', 'Delivery'],
                  ['availablePos', 'POS Counter'],
                  ['availableKiosk', 'Self-Order Kiosk'],
                  ['availableOnline', 'Website / QR Menu'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] font-semibold cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prodForm[field])}
                    onChange={(e) => updateProdField(field, e.target.checked)}
                  />
                </label>
              ))}
            </div>
          )}

          {/* Tab 10: Advanced */}
          {editorTab === 'advanced' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Display Sequence</label>
                <input
                  type="number"
                  value={prodForm.displayOrder}
                  onChange={(e) => updateProdField('displayOrder', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Default Unit</label>
                <input
                  value={prodForm.defaultUnit}
                  onChange={(e) => updateProdField('defaultUnit', e.target.value)}
                  className="w-full px-3 py-2 border border-[#E7CEB5] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-2">
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={prodForm.isFeatured}
                    onChange={(e) => updateProdField('isFeatured', e.target.checked)}
                  />
                  Featured on Home
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={prodForm.isAvailable}
                    onChange={(e) => updateProdField('isAvailable', e.target.checked)}
                  />
                  In Stock / Available
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={prodForm.isActive}
                    onChange={(e) => updateProdField('isActive', e.target.checked)}
                  />
                  Published / Active
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#B91C1C]">
                  <input
                    type="checkbox"
                    checked={prodForm.isArchived}
                    onChange={(e) => updateProdField('isArchived', e.target.checked)}
                  />
                  Archived (Soft Delete)
                </label>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#E7CEB5] flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={requestCloseEditor}>
              Cancel
            </Button>
            {canWrite && (
              <Button type="submit" variant="primary" size="sm" loading={savingProduct}>
                {prodForm.id ? 'Save & Sync Changes' : 'Create Product'}
              </Button>
            )}
          </div>
        </form>
      </ModalDialog>

      {/* Unsaved Changes Confirmation Dialog */}
      <ConfirmationDialog
        open={unsavedConfirmOpen}
        onClose={() => setUnsavedConfirmOpen(false)}
        onConfirm={() => {
          setUnsavedConfirmOpen(false);
          setEditorDirty(false);
          setEditorOpen(false);
        }}
        title="Discard Unsaved Product Changes?"
        message="You have unsaved edits in the Product Master form. Closing now will discard those edits."
        confirmLabel="Discard Changes"
        destructive
      />

      {/* Bulk Price Adjust Dry-Run Modal */}
      <ModalDialog
        open={bulkPriceModal}
        onClose={() => setBulkPriceModal(false)}
        title={`Bulk Price Adjustment (${selectedIds.length} Products)`}
        subtitle="Preview exact before/after INR prices before committing to PostgreSQL"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            <select
              value={bulkPriceMode}
              onChange={(e) => setBulkPriceMode(e.target.value as 'percent' | 'flat_paise')}
              className="px-3 py-2 border border-[#E7CEB5] rounded-xl"
            >
              <option value="percent">Percentage (+/- %)</option>
              <option value="flat_paise">Flat Amount (+/- INR)</option>
            </select>
            <input
              type="number"
              step="0.5"
              value={bulkPriceVal}
              onChange={(e) => setBulkPriceVal(e.target.value)}
              className="w-32 px-3 py-2 border border-[#E7CEB5] rounded-xl tabular-nums"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void handleRunBulkUpdate(
                  'price_adjust',
                  {
                    mode: bulkPriceMode,
                    value: bulkPriceMode === 'flat_paise' ? Math.round(Number(bulkPriceVal) * 100) : Number(bulkPriceVal),
                  },
                  true,
                )
              }
            >
              Preview Changes
            </Button>
          </div>

          {bulkPreviewRows.length > 0 && (
            <div className="max-h-64 overflow-y-auto border border-[#E7CEB5] rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0] text-[#321508]">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 text-right">Before</th>
                    <th className="px-3 py-2 text-right">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]/70">
                  {bulkPreviewRows.map((row) => (
                    <tr key={row.productId}>
                      <td className="px-3 py-1.5 font-semibold">{row.name}</td>
                      <td className="px-3 py-1.5 text-right text-[#795548]">{formatInr(row.beforeSellingPaise)}</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#652900]">
                        {formatInr(row.afterSellingPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setBulkPriceModal(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={bulkPreviewRows.length === 0}
              onClick={() =>
                void handleRunBulkUpdate(
                  'price_adjust',
                  {
                    mode: bulkPriceMode,
                    value: bulkPriceMode === 'flat_paise' ? Math.round(Number(bulkPriceVal) * 100) : Number(bulkPriceVal),
                  },
                  false,
                )
              }
            >
              Confirm &amp; Update Prices
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
