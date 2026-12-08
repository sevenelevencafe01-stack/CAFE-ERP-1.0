import React, { Component, useEffect, useState } from 'react';
import {
  MapPin,
  Phone,
  Clock,
  Tag,
  ArrowRight,
  HelpCircle,
  AlertTriangle,
  QrCode,
  FileWarning,
  Home,
  UtensilsCrossed,
  ChevronDown,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { apiRequest, formatInr } from '../lib/api';
import { trackCommerceEvent } from '../lib/seoAndAnalytics';
import { Button, CurrencyFormatter, EmptyState, SafeImage, StatusBadge } from '../components/ui';
import type { PublicBusiness, PublicCombo, PublicServiceChannel } from './types';

interface PublicOfferDto {
  id: number;
  name: string;
  code: string | null;
  offerType: string;
  discountBps: number;
  discountPaise: number;
  minOrderPaise: number;
  applicableChannelsJson: string[];
  validTo: string | null;
}

interface BranchDto {
  id: number;
  code: string;
  slug: string;
  name: string;
  fullName: string;
  phone: string;
  whatsapp: string;
  address: string;
  mapsSearch: string | null;
  googleBusinessUrl: string | null;
  googleReviewUrl: string | null;
  openingHours: Array<{ day: string; hours: string }>;
  isOpen: boolean;
  temporaryClosureMessage: string | null;
  deliveryZoneCount: number;
  channels: PublicServiceChannel[];
}

export function OffersPage({ combos }: { combos: PublicCombo[] }) {
  const [offers, setOffers] = useState<PublicOfferDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    trackCommerceEvent('offer_viewed');
    void apiRequest<{ offers: PublicOfferDto[] }>('/api/v1/public/offers')
      .then((res) => setOffers(res.offers || []))
      .catch(() => setOffers([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
            Verified Deals · INR Pricing
          </p>
          <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
            Today&apos;s Offers &amp; Value Combos
          </h1>
          <p className="text-xs sm:text-sm text-[#F5DCC0]/85 mt-1 max-w-xl">
            Only active database-verified promotions and value combinations are listed here.
          </p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-10">
        {/* Promo Codes / Active Offers */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-2xl text-[#321508]">Active Promo Offers</h2>
          {loading ? (
            <p className="text-xs text-[#795548]">Checking active promotions…</p>
          ) : offers.length === 0 ? (
            <div className="cafe-card rounded-2xl p-6 text-sm text-[#795548]">
              No coupon codes are active right now. Enjoy our curated everyday Value Combos below!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {offers.map((o) => (
                <div key={o.id} className="cafe-card rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#652900]">
                        <Tag className="h-3.5 w-3.5" />
                        <span>{o.code || 'Auto Offer'}</span>
                      </span>
                      <StatusBadge label="Active" tone="success" />
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#321508] mt-2">{o.name}</h3>
                    <p className="text-xs text-[#795548] mt-1">
                      {o.discountBps > 0
                        ? `${(o.discountBps / 100).toFixed(0)}% Off`
                        : `Flat ${formatInr(o.discountPaise)} Off`}
                      {o.minOrderPaise > 0 ? ` · Min order ${formatInr(o.minOrderPaise)}` : ''}
                    </p>
                  </div>
                  <AppLink
                    to="/menu/"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#652900] hover:underline"
                  >
                    <span>Order Now</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </AppLink>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Value Combos */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-2xl text-[#321508]">
              Curated Value Combos ({combos.length})
            </h2>
            <AppLink to="/menu/combos/" className="text-xs font-bold text-[#652900] hover:underline">
              Order Combos →
            </AppLink>
          </div>
          {combos.length === 0 ? (
            <EmptyState
              title="No active combos right now"
              description="Explore our full 154-item digital menu."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {combos.map((c) => (
                <div key={c.id} className="cafe-card rounded-2xl p-4 flex gap-3.5 items-center">
                  <SafeImage
                    src={c.imageUrl || '/assets/images/food/cover.webp'}
                    alt={c.name}
                    className="h-20 w-20 rounded-xl object-cover bg-[#F5DCC0] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display font-bold text-base text-[#321508] truncate">{c.name}</h3>
                    {c.components.length > 0 && (
                      <p className="text-xs text-[#795548] line-clamp-2 mt-0.5">
                        {c.components.map((x) => x.componentName).join(' + ')}
                      </p>
                    )}
                    <div className="mt-2 flex items-baseline gap-2">
                      <CurrencyFormatter paise={c.offerPricePaise} className="font-bold text-sm text-[#652900]" />
                      {c.regularCombinedPaise != null && c.regularCombinedPaise > c.offerPricePaise && (
                        <CurrencyFormatter paise={c.regularCombinedPaise} strikethrough className="text-xs" />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function BranchDirectoryPage({ branchSlug }: { branchSlug?: string | null }) {
  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiRequest<{ branches: BranchDto[] }>('/api/v1/public/branches')
      .then((res) => setBranches(res.branches || []))
      .catch(() => setBranches([]))
      .finally(() => setLoading(false));
  }, []);

  const displayed = branchSlug
    ? branches.filter((b) => b.slug === branchSlug)
    : branches;
  const list = displayed.length > 0 ? displayed : branches;

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
            Multi-Branch Directory · Pune Flagship
          </p>
          <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
            Locate 7/11 Café
          </h1>
          <p className="text-xs sm:text-sm text-[#F5DCC0]/85 mt-1">
            Verified live branch details, active service channels, and direct ordering links.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {loading ? (
          <p className="text-xs text-[#795548]">Loading branch details…</p>
        ) : (
          list.map((b) => (
            <div key={b.id} className="cafe-card rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={b.isOpen ? 'Open Now' : 'Temporarily Closed'} tone={b.isOpen ? 'success' : 'error'} />
                    <span className="text-xs font-mono text-[#795548]">{b.code}</span>
                  </div>
                  <h2 className="font-display font-bold text-2xl text-[#321508] mt-2">{b.fullName}</h2>
                </div>
                <AppLink
                  to="/menu/"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#652900] text-white text-xs font-bold hover:bg-[#4E1F00]"
                >
                  <UtensilsCrossed className="h-4 w-4" />
                  <span>Order from this Outlet</span>
                </AppLink>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="h-4 w-4 text-[#652900] mt-1 shrink-0" />
                    <p className="text-[#321508]/90 leading-relaxed">{b.address}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 text-[#652900] shrink-0" />
                    <a href={`tel:${b.phone}`} className="font-bold text-[#652900] hover:underline">
                      {b.phone}
                    </a>
                  </div>
                  {Array.isArray(b.openingHours) && b.openingHours.length > 0 && (
                    <div className="flex items-start gap-2.5">
                      <Clock className="h-4 w-4 text-[#652900] mt-0.5 shrink-0" />
                      <div className="space-y-0.5 text-xs text-[#795548]">
                        {b.openingHours.map((h, i) => (
                          <div key={i}>
                            <strong className="text-[#321508]">{h.day}:</strong> {h.hours}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#652900]">
                    Live Service Channels
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {b.channels.map((ch) => (
                      <div key={ch.channel} className="p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-center">
                        <div className="text-xs font-bold text-[#321508]">{ch.displayName}</div>
                        <div className="mt-1">
                          <StatusBadge
                            label={ch.isEnabled && !ch.isPaused ? 'Live' : 'Off'}
                            tone={ch.isEnabled && !ch.isPaused ? 'success' : 'error'}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    {b.mapsSearch && (
                      <a
                        href={b.mapsSearch}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 rounded-xl bg-[#321508] text-white text-xs font-semibold hover:bg-[#4E1F00]"
                      >
                        Google Maps Directions
                      </a>
                    )}
                    <a
                      href="/qr/review"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7CEB5] bg-white text-xs font-semibold text-[#321508] hover:bg-[#F5DCC0]"
                    >
                      <QrCode className="h-3.5 w-3.5 text-[#652900]" />
                      <span>Google Business / Review Link</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function FaqPage() {
  const [items, setItems] = useState<Array<{ q: string; a: string }>>([]);
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => {
    void apiRequest<{ page?: { contentJson?: { items?: Array<{ q: string; a: string }> } } }>(
      '/api/v1/public/pages/faq',
    )
      .then((res) => setItems(res.page?.contentJson?.items || []))
      .catch(() => setItems([]));
  }, []);

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">Help &amp; Support</p>
          <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-1">
            Frequently Asked Questions
          </h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 space-y-3">
        {items.map((item, idx) => {
          const open = openIdx === idx;
          return (
            <div key={idx} className="cafe-card rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenIdx(open ? null : idx)}
                aria-expanded={open}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left font-bold text-sm text-[#321508] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[#A65B26] shrink-0" />
                  <span>{item.q}</span>
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <div className="px-5 pb-4 text-sm text-[#795548] leading-relaxed border-t border-[#E7CEB5]/60 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LegalPolicyPage({
  slug,
  fallbackTitle,
  business,
}: {
  slug: 'terms' | 'refund-policy' | 'delivery-policy';
  fallbackTitle: string;
  business: PublicBusiness | null;
}) {
  const [page, setPage] = useState<{
    title: string;
    contentJson: {
      isDraftPolicy?: boolean;
      disclaimer?: string;
      sections?: Array<{ heading: string; body: string }>;
    };
  } | null>(null);

  useEffect(() => {
    void apiRequest<{ page: typeof page }>(`/api/v1/public/pages/${slug}`)
      .then((res) => setPage(res.page))
      .catch(() => setPage(null));
  }, [slug]);

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
            {business?.fullName || 'Seven Eleven Café & Chinese'}
          </p>
          <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-1">
            {page?.title || fallbackTitle}
          </h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 space-y-5">
        <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309] flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {page?.contentJson?.disclaimer ||
              'DRAFT POLICY — Pending owner and legal review before final commercial publication.'}
          </span>
        </div>

        <div className="cafe-card rounded-2xl p-6 sm:p-8 space-y-5">
          {(page?.contentJson?.sections || []).map((sec, idx) => (
            <div key={idx} className="space-y-1.5">
              <h2 className="font-display font-bold text-lg text-[#321508]">{sec.heading}</h2>
              <p className="text-sm text-[#321508]/90 leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { navigate } = useRouter();
  return (
    <div className="bg-[#FFF5E9] min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="cafe-card rounded-3xl p-8 max-w-md w-full text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-[#F5DCC0] text-[#652900] flex items-center justify-center mx-auto">
          <FileWarning className="h-7 w-7" />
        </div>
        <h1 className="font-display font-bold text-2xl text-[#321508]">Page Not Found (404)</h1>
        <p className="text-sm text-[#795548]">
          The page or dish link you followed does not exist or may have moved. Explore our live menu or return home.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Button variant="primary" size="md" onClick={() => navigate('/menu/')}>
            Browse Digital Menu
          </Button>
          <Button variant="outline" size="md" onClick={() => navigate('/')} leftIcon={<Home className="h-4 w-4" />}>
            Go Home
          </Button>
        </div>
      </div>
    </div>
  );
}

export class StorefrontErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF5E9] flex items-center justify-center p-6">
          <div className="cafe-card rounded-3xl p-8 max-w-md w-full text-center space-y-4">
            <AlertTriangle className="h-10 w-10 text-[#B91C1C] mx-auto" />
            <h1 className="font-display font-bold text-xl text-[#321508]">Something went wrong</h1>
            <p className="text-xs text-[#795548]">{this.state.message}</p>
            <Button variant="primary" size="md" onClick={() => window.location.reload()}>
              Reload Page
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
