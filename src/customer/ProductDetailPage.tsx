import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Heart,
  ShoppingBag,
  Flame,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { apiRequest, formatInr } from '../lib/api';
import { useCart, type CartAddonSelection } from '../context/CartContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { applyRouteSeo, trackCommerceEvent } from '../lib/seoAndAnalytics';
import {
  Button,
  CurrencyFormatter,
  DietaryIndicator,
  ErrorState,
  LoadingSkeleton,
  QuantitySelector,
  SafeImage,
  StatusBadge,
  useToast,
} from '../components/ui';
import {
  resolveEffectivePrice,
  type ProductVariantDto,
  type PublicProduct,
} from './types';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { navigate } = useRouter();
  const { channel, addItem } = useCart();
  const { account, isFavorite, toggleFavorite } = useCustomerAuth();
  const { pushToast } = useToast();

  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [related, setRelated] = useState<PublicProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariantDto | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSelectedAddonIds([]);
    setActiveImageIdx(0);
    setQty(1);
    setInstructions('');

    void apiRequest<{ product: PublicProduct; relatedProducts?: PublicProduct[] }>(
      `/api/v1/public/products/${encodeURIComponent(slug)}?channel=${channel}`,
    )
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setRelated(res.relatedProducts || []);
        const defaultVar =
          res.product.variants.find((v) => v.isDefault) || res.product.variants[0] || null;
        setSelectedVariant(defaultVar);

        const displayPaise = resolveEffectivePrice(res.product, channel, defaultVar);
        applyRouteSeo({
          title: `${res.product.name} | Seven Eleven Café & Chinese, Baner Pune`,
          description:
            res.product.description ||
            `Order ${res.product.name} fresh from Seven Eleven Café & Chinese in Baner, Pune for ${formatInr(displayPaise)}.`,
          canonicalPath: `/product/${res.product.slug}`,
          ogImage: res.product.primaryImageUrl || '/assets/images/hero/hero-1.webp',
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Product',
                name: res.product.name,
                description:
                  res.product.description ||
                  `${res.product.name} from ${res.product.categoryName} at Seven Eleven Café & Chinese.`,
                image: res.product.primaryImageUrl
                  ? `${window.location.origin}${res.product.primaryImageUrl}`
                  : undefined,
                sku: (res.product as { sku?: string }).sku || res.product.slug,
                offers: {
                  '@type': 'Offer',
                  priceCurrency: 'INR',
                  price: (displayPaise / 100).toFixed(2),
                  availability: res.product.isAvailable
                    ? 'https://schema.org/InStock'
                    : 'https://schema.org/OutOfStock',
                },
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: `${window.location.origin}/` },
                  { '@type': 'ListItem', position: 2, name: 'Menu', item: `${window.location.origin}/menu/` },
                  {
                    '@type': 'ListItem',
                    position: 3,
                    name: res.product.name,
                    item: `${window.location.origin}/product/${res.product.slug}`,
                  },
                ],
              },
            ],
          },
        });
        trackCommerceEvent('product_viewed', {
          productId: res.product.id,
          productName: res.product.name,
          category: res.product.categoryName,
          priceInr: Number((displayPaise / 100).toFixed(2)),
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Dish not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, channel]);

  if (loading) {
    return (
      <div className="bg-[#FFF5E9] min-h-screen max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <LoadingSkeleton variant="rows" count={4} />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="bg-[#FFF5E9] min-h-[70vh] max-w-2xl mx-auto px-4 py-16 space-y-5">
        <ErrorState title="Dish Unavailable" message={error || 'This dish could not be found.'} />
        <div className="text-center">
          <Button variant="primary" size="md" onClick={() => navigate('/menu/')}>
            Browse Full Menu
          </Button>
        </div>
      </div>
    );
  }

  const images =
    product.images.length > 0
      ? product.images
      : product.primaryImageUrl
        ? [{ id: 0, imageUrl: product.primaryImageUrl, isPrimary: true, sortOrder: 0 }]
        : [];
  const activeImg = images[activeImageIdx]?.imageUrl || product.primaryImageUrl || null;
  const unitPrice = resolveEffectivePrice(product, channel, selectedVariant);

  const selectedAddons: CartAddonSelection[] = [];
  for (const grp of product.addonGroups) {
    for (const a of grp.addons) {
      if (selectedAddonIds.includes(a.id)) {
        selectedAddons.push({ addonId: a.id, name: a.name, pricePaise: a.pricePaise });
      }
    }
  }
  const addonsTotal = selectedAddons.reduce((s, a) => s + a.pricePaise, 0);
  const totalPaise = (unitPrice + addonsTotal) * qty;

  const missingRequiredGroup = product.addonGroups.find((grp) => {
    if (!grp.isRequired && grp.minSelect <= 0) return false;
    const count = grp.addons.filter((a) => selectedAddonIds.includes(a.id)).length;
    return count < Math.max(grp.isRequired ? 1 : 0, grp.minSelect);
  });

  const channelAvailable =
    (channel === 'dine_in' && product.availableDineIn) ||
    (channel === 'takeaway' && product.availableTakeaway) ||
    (channel === 'delivery' && product.availableDelivery);
  const unavailable = !product.isAvailable || !channelAvailable;

  const toggleAddon = (grpId: number, addonId: number, selectionType: string, maxSelect: number) => {
    const grp = product.addonGroups.find((g) => g.id === grpId);
    if (!grp) return;
    const grpAddonIds = new Set(grp.addons.map((a) => a.id));
    setSelectedAddonIds((prev) => {
      if (selectionType === 'single') {
        const without = prev.filter((id) => !grpAddonIds.has(id));
        return prev.includes(addonId) && !grp.isRequired ? without : [...without, addonId];
      }
      if (prev.includes(addonId)) return prev.filter((id) => id !== addonId);
      const count = prev.filter((id) => grpAddonIds.has(id)).length;
      if (maxSelect > 0 && count >= maxSelect) return prev;
      return [...prev, addonId];
    });
  };

  const handleAddToCart = (buyNow = false) => {
    if (unavailable) return;
    if (missingRequiredGroup) {
      pushToast(`Please select required option in "${missingRequiredGroup.name}"`, 'error');
      return;
    }
    addItem({
      productId: product.id,
      variantId: selectedVariant?.id ?? null,
      productName: product.name,
      variantName: selectedVariant?.label ?? null,
      imageUrl: activeImg,
      unitPricePaise: unitPrice,
      quantity: qty,
      addons: selectedAddons,
      specialInstructions: instructions.trim() || undefined,
    });
    trackCommerceEvent('add_to_cart', {
      productId: product.id,
      productName: product.name,
      quantity: qty,
      valueInr: Number((totalPaise / 100).toFixed(2)),
    });
    pushToast(`Added ${qty} × ${product.name} to cart`, 'success');
    if (buyNow) navigate('/checkout/');
  };

  const handleFavoriteClick = async () => {
    if (!account) {
      pushToast('Sign in to your customer account to save favorites.', 'info');
      navigate('/account/');
      return;
    }
    const added = await toggleFavorite(product.id);
    pushToast(added ? 'Saved to your favorites' : 'Removed from favorites', 'success');
  };

  const favActive = isFavorite(product.id);
  const allergens = Array.isArray((product as unknown as { allergensJson?: string[] }).allergensJson)
    ? ((product as unknown as { allergensJson?: string[] }).allergensJson as string[])
    : [];
  const spiceLevel = (product as unknown as { spiceLevel?: string }).spiceLevel;
  const prepTimeMins = (product as unknown as { prepTimeMins?: number | null }).prepTimeMins;

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-16">
      {/* Breadcrumb Bar */}
      <div className="bg-[#FFFFFF] border-b border-[#E7CEB5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2 text-xs text-[#795548]">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 flex-wrap">
            <AppLink to="/" className="hover:text-[#652900]">
              Home
            </AppLink>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <AppLink to="/menu/" className="hover:text-[#652900]">
              Menu
            </AppLink>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <AppLink to={`/menu/#${product.categorySlug}`} className="hover:text-[#652900]">
              {product.categoryName}
            </AppLink>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-semibold text-[#321508]">{product.name}</span>
          </nav>
          <button
            type="button"
            onClick={() => navigate('/menu/')}
            className="inline-flex items-center gap-1 font-semibold text-[#652900] hover:underline cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Menu</span>
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Gallery */}
          <div className="lg:col-span-5 space-y-3">
            <div className="aspect-[4/3] rounded-3xl overflow-hidden bg-[#F5DCC0] border border-[#E7CEB5] shadow-sm">
              <SafeImage
                src={activeImg}
                alt={product.name}
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>
            {images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`Preview photo ${idx + 1}`}
                    className={`h-16 w-20 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === activeImageIdx ? 'border-[#652900]' : 'border-transparent opacity-75'
                    }`}
                  >
                    <SafeImage src={img.imageUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Product Details & Customization */}
          <div className="lg:col-span-7 space-y-5">
            <div className="cafe-card rounded-3xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#A65B26] font-semibold">
                    <DietaryIndicator dietary={product.dietary} />
                    <span>{product.categoryName}</span>
                    {product.isFeatured && <span>· Popular Pick</span>}
                  </div>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#321508]">
                    {product.name}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => void handleFavoriteClick()}
                  aria-label={favActive ? 'Remove from favorites' : 'Save to favorites'}
                  className={`h-10 w-10 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    favActive
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      : 'bg-[#FFFFFF] border-[#E7CEB5] text-[#795548] hover:text-[#B91C1C]'
                  }`}
                >
                  <Heart className={`h-5 w-5 ${favActive ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <CurrencyFormatter paise={unitPrice} className="text-2xl font-bold text-[#652900]" />
                {unavailable ? (
                  <StatusBadge label="Currently Unavailable" tone="error" />
                ) : (
                  <StatusBadge label="Freshly Prepared to Order" tone="success" />
                )}
              </div>

              {product.description && (
                <p className="text-sm text-[#321508]/85 leading-relaxed">{product.description}</p>
              )}

              <div className="flex flex-wrap gap-2 text-xs text-[#795548]">
                {prepTimeMins != null && prepTimeMins > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5]">
                    <Clock className="h-3.5 w-3.5 text-[#A65B26]" />
                    <span>Est. Prep: {prepTimeMins} mins</span>
                  </span>
                )}
                {spiceLevel && spiceLevel !== 'none' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] capitalize">
                    <Flame className="h-3.5 w-3.5 text-[#B91C1C]" />
                    <span>Spice: {spiceLevel.replace('_', ' ')}</span>
                  </span>
                )}
                {allergens.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Allergens: {allergens.join(', ')}</span>
                  </span>
                )}
              </div>

              {Array.isArray(product.componentsJson) && product.componentsJson.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#FFF5E9] border border-[#E7CEB5]">
                  <p className="text-xs font-bold text-[#652900] mb-1">Combo Includes</p>
                  <p className="text-sm text-[#321508]">{product.componentsJson.join(' + ')}</p>
                </div>
              )}

              {/* Portion / Variants */}
              {product.variants.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#652900]">
                    Choose Portion / Size
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {product.variants.map((v) => {
                      const vPrice = resolveEffectivePrice(product, channel, v);
                      const checked = selectedVariant?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariant(v)}
                          className={`flex items-center justify-between p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            checked
                              ? 'bg-[#F5DCC0]/75 border-[#652900] ring-1 ring-[#652900]'
                              : 'bg-[#FFFFFF] border-[#E7CEB5] hover:border-[#A65B26]'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm font-semibold text-[#321508]">
                            <span
                              className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                checked ? 'bg-[#652900] border-[#652900] text-white' : 'border-[#795548]'
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            {v.label}
                          </span>
                          <CurrencyFormatter paise={vPrice} className="text-sm font-bold text-[#652900]" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Add-on Groups */}
              {product.addonGroups.map((grp) => (
                <div key={grp.id} className="pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#652900]">{grp.name}</p>
                    <span className="text-xs text-[#795548]">
                      {grp.isRequired ? 'Required' : `Optional (up to ${grp.maxSelect})`}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {grp.addons.map((addon) => {
                      const checked = selectedAddonIds.includes(addon.id);
                      return (
                        <label
                          key={addon.id}
                          className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer ${
                            checked ? 'bg-[#F5DCC0]/65 border-[#652900]' : 'bg-[#FFFFFF] border-[#E7CEB5]'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm text-[#321508]">
                            <input
                              type={grp.selectionType === 'single' ? 'radio' : 'checkbox'}
                              checked={checked}
                              onChange={() =>
                                toggleAddon(grp.id, addon.id, grp.selectionType, grp.maxSelect)
                              }
                              className="accent-[#652900]"
                            />
                            {addon.name}
                          </span>
                          <span className="text-xs font-bold text-[#652900] tabular-nums">
                            +{formatInr(addon.pricePaise)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Special Instructions */}
              <div className="pt-1">
                <label htmlFor="pdp-instructions" className="block text-xs font-semibold text-[#321508] mb-1.5">
                  Special Preparation Notes (Optional)
                </label>
                <input
                  id="pdp-instructions"
                  type="text"
                  maxLength={200}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Less spicy, extra chutney, no onion…"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                />
              </div>

              {/* Quantity & Action Buttons */}
              <div className="pt-3 border-t border-[#E7CEB5] flex flex-wrap items-center gap-3">
                <QuantitySelector
                  size="md"
                  value={qty}
                  min={1}
                  max={25}
                  itemName={product.name}
                  onDecrement={() => setQty((q) => Math.max(1, q - 1))}
                  onIncrement={() => setQty((q) => Math.min(25, q + 1))}
                />
                <Button
                  variant="primary"
                  size="lg"
                  disabled={unavailable}
                  onClick={() => handleAddToCart(false)}
                  leftIcon={<ShoppingBag className="h-4 w-4" />}
                  className="flex-1 min-w-[180px]"
                >
                  Add to Cart · {formatInr(totalPaise)}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  disabled={unavailable}
                  onClick={() => handleAddToCart(true)}
                >
                  Buy Now
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display font-bold text-2xl text-[#321508] mb-5">
              More from {product.categoryName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {related.map((rel) => (
                <AppLink
                  key={rel.id}
                  to={`/product/${rel.slug}`}
                  className="cafe-card rounded-2xl overflow-hidden hover:border-[#652900] transition-colors flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F5DCC0] overflow-hidden">
                    <SafeImage
                      src={rel.primaryImageUrl}
                      alt={rel.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div className="font-display font-bold text-sm text-[#321508] line-clamp-2">
                      {rel.name}
                    </div>
                    <CurrencyFormatter
                      paise={rel.sellingPricePaise}
                      className="text-sm font-bold text-[#652900] mt-2"
                    />
                  </div>
                </AppLink>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
