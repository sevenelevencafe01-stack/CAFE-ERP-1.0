import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  User,
  Home,
  BookOpen,
  Tag,
  Clock,
  UtensilsCrossed,
  Package,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  CheckCircle2,
  X,
  ChevronRight,
  Sparkles,
  Shield,
  Monitor,
  Receipt,
  ChefHat,
  Globe,
  Bell,
  Smartphone,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AppLink, useRouter } from '../lib/router';
import { useCart, type CartLine } from '../context/CartContext';
import {
  resolveEffectivePrice,
  type DiningTablePublic,
  type ProductVariantDto,
  type PublicCategory,
  type PublicCombo,
  type PublicProduct,
  type PublicSettings,
} from './types';
import {
  Button,
  CurrencyFormatter,
  DietaryIndicator,
  LoadingSkeleton,
  ModalDialog,
  OrderStatusTimeline,
  SafeImage,
  useToast,
} from '../components/ui';
import { OfflineIndicator, PWAInstallButton } from '../components/pwa/PwaControls';

type MobileTab = 'home' | 'offers' | 'cart' | 'orders';

const MOBILE_CATEGORY_TILES = [
  { key: 'all', label: 'All', img: '/assets/images/food/cover.webp' },
  { key: 'cafe', label: 'Café', img: '/assets/images/food/cold-coffee.webp' },
  { key: 'breakfast', label: 'Burgers', img: '/assets/images/food/maggies-burgers.webp' },
  { key: 'chinese', label: 'Chinese', img: '/assets/images/food/veg-rice-noodles.webp' },
  { key: 'biryani', label: 'Biryani', img: '/assets/images/food/biryani.webp' },
  { key: 'combos', label: 'Combos', img: '/assets/images/food/sandwiches.webp' },
];

interface TrackedOrder {
  orderNumber: string;
  pickupToken?: string | null;
  status: string;
  channel: string;
  tableName?: string | null;
  netPayablePaise: number;
  createdAt: string;
  items: Array<{
    productName: string;
    variantName?: string | null;
    quantity: number;
    lineSubtotalPaise: number;
  }>;
}

