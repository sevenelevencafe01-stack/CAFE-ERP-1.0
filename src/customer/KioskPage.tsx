import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingCart,
  ArrowRight,
  Plus,
  Trash2,
  UtensilsCrossed,
  Package,
  Tag,
  CheckCircle2,
  RotateCcw,
  Coffee,
  Home,
  Crown,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AppLink } from '../lib/router';
import {
  resolveEffectivePrice,
  type DiningTablePublic,
  type ProductVariantDto,
  type PublicCategory,
  type PublicCombo,
  type PublicProduct,
} from './types';
import {
  Button,
  CurrencyFormatter,
  DietaryIndicator,
  LoadingSkeleton,
  ModalDialog,
  QuantitySelector,
  SafeImage,
  useToast,
} from '../components/ui';

interface KioskLine {
  key: string;
  productId: number;
  variantId: number | null;
  name: string;
  variantLabel: string | null;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
}

const KIOSK_CATEGORY_TILES = [
  { key: 'all', label: 'All Items', img: '/assets/images/food/cover.webp' },
  { key: 'cafe', label: 'Beverages', img: '/assets/images/food/cold-coffee.webp' },
  { key: 'breakfast', label: 'Burgers & Snacks', img: '/assets/images/food/maggies-burgers.webp' },
  { key: 'chinese', label: 'Chinese', img: '/assets/images/food/veg-rice-noodles.webp' },
  { key: 'biryani', label: 'Biryani', img: '/assets/images/food/biryani.webp' },
  { key: 'combos', label: 'Combos', img: '/assets/images/food/sandwiches.webp' },
];

