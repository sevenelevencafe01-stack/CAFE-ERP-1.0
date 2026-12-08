import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  MapPin,
  Phone,
  FileText,
  Tag,
  BookOpen,
  ShoppingBag,
  UtensilsCrossed,
  Package,
  Truck,
} from 'lucide-react';
import { AppLink } from '../lib/router';
import { useCart, type OrderChannel } from '../context/CartContext';
import { CurrencyFormatter, SafeImage, StatusBadge } from '../components/ui';
import { ProductCard } from './ProductCard';
import type {
  PublicBusiness,
  PublicCategory,
  PublicCombo,
  PublicHeroSlide,
  PublicProduct,
  PublicServiceChannel,
} from './types';

export interface WebsiteSectionDto {
  id: number;
  sectionKey: string;
  title: string;
  subtitle: string | null;
  status: string;
  isVisible: boolean;
  displayOrder: number;
  configJson: Record<string, unknown>;
}

interface HomePageProps {
  business: PublicBusiness | null;
  heroSlides: PublicHeroSlide[];
  categories: PublicCategory[];
  featuredProducts: PublicProduct[];
  combos: PublicCombo[];
  channels?: PublicServiceChannel[];
  cmsSections?: WebsiteSectionDto[];
  onCustomizeProduct: (p: PublicProduct) => void;
}

const EXPLORE_TILES = [
  { label: 'Café & Coffee', to: '/menu/cafe/', image: '/assets/images/food/cold-coffee.webp' },
  { label: 'Breakfast & Bites', to: '/menu/breakfast/', image: '/assets/images/food/maggies-burgers.webp' },
  { label: 'Sandwiches', to: '/menu/breakfast/', image: '/assets/images/food/sandwiches.webp' },
  { label: 'Chinese Kitchen', to: '/menu/chinese/', image: '/assets/images/food/veg-rice-noodles.webp' },
  { label: 'Starters & Soup', to: '/menu/chinese/', image: '/assets/images/food/starters-soup.webp' },
  { label: 'Dum Biryani', to: '/menu/biryani/', image: '/assets/images/food/biryani.webp' },
  { label: 'Shakes & Drinks', to: '/menu/cafe/', image: '/assets/images/food/shakes.webp' },
  { label: 'Value Combos', to: '/menu/combos/', image: '/assets/images/food/cover.webp' },
];

