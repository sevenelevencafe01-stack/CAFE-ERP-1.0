export interface PublicBusiness {
  name: string;
  fullName: string;
  phone: string;
  whatsapp: string;
  address: string;
  website: string;
  instagram: string;
  facebook?: string | null;
  mapsSearch?: string | null;
  timezone: string;
  currency: string;
  isOpen: boolean;
  temporaryClosureMessage?: string | null;
  hasConfiguredCoordinates: boolean;
}

export interface PublicSettings {
  business: PublicBusiness | null;
  tax: {
    name: string;
    rateBps: number;
    cgstBps: number;
    sgstBps: number;
    isInclusive: boolean;
    approvedByOwner: boolean;
  };
  paymentPolicy: {
    onlineGatewayEnabled: boolean;
    dineIn: string;
    takeaway: string;
    delivery: string;
  };
}

export interface PublicServiceChannel {
  id: number;
  channel: 'dine_in' | 'takeaway' | 'delivery';
  displayName: string;
  isEnabled: boolean;
  rawEnabled: boolean;
  isPaused: boolean;
  closureMessage?: string | null;
  minOrderPaise: number;
  pickupEstimateMins?: number | null;
  deliveryEstimateMins?: number | null;
  allowScheduled: boolean;
}

export interface PublicCategory {
  id: number;
  slug: string;
  name: string;
  menuGroup: string;
  subtitle?: string | null;
  heroImage?: string | null;
  displayOrder: number;
}

export interface ProductVariantDto {
  id: number;
  label: string;
  pricePaise: number;
  dineInPricePaise?: number | null;
  takeawayPricePaise?: number | null;
  deliveryPricePaise?: number | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface ProductImageDto {
  id: number;
  imageUrl: string;
  altText?: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface AddonDto {
  id: number;
  addonGroupId: number;
  name: string;
  pricePaise: number;
  isAvailable: boolean;
}

export interface AddonGroupDto {
  id: number;
  name: string;
  selectionType: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  addons: AddonDto[];
}

export interface PublicProduct {
  id: number;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  menuGroup: string;
  slug: string;
  name: string;
  description?: string | null;
  dietary: string;
  primaryImageUrl?: string | null;
  regularPricePaise: number;
  sellingPricePaise: number;
  channelPricingEnabled: boolean;
  dineInPricePaise?: number | null;
  takeawayPricePaise?: number | null;
  deliveryPricePaise?: number | null;
  isComboProduct: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  availableDineIn: boolean;
  availableTakeaway: boolean;
  availableDelivery: boolean;
  componentsJson?: string[] | null;
  variants: ProductVariantDto[];
  images: ProductImageDto[];
  addonGroups: AddonGroupDto[];
}

export interface PublicCombo {
  id: number;
  productId?: number | null;
  slug: string;
  name: string;
  imageUrl?: string | null;
  regularCombinedPaise?: number | null;
  offerPricePaise: number;
  savingPaise?: number | null;
  discrepancyNote?: string | null;
  components: Array<{ id: number; componentName: string; quantity: number }>;
}

export interface PublicHeroSlide {
  id: number;
  mediaType: string;
  desktopImageUrl?: string | null;
  mobileImageUrl?: string | null;
  videoUrl?: string | null;
  posterImageUrl?: string | null;
  eyebrow?: string | null;
  heading?: string | null;
  subheading?: string | null;
  ctaText?: string | null;
  ctaDestination?: string | null;
  overlayOpacityBps: number;
  slideDurationMs: number;
}

export interface DiningTablePublic {
  id: number;
  code: string;
  name: string;
  capacity: number;
  area?: string | null;
}

export function resolveEffectivePrice(
  product: PublicProduct,
  channel: 'dine_in' | 'takeaway' | 'delivery',
  variant?: ProductVariantDto | null,
): number {
  if (variant) {
    if (channel === 'dine_in' && variant.dineInPricePaise != null) return variant.dineInPricePaise;
    if (channel === 'takeaway' && variant.takeawayPricePaise != null) return variant.takeawayPricePaise;
    if (channel === 'delivery' && variant.deliveryPricePaise != null) return variant.deliveryPricePaise;
    return variant.pricePaise;
  }
  if (product.channelPricingEnabled) {
    if (channel === 'dine_in' && product.dineInPricePaise != null) return product.dineInPricePaise;
    if (channel === 'takeaway' && product.takeawayPricePaise != null) return product.takeawayPricePaise;
    if (channel === 'delivery' && product.deliveryPricePaise != null) return product.deliveryPricePaise;
  }
  return product.sellingPricePaise;
}