export function KioskPage() {
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [combos, setCombos] = useState<PublicCombo[]>([]);
  const [tables, setTables] = useState<DiningTablePublic[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [orderMode, setOrderMode] = useState<'takeaway' | 'dine_in'>('takeaway');
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [cart, setCart] = useState<KioskLine[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [variantPickerProduct, setVariantPickerProduct] = useState<PublicProduct | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<{
    orderNumber: string;
    pickupToken: string | null;
    netPayablePaise: number;
    paymentMethodLabel: string;
  } | null>(null);
  const [idleSeconds, setIdleSeconds] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Full PII-safe kiosk session reset (prevents previous customer name/phone leakage)
  const resetKioskSession = useCallback(() => {
    setCart([]);
    setGuestName('');
    setGuestPhone('');
    setSelectedTableId(null);
    setCheckoutOpen(false);
    setVariantPickerProduct(null);
    setPlacedOrder(null);
    setError(null);
    setActiveGroup('all');
    setIdleSeconds(0);
  }, []);

  useEffect(() => {
    void Promise.all([
      apiRequest<{ categories: PublicCategory[]; products: PublicProduct[] }>('/api/v1/public/products'),
      apiRequest<{ combos: PublicCombo[] }>('/api/v1/public/combos'),
      apiRequest<{ tables: DiningTablePublic[] }>('/api/v1/public/tables'),
    ])
      .then(([prodRes, comboRes, tableRes]) => {
        setCategories(prodRes.categories);
        setProducts(prodRes.products.filter((p) => p.isAvailable));
        setCombos(comboRes.combos);
        setTables(tableRes.tables);
      })
      .catch(() => {})
      .finally(() => setLoadingMenu(false));
  }, []);

  // 60-second kiosk idle auto-reset (clears cart + guest PII)
  useEffect(() => {
    const resetIdle = () => setIdleSeconds(0);
    window.addEventListener('pointerdown', resetIdle);
    window.addEventListener('keydown', resetIdle);
    const interval = setInterval(() => {
      setIdleSeconds((s) => {
        const hasSessionState =
          cart.length > 0 || checkoutOpen || Boolean(placedOrder) || Boolean(guestName) || Boolean(guestPhone);
        if (s >= 60 && hasSessionState) {
          resetKioskSession();
          return 0;
        }
        return s + 1;
      });
    }, 1000);
    return () => {
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      clearInterval(interval);
    };
  }, [cart.length, checkoutOpen, placedOrder, guestName, guestPhone, resetKioskSession]);

  const groupCatIds = useMemo(() => {
    if (activeGroup === 'all') return null;
    return new Set(
      categories
        .filter((c) =>
          activeGroup === 'combos'
            ? c.menuGroup === 'combos' || c.slug.includes('combo')
            : c.menuGroup === activeGroup,
        )
        .map((c) => c.id),
    );
  }, [categories, activeGroup]);

  const visibleProducts = useMemo(() => {
    if (!groupCatIds) return products;
    return products.filter(
      (p) => groupCatIds.has(p.categoryId) || (activeGroup === 'combos' && p.isComboProduct),
    );
  }, [products, groupCatIds, activeGroup]);

  const displayedProducts = useMemo(() => {
    if (activeGroup === 'all') {
      const feat = visibleProducts.filter((p) => p.isFeatured);
      return (feat.length >= 4 ? feat : visibleProducts).slice(0, 12);
    }
    return visibleProducts.slice(0, 24);
  }, [visibleProducts, activeGroup]);

  const addProductVariant = (p: PublicProduct, variant: ProductVariantDto | null) => {
    const price = resolveEffectivePrice(p, orderMode, variant);
    const key = `${p.id}-${variant?.id ?? 'base'}`;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          variantId: variant?.id ?? null,
          name: p.name,
          variantLabel: variant?.label ?? null,
          imageUrl: p.primaryImageUrl || p.images[0]?.imageUrl || null,
          unitPricePaise: price,
          quantity: 1,
        },
      ];
    });
    pushToast(`Added ${p.name}${variant ? ` (${variant.label})` : ''}`, 'success');
  };

  const handleTapProduct = (p: PublicProduct) => {
    if (p.variants.length > 1) {
      setVariantPickerProduct(p);
      return;
    }
    const defVar = p.variants.find((v) => v.isDefault) || p.variants[0] || null;
    addProductVariant(p, defVar);
  };

  const addComboByProductId = (combo: PublicCombo) => {
    const match = products.find((p) => p.id === combo.productId || p.slug === combo.slug);
    if (match) {
      const defVar = match.variants.find((v) => v.isDefault) || match.variants[0] || null;
      addProductVariant(match, defVar);
    }
  };

  const updateLineQty = (key: string, nextQty: number) => {
    setCart((prev) =>
      nextQty <= 0
        ? prev.filter((i) => i.key !== key)
        : prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i)),
    );
  };

  const totalCount = cart.reduce((s, i) => s + i.quantity, 0);
  const totalPaise = cart.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);

  const submitKioskOrder = async () => {
    setError(null);
    if (cart.length === 0) return;
    if (orderMode === 'dine_in' && !selectedTableId) {
      setError('Please select your dining table number.');
      return;
    }
    if (orderMode === 'takeaway' && !guestName.trim()) {
      setError('Please enter your name for pickup callout.');
      return;
    }
    setSubmitting(true);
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
        headers: { 'Idempotency-Key': `kiosk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          channel: orderMode,
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId ?? undefined,
            quantity: c.quantity,
            addonIds: [],
          })),
          customerName: guestName.trim() || 'Kiosk Guest',
          customerPhone: guestPhone.trim() || '9322783432',
          tableId: orderMode === 'dine_in' ? selectedTableId : null,
          specialInstructions: 'Placed via 7/11 Self-Order Kiosk',
        },
      });
      setPlacedOrder(res.order);
      setCart([]);
      setGuestName('');
      setGuestPhone('');
      setSelectedTableId(null);
      setCheckoutOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place kiosk order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF5E9] text-[#321508] flex flex-col pb-28">
      {/* Dark Espresso Kiosk Topbar */}
      <header className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/images/brand/logo.webp"
            alt="7/11 Café"
            className="h-10 w-10 rounded-xl object-contain bg-[#240E05] p-1 border border-[#D99A58]/35 shrink-0"
          />
          <div className="h-6 w-px bg-white/15 hidden sm:block" />
          <div className="min-w-0">
            <div className="font-display font-bold text-base text-[#F2C98A] truncate">Self-Order Kiosk</div>
            <div className="text-[10px] text-[#F5DCC0]/80 uppercase tracking-wider truncate">
              Seven Eleven Café &amp; Chinese · Baner
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="radiogroup"
            aria-label="Kiosk order mode"
            className="inline-flex rounded-full bg-[#240E05] border border-[#D99A58]/30 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              role="radio"
              aria-checked={orderMode === 'takeaway'}
              onClick={() => setOrderMode('takeaway')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full cursor-pointer transition-colors ${
                orderMode === 'takeaway' ? 'bg-[#F5DCC0] text-[#321508]' : 'text-[#F5DCC0]'
              }`}
            >
              Takeaway
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={orderMode === 'dine_in'}
              onClick={() => setOrderMode('dine_in')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full cursor-pointer transition-colors ${
                orderMode === 'dine_in' ? 'bg-[#F5DCC0] text-[#321508]' : 'text-[#F5DCC0]'
              }`}
            >
              Dine-In
            </button>
          </div>

          {totalCount > 0 && (
            <button
              type="button"
              onClick={resetKioskSession}
              aria-label="Reset kiosk order"
              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-full border border-[#D99A58]/35 text-xs font-semibold text-[#F5DCC0] hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          <AppLink
            to="/"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full border border-[#D99A58]/35 text-xs font-semibold text-[#F5DCC0] hover:bg-white/10"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Exit Kiosk</span>
          </AppLink>
        </div>
      </header>

      {/* Atmospheric Kiosk Hero Banner */}
      <section className="relative bg-[#321508] text-[#FFF5E9] overflow-hidden">
        <img
          src="/assets/images/hero/hero-1.webp"
          alt="Welcome to 7/11 Café"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#240E05]/95 via-[#321508]/75 to-[#321508]/30" />
        <div className="relative z-10 max-w-5xl mx-auto px-5 py-9 sm:py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D99A58]">
            Touch to Order · Pay at Counter
          </p>
          <h1 className="font-display italic font-bold text-3xl sm:text-5xl text-[#F2C98A] mt-1 leading-tight">
            Welcome to 7/11 Café
          </h1>
          <p className="text-sm text-[#F5DCC0]/90 mt-2 max-w-md">
            Fresh brews, delicious café meals &amp; authentic Indo-Chinese favourites prepared hot on order.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              variant="creamGold"
              size="lg"
              onClick={() => menuRef.current?.scrollIntoView({ behavior: 'smooth' })}
              rightIcon={<ArrowRight className="h-4 w-4" />}
              className="min-h-[52px]"
            >
              Start Order
            </Button>
            <span className="text-xs text-[#F5DCC0]/85">
              {idleSeconds > 35 && totalCount > 0
                ? `Auto-resetting session in ${Math.max(1, 60 - idleSeconds)}s`
                : 'All prices in INR (₹) · Offline Counter Settlement'}
            </span>
          </div>
        </div>
      </section>

      {/* Portrait-Friendly Main Kiosk Content */}
      <div ref={menuRef} className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-7 space-y-8 flex-1">
        {/* Explore Our Menu Category Tiles */}
        <div>
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="h-px w-12 sm:w-20 bg-[#D99A58]/50" />
            <Coffee className="h-4 w-4 text-[#652900]" aria-hidden="true" />
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#321508]">
              Explore Our Menu
            </h2>
            <span className="h-px w-12 sm:w-20 bg-[#D99A58]/50" />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3">
            {KIOSK_CATEGORY_TILES.map((tile) => {
              const active = activeGroup === tile.key;
              return (
                <button
                  key={tile.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveGroup(tile.key)}
                  className={`min-h-[104px] rounded-2xl p-2.5 border transition-colors flex flex-col items-center text-center cursor-pointer ${
                    active
                      ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                      : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0] hover:border-[#A65B26]'
                  }`}
                >
                  <div className="w-full aspect-square rounded-xl overflow-hidden bg-[#F5DCC0] mb-1.5">
                    <SafeImage src={tile.img} alt={tile.label} className="w-full h-full object-cover" />
                  </div>
                  <span className="text-xs font-bold leading-tight">{tile.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Touch Product Grid */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#321508] flex items-center gap-2">
              <Crown className="h-5 w-5 text-[#A65B26]" aria-hidden="true" />
              <span>{activeGroup === 'all' ? 'Popular Picks' : 'Select Dishes'}</span>
            </h2>
            <span className="text-xs font-semibold text-[#795548] tabular-nums">
              {displayedProducts.length} items shown
            </span>
          </div>

          {loadingMenu ? (
            <LoadingSkeleton variant="cards" count={4} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {displayedProducts.map((p) => {
                const defVar = p.variants.find((v) => v.isDefault) || p.variants[0] || null;
                const price = resolveEffectivePrice(p, orderMode, defVar);
                const matchingLines = cart.filter((c) => c.productId === p.id);
                const totalItemQty = matchingLines.reduce((s, l) => s + l.quantity, 0);
                const singleLine = matchingLines.length === 1 && p.variants.length <= 1 ? matchingLines[0] : null;
                const img = p.primaryImageUrl || p.images[0]?.imageUrl || '/assets/images/food/cover.webp';
                return (
                  <div
                    key={p.id}
                    className="cafe-card rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="relative aspect-[4/3] bg-[#F5DCC0] overflow-hidden">
                      <SafeImage src={img} alt={p.name} className="w-full h-full object-cover" />
                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <DietaryIndicator dietary={p.dietary} />
                        {p.isFeatured && (
                          <span className="bg-[#321508]/90 text-[#F2C98A] text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md">
                            Popular
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col">
                      <h3 className="font-semibold text-xs sm:text-sm text-[#321508] leading-snug line-clamp-2">
                        {p.name}
                      </h3>
                      {p.variants.length > 1 ? (
                        <span className="text-[11px] text-[#A65B26] font-medium mt-0.5">
                          {p.variants.length} portions available
                        </span>
                      ) : (
                        defVar && <span className="text-[11px] text-[#795548] mt-0.5">{defVar.label}</span>
                      )}
                      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                        <CurrencyFormatter
                          paise={price}
                          className="font-bold text-sm sm:text-base text-[#321508]"
                        />
                        {singleLine ? (
                          <QuantitySelector
                            size="sm"
                            value={singleLine.quantity}
                            itemName={p.name}
                            onDecrement={() => updateLineQty(singleLine.key, singleLine.quantity - 1)}
                            onIncrement={() => updateLineQty(singleLine.key, singleLine.quantity + 1)}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleTapProduct(p)}
                            aria-label={`Add ${p.name}`}
                            className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-[#652900] hover:bg-[#4E1F00] text-[#FFFFFF] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer shrink-0"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            {totalItemQty > 0 && <span className="tabular-nums">{totalItemQty}</span>}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bundle & Save Strip */}
        {combos.length > 0 && (
          <div className="bg-[#321508] text-[#FFF5E9] rounded-2xl p-5 sm:p-6 border border-[#D99A58]/25">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-3">
                <div className="inline-flex items-center gap-1.5 text-[#F2C98A]">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  <h2 className="font-display italic font-bold text-xl text-[#FFFFFF]">
                    Bundle &amp; Save
                  </h2>
                </div>
                <p className="text-xs text-[#F5DCC0]/85 mt-1">
                  Add a value combo for an instant everyday saving!
                </p>
              </div>
              <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {combos.slice(0, 2).map((combo) => {
                  const savePct =
                    combo.regularCombinedPaise && combo.regularCombinedPaise > combo.offerPricePaise
                      ? Math.round(
                          ((combo.regularCombinedPaise - combo.offerPricePaise) /
                            combo.regularCombinedPaise) *
                            100,
                        )
                      : null;
                  return (
                    <div
                      key={combo.id}
                      className="relative bg-[#FFFFFF] text-[#321508] rounded-xl p-3.5 flex items-center justify-between gap-3 border border-[#E7CEB5]"
                    >
                      {savePct && savePct > 0 && (
                        <span className="absolute -top-2 -right-2 h-11 w-11 rounded-full bg-[#B91C1C] text-[#FFFFFF] text-[10px] font-bold flex flex-col items-center justify-center leading-none border-2 border-[#FFFFFF]">
                          <span>Save</span>
                          <span>{savePct}%</span>
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-[#321508] truncate">
                          {combo.name}
                        </h3>
                        <p className="text-xs text-[#795548] line-clamp-1">
                          {combo.components.map((c) => c.componentName).join(' + ')}
                        </p>
                        <div className="mt-2 flex items-center gap-2.5">
                          <CurrencyFormatter
                            paise={combo.offerPricePaise}
                            className="font-bold text-sm text-[#652900]"
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => addComboByProductId(combo)}
                            rightIcon={<Plus className="h-3.5 w-3.5" />}
                          >
                            Add Combo
                          </Button>
                        </div>
                      </div>
                      <SafeImage
                        src={combo.imageUrl || '/assets/images/food/maggies-burgers.webp'}
                        alt={combo.name}
                        className="h-16 w-16 rounded-xl object-cover shrink-0 bg-[#F5DCC0]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Persistent Bottom Espresso Kiosk Order Bar (Large 56px Touch Bar) */}
      <div className="fixed bottom-0 inset-x-0 z-40 espresso-chrome text-[#FFF5E9] border-t border-[#D99A58]/30 px-4 sm:px-6 py-3 shadow-2xl">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => totalCount > 0 && setCheckoutOpen(true)}
            className="min-h-[52px] flex items-center gap-3 px-4 py-2 rounded-full border border-[#D99A58]/40 bg-[#240E05]/75 cursor-pointer"
          >
            <ShoppingCart className="h-5 w-5 text-[#F2C98A]" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-bold">My Order</span>
            <span className="h-6 min-w-6 px-1.5 rounded-full bg-[#B91C1C] text-[#FFFFFF] text-xs font-bold flex items-center justify-center tabular-nums">
              {totalCount}
            </span>
            <span className="h-4 w-px bg-white/20" />
            <CurrencyFormatter
              paise={totalPaise}
              className="font-bold text-sm sm:text-base text-[#F2C98A]"
            />
          </button>

          <Button
            variant="creamGold"
            size="lg"
            disabled={totalCount === 0}
            onClick={() => setCheckoutOpen(true)}
            rightIcon={<ArrowRight className="h-5 w-5" />}
            className="flex-1 sm:flex-none sm:min-w-[260px] min-h-[52px]"
          >
            {totalCount > 0 ? 'Review & Place Order' : 'Tap + to Start Order'}
          </Button>
        </div>
      </div>

      {/* Portion / Variant Picker Modal (Fixes multi-variant Half/Full selection on Kiosk) */}
      <ModalDialog
        open={Boolean(variantPickerProduct)}
        onClose={() => setVariantPickerProduct(null)}
        title={variantPickerProduct?.name || 'Choose Portion'}
        subtitle="Select your preferred portion size"
        maxWidth="max-w-md"
      >
        {variantPickerProduct && (
          <div className="space-y-2.5">
            {variantPickerProduct.variants.map((v) => {
              const vPrice = resolveEffectivePrice(variantPickerProduct, orderMode, v);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    addProductVariant(variantPickerProduct, v);
                    setVariantPickerProduct(null);
                  }}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] hover:bg-[#F5DCC0] hover:border-[#652900] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <span className="font-semibold text-sm text-[#321508]">{v.label}</span>
                  <span className="inline-flex items-center gap-2">
                    <CurrencyFormatter paise={vPrice} className="font-bold text-base text-[#652900]" />
                    <span className="h-8 w-8 rounded-full bg-[#652900] text-[#FFFFFF] flex items-center justify-center">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </ModalDialog>

      {/* Kiosk Order Review & Offline Counter Token Modal */}
      <ModalDialog
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="Confirm Kiosk Order"
        subtitle="Settle offline via Cash or Counter UPI after receiving your token"
        maxWidth="max-w-lg"
        footer={
          <div className="w-full flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-[#795548]">Total Payable</div>
              <CurrencyFormatter paise={totalPaise} className="font-bold text-xl text-[#652900]" />
            </div>
            <Button
              variant="primary"
              size="lg"
              loading={submitting}
              onClick={() => void submitKioskOrder()}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {submitting ? 'Sending to Kitchen…' : 'Confirm Order'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setOrderMode('takeaway')}
              className={`min-h-[48px] p-3 rounded-xl border flex items-center justify-center gap-2 font-semibold text-sm cursor-pointer ${
                orderMode === 'takeaway'
                  ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                  : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5]'
              }`}
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>Takeaway</span>
            </button>
            <button
              type="button"
              onClick={() => setOrderMode('dine_in')}
              className={`min-h-[48px] p-3 rounded-xl border flex items-center justify-center gap-2 font-semibold text-sm cursor-pointer ${
                orderMode === 'dine_in'
                  ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                  : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5]'
              }`}
            >
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              <span>Dine-In</span>
            </button>
          </div>

          {orderMode === 'dine_in' ? (
            <div>
              <label htmlFor="kiosk-table" className="block text-xs font-semibold text-[#321508] mb-1">
                Dining Table Number
              </label>
              <select
                id="kiosk-table"
                value={selectedTableId ?? ''}
                onChange={(e) => setSelectedTableId(e.target.value ? Number(e.target.value) : null)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E7CEB5] text-sm text-[#321508]"
              >
                <option value="">Select your table number…</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="kiosk-guest-name" className="block text-xs font-semibold text-[#321508] mb-1">
                  Your Name *
                </label>
                <input
                  id="kiosk-guest-name"
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="For pickup callout"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E7CEB5] text-sm text-[#321508]"
                />
              </div>
              <div>
                <label htmlFor="kiosk-guest-phone" className="block text-xs font-semibold text-[#321508] mb-1">
                  Mobile (Optional)
                </label>
                <input
                  id="kiosk-guest-phone"
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="+91 9XXXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E7CEB5] text-sm text-[#321508]"
                />
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {cart.map((line) => (
              <div
                key={line.key}
                className="bg-[#FFF5E9] rounded-xl border border-[#E7CEB5] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#321508] truncate">
                    {line.name}
                    {line.variantLabel ? ` (${line.variantLabel})` : ''}
                  </div>
                  <div className="text-[11px] text-[#795548] tabular-nums">
                    <CurrencyFormatter paise={line.unitPricePaise} /> × {line.quantity}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <QuantitySelector
                    size="sm"
                    value={line.quantity}
                    itemName={line.name}
                    onDecrement={() => updateLineQty(line.key, line.quantity - 1)}
                    onIncrement={() => updateLineQty(line.key, line.quantity + 1)}
                  />
                  <button
                    type="button"
                    onClick={() => updateLineQty(line.key, 0)}
                    aria-label={`Remove ${line.name}`}
                    className="text-[#795548] hover:text-[#B91C1C] p-1 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-xl bg-[#F5DCC0] border border-[#D99A58]/50 text-xs text-[#321508]">
            <strong>Pay at Counter:</strong> Receive your live kitchen token immediately and settle via Cash or Counter UPI.
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}
        </div>
      </ModalDialog>

      {/* Order Placed Token Screen */}
      {placedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Order Sent to Kitchen"
          className="fixed inset-0 z-50 bg-[#321508]/85 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] rounded-2xl max-w-md w-full p-8 text-center border border-[#D99A58] shadow-2xl space-y-4">
            <div className="h-16 w-16 rounded-full bg-[#ECFDF3] text-[#166534] flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A65B26]">
              Order Sent to Kitchen
            </p>
            <h2 className="font-display font-bold text-3xl text-[#321508]">
              {placedOrder.pickupToken || placedOrder.orderNumber}
            </h2>
            <p className="text-xs text-[#795548]">
              Order #{placedOrder.orderNumber} · {placedOrder.paymentMethodLabel}
            </p>
            <div className="py-3 px-4 rounded-xl bg-[#F5DCC0] text-lg font-bold text-[#652900] tabular-nums">
              Payable at Counter: <CurrencyFormatter paise={placedOrder.netPayablePaise} />
            </div>
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={resetKioskSession}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Start New Order
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
