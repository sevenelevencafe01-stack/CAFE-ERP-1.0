import React, { useMemo, useState } from 'react';
import {
  LayoutGrid,
  List,
  FileText,
  ShoppingBag,
  Trash2,
  ArrowRight,
  Sparkles,
  UtensilsCrossed,
  MessageCircle,
  Clock,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { useCart } from '../context/CartContext';
import { ProductCard } from './ProductCard';
import { resolveEffectivePrice, type PublicCategory, type PublicCombo, type PublicProduct } from './types';
import {
  Button,
  CurrencyFormatter,
  EmptyState,
  FilterPanel,
  LoadingSkeleton,
  QuantitySelector,
  SafeImage,
  SearchField,
  StatusBadge,
} from '../components/ui';

interface MenuPageProps {
  menuGroupFilter?: 'cafe' | 'breakfast' | 'chinese' | 'biryani' | 'combos' | null;
  categories: PublicCategory[];
  products: PublicProduct[];
  combos?: PublicCombo[];
  loading: boolean;
  onCustomizeProduct: (p: PublicProduct) => void;
}

const GROUP_META: Record<string, { title: string; subtitle: string }> = {
  all: {
    title: 'Digital Menu',
    subtitle: 'Browse all 22 categories freshly prepared at Seven Eleven Café & Chinese, Baner.',
  },
  cafe: {
    title: 'Café & Beverages',
    subtitle: 'Hot teas, specialty coffee, cold coffee, thick shakes, and refreshing mocktails.',
  },
  breakfast: {
    title: 'Breakfast & Quick Bites',
    subtitle: 'Morning staples, Maggi bowls, sandwiches, pizzas, burgers, and snacks.',
  },
  chinese: {
    title: 'Chinese Kitchen',
    subtitle: 'Hot soups, crisp starters, wok-tossed noodles, and aromatic fried rice.',
  },
  biryani: {
    title: 'Biryani & Meals',
    subtitle: 'Aromatic dum biryani and hearty plates served hot.',
  },
  combos: {
    title: 'Today’s Value Combos',
    subtitle: 'Curated breakfast and meal combinations priced for everyday value.',
  },
};

const CATEGORY_TABS = [
  { label: 'All Menu', to: '/menu/', key: null, img: '/assets/images/food/cover.webp' },
  { label: 'Café', to: '/menu/cafe/', key: 'cafe', img: '/assets/images/food/cold-coffee.webp' },
  { label: 'Breakfast', to: '/menu/breakfast/', key: 'breakfast', img: '/assets/images/food/maggies-burgers.webp' },
  { label: 'Chinese', to: '/menu/chinese/', key: 'chinese', img: '/assets/images/food/veg-rice-noodles.webp' },
  { label: 'Biryani', to: '/menu/biryani/', key: 'biryani', img: '/assets/images/food/biryani.webp' },
  { label: 'Combos', to: '/menu/combos/', key: 'combos', img: '/assets/images/food/sandwiches.webp' },
];

const ORIGINAL_MENU_POSTERS: Array<{ title: string; src: string }> = [
  { title: '01 · Cover', src: '/assets/images/posters/cover.webp' },
  { title: '02 · Hot Beverages', src: '/assets/images/posters/beverages.webp' },
  { title: '03 · Cold Coffee', src: '/assets/images/posters/cold-coffee.webp' },
  { title: '04 · Thick Shakes', src: '/assets/images/posters/shakes.webp' },
  { title: '05 · Maggi & Burgers', src: '/assets/images/posters/maggies-burgers.webp' },
  { title: '06 · Sandwiches', src: '/assets/images/posters/sandwiches.webp' },
  { title: '07 · Garlic Bread & Pizza', src: '/assets/images/posters/garlic-bread.webp' },
  { title: '08 · Pav Bhaji & Snacks', src: '/assets/images/posters/pav-bhaji.webp' },
  { title: '09 · Wraps & Mocktails', src: '/assets/images/posters/wraps-mocktails.webp' },
  { title: '10 · Starters & Soups', src: '/assets/images/posters/starters-soup.webp' },
  { title: '11 · Veg Fried Rice & Noodles', src: '/assets/images/posters/veg-rice-noodles.webp' },
  { title: '12 · Non-Veg Rice & Noodles', src: '/assets/images/posters/non-veg-rice-noodles.webp' },
  { title: '13 · Biryani & Plates', src: '/assets/images/posters/biryani.webp' },
  { title: '14 · Breakfast Combos', src: '/assets/images/posters/breakfast-combos.webp' },
  { title: '15 · Burger Combos', src: '/assets/images/posters/burger-combos.webp' },
  { title: '16 · Beverage Combos', src: '/assets/images/posters/beverage-combos.webp' },
  { title: '17 · Location & Contact', src: '/assets/images/posters/contact.webp' },
];

export function MenuPage({
  menuGroupFilter = null,
  categories,
  products,
  combos = [],
  loading,
  onCustomizeProduct,
}: MenuPageProps) {
  const { navigate } = useRouter();
  const {
    items: cartItems,
    channel,
    tableId,
    updateQty,
    removeItem,
    totalCount,
    quote,
    localSubtotalPaise,
    setDrawerOpen,
  } = useCart();

  const [search, setSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non_veg' | 'egg'>('all');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const [maxPriceRupees, setMaxPriceRupees] = useState<number>(600);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name'>('default');
  const [compactView, setCompactView] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [posterIdx, setPosterIdx] = useState(0);

  const visibleCategories = useMemo(() => {
    if (!menuGroupFilter) return categories;
    return categories.filter((c) =>
      menuGroupFilter === 'combos'
        ? c.menuGroup === 'combos' || c.slug.includes('combo')
        : c.menuGroup === menuGroupFilter,
    );
  }, [categories, menuGroupFilter]);

  const visibleCatIds = useMemo(() => new Set(visibleCategories.map((c) => c.id)), [visibleCategories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (menuGroupFilter && !visibleCatIds.has(p.categoryId)) {
        if (!(menuGroupFilter === 'combos' && p.isComboProduct)) return false;
      }
      if (selectedCategorySlug !== 'all' && p.categorySlug !== selectedCategorySlug) return false;
      if (dietFilter !== 'all' && p.dietary !== dietFilter) return false;
      const effPrice = resolveEffectivePrice(p, channel, p.variants[0] || null);
      if (effPrice > maxPriceRupees * 100) return false;
      if (q) {
        const hay = `${p.name} ${p.description || ''} ${p.categoryName} ${(p.componentsJson || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort(
        (a, b) => resolveEffectivePrice(a, channel, a.variants[0] || null) - resolveEffectivePrice(b, channel, b.variants[0] || null),
      );
    }
    if (sortBy === 'price_desc') {
      return [...list].sort(
        (a, b) => resolveEffectivePrice(b, channel, b.variants[0] || null) - resolveEffectivePrice(a, channel, a.variants[0] || null),
      );
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [products, menuGroupFilter, visibleCatIds, selectedCategorySlug, dietFilter, maxPriceRupees, search, sortBy, channel]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, { category: PublicCategory; items: PublicProduct[] }>();
    for (const cat of visibleCategories) {
      map.set(cat.slug, { category: cat, items: [] });
    }
    for (const prod of filteredProducts) {
      let bucket = map.get(prod.categorySlug);
      if (!bucket) {
        const catObj = categories.find((c) => c.slug === prod.categorySlug);
        if (catObj) {
          bucket = { category: catObj, items: [] };
          map.set(prod.categorySlug, bucket);
        }
      }
      bucket?.items.push(prod);
    }
    return Array.from(map.values()).filter((s) => s.items.length > 0);
  }, [visibleCategories, filteredProducts, categories]);

  const meta = GROUP_META[menuGroupFilter || 'all'];
  const featuredCombo = combos[0] || null;

  const clearFilters = () => {
    setSearch('');
    setDietFilter('all');
    setSelectedCategorySlug('all');
    setMaxPriceRupees(600);
    setSortBy('default');
  };

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-36 lg:pb-12">
      {/* Compact Espresso Digital Menu Header */}
      <section className="relative bg-[#321508] text-[#FFF5E9] overflow-hidden border-b border-[#D99A58]/25">
        <img
          src="/assets/images/hero/hero-2.webp"
          alt="Seven Eleven Digital Menu"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#240E05]/95 via-[#321508]/80 to-[#321508]/55" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A]">
              {meta.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#F5DCC0]/90 mt-1 max-w-xl">{meta.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPosterIdx(0);
                setPosterModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D99A58]/55 bg-[#4E1F00]/80 text-xs font-semibold text-[#F2C98A] hover:bg-[#652900] transition-colors cursor-pointer"
            >
              <BookOpen className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
              <span>17-Page Menu Card</span>
            </button>
            <a
              href="/assets/documents/cafe-menu.pdf"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D99A58]/45 bg-[#240E05]/65 text-xs font-semibold text-[#FFF5E9] hover:bg-[#4E1F00] transition-colors"
            >
              <FileText className="h-4 w-4 text-[#D99A58]" aria-hidden="true" />
              <span>Official Menu PDF</span>
            </a>
          </div>
        </div>
      </section>

      {/* Active QR Table Ordering Context Bar */}
      {tableId && (
        <div className="bg-[#F5DCC0] border-b border-[#E7CEB5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#321508]">
              <UtensilsCrossed className="h-4 w-4 text-[#652900] shrink-0" aria-hidden="true" />
              <span>QR Dine-In Table #{tableId} Active · Orders sent directly to kitchen</span>
              <StatusBadge label="Dine-In" tone="success" />
            </div>
            <div className="flex items-center gap-2">
              <AppLink
                to="/track-order/"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] text-xs font-semibold text-[#321508] hover:bg-[#FFF5E9]"
              >
                <Clock className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
                <span>Track Order</span>
              </AppLink>
              <a
                href={`https://wa.me/919322783432?text=${encodeURIComponent(
                  `Hello 7/11 Café, assistance requested at Table #${tableId}.`,
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#166534] text-[#FFFFFF] text-xs font-semibold hover:bg-[#14532D]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Call Waiter / Bill</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Category Rail on Mobile */}
      <div className="sticky top-16 z-30 bg-[#FFF5E9]/95 backdrop-blur-xs border-b border-[#E7CEB5] lg:static lg:bg-transparent lg:border-b-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 lg:pt-6 lg:pb-1">
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
            {CATEGORY_TABS.map((tab) => {
              const active = (menuGroupFilter ?? null) === tab.key;
              return (
                <AppLink
                  key={tab.to}
                  to={tab.to}
                  onClick={() => setSelectedCategorySlug('all')}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                      : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0] hover:border-[#A65B26]'
                  }`}
                >
                  <SafeImage
                    src={tab.img}
                    alt={tab.label}
                    className="h-7 w-7 rounded-lg object-cover shrink-0 bg-[#F5DCC0]"
                  />
                  <span className="text-xs font-semibold whitespace-nowrap">{tab.label}</span>
                </AppLink>
              );
            })}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
        {/* Mobile Featured Combo Banner */}
        {featuredCombo && !search && (
          <div className="lg:hidden mb-5 rounded-2xl bg-[#321508] text-[#FFF5E9] p-4 border border-[#D99A58]/30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-[#D99A58]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Featured Combo</span>
              </div>
              <h2 className="font-display italic font-bold text-lg text-[#FFFFFF] truncate mt-0.5">
                {featuredCombo.name}
              </h2>
              <p className="text-xs text-[#F5DCC0]/85 line-clamp-1">
                {featuredCombo.components.map((c) => c.componentName).join(' + ')}
              </p>
              <div className="mt-2.5 flex items-center gap-2.5">
                <CurrencyFormatter
                  paise={featuredCombo.offerPricePaise}
                  className="font-bold text-sm text-[#F2C98A]"
                />
                <AppLink
                  to="/menu/combos/"
                  className="btn-cream-gold px-3 py-1 rounded-full text-xs font-bold"
                >
                  View Combos →
                </AppLink>
              </div>
            </div>
            <SafeImage
              src={featuredCombo.imageUrl || '/assets/images/food/maggies-burgers.webp'}
              alt={featuredCombo.name}
              className="h-20 w-20 rounded-xl object-cover shrink-0 border border-[#D99A58]/30"
            />
          </div>
        )}

        {/* Main 3-Column Desktop Layout: Left Filters | Center Grid | Right Espresso Cart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT SIDEBAR: Filter Menu Panel (Desktop) */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24">
            <FilterPanel title="Filter Menu" onReset={clearFilters}>
              {/* Category Select */}
              <div>
                <label htmlFor="desktop-menu-cat" className="block text-xs font-semibold uppercase tracking-wider text-[#652900] mb-1.5">
                  Category ({visibleCategories.length})
                </label>
                <select
                  id="desktop-menu-cat"
                  value={selectedCategorySlug}
                  onChange={(e) => setSelectedCategorySlug(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                >
                  <option value="all">All Categories</option>
                  {visibleCategories.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dietary */}
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#652900] mb-1.5">
                  Dietary Preference
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['all', 'All Items'],
                      ['veg', 'Veg Only'],
                      ['non_veg', 'Non-Veg'],
                      ['egg', 'Egg'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDietFilter(val)}
                      aria-pressed={dietFilter === val}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        dietFilter === val
                          ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                          : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max Price Slider */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="menu-max-price" className="font-semibold uppercase tracking-wider text-[#652900]">
                    Max Price
                  </label>
                  <span className="font-bold text-[#321508] tabular-nums">₹{maxPriceRupees}</span>
                </div>
                <input
                  id="menu-max-price"
                  type="range"
                  min={50}
                  max={600}
                  step={10}
                  value={maxPriceRupees}
                  onChange={(e) => setMaxPriceRupees(Number(e.target.value))}
                  className="w-full accent-[#652900] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-[#795548] tabular-nums mt-1">
                  <span>₹50</span>
                  <span>₹600+</span>
                </div>
              </div>

              {/* Jump Links */}
              {visibleCategories.length > 1 && (
                <div className="pt-2 border-t border-[#E7CEB5]">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#652900] mb-1.5">
                    Jump to Section
                  </span>
                  <div className="max-h-52 overflow-y-auto space-y-0.5 pr-1">
                    {visibleCategories.map((cat) => (
                      <a
                        key={cat.id}
                        href={`#${cat.slug}`}
                        className="block px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#321508] hover:bg-[#F5DCC0] hover:text-[#652900] truncate"
                      >
                        {cat.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </FilterPanel>
          </aside>

          {/* CENTER COLUMN: Search + Sort + Menu Grid */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search dishes, drinks, or combos…"
                ariaLabel="Search menu dishes"
              />
              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sort menu"
                  className="min-h-[42px] px-3 py-2 text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="price_asc">Price: Low → High</option>
                  <option value="price_desc">Price: High → Low</option>
                  <option value="name">Name: A → Z</option>
                </select>

                <div className="hidden sm:inline-flex rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCompactView(false)}
                    aria-pressed={!compactView}
                    aria-label="Card grid view"
                    className={`p-2 rounded-lg cursor-pointer ${
                      !compactView ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508] hover:bg-[#F5DCC0]'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompactView(true)}
                    aria-pressed={compactView}
                    aria-label="Compact list view"
                    className={`p-2 rounded-lg cursor-pointer ${
                      compactView ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508] hover:bg-[#F5DCC0]'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Quick Dietary & Category Filter Row */}
            <div className="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  ['all', 'All'],
                  ['veg', 'Veg'],
                  ['non_veg', 'Non-Veg'],
                  ['egg', 'Egg'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDietFilter(val)}
                  aria-pressed={dietFilter === val}
                  className={`shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    dietFilter === val
                      ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                      : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <select
                value={selectedCategorySlug}
                onChange={(e) => setSelectedCategorySlug(e.target.value)}
                aria-label="Filter by category"
                className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] text-[#321508]"
              >
                <option value="all">All Categories</option>
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Menu Product Sections */}
            {loading ? (
              <LoadingSkeleton variant="cards" count={4} />
            ) : groupedSections.length === 0 ? (
              <EmptyState
                title="No menu items match your filters"
                description="Try widening your price range, switching dietary filter, or clearing your search query."
                actionLabel="Reset All Filters"
                onAction={clearFilters}
              />
            ) : (
              <div className="space-y-9">
                {groupedSections.map(({ category, items }) => (
                  <section key={category.id} id={category.slug} className="scroll-mt-32">
                    <div className="flex items-baseline justify-between gap-2 mb-3.5 pb-2 border-b border-[#E7CEB5]">
                      <div>
                        <h2 className="font-display font-bold text-xl sm:text-2xl text-[#321508]">
                          {category.name}
                        </h2>
                        {category.subtitle && (
                          <p className="text-xs text-[#795548] mt-0.5">{category.subtitle}</p>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#A65B26] tabular-nums">
                        {items.length} items
                      </span>
                    </div>

                    {/* Mobile Horizontal Cards */}
                    <div className="space-y-3 sm:hidden">
                      {items.map((item) => (
                        <ProductCard
                          key={item.id}
                          product={item}
                          mobileRow
                          onCustomize={onCustomizeProduct}
                        />
                      ))}
                    </div>

                    {/* Desktop/Tablet Grid or Compact List */}
                    <div className="hidden sm:block">
                      {compactView ? (
                        <div className="rounded-2xl border border-[#E7CEB5] overflow-hidden bg-[#FFFFFF]">
                          {items.map((item) => (
                            <ProductCard
                              key={item.id}
                              product={item}
                              compact
                              onCustomize={onCustomizeProduct}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-4">
                          {items.map((item) => (
                            <ProductCard
                              key={item.id}
                              product={item}
                              onCustomize={onCustomizeProduct}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT STICKY SIDEBAR: Espresso Cart Panel */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24">
            <div className="espresso-chrome text-[#FFF5E9] rounded-2xl border border-[#D99A58]/25 shadow-lg overflow-hidden flex flex-col max-h-[calc(100vh-7.5rem)]">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-[#D99A58]" aria-hidden="true" />
                  <h2 className="font-display font-bold text-base text-[#FFFFFF]">Your Cart</h2>
                </div>
                <span className="h-6 min-w-6 px-2 rounded-full bg-[#D99A58] text-[#321508] text-xs font-bold flex items-center justify-center tabular-nums">
                  {totalCount}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {cartItems.length === 0 ? (
                  <div className="py-10 text-center">
                    <ShoppingBag className="h-8 w-8 text-[#D99A58]/40 mx-auto mb-2.5" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#FFFFFF]">Your cart is empty</p>
                    <p className="text-[11px] text-[#F5DCC0]/75 mt-1">
                      Tap “Add” on any dish to start your order.
                    </p>
                  </div>
                ) : (
                  cartItems.map((ci) => {
                    const addonsUnit = ci.addons.reduce((s, a) => s + a.pricePaise, 0);
                    const lineTotal = (ci.unitPricePaise + addonsUnit) * ci.quantity;
                    return (
                      <div
                        key={ci.lineKey}
                        className="bg-[#FFFFFF] text-[#321508] rounded-xl p-2.5 flex items-center gap-2.5"
                      >
                        <SafeImage
                          src={ci.imageUrl}
                          alt={ci.productName}
                          className="h-11 w-11 rounded-lg object-cover shrink-0 bg-[#F5DCC0]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <div className="text-xs font-semibold truncate">{ci.productName}</div>
                            <button
                              type="button"
                              onClick={() => removeItem(ci.lineKey)}
                              className="text-[#795548] hover:text-[#B91C1C] cursor-pointer p-0.5"
                              aria-label={`Remove ${ci.productName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {ci.variantName && (
                            <div className="text-[11px] text-[#795548] truncate">{ci.variantName}</div>
                          )}
                          <div className="mt-1.5 flex items-center justify-between gap-1.5">
                            <QuantitySelector
                              size="sm"
                              value={ci.quantity}
                              itemName={ci.productName}
                              onDecrement={() => updateQty(ci.lineKey, ci.quantity - 1)}
                              onIncrement={() => updateQty(ci.lineKey, ci.quantity + 1)}
                            />
                            <CurrencyFormatter
                              paise={lineTotal}
                              className="text-xs font-bold text-[#652900]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {cartItems.length > 0 && (
                <div className="p-4 bg-[#240E05] border-t border-white/10 space-y-2">
                  <div className="flex justify-between text-xs text-[#F5DCC0]">
                    <span>Subtotal</span>
                    <CurrencyFormatter
                      paise={quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise}
                      className="font-semibold text-[#FFFFFF]"
                    />
                  </div>
                  {quote && quote.discountPaise > 0 && (
                    <div className="flex justify-between text-xs text-[#86EFAC]">
                      <span>Discount</span>
                      <span className="tabular-nums">
                        -<CurrencyFormatter paise={quote.discountPaise} />
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-[#F5DCC0]">
                    <span>{quote?.taxName || 'Tax (0%)'}</span>
                    <CurrencyFormatter paise={quote?.taxPaise ?? 0} />
                  </div>
                  <div className="flex justify-between text-sm font-bold pt-2 border-t border-white/15">
                    <span>Total</span>
                    <CurrencyFormatter
                      paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                      className="text-[#F2C98A]"
                    />
                  </div>
                  <Button
                    variant="creamGold"
                    size="md"
                    fullWidth
                    onClick={() => navigate('/checkout/')}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    className="mt-2 rounded-full"
                  >
                    Proceed to Checkout
                  </Button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Floating Cart Summary Bar positioned cleanly above MobileBottomNav */}
      {totalCount > 0 && (
        <div className="lg:hidden fixed bottom-20 left-4 right-4 z-30 no-print">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-full espresso-chrome text-[#FFF5E9] rounded-2xl px-4 py-3 shadow-xl border border-[#D99A58]/40 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-7 min-w-7 px-1.5 rounded-full bg-[#D99A58] text-[#321508] text-xs font-bold flex items-center justify-center tabular-nums">
                {totalCount}
              </span>
              <div className="text-left">
                <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/80">
                  {totalCount === 1 ? '1 item' : `${totalCount} items`}
                </div>
                <CurrencyFormatter
                  paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                  className="text-sm font-bold text-[#FFFFFF]"
                />
              </div>
            </div>
            <span className="text-xs font-bold text-[#F2C98A] inline-flex items-center gap-1">
              View Cart <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {/* Original 17-Page Visual Menu Poster Viewer Modal */}
      {posterModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Original 17-Page Menu Card Viewer"
          className="fixed inset-0 z-50 bg-[#240E05]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPosterModalOpen(false)}
        >
          <div
            className="bg-[#FFF5E9] text-[#321508] rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-hidden border border-[#D99A58]/40 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="espresso-chrome text-[#FFF5E9] px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#D99A58] font-semibold">
                  Original 7/11 Café Printed Menu ({posterIdx + 1} / {ORIGINAL_MENU_POSTERS.length})
                </p>
                <h2 className="font-display font-bold text-lg text-[#F2C98A]">
                  {ORIGINAL_MENU_POSTERS[posterIdx].title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPosterModalOpen(false)}
                aria-label="Close menu card viewer"
                className="h-9 w-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-[#240E05]/95 flex items-center justify-center">
              <img
                src={ORIGINAL_MENU_POSTERS[posterIdx].src}
                alt={ORIGINAL_MENU_POSTERS[posterIdx].title}
                className="max-h-[65vh] w-auto rounded-xl object-contain shadow-xl"
              />
            </div>

            <div className="p-3.5 bg-[#FFF5E9] border-t border-[#E7CEB5] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPosterIdx((i) => (i - 1 + ORIGINAL_MENU_POSTERS.length) % ORIGINAL_MENU_POSTERS.length)
                  }
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                >
                  Prev
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setPosterIdx((i) => (i + 1) % ORIGINAL_MENU_POSTERS.length)}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                >
                  Next Page
                </Button>
              </div>
              <select
                value={posterIdx}
                onChange={(e) => setPosterIdx(Number(e.target.value))}
                aria-label="Jump to menu card page"
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E7CEB5] rounded-xl text-[#321508]"
              >
                {ORIGINAL_MENU_POSTERS.map((p, idx) => (
                  <option key={p.src} value={idx}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