export function MobileUserAppPage() {
  const { search } = useRouter();
  const { pushToast } = useToast();
  const {
    items,
    channel,
    setChannel,
    tableId,
    setTableSelection,
    addItem,
    updateQty,
    removeItem,
    clearCart,
    totalCount,
    quote,
    quoteError,
    localSubtotalPaise,
    couponCode,
    setCouponCode,
    setDrawerOpen,
  } = useCart();

  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [combos, setCombos] = useState<PublicCombo[]>([]);
  const [tables, setTables] = useState<DiningTablePublic[]>([]);
  const [settings, setSettings] = useState<PublicSettings | null>(null);

  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [comboSlideIdx, setComboSlideIdx] = useState(0);

  // Modals
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<PublicProduct | null>(null);
  const [drawerMenuOpen, setDrawerMenuOpen] = useState(false);

  // Checkout state
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [lastPlaced, setLastPlaced] = useState<{
    orderNumber: string;
    pickupToken: string | null;
    netPayablePaise: number;
    paymentMethodLabel: string;
  } | null>(null);

  // Tracking state
  const [trackInput, setTrackInput] = useState(() => {
    try {
      return sessionStorage.getItem('seven_eleven_last_order_num') || '';
    } catch {
      return '';
    }
  });
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Prevent customer website cart drawer from popping over mobile app
  useEffect(() => {
    setDrawerOpen(false);
  }, [setDrawerOpen]);

  // Pre-select table from ?table= query param or default to Table 1 in dine_in
  useEffect(() => {
    const qp = new URLSearchParams(search);
    const tParam = Number(qp.get('table'));
    if (Number.isInteger(tParam) && tParam > 0) {
      setTableSelection(tParam, null);
      setChannel('dine_in');
    } else if (channel === 'delivery') {
      setChannel('dine_in');
    }
  }, [search, channel, setChannel, setTableSelection]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{ categories: PublicCategory[]; products: PublicProduct[] }>('/api/v1/public/products'),
      apiRequest<{ combos: PublicCombo[] }>('/api/v1/public/combos'),
      apiRequest<{ tables: DiningTablePublic[] }>('/api/v1/public/tables'),
      apiRequest<PublicSettings>('/api/v1/public/settings'),
    ])
      .then(([prodRes, comboRes, tableRes, setRes]) => {
        if (!active) return;
        setCategories(prodRes.categories || []);
        setProducts(prodRes.products || []);
        setCombos(comboRes.combos || []);
        setTables(tableRes.tables || []);
        setSettings(setRes);
        if (!tableId && tableRes.tables?.length) {
          setTableSelection(tableRes.tables[0].id, null);
        }
      })
      .catch((err) => {
        if (active) {
          pushToast(err instanceof Error ? err.message : 'Unable to load menu', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pushToast, setTableSelection, tableId]);

  const effectiveChannel = channel === 'delivery' ? 'takeaway' : channel;

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === tableId) || tables[0] || null,
    [tables, tableId],
  );

  const featuredCombos = useMemo(() => combos.slice(0, 4), [combos]);

  // Rotate featured combo banner gently
  useEffect(() => {
    if (featuredCombos.length <= 1) return;
    const t = setInterval(() => {
      setComboSlideIdx((i) => (i + 1) % featuredCombos.length);
    }, 5500);
    return () => clearInterval(t);
  }, [featuredCombos.length]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isAvailable) return false;
      if (vegOnly && p.dietary !== 'veg') return false;
      if (activeGroup === 'combos') {
        if (!p.isComboProduct && p.menuGroup !== 'combos') return false;
      } else if (activeGroup !== 'all') {
        if (p.menuGroup !== activeGroup) return false;
      }
      if (activeCategoryId && p.categoryId !== activeCategoryId) return false;
      if (q) {
        const hay = `${p.name} ${p.categoryName} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, vegOnly, activeGroup, activeCategoryId, searchTerm]);

  const visibleSubCategories = useMemo(() => {
    if (activeGroup === 'all') return categories;
    return categories.filter((c) => c.menuGroup === activeGroup);
  }, [categories, activeGroup]);

  const groupedVisible = useMemo(() => {
    const map = new Map<string, PublicProduct[]>();
    for (const p of filteredProducts) {
      const list = map.get(p.categoryName) || [];
      list.push(p);
      map.set(p.categoryName, list);
    }
    return [...map.entries()];
  }, [filteredProducts]);

  const findProductCartLines = useCallback(
    (productId: number): CartLine[] => items.filter((i) => i.productId === productId),
    [items],
  );

  const addProductQuietly = useCallback(
    (product: PublicProduct, variant?: ProductVariantDto | null) => {
      const price = resolveEffectivePrice(product, effectiveChannel, variant || null);
      addItem({
        productId: product.id,
        variantId: variant ? variant.id : null,
        productName: product.name,
        variantName: variant ? variant.label : null,
        imageUrl: product.primaryImageUrl || null,
        unitPricePaise: price,
        quantity: 1,
        addons: [],
      });
      setDrawerOpen(false);
      pushToast(`Added ${product.name}${variant ? ` (${variant.label})` : ''}`, 'success');
    },
    [addItem, effectiveChannel, pushToast, setDrawerOpen],
  );

  const handleTapAdd = (product: PublicProduct) => {
    if (product.variants && product.variants.length > 0) {
      setVariantProduct(product);
      return;
    }
    addProductQuietly(product, null);
  };

  const handleAddCombo = (combo: PublicCombo) => {
    const prod = combo.productId ? products.find((p) => p.id === combo.productId) : null;
    if (prod) {
      addProductQuietly(prod, null);
    } else {
      pushToast('Please open this combo in Menu to add it.', 'info');
    }
  };

  const fetchTrackedOrder = useCallback(async (orderNo: string) => {
    const trimmed = orderNo.trim();
    if (!trimmed) return;
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await apiRequest<{ order: TrackedOrder }>(
        `/api/v1/public/orders/${encodeURIComponent(trimmed)}/track`,
      );
      setTrackedOrder(res.order);
    } catch (err) {
      setTrackedOrder(null);
      setTrackError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setTrackLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'orders' && trackInput.trim() && !trackedOrder) {
      void fetchTrackedOrder(trackInput);
    }
  }, [activeTab, trackInput, trackedOrder, fetchTrackedOrder]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setCheckoutError(null);
    if (!guestName.trim() || guestPhone.trim().length < 8) {
      setCheckoutError('Please enter your name and valid mobile number.');
      return;
    }
    setPlacing(true);
    try {
      const res = await apiRequest<{
        order: {
          orderNumber: string;
          pickupToken: string | null;
          netPayablePaise: number;
          paymentMethodLabel: string;
        };
      }>('/api/v1/public/orders', {
        method: 'POST',
        body: {
          channel: effectiveChannel,
          tableId: effectiveChannel === 'dine_in' ? selectedTable?.id ?? null : null,
          customerName: guestName.trim(),
          customerPhone: guestPhone.trim(),
          notes: orderNotes.trim() || undefined,
          couponCode: couponCode.trim() || undefined,
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? undefined,
            quantity: i.quantity,
            addonIds: i.addons.map((a) => a.addonId),
            specialInstructions: i.specialInstructions || undefined,
          })),
        },
      });
      setLastPlaced(res.order);
      setTrackInput(res.order.orderNumber);
      try {
        sessionStorage.setItem('seven_eleven_last_order_num', res.order.orderNumber);
      } catch {
        // ignore
      }
      clearCart();
      pushToast(`Order ${res.order.orderNumber} placed!`, 'success');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Failed to place order');
    } finally {
      setPlacing(false);
    }
  };

  const whatsappClean = (settings?.business?.whatsapp || '919322783432').replace(/[^0-9]/g, '');
  const activeFeaturedCombo = featuredCombos[comboSlideIdx] || featuredCombos[0] || null;
  const activeComboPct =
    activeFeaturedCombo &&
    activeFeaturedCombo.regularCombinedPaise &&
    activeFeaturedCombo.regularCombinedPaise > activeFeaturedCombo.offerPricePaise
      ? Math.round(
          ((activeFeaturedCombo.regularCombinedPaise - activeFeaturedCombo.offerPricePaise) /
            activeFeaturedCombo.regularCombinedPaise) *
            100,
        )
      : null;

  return (
    <div className="min-h-screen bg-[#1F0C04] flex flex-col">
      <OfflineIndicator />
      {/* Desktop / Tablet Top Switcher Strip (hidden on native mobile widths so phones get full-screen app UX) */}
      <div className="hidden sm:flex items-center justify-between gap-4 px-5 py-2.5 bg-[#2A1106] border-b border-[#D99A58]/25 text-[#FFF5E9] text-xs sticky top-0 z-40">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
          <span className="font-display font-bold text-[#F2C98A]">7/11 Café — Customer Mobile App</span>
          <span className="text-[#F5DCC0]/70 hidden md:inline">
            Live INR Menu · Real Cloud SQL Cart &amp; Orders
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <PWAInstallButton compact />
          <AppLink
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E1A0A] hover:bg-[#652900] text-[#FFF5E9] font-semibold transition-colors"
          >
            <Globe className="h-3.5 w-3.5 text-[#F2C98A]" />
            <span>Website</span>
          </AppLink>
          <AppLink
            to="/admin-panel/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E1A0A] hover:bg-[#652900] text-[#FFF5E9] font-semibold transition-colors"
          >
            <Shield className="h-3.5 w-3.5 text-[#F2C98A]" />
            <span>Admin ERP</span>
          </AppLink>
          <AppLink
            to="/pos/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E1A0A] hover:bg-[#652900] text-[#FFF5E9] font-semibold transition-colors"
          >
            <Receipt className="h-3.5 w-3.5 text-[#F2C98A]" />
            <span>POS</span>
          </AppLink>
          <AppLink
            to="/kds/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E1A0A] hover:bg-[#652900] text-[#FFF5E9] font-semibold transition-colors"
          >
            <ChefHat className="h-3.5 w-3.5 text-[#F2C98A]" />
            <span>KDS</span>
          </AppLink>
          <AppLink
            to="/kiosk/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E1A0A] hover:bg-[#652900] text-[#FFF5E9] font-semibold transition-colors"
          >
            <Monitor className="h-3.5 w-3.5 text-[#F2C98A]" />
            <span>Kiosk</span>
          </AppLink>
        </div>
      </div>

      {/* Centered Mobile App Shell (Full Screen on Mobile, Sleek 430px Mobile App Frame on Desktop) */}
      <div className="flex-1 flex justify-center sm:py-5 sm:px-4">
        <div className="w-full sm:max-w-[430px] bg-[#FFF5E9] text-[#321508] sm:rounded-[34px] sm:border-[6px] sm:border-[#3E1A0A] sm:shadow-[0_24px_70px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden relative min-h-screen sm:min-h-[820px] sm:max-h-[900px]">
          {/* Deep Espresso App Top Header */}
          <header className="espresso-chrome text-[#FFF5E9] px-4 pt-3 pb-3 shrink-0 sticky top-0 z-30 border-b border-[#D99A58]/20">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDrawerMenuOpen(true)}
                className="h-10 w-10 rounded-full flex items-center justify-center text-[#FFF5E9] hover:bg-white/10 cursor-pointer"
                aria-label="Open app menu"
              >
                <div className="space-y-1.5 w-5">
                  <span className="block h-0.5 bg-[#FFF5E9] rounded-full" />
                  <span className="block h-0.5 bg-[#F2C98A] rounded-full w-4" />
                  <span className="block h-0.5 bg-[#FFF5E9] rounded-full" />
                </div>
              </button>

              {/* Original Centered 7/11 Café Brand Logo */}
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="flex items-center gap-2 cursor-pointer"
                aria-label="7/11 Café Home"
              >
                <img
                  src="/assets/images/brand/logo.webp"
                  alt="7/11 Café"
                  className="h-10 w-10 rounded-xl object-contain bg-[#240E05]/80 p-0.5 border border-[#D99A58]/40"
                />
                <div className="text-left leading-tight">
                  <div className="font-display font-bold text-base text-[#F2C98A]">7/11 Café</div>
                  <div className="text-[9px] uppercase tracking-[0.2em] text-[#F5DCC0]/75">Seven Eleven</div>
                </div>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="h-9 w-9 rounded-full border border-[#D99A58]/45 bg-[#240E05]/60 flex items-center justify-center text-[#F5DCC0] hover:bg-[#421C0B] cursor-pointer"
                  aria-label="Track my orders"
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cart')}
                  className="relative h-9 w-9 rounded-full border border-[#D99A58]/45 bg-[#240E05]/60 flex items-center justify-center text-[#F5DCC0] hover:bg-[#421C0B] cursor-pointer"
                  aria-label={`Open mobile cart (${totalCount} items)`}
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  {totalCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {totalCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Cream Table / Ordering Mode Pill Bar */}
            <div className="mt-2.5 flex justify-center">
              <button
                type="button"
                onClick={() => setTableModalOpen(true)}
                className="w-full max-w-[330px] min-h-[34px] px-4 py-1.5 rounded-full bg-[#F5DCC0] text-[#321508] text-xs font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-[#FFF5E9] transition-colors cursor-pointer"
              >
                {effectiveChannel === 'dine_in' ? (
                  <>
                    <UtensilsCrossed className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
                    <span className="font-bold">
                      {selectedTable ? selectedTable.name : 'Table 01'}
                    </span>
                    <span className="text-[#795548]">|</span>
                    <span className="text-[#652900]">Dine-In · Scan to Order</span>
                  </>
                ) : (
                  <>
                    <Package className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
                    <span className="font-bold">Takeaway</span>
                    <span className="text-[#795548]">|</span>
                    <span className="text-[#652900]">Pay at Pickup Counter</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Scrollable App Content Viewport */}
          <main className="flex-1 overflow-y-auto pb-24">
            {/* ==================== TAB 1: HOME / DIGITAL MENU ==================== */}
            {activeTab === 'home' && (
              <div>
                {/* Hero Banner matching Reference ("Digital Menu") */}
                <div className="relative bg-[#240E05] overflow-hidden">
                  <img
                    src="/assets/images/hero/hero-1.webp"
                    alt="7/11 Café freshly brewed coffee and dishes"
                    className="w-full h-36 object-cover opacity-55"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#240E05]/95 via-[#240E05]/70 to-[#240E05]/30 p-4 flex flex-col justify-center">
                    <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] leading-tight">
                      Digital Menu
                    </h1>
                    <p className="text-xs text-[#FFF5E9]/90 mt-1">
                      Browse, Order &amp; Enjoy at Your Table
                    </p>
                  </div>
                </div>

                {/* Overlapping Cream Search Input */}
                <div className="px-4 -mt-5 relative z-10">
                  <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] shadow-md flex items-center gap-2 px-3.5 py-2.5">
                    <Search className="h-4 w-4 text-[#795548] shrink-0" aria-hidden="true" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search for dishes, drinks, or combos..."
                      className="flex-1 bg-transparent text-xs text-[#321508] placeholder:text-[#795548] focus:outline-none"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        className="text-[#795548] hover:text-[#321508] cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setVegOnly((v) => !v)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer shrink-0 ${
                        vegOnly
                          ? 'bg-[#166534] text-white border-[#166534]'
                          : 'bg-[#FFF5E9] text-[#166534] border-[#166534]/35'
                      }`}
                    >
                      VEG
                    </button>
                  </div>
                </div>

                {/* Horizontal Photo Category Tiles */}
                <div className="px-4 pt-4">
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-2">
                    {MOBILE_CATEGORY_TILES.map((tile) => {
                      const active = activeGroup === tile.key;
                      return (
                        <button
                          key={tile.key}
                          type="button"
                          onClick={() => {
                            setActiveGroup(tile.key);
                            setActiveCategoryId(null);
                          }}
                          className={`relative shrink-0 w-[74px] rounded-2xl p-1.5 flex flex-col items-center gap-1.5 transition-all cursor-pointer border ${
                            active
                              ? 'bg-[#652900] text-[#FFF5E9] border-[#D99A58] shadow-md'
                              : 'bg-[#F5DCC0]/75 text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0]'
                          }`}
                        >
                          <img
                            src={tile.img}
                            alt={tile.label}
                            className="h-11 w-11 rounded-xl object-cover bg-white/80"
                          />
                          <span className="text-[11px] font-bold leading-none pb-0.5 truncate max-w-full">
                            {tile.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Featured Café Combo Card (Real DB Combo!) */}
                {activeFeaturedCombo && !searchTerm && (
                  <div className="px-4 pt-2">
                    <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#5E2607] via-[#7A350E] to-[#321508] text-[#FFF5E9] p-4 border border-[#D99A58]/40 shadow-md">
                      {activeComboPct && activeComboPct > 0 && (
                        <div className="absolute top-3 right-3 h-12 w-12 rounded-full bg-[#8B1A1A] border border-[#F2C98A]/60 flex flex-col items-center justify-center leading-none shadow-md">
                          <span className="text-[9px] uppercase font-semibold text-[#F5DCC0]">Save</span>
                          <span className="text-sm font-bold text-white tabular-nums">{activeComboPct}%</span>
                        </div>
                      )}
                      <div className="flex items-center gap-3 pr-10">
                        <div className="flex-1 min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F2C98A]">
                            — Featured Combo —
                          </div>
                          <h2 className="font-display italic font-bold text-lg text-[#FFF5E9] leading-snug mt-0.5 line-clamp-2">
                            {activeFeaturedCombo.name}
                          </h2>
                          <div className="flex items-center gap-2 mt-1.5">
                            <CurrencyFormatter
                              paise={activeFeaturedCombo.offerPricePaise}
                              className="text-base font-bold text-[#F2C98A]"
                            />
                            {activeFeaturedCombo.regularCombinedPaise && (
                              <CurrencyFormatter
                                paise={activeFeaturedCombo.regularCombinedPaise}
                                className="text-xs text-[#F5DCC0]/70 line-through"
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddCombo(activeFeaturedCombo)}
                            className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5DCC0] hover:bg-[#FFFFFF] text-[#321508] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <span>Order Now</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {activeFeaturedCombo.imageUrl && (
                          <SafeImage
                            src={activeFeaturedCombo.imageUrl}
                            alt={activeFeaturedCombo.name}
                            className="h-20 w-20 rounded-xl object-cover border border-[#D99A58]/35 shrink-0"
                          />
                        )}
                      </div>
                    </div>
                    {featuredCombos.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5 mt-2">
                        {featuredCombos.map((c, idx) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setComboSlideIdx(idx)}
                            aria-label={`Featured combo ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === comboSlideIdx ? 'w-5 bg-[#652900]' : 'w-1.5 bg-[#D99A58]/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-Category Quick Chips */}
                {visibleSubCategories.length > 1 && (
                  <div className="px-4 pt-3">
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      <button
                        type="button"
                        onClick={() => setActiveCategoryId(null)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer border ${
                          activeCategoryId === null
                            ? 'bg-[#321508] text-[#FFF5E9] border-[#321508]'
                            : 'bg-[#FFFFFF] text-[#652900] border-[#E7CEB5]'
                        }`}
                      >
                        All ({filteredProducts.length})
                      </button>
                      {visibleSubCategories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setActiveCategoryId(cat.id === activeCategoryId ? null : cat.id)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer border ${
                            activeCategoryId === cat.id
                              ? 'bg-[#652900] text-[#FFF5E9] border-[#652900]'
                              : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live Real Menu Item Feed */}
                <div className="px-4 pt-3 space-y-5">
                  {loading ? (
                    <div className="space-y-3">
                      <LoadingSkeleton variant="rows" count={4} />
                    </div>
                  ) : groupedVisible.length === 0 ? (
                    <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-8 text-center">
                      <p className="font-display font-bold text-base text-[#321508]">No dishes matched</p>
                      <p className="text-xs text-[#795548] mt-1">Try clearing your search or Veg filter.</p>
                    </div>
                  ) : (
                    groupedVisible.map(([catName, prods]) => (
                      <section key={catName} className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="h-6 w-6 rounded-full bg-[#652900] text-[#FFF5E9] flex items-center justify-center">
                              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <h2 className="font-display font-bold text-base text-[#321508]">{catName}</h2>
                          </div>
                          <span className="text-[11px] font-semibold text-[#A65B26]">{prods.length} items</span>
                        </div>

                        <div className="space-y-2.5">
                          {prods.map((p) => {
                            const lines = findProductCartLines(p.id);
                            const totalQtyInCart = lines.reduce((s, l) => s + l.quantity, 0);
                            const singleLine = lines.length === 1 && !p.variants.length ? lines[0] : null;
                            const minPrice =
                              p.variants.length > 0
                                ? Math.min(
                                    ...p.variants.map((v) =>
                                      resolveEffectivePrice(p, effectiveChannel, v),
                                    ),
                                  )
                                : resolveEffectivePrice(p, effectiveChannel, null);

                            return (
                              <div
                                key={p.id}
                                className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-2.5 flex items-center gap-3 shadow-xs"
                              >
                                <SafeImage
                                  src={p.primaryImageUrl}
                                  alt={p.name}
                                  className="h-[74px] w-[74px] rounded-xl object-cover shrink-0 bg-[#F5DCC0]"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="font-bold text-sm text-[#321508] leading-snug line-clamp-2">
                                      {p.name}
                                    </h3>
                                    <div className="text-right shrink-0">
                                      {p.variants.length > 0 && (
                                        <span className="block text-[9px] uppercase text-[#795548] font-semibold">
                                          From
                                        </span>
                                      )}
                                      <CurrencyFormatter
                                        paise={minPrice}
                                        className="font-bold text-sm text-[#321508]"
                                      />
                                    </div>
                                  </div>

                                  {p.description && (
                                    <p className="text-[11px] text-[#795548] line-clamp-1 mt-0.5">
                                      {p.description}
                                    </p>
                                  )}

                                  <div className="mt-2 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <DietaryIndicator dietary={p.dietary} />
                                      {p.variants.length > 0 && (
                                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FFF5E9] text-[#A65B26] border border-[#E7CEB5]">
                                          {p.variants.map((v) => v.label).join(' / ')}
                                        </span>
                                      )}
                                      {p.isFeatured && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F5DCC0] text-[#652900]">
                                          <Sparkles className="h-2.5 w-2.5" /> Popular
                                        </span>
                                      )}
                                    </div>

                                    {singleLine ? (
                                      <div className="inline-flex items-center gap-1.5 bg-[#FFF5E9] border border-[#D99A58] rounded-full px-1.5 py-0.5">
                                        <button
                                          type="button"
                                          onClick={() => updateQty(singleLine.lineKey, singleLine.quantity - 1)}
                                          className="h-6 w-6 rounded-full bg-[#FFFFFF] text-[#652900] flex items-center justify-center hover:bg-[#F5DCC0] cursor-pointer"
                                          aria-label={`Decrease ${p.name}`}
                                        >
                                          <Minus className="h-3 w-3" />
                                        </button>
                                        <span className="text-xs font-bold tabular-nums min-w-[16px] text-center text-[#321508]">
                                          {singleLine.quantity}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateQty(singleLine.lineKey, singleLine.quantity + 1)}
                                          className="h-6 w-6 rounded-full bg-[#652900] text-[#FFFFFF] flex items-center justify-center hover:bg-[#4E1F00] cursor-pointer"
                                          aria-label={`Increase ${p.name}`}
                                        >
                                          <Plus className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleTapAdd(p)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#652900] hover:bg-[#4E1F00] text-[#FFFFFF] text-xs font-bold transition-colors cursor-pointer shrink-0"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                        <span>{totalQtyInCart > 0 ? `Add (${totalQtyInCart})` : 'Add'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 2: OFFERS & COMBOS ==================== */}
            {activeTab === 'offers' && (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="font-display font-bold text-xl text-[#321508]">Today&apos;s Combos</h1>
                    <p className="text-xs text-[#795548]">All {combos.length} official 7/11 Café value combos in INR</p>
                  </div>
                </div>
                {combos.map((combo) => {
                  const pct =
                    combo.regularCombinedPaise && combo.regularCombinedPaise > combo.offerPricePaise
                      ? Math.round(
                          ((combo.regularCombinedPaise - combo.offerPricePaise) / combo.regularCombinedPaise) * 100,
                        )
                      : null;
                  return (
                    <div
                      key={combo.id}
                      className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3 flex gap-3 items-center"
                    >
                      <SafeImage
                        src={combo.imageUrl}
                        alt={combo.name}
                        className="h-20 w-20 rounded-xl object-cover shrink-0 bg-[#F5DCC0]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-bold text-sm text-[#321508] leading-snug">{combo.name}</h2>
                          {pct && pct > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#8B1A1A] text-white text-[10px] font-bold shrink-0">
                              Save {pct}%
                            </span>
                          )}
                        </div>
                        {combo.components.length > 0 && (
                          <p className="text-[11px] text-[#795548] mt-1 line-clamp-2">
                            {combo.components.map((c) => `${c.quantity}× ${c.componentName}`).join(' + ')}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CurrencyFormatter
                              paise={combo.offerPricePaise}
                              className="font-bold text-sm text-[#652900]"
                            />
                            {combo.regularCombinedPaise && (
                              <CurrencyFormatter
                                paise={combo.regularCombinedPaise}
                                className="text-xs text-[#795548] line-through"
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddCombo(combo)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#652900] text-[#FFFFFF] text-xs font-bold hover:bg-[#4E1F00] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ==================== TAB 3: MOBILE CART & CHECKOUT ==================== */}
            {activeTab === 'cart' && (
              <div className="p-4 space-y-4">
                {lastPlaced ? (
                  <div className="bg-[#FFFFFF] rounded-2xl border border-[#166534]/35 p-5 text-center space-y-3">
                    <div className="h-14 w-14 rounded-full bg-[#166534]/15 text-[#166534] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h2 className="font-display font-bold text-xl text-[#321508]">Order Confirmed!</h2>
                    <p className="text-xs text-[#795548]">
                      Order <strong className="text-[#321508]">{lastPlaced.orderNumber}</strong>
                      {lastPlaced.pickupToken ? ` · Token ${lastPlaced.pickupToken}` : ''}
                    </p>
                    <div className="bg-[#FFF5E9] rounded-xl p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#795548]">Payable</span>
                        <CurrencyFormatter paise={lastPlaced.netPayablePaise} className="font-bold text-[#652900]" />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#795548]">Settlement</span>
                        <span className="font-semibold text-[#321508]">{lastPlaced.paymentMethodLabel}</span>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="primary"
                        size="md"
                        fullWidth
                        onClick={() => {
                          setLastPlaced(null);
                          setActiveTab('orders');
                          void fetchTrackedOrder(lastPlaced.orderNumber);
                        }}
                      >
                        Track Order
                      </Button>
                      <Button
                        variant="outline"
                        size="md"
                        fullWidth
                        onClick={() => {
                          setLastPlaced(null);
                          setActiveTab('home');
                        }}
                      >
                        Menu
                      </Button>
                    </div>
                  </div>
                ) : items.length === 0 ? (
                  <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-8 text-center space-y-3">
                    <div className="h-14 w-14 rounded-2xl bg-[#F5DCC0] text-[#652900] flex items-center justify-center mx-auto">
                      <ShoppingCart className="h-7 w-7" />
                    </div>
                    <h2 className="font-display font-bold text-lg text-[#321508]">Your mobile cart is empty</h2>
                    <p className="text-xs text-[#795548]">Tap + Add on any dish from the Digital Menu.</p>
                    <Button variant="primary" size="md" onClick={() => setActiveTab('home')}>
                      Explore Digital Menu
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <h1 className="font-display font-bold text-xl text-[#321508]">Your Order ({totalCount})</h1>
                      <button
                        type="button"
                        onClick={() => setTableModalOpen(true)}
                        className="text-xs font-semibold text-[#A65B26] hover:underline cursor-pointer"
                      >
                        {effectiveChannel === 'dine_in'
                          ? `${selectedTable?.name || 'Table 1'} · Change`
                          : 'Takeaway · Change'}
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {items.map((item) => {
                        const addonsUnit = item.addons.reduce((s, a) => s + a.pricePaise, 0);
                        const lineTotal = (item.unitPricePaise + addonsUnit) * item.quantity;
                        return (
                          <div
                            key={item.lineKey}
                            className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3 flex items-center gap-3"
                          >
                            <SafeImage
                              src={item.imageUrl}
                              alt={item.productName}
                              className="h-14 w-14 rounded-xl object-cover shrink-0 bg-[#F5DCC0]"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-xs text-[#321508] truncate">{item.productName}</div>
                                  {item.variantName && (
                                    <div className="text-[11px] text-[#795548]">{item.variantName}</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.lineKey)}
                                  className="text-[#795548] hover:text-[#B91C1C] cursor-pointer"
                                  aria-label={`Remove ${item.productName}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="mt-2 flex items-center justify-between">
                                <div className="inline-flex items-center gap-1.5 bg-[#FFF5E9] border border-[#D99A58] rounded-full px-1.5 py-0.5">
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.lineKey, item.quantity - 1)}
                                    className="h-6 w-6 rounded-full bg-[#FFFFFF] text-[#652900] flex items-center justify-center cursor-pointer"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="text-xs font-bold tabular-nums min-w-[16px] text-center">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQty(item.lineKey, item.quantity + 1)}
                                    className="h-6 w-6 rounded-full bg-[#652900] text-white flex items-center justify-center cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                                <CurrencyFormatter paise={lineTotal} className="font-bold text-sm text-[#652900]" />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Promo Code & Server Bill Summary */}
                    <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3.5 space-y-2.5 text-xs">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                          placeholder="Promo code (optional)"
                          className="flex-1 px-3 py-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] text-xs text-[#321508]"
                        />
                      </div>
                      {quote?.couponError && (
                        <p className="text-[11px] text-[#B91C1C] font-medium">{quote.couponError}</p>
                      )}
                      {quoteError && <p className="text-[11px] text-[#B91C1C] font-medium">{quoteError}</p>}
                      <div className="space-y-1.5 pt-1 border-t border-[#F5DCC0]">
                        <div className="flex justify-between">
                          <span className="text-[#795548]">Subtotal</span>
                          <CurrencyFormatter
                            paise={quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise}
                            className="font-semibold"
                          />
                        </div>
                        {quote && quote.discountPaise > 0 && (
                          <div className="flex justify-between text-[#166534] font-semibold">
                            <span>Discount</span>
                            <span>
                              -<CurrencyFormatter paise={quote.discountPaise} />
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-[#795548]">
                          <span>{quote?.taxName || 'Tax (0% Default)'}</span>
                          <CurrencyFormatter paise={quote?.taxPaise ?? 0} />
                        </div>
                        <div className="flex justify-between text-base font-bold pt-2 border-t border-[#E7CEB5]">
                          <span>Total Payable</span>
                          <CurrencyFormatter
                            paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                            className="text-[#652900]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Guest Details & Place Order Form */}
                    <form
                      onSubmit={handlePlaceOrder}
                      className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3.5 space-y-3"
                    >
                      <div className="font-bold text-xs text-[#321508]">Your Details (Pay at Counter)</div>
                      {checkoutError && (
                        <div className="p-2.5 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">
                          {checkoutError}
                        </div>
                      )}
                      <div>
                        <label htmlFor="m-guest-name" className="block text-[11px] font-semibold text-[#795548] mb-1">
                          Full Name *
                        </label>
                        <input
                          id="m-guest-name"
                          type="text"
                          required
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="e.g. Rahul Patil"
                          className="w-full px-3 py-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] text-xs text-[#321508]"
                        />
                      </div>
                      <div>
                        <label htmlFor="m-guest-phone" className="block text-[11px] font-semibold text-[#795548] mb-1">
                          Mobile Number *
                        </label>
                        <input
                          id="m-guest-phone"
                          type="tel"
                          required
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="w-full px-3 py-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] text-xs text-[#321508]"
                        />
                      </div>
                      <div>
                        <label htmlFor="m-order-notes" className="block text-[11px] font-semibold text-[#795548] mb-1">
                          Kitchen Instructions (Optional)
                        </label>
                        <input
                          id="m-order-notes"
                          type="text"
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                          placeholder="e.g. Less spicy, extra hot coffee"
                          className="w-full px-3 py-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] text-xs text-[#321508]"
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={placing}
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        Place {effectiveChannel === 'dine_in' ? 'Table' : 'Takeaway'} Order
                      </Button>
                    </form>
                  </>
                )}
              </div>
            )}

            {/* ==================== TAB 4: LIVE ORDER TRACKER ==================== */}
            {activeTab === 'orders' && (
              <div className="p-4 space-y-4">
                <div>
                  <h1 className="font-display font-bold text-xl text-[#321508]">Track Your Order</h1>
                  <p className="text-xs text-[#795548]">Real-time kitchen status from 7/11 Café Baner</p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchTrackedOrder(trackInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder="Enter Order # (e.g. ORD-2026-...)"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] text-xs text-[#321508]"
                  />
                  <Button type="submit" variant="primary" size="md" loading={trackLoading}>
                    Track
                  </Button>
                </form>

                {trackError && (
                  <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold">{trackError}</div>
                )}

                {trackedOrder ? (
                  <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#321508]">{trackedOrder.orderNumber}</div>
                        <div className="text-[11px] text-[#795548]">
                          {trackedOrder.tableName || trackedOrder.channel.toUpperCase()}
                          {trackedOrder.pickupToken ? ` · Token ${trackedOrder.pickupToken}` : ''}
                        </div>
                      </div>
                      <CurrencyFormatter paise={trackedOrder.netPayablePaise} className="font-bold text-base text-[#652900]" />
                    </div>
                    <OrderStatusTimeline status={trackedOrder.status} />
                    <div className="pt-2 border-t border-[#F5DCC0] space-y-1.5 text-xs">
                      {trackedOrder.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            {it.quantity}× {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ''}
                          </span>
                          <CurrencyFormatter paise={it.lineSubtotalPaise} className="font-semibold" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-6 text-center space-y-2">
                    <Clock className="h-8 w-8 text-[#A65B26] mx-auto" />
                    <p className="text-xs font-semibold text-[#321508]">Enter your order number above to check live status</p>
                  </div>
                )}

                {selectedTable && (
                  <a
                    href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                      `Hello 7/11 Café Baner, ${selectedTable.name} requests waiter or bill assistance.`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#166534] text-white text-xs font-bold hover:bg-[#14532D] transition-colors"
                  >
                    <Bell className="h-4 w-4" />
                    <span>Request Waiter / Bill on WhatsApp</span>
                  </a>
                )}
              </div>
            )}
          </main>

          {/* Floating Bottom Cart Summary Bar when browsing Home/Offers */}
          {totalCount > 0 && activeTab !== 'cart' && (
            <div className="absolute bottom-[68px] inset-x-3 z-20">
              <button
                type="button"
                onClick={() => setActiveTab('cart')}
                className="w-full espresso-chrome text-[#FFF5E9] rounded-2xl px-4 py-3 shadow-xl border border-[#D99A58]/50 flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2.5 text-left">
                  <span className="h-7 w-7 rounded-full bg-[#D99A58] text-[#321508] font-bold text-xs flex items-center justify-center tabular-nums">
                    {totalCount}
                  </span>
                  <div>
                    <div className="text-[10px] text-[#F5DCC0]/85 uppercase font-semibold">View Cart</div>
                    <CurrencyFormatter
                      paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                      className="text-sm font-bold text-[#F2C98A]"
                    />
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F5DCC0]">
                  Checkout <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          )}

          {/* Native-Style Mobile App Bottom Tab Navigation */}
          <nav
            aria-label="Mobile App Navigation"
            className="absolute bottom-0 inset-x-0 h-16 bg-[#321508] text-[#F5DCC0] border-t border-[#D99A58]/25 grid grid-cols-4 z-30"
          >
            {[
              { id: 'home' as MobileTab, label: 'Menu', icon: Home },
              { id: 'offers' as MobileTab, label: 'Combos', icon: Tag },
              { id: 'cart' as MobileTab, label: 'Cart', icon: ShoppingCart, badge: totalCount },
              { id: 'orders' as MobileTab, label: 'Orders', icon: Clock },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active ? 'text-[#F2C98A]' : 'text-[#F5DCC0]/70 hover:text-[#FFF5E9]'
                  }`}
                >
                  {active && <span className="absolute top-0 inset-x-6 h-0.5 rounded-full bg-[#D99A58]" />}
                  <div className="relative">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {tab.badge != null && tab.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Left Slide-Over App Navigation Drawer */}
          {drawerMenuOpen && (
            <div className="absolute inset-0 z-50 flex">
              <div
                className="fixed inset-0 bg-[#321508]/65"
                onClick={() => setDrawerMenuOpen(false)}
              />
              <div className="relative w-72 max-w-[85%] bg-[#321508] text-[#FFF5E9] h-full p-5 flex flex-col justify-between z-10 shadow-2xl border-r border-[#D99A58]/30">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/assets/images/brand/logo.webp"
                        alt="7/11 Café"
                        className="h-9 w-9 rounded-xl bg-[#240E05] p-1 border border-[#D99A58]/40"
                      />
                      <div>
                        <div className="font-display font-bold text-sm text-[#F2C98A]">7/11 Café App</div>
                        <div className="text-[10px] text-[#F5DCC0]/75">Baner, Pune</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerMenuOpen(false)}
                      className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                      aria-label="Close drawer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[#D99A58] font-bold px-2 pb-1">
                      App Views
                    </div>
                    {[
                      { label: 'Digital Menu', tab: 'home' as MobileTab, icon: BookOpen },
                      { label: 'Today’s Combos', tab: 'offers' as MobileTab, icon: Tag },
                      { label: 'My Cart & Checkout', tab: 'cart' as MobileTab, icon: ShoppingCart },
                      { label: 'Track My Order', tab: 'orders' as MobileTab, icon: Clock },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <button
                          key={row.tab}
                          type="button"
                          onClick={() => {
                            setActiveTab(row.tab);
                            setDrawerMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-white/10 text-left cursor-pointer"
                        >
                          <Icon className="h-4 w-4 text-[#F2C98A]" />
                          <span>{row.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1 pt-2 border-t border-white/10">
                    <div className="text-[10px] uppercase tracking-wider text-[#D99A58] font-bold px-2 pb-1">
                      Switch Platform
                    </div>
                    {[
                      { label: 'Customer Website', to: '/', icon: Globe },
                      { label: 'Admin ERP Panel', to: '/admin-panel/', icon: Shield },
                      { label: 'POS Billing Counter', to: '/pos/', icon: Receipt },
                      { label: 'Kitchen Display (KDS)', to: '/kds/', icon: ChefHat },
                      { label: 'Self-Order Kiosk', to: '/kiosk/', icon: Monitor },
                    ].map((link) => {
                      const Icon = link.icon;
                      return (
                        <AppLink
                          key={link.to}
                          to={link.to}
                          onClick={() => setDrawerMenuOpen(false)}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#F5DCC0] hover:bg-white/10"
                        >
                          <Icon className="h-4 w-4 text-[#D99A58]" />
                          <span>{link.label}</span>
                        </AppLink>
                      );
                    })}
                  </div>
                </div>

                <div className="text-[10px] text-[#F5DCC0]/65 border-t border-white/10 pt-3">
                  Seven Eleven Café &amp; Chinese · INR (₹) · 0% Tax Default
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Table / Mode Selector Modal */}
      <ModalDialog
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Select Dining Mode & Table"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setChannel('dine_in')}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer flex items-center justify-center gap-2 ${
                effectiveChannel === 'dine_in'
                  ? 'bg-[#652900] text-white border-[#652900]'
                  : 'bg-[#FFF5E9] text-[#321508] border-[#E7CEB5]'
              }`}
            >
              <UtensilsCrossed className="h-4 w-4" />
              <span>Dine-In Table</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('takeaway')}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer flex items-center justify-center gap-2 ${
                effectiveChannel === 'takeaway'
                  ? 'bg-[#652900] text-white border-[#652900]'
                  : 'bg-[#FFF5E9] text-[#321508] border-[#E7CEB5]'
              }`}
            >
              <Package className="h-4 w-4" />
              <span>Takeaway</span>
            </button>
          </div>

          {effectiveChannel === 'dine_in' && (
            <div>
              <div className="text-xs font-bold text-[#321508] mb-2">Choose Your Table</div>
              <div className="grid grid-cols-2 gap-2">
                {tables.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTableSelection(t.id, null);
                      setTableModalOpen(false);
                    }}
                    className={`p-2.5 rounded-xl border text-left text-xs font-semibold cursor-pointer ${
                      selectedTable?.id === t.id
                        ? 'bg-[#F5DCC0] border-[#652900] text-[#321508]'
                        : 'bg-[#FFFFFF] border-[#E7CEB5] text-[#321508] hover:bg-[#FFF5E9]'
                    }`}
                  >
                    <div className="font-bold">{t.name}</div>
                    <div className="text-[10px] text-[#795548]">Seats {t.capacity}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {effectiveChannel === 'takeaway' && (
            <Button variant="primary" size="md" fullWidth onClick={() => setTableModalOpen(false)}>
              Confirm Takeaway
            </Button>
          )}
        </div>
      </ModalDialog>

      {/* Multi-Variant Portion Picker Modal (Half / Full etc.) */}
      <ModalDialog
        open={!!variantProduct}
        onClose={() => setVariantProduct(null)}
        title={variantProduct?.name || 'Choose Portion'}
        maxWidth="max-w-sm"
      >
        {variantProduct && (
          <div className="space-y-2.5">
            <p className="text-xs text-[#795548]">Select portion size:</p>
            {variantProduct.variants.map((v) => {
              const p = resolveEffectivePrice(variantProduct, effectiveChannel, v);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    addProductQuietly(variantProduct, v);
                    setVariantProduct(null);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] hover:border-[#652900] hover:bg-[#F5DCC0]/60 cursor-pointer"
                >
                  <span className="font-bold text-sm text-[#321508]">{v.label}</span>
                  <CurrencyFormatter paise={p} className="font-bold text-sm text-[#652900]" />
                </button>
              );
            })}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