export function HomePage({
  business,
  heroSlides,
  categories,
  featuredProducts,
  combos,
  channels = [],
  cmsSections = [],
  onCustomizeProduct,
}: HomePageProps) {
  const { channel, setChannel } = useCart();
  const [slideIdx, setSlideIdx] = useState(0);

  const isSectionVisible = (key: string): boolean => {
    if (cmsSections.length === 0) return true;
    const match = cmsSections.find((s) => s.sectionKey === key);
    if (!match) return true;
    return match.isVisible && match.status === 'published';
  };

  const sectionOrder = (key: string, fallback: number): number => {
    const match = cmsSections.find((s) => s.sectionKey === key);
    return match ? match.displayOrder : fallback;
  };

  const slides: PublicHeroSlide[] =
    heroSlides.length > 0
      ? heroSlides
      : [
          {
            id: 0,
            mediaType: 'image',
            desktopImageUrl: '/assets/images/hero/hero-1.webp',
            eyebrow: '7/11 Café · Baner, Pune',
            heading: 'Café & Chinese Cuisine',
            subheading:
              'Fresh brews, hearty breakfast bites, aromatic biryani, and authentic Indo-Chinese favourites prepared fresh to order.',
            ctaText: 'View Menu',
            ctaDestination: '/menu/',
            overlayOpacityBps: 6500,
            slideDurationMs: 5500,
          },
        ];

  const activeSlide = slides[slideIdx % slides.length];

  useEffect(() => {
    if (slides.length <= 1) return;
    const ms = Math.max(4000, activeSlide?.slideDurationMs || 5500);
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, ms);
    return () => clearInterval(timer);
  }, [slides.length, activeSlide?.slideDurationMs]);

  const heroImg = activeSlide.desktopImageUrl || '/assets/images/hero/hero-1.webp';
  const overlayOpacity = Math.min(0.88, Math.max(0.5, (activeSlide.overlayOpacityBps || 6500) / 10000));

  return (
    <div className="bg-[#FFF5E9] flex flex-col">
      {/* Branded Atmospheric Hero Section */}
      {isSectionVisible('hero') && (
      <section style={{ order: sectionOrder('hero', 1) }} className="relative min-h-[460px] sm:min-h-[540px] flex items-center bg-[#321508] text-[#FFF5E9] overflow-hidden">
        {activeSlide.mediaType === 'video' && activeSlide.videoUrl ? (
          <video
            key={activeSlide.videoUrl}
            src={activeSlide.videoUrl}
            poster={activeSlide.posterImageUrl || '/assets/images/hero/hero-1.webp'}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <SafeImage
            src={heroImg}
            alt={activeSlide.heading || 'Seven Eleven Café & Chinese'}
            loading="eager"
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#240E05]/95 via-[#321508]/80 to-[#321508]/35"
          style={{ opacity: overlayOpacity }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 w-full">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-wider text-[#D99A58] mb-3">
              {activeSlide.eyebrow || 'Seven Eleven Café & Chinese · Baner, Pune'}
            </p>

            <h1 className="font-display font-bold text-4xl sm:text-6xl leading-[1.08] text-[#F2C98A]">
              {activeSlide.heading || 'Café & Chinese Cuisine'}
            </h1>

            {activeSlide.subheading && (
              <p className="mt-4 text-sm sm:text-lg text-[#FFF5E9]/90 leading-relaxed max-w-lg">
                {activeSlide.subheading}
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <AppLink
                to={activeSlide.ctaDestination || '/menu/'}
                className="btn-cream-gold inline-flex items-center gap-2 min-h-[46px] px-6 py-3 rounded-full font-bold text-sm transition-colors whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>{activeSlide.ctaText || 'View Menu'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </AppLink>

              <AppLink
                to="/menu/combos/"
                className="inline-flex items-center gap-2 min-h-[46px] px-6 py-3 rounded-full border border-[#F5DCC0]/60 bg-[#321508]/65 hover:bg-[#421C0B] text-[#FFFFFF] font-semibold text-sm transition-colors whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
                <span>Order Now</span>
                <ArrowRight className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
              </AppLink>
            </div>
          </div>
        </div>

        {slides.length > 1 && (
          <div className="absolute bottom-5 right-5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
              className="h-10 w-10 rounded-full bg-[#240E05]/80 hover:bg-[#652900] text-[#FFF5E9] border border-[#D99A58]/35 flex items-center justify-center cursor-pointer"
              aria-label="Previous hero slide"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-mono tabular-nums text-[#F2C98A] px-2">
              {slideIdx + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
              className="h-10 w-10 rounded-full bg-[#240E05]/80 hover:bg-[#652900] text-[#FFF5E9] border border-[#D99A58]/35 flex items-center justify-center cursor-pointer"
              aria-label="Next hero slide"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>
      )}

      {/* Live Ordering Modes Strip (Dine-In / Takeaway / Delivery Status) */}
      {isSectionVisible('ordering_modes') && (
        <section
          style={{ order: sectionOrder('ordering_modes', 2) }}
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 w-full"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'dine_in' as OrderChannel,
                  title: 'Dine-In QR Table Order',
                  desc: 'Scan at your table & send directly to kitchen. Pay at billing counter.',
                  icon: UtensilsCrossed,
                },
                {
                  key: 'takeaway' as OrderChannel,
                  title: 'Takeaway & Self-Pickup',
                  desc: 'Order ahead online and pick up fresh from our Baner counter.',
                  icon: Package,
                },
                {
                  key: 'delivery' as OrderChannel,
                  title: 'Local Delivery',
                  desc: 'Zone-checked Baner delivery (activates once delivery zones are configured).',
                  icon: Truck,
                },
              ]
            ).map(({ key, title, desc, icon: Icon }) => {
              const info = channels.find((c) => c.channel === key);
              const enabled = info ? info.isEnabled && !info.isPaused : key !== 'delivery';
              const active = channel === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer flex items-start gap-3.5 ${
                    active
                      ? 'bg-[#FFFFFF] border-[#652900] ring-1 ring-[#652900]'
                      : 'bg-[#FFFFFF] border-[#E7CEB5] hover:border-[#A65B26]'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-[#F5DCC0] text-[#652900] flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display font-bold text-sm text-[#321508]">{title}</h2>
                      <StatusBadge label={enabled ? 'Live' : 'Off'} tone={enabled ? 'success' : 'error'} />
                    </div>
                    <p className="text-xs text-[#795548] mt-1 leading-relaxed">{desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Explore Our Menu — 8 Visual Category Tiles */}
      {isSectionVisible('categories') && (
      <section style={{ order: sectionOrder('categories', 3) }} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#A65B26]">Fresh Kitchen &amp; Barista Menu</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#321508] mt-1">
              Explore Our Menu
            </h2>
          </div>
          <AppLink
            to="/menu/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#652900] hover:underline whitespace-nowrap"
          >
            <span>All {categories.length || 22} Categories</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </AppLink>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-4">
          {EXPLORE_TILES.map((tile) => (
            <AppLink
              key={tile.label}
              to={tile.to}
              className="group bg-[#FFFFFF] hover:bg-[#652900] rounded-2xl p-2.5 sm:p-3 border border-[#E7CEB5] hover:border-[#652900] transition-colors flex flex-col items-center text-center"
            >
              <div className="w-full aspect-square rounded-xl overflow-hidden bg-[#F5DCC0] mb-2">
                <SafeImage
                  src={tile.image}
                  alt={tile.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <span className="text-xs font-bold text-[#321508] group-hover:text-[#FFFFFF] leading-tight">
                {tile.label}
              </span>
            </AppLink>
          ))}
        </div>
      </section>
      )}

      {/* Today's Value Combos Banner */}
      {isSectionVisible('combos') && combos.length > 0 && (
        <section style={{ order: sectionOrder('combos', 4) }} className="bg-[#321508] text-[#FFF5E9] py-12 sm:py-16 border-y border-[#D99A58]/20 w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-3 space-y-2.5">
                <p className="text-xs font-semibold text-[#D99A58] inline-flex items-center gap-1.5">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  <span>Value Meals</span>
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#FFFFFF]">
                  Today&apos;s Combos
                </h2>
                <p className="text-sm text-[#F5DCC0]/85 leading-relaxed">
                  Curated breakfast and meal combinations priced in INR for everyday value at our Baner outlet.
                </p>
                <div className="pt-2">
                  <AppLink
                    to="/menu/combos/"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F2C98A] hover:underline"
                  >
                    <span>See all {combos.length} combos</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </AppLink>
                </div>
              </div>

              <div className="lg:col-span-9 grid grid-cols-1 md:grid-cols-2 gap-4">
                {combos.slice(0, 2).map((combo, idx) => {
                  const savePct =
                    combo.regularCombinedPaise && combo.regularCombinedPaise > combo.offerPricePaise
                      ? Math.round(
                          ((combo.regularCombinedPaise - combo.offerPricePaise) /
                            combo.regularCombinedPaise) *
                            100,
                        )
                      : null;
                  const fallbackImg =
                    idx === 0
                      ? '/assets/images/food/maggies-burgers.webp'
                      : '/assets/images/food/veg-rice-noodles.webp';
                  return (
                    <div
                      key={combo.id}
                      className="relative bg-[#FFFFFF] text-[#321508] rounded-2xl p-5 border border-[#D99A58]/40 flex items-center justify-between gap-4 overflow-hidden"
                    >
                      <div className="flex-1 min-w-0">
                        {savePct && savePct > 0 && (
                          <p className="text-xs font-bold text-[#B91C1C] mb-1 tabular-nums">
                            Save {savePct}%
                          </p>
                        )}
                        <h3 className="font-display font-bold text-xl text-[#321508] leading-tight">
                          {combo.name}
                        </h3>
                        {combo.components.length > 0 && (
                          <p className="text-xs text-[#795548] mt-1 line-clamp-2">
                            {combo.components.map((c) => c.componentName).join(' + ')}
                          </p>
                        )}
                        <div className="mt-3 flex items-baseline gap-2">
                          <CurrencyFormatter
                            paise={combo.offerPricePaise}
                            className="font-bold text-lg text-[#652900]"
                          />
                          {combo.regularCombinedPaise != null &&
                            combo.regularCombinedPaise > combo.offerPricePaise && (
                              <CurrencyFormatter
                                paise={combo.regularCombinedPaise}
                                strikethrough
                                className="text-xs"
                              />
                            )}
                        </div>
                        <AppLink
                          to="/menu/combos/"
                          className="mt-3.5 inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-[#652900] hover:bg-[#4E1F00] text-[#FFFFFF] text-xs font-semibold transition-colors"
                        >
                          <span>Order Combo</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </AppLink>
                      </div>

                      <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl overflow-hidden bg-[#F5DCC0] shrink-0">
                        <SafeImage
                          src={combo.imageUrl || fallbackImg}
                          alt={combo.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Popular Picks Featured Collection */}
      {isSectionVisible('featured_products') && featuredProducts.length > 0 && (
        <section style={{ order: sectionOrder('featured_products', 5) }} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-[#A65B26]">Chef &amp; Barista Favorites</p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#321508] mt-1">
                Popular Picks at 7/11 Café
              </h2>
            </div>
            <AppLink
              to="/menu/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#FFFFFF] border border-[#E7CEB5] text-xs font-semibold text-[#652900] hover:bg-[#652900] hover:text-[#FFFFFF] transition-colors whitespace-nowrap"
            >
              <span>Order Full Menu</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </AppLink>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredProducts.slice(0, 8).map((prod) => (
              <ProductCard key={prod.id} product={prod} onCustomize={onCustomizeProduct} />
            ))}
          </div>
        </section>
      )}

      {/* Verified Baner Flagship Location & QR Table Strip */}
      {isSectionVisible('visit_us') && (
      <section style={{ order: sectionOrder('visit_us', 6) }} className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 w-full">
        <div className="espresso-chrome text-[#FFF5E9] rounded-3xl p-6 sm:p-10 border border-[#D99A58]/25 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold text-[#D99A58]">Visit Us in Baner, Pune</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#FFFFFF] mt-1">
              {business?.fullName || 'Seven Eleven Café & Chinese'}
            </h2>
            <p className="text-sm text-[#F5DCC0]/90 mt-3 leading-relaxed max-w-2xl">
              {business?.address ||
                'Seven Eleven Cafe & Chinese, Near City Care Medical, Ganraj Chowk, Mhalunge Road, Baner, Pune – 411045, Maharashtra, India.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={`tel:${business?.phone || '+919322783432'}`}
                className="btn-cream-gold inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm whitespace-nowrap"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                <span>Call {business?.phone || '+91 9322783432'}</span>
              </a>
              <a
                href={
                  business?.mapsSearch ||
                  'https://www.google.com/maps/search/?api=1&query=Seven+Eleven+Cafe+Chinese+Baner+Pune+411045'
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-full border border-[#D99A58]/45 text-[#FFF5E9] font-semibold text-xs sm:text-sm hover:bg-white/10 whitespace-nowrap"
              >
                <MapPin className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
                <span>Google Maps Directions</span>
              </a>
              <a
                href="/assets/documents/cafe-menu.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-full border border-white/25 text-[#FFF5E9] font-semibold text-xs sm:text-sm hover:bg-white/10 whitespace-nowrap"
              >
                <FileText className="h-4 w-4 text-[#F2C98A]" aria-hidden="true" />
                <span>Official Menu PDF</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center gap-4 bg-[#240E05]/80 border border-[#D99A58]/25 rounded-2xl p-5">
            <div className="bg-white p-2.5 rounded-xl shrink-0">
              <img
                src="/assets/qr/digital-menu-qr.png"
                alt="Digital Menu QR Code"
                className="h-24 w-24 object-contain"
              />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-[#F2C98A]">
                Scan &amp; Order at Table
              </h3>
              <p className="text-xs text-[#F5DCC0]/85 mt-1.5 leading-relaxed">
                No app download required. Scan at your table to send Dine-In orders directly to our live kitchen, or place Takeaway orders and settle at the counter.
              </p>
            </div>
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
