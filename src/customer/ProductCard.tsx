import React, { useEffect, useState } from 'react';
import { Plus, SlidersHorizontal, X, Check } from 'lucide-react';
import { AppLink } from '../lib/router';
import { formatInr } from '../lib/api';
import { useCart, type CartAddonSelection } from '../context/CartContext';
import {
  Button,
  CurrencyFormatter,
  DietaryIndicator,
  QuantitySelector,
  SafeImage,
  useToast,
} from '../components/ui';
import { resolveEffectivePrice, type PublicProduct, type ProductVariantDto } from './types';

export function ProductCard({
  product,
  compact = false,
  mobileRow = false,
  onCustomize,
}: {
  product: PublicProduct;
  compact?: boolean;
  mobileRow?: boolean;
  onCustomize: (product: PublicProduct) => void;
}) {
  const { channel, addItem, items, updateQty } = useCart();
  const { pushToast } = useToast();

  const channelAvailable =
    (channel === 'dine_in' && product.availableDineIn) ||
    (channel === 'takeaway' && product.availableTakeaway) ||
    (channel === 'delivery' && product.availableDelivery);

  const unavailable = !product.isAvailable || !channelAvailable;
  const primaryImage =
    product.images.find((img) => img.isPrimary)?.imageUrl ||
    product.images[0]?.imageUrl ||
    product.primaryImageUrl ||
    null;
  const hasVariants = product.variants.length > 0;
  const hasAddons = product.addonGroups.length > 0;

  const simpleLine =
    !hasVariants && !hasAddons
      ? items.find((i) => i.productId === product.id && i.variantId === null && i.addons.length === 0)
      : undefined;

  const displayPrice = hasVariants
    ? product.variants.map((v) => formatInr(resolveEffectivePrice(product, channel, v))).join(' / ')
    : formatInr(resolveEffectivePrice(product, channel, null));

  const handleQuickAdd = () => {
    if (unavailable) return;
    if (hasVariants || hasAddons) {
      onCustomize(product);
      return;
    }
    addItem({
      productId: product.id,
      variantId: null,
      productName: product.name,
      variantName: null,
      imageUrl: primaryImage,
      unitPricePaise: resolveEffectivePrice(product, channel, null),
      quantity: 1,
      addons: [],
    });
    pushToast(`Added ${product.name} to cart`, 'success');
  };

  /* Mobile QR Menu horizontal row card */
  if (mobileRow) {
    return (
      <article
        className={`bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-3 flex items-center gap-3 ${
          unavailable ? 'opacity-60' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => onCustomize(product)}
          className="relative h-20 w-20 rounded-xl overflow-hidden bg-[#F5DCC0] shrink-0 cursor-pointer"
          aria-label={`View details for ${product.name}`}
        >
          <SafeImage src={primaryImage} alt={product.name} className="w-full h-full object-cover" />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <DietaryIndicator dietary={product.dietary} />
              <AppLink
                to={`/product/${product.slug}`}
                className="text-left font-bold text-sm text-[#321508] leading-snug hover:text-[#652900] truncate"
              >
                {product.name}
              </AppLink>
            </div>
            <span className="font-bold text-sm text-[#321508] tabular-nums shrink-0">
              {displayPrice}
            </span>
          </div>

          {product.description && (
            <p className="text-xs text-[#795548] mt-0.5 line-clamp-2 leading-snug">
              {product.description}
            </p>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] text-[#795548] font-medium truncate">
              {product.isFeatured && <span className="text-[#A65B26] font-semibold">Popular</span>}
              {product.isFeatured && product.isComboProduct && <span aria-hidden="true">·</span>}
              {product.isComboProduct && <span className="text-[#B91C1C] font-semibold">Combo</span>}
              {hasVariants && <span>{product.variants.length} portions</span>}
            </div>

            {unavailable ? (
              <span className="text-xs font-semibold text-[#795548]">Unavailable</span>
            ) : simpleLine ? (
              <QuantitySelector
                size="sm"
                value={simpleLine.quantity}
                itemName={product.name}
                onDecrement={() => updateQty(simpleLine.lineKey, simpleLine.quantity - 1)}
                onIncrement={() => updateQty(simpleLine.lineKey, simpleLine.quantity + 1)}
              />
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleQuickAdd}
                className="rounded-full"
              >
                {hasVariants || hasAddons ? 'Select' : 'Add'}
              </Button>
            )}
          </div>
        </div>
      </article>
    );
  }

  /* Compact Desktop List Row */
  if (compact) {
    return (
      <div
        className={`flex items-center justify-between gap-3 py-3 px-4 bg-[#FFFFFF] border-b border-[#E7CEB5] last:border-b-0 ${
          unavailable ? 'opacity-60' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <DietaryIndicator dietary={product.dietary} />
            <AppLink
              to={`/product/${product.slug}`}
              className="font-semibold text-sm text-[#321508] hover:text-[#652900] truncate"
            >
              {product.name}
            </AppLink>
            {product.isFeatured && (
              <span className="text-xs font-semibold text-[#A65B26]">· Popular</span>
            )}
          </div>
          {product.description && (
            <p className="text-xs text-[#795548] mt-0.5 line-clamp-1">{product.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-bold text-sm text-[#652900] tabular-nums">{displayPrice}</span>
          {unavailable ? (
            <span className="text-xs font-medium text-[#795548]">Unavailable</span>
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleQuickAdd}
              className="rounded-full"
            >
              {hasVariants || hasAddons ? 'Select' : 'Add'}
            </Button>
          )}
        </div>
      </div>
    );
  }

  /* Desktop Product Card (Clean Single-Elevation White Card) */
  return (
    <article
      className={`bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md ${
        unavailable ? 'opacity-65' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onCustomize(product)}
        className="relative aspect-[4/3] bg-[#F5DCC0] overflow-hidden text-left cursor-pointer"
        aria-label={`Customize ${product.name}`}
      >
        <SafeImage
          src={primaryImage}
          alt={product.name}
          className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
        />
      </button>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-[#795548] mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <DietaryIndicator dietary={product.dietary} />
            <span className="truncate">{product.categoryName}</span>
          </div>
          {product.isFeatured && (
            <span className="text-[11px] font-semibold text-[#A65B26] shrink-0">Popular</span>
          )}
          {!product.isFeatured && product.isComboProduct && (
            <span className="text-[11px] font-semibold text-[#B91C1C] shrink-0">Combo</span>
          )}
        </div>

        <AppLink
          to={`/product/${product.slug}`}
          className="text-left font-display font-bold text-base text-[#321508] hover:text-[#652900] leading-snug"
        >
          {product.name}
        </AppLink>

        {product.description && (
          <p className="text-xs text-[#795548] mt-1 line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        )}

        {Array.isArray(product.componentsJson) && product.componentsJson.length > 0 && (
          <p className="text-xs text-[#A65B26] font-medium mt-1.5 line-clamp-2">
            Includes: {product.componentsJson.join(' + ')}
          </p>
        )}

        <div className="mt-auto pt-3.5 flex items-center justify-between gap-2 border-t border-[#E7CEB5]/70">
          <div>
            <div className="font-bold text-base text-[#321508] tabular-nums">{displayPrice}</div>
            {hasVariants && (
              <div className="text-[11px] text-[#795548]">{product.variants.length} options</div>
            )}
          </div>

          {unavailable ? (
            <span className="text-xs font-semibold text-[#795548]">Out of stock</span>
          ) : simpleLine ? (
            <QuantitySelector
              size="sm"
              value={simpleLine.quantity}
              itemName={product.name}
              onDecrement={() => updateQty(simpleLine.lineKey, simpleLine.quantity - 1)}
              onIncrement={() => updateQty(simpleLine.lineKey, simpleLine.quantity + 1)}
            />
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={
                hasVariants || hasAddons ? (
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )
              }
              onClick={handleQuickAdd}
              className="rounded-full"
            >
              {hasVariants || hasAddons ? 'Customize' : 'Add to Cart'}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/* Accessible Product & Portion Customization Dialog */
export function ProductCustomizeModal({
  product,
  relatedProducts = [],
  onSelectRelated,
  onClose,
}: {
  product: PublicProduct | null;
  relatedProducts?: PublicProduct[];
  onSelectRelated?: (p: PublicProduct) => void;
  onClose: () => void;
}) {
  const { channel, addItem } = useCart();
  const { pushToast } = useToast();
  const [selectedVariant, setSelectedVariant] = useState<ProductVariantDto | null>(() => {
    if (!product || product.variants.length === 0) return null;
    return product.variants.find((v) => v.isDefault) || product.variants[0];
  });
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!product) return null;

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

  const toggleAddon = (grpId: number, addonId: number, selectionType: string, maxSelect: number) => {
    const grp = product.addonGroups.find((g) => g.id === grpId);
    if (!grp) return;
    const grpAddonIds = new Set(grp.addons.map((a) => a.id));

    setSelectedAddonIds((prev) => {
      if (selectionType === 'single') {
        const withoutGroup = prev.filter((id) => !grpAddonIds.has(id));
        return prev.includes(addonId) && !grp.isRequired ? withoutGroup : [...withoutGroup, addonId];
      }
      if (prev.includes(addonId)) {
        return prev.filter((id) => id !== addonId);
      }
      const currentInGrp = prev.filter((id) => grpAddonIds.has(id)).length;
      if (maxSelect > 0 && currentInGrp >= maxSelect) return prev;
      return [...prev, addonId];
    });
  };

  const handleAdd = () => {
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
    pushToast(
      `Added ${qty} × ${product.name}${selectedVariant ? ` (${selectedVariant.label})` : ''} to cart`,
      'success',
    );
    onClose();
  };

  const suggestions = relatedProducts
    .filter((p) => p.id !== product.id && p.isAvailable)
    .slice(0, 3);

  let stepNum = 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#321508]/70 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Customize ${product.name}`}
    >
      <div
        className="bg-[#FFF5E9] rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-[#E7CEB5] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 espresso-chrome text-[#FFF5E9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <DietaryIndicator dietary={product.dietary} />
            <div className="min-w-0">
              <p className="text-xs text-[#D99A58] font-medium">{product.categoryName}</p>
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#FFFFFF] truncate">
                {product.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full hover:bg-white/10 text-[#FFF5E9] cursor-pointer"
            aria-label="Close customization dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-5 space-y-4">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F5DCC0] border border-[#E7CEB5]">
              <SafeImage src={activeImg} alt={product.name} className="w-full h-full object-cover" />
            </div>

            {images.length > 1 && (
              <div className="flex gap-2">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`h-14 w-16 rounded-xl overflow-hidden border-2 cursor-pointer ${
                      idx === activeImageIdx ? 'border-[#652900]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <SafeImage src={img.imageUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {product.description && (
              <p className="text-sm text-[#795548] leading-relaxed">{product.description}</p>
            )}

            {Array.isArray(product.componentsJson) && product.componentsJson.length > 0 && (
              <div className="bg-[#FFFFFF] rounded-xl border border-[#E7CEB5] p-3">
                <p className="text-xs font-semibold text-[#652900] mb-1">Combo Includes</p>
                <p className="text-xs text-[#321508]">{product.componentsJson.join(' + ')}</p>
              </div>
            )}

            {suggestions.length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-bold text-[#321508] mb-2">Pairs Well With</p>
                <div className="grid grid-cols-3 gap-2">
                  {suggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      onClick={() => onSelectRelated?.(sug)}
                      className="bg-[#FFFFFF] rounded-xl border border-[#E7CEB5] p-2 text-left hover:border-[#652900] transition-colors cursor-pointer"
                    >
                      <div className="aspect-square rounded-lg overflow-hidden bg-[#F5DCC0] mb-1.5">
                        <SafeImage src={sug.primaryImageUrl} alt={sug.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="text-[11px] font-semibold text-[#321508] line-clamp-1">{sug.name}</div>
                      <CurrencyFormatter
                        paise={resolveEffectivePrice(sug, channel, null)}
                        className="text-[11px] font-bold text-[#652900]"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-7 space-y-5">
            {product.variants.length > 0 && (
              <fieldset className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
                <legend className="sr-only">Choose portion or size</legend>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-[#652900] text-[#FFFFFF] text-xs font-bold flex items-center justify-center">
                      {stepNum++}
                    </span>
                    <h3 className="font-semibold text-sm sm:text-base text-[#321508]">
                      Choose Portion / Variant
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-[#652900]">Required</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {product.variants.map((v) => {
                    const vPrice = resolveEffectivePrice(product, channel, v);
                    const checked = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => setSelectedVariant(v)}
                        className={`flex items-center justify-between min-h-[44px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#F5DCC0]/75 border-[#652900] ring-1 ring-[#652900]'
                            : 'bg-[#FFFFFF] border-[#E7CEB5] hover:border-[#A65B26]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                              checked ? 'bg-[#652900] border-[#652900] text-white' : 'border-[#795548]'
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5" />}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-[#321508]">{v.label}</span>
                        </div>
                        <CurrencyFormatter paise={vPrice} className="text-xs sm:text-sm font-bold text-[#652900]" />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {product.addonGroups.map((grp) => (
              <fieldset key={grp.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-[#652900] text-[#FFFFFF] text-xs font-bold flex items-center justify-center">
                      {stepNum++}
                    </span>
                    <h3 className="font-semibold text-sm sm:text-base text-[#321508]">{grp.name}</h3>
                  </div>
                  <span className="text-xs font-medium text-[#795548]">
                    {grp.isRequired ? 'Required' : 'Optional'}
                  </span>
                </div>
                <div className="space-y-2">
                  {grp.addons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className={`flex items-center justify-between min-h-[42px] p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          checked ? 'bg-[#F5DCC0]/70 border-[#652900]' : 'bg-[#FFFFFF] border-[#E7CEB5]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type={grp.selectionType === 'single' ? 'radio' : 'checkbox'}
                            checked={checked}
                            onChange={() =>
                              toggleAddon(grp.id, addon.id, grp.selectionType, grp.maxSelect)
                            }
                            className="accent-[#652900]"
                          />
                          <span className="text-xs sm:text-sm font-medium text-[#321508]">{addon.name}</span>
                        </div>
                        <span className="text-xs font-bold text-[#652900] tabular-nums">
                          +{formatInr(addon.pricePaise)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="h-6 w-6 rounded-full bg-[#652900] text-[#FFFFFF] text-xs font-bold flex items-center justify-center">
                  {stepNum++}
                </span>
                <label htmlFor="kitchen-note-input" className="font-semibold text-sm sm:text-base text-[#321508]">
                  Special Preparation Instructions
                </label>
              </div>
              <input
                id="kitchen-note-input"
                type="text"
                maxLength={200}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., Less spicy, no onion, extra chutney, less ice…"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl focus:outline-none focus:border-[#652900]"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-4 bg-[#FFFFFF] border-t border-[#E7CEB5] flex flex-wrap items-center justify-between gap-3">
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
            onClick={handleAdd}
            className="flex-1 sm:flex-none sm:min-w-[260px]"
          >
            Add to Cart · {formatInr(totalPaise)}
          </Button>
        </div>
      </div>
    </div>
  );
}
