import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { useRouter } from '../lib/router';
import { useCart } from '../context/CartContext';
import { applyRouteSeo, trackCommerceEvent } from '../lib/seoAndAnalytics';
import { CustomerLayout } from './CustomerLayout';
import { HomePage, type WebsiteSectionDto } from './HomePage';
import { MenuPage } from './MenuPage';
import { ProductDetailPage } from './ProductDetailPage';
import { CartPage, CheckoutPage } from './CartCheckoutPages';
import { OrderConfirmationPage, TrackOrderPage } from './OrderTrackingPages';
import { AboutPage, ContactPage, GalleryPage, PrivacyPolicyPage } from './StaticContentPages';
import { CustomerAccountPage } from './CustomerAccountPages';
import {
  BranchDirectoryPage,
  FaqPage,
  LegalPolicyPage,
  NotFoundPage,
  OffersPage,
} from './CommerceDirectoryPages';
import { ProductCustomizeModal } from './ProductCard';
import type {
  DiningTablePublic,
  PublicCategory,
  PublicCombo,
  PublicHeroSlide,
  PublicProduct,
  PublicServiceChannel,
  PublicSettings,
} from './types';

export function CustomerPortal() {
  const { pathname, search } = useRouter();
  const { setChannel, setTableSelection } = useCart();
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [channels, setChannels] = useState<PublicServiceChannel[]>([]);
  const [storeOpen, setStoreOpen] = useState(true);
  const [storeClosureMessage, setStoreClosureMessage] = useState<string | null>(null);
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [combos, setCombos] = useState<PublicCombo[]>([]);
  const [heroSlides, setHeroSlides] = useState<PublicHeroSlide[]>([]);
  const [cmsSections, setCmsSections] = useState<WebsiteSectionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [customizingProduct, setCustomizingProduct] = useState<PublicProduct | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const [settingsRes, channelsRes, productsRes, combosRes, heroRes, sectionsRes] = await Promise.all([
        apiRequest<PublicSettings>('/api/v1/public/settings'),
        apiRequest<{
          storeOpen: boolean;
          storeClosureMessage: string | null;
          channels: PublicServiceChannel[];
        }>('/api/v1/public/service-channels'),
        apiRequest<{ categories: PublicCategory[]; products: PublicProduct[] }>('/api/v1/public/products'),
        apiRequest<{ combos: PublicCombo[] }>('/api/v1/public/combos'),
        apiRequest<{ slides: PublicHeroSlide[] }>('/api/v1/public/hero'),
        apiRequest<{ sections: WebsiteSectionDto[] }>('/api/v1/public/cms/sections').catch(() => ({
          sections: [],
        })),
      ]);
      setSettings(settingsRes);
      setStoreOpen(channelsRes.storeOpen);
      setStoreClosureMessage(channelsRes.storeClosureMessage);
      setChannels(channelsRes.channels);
      setCategories(productsRes.categories);
      setProducts(productsRes.products);
      setCombos(combosRes.combos);
      setHeroSlides(heroRes.slides);
      setCmsSections(sectionsRes.sections || []);
    } catch (err) {
      console.error('Failed to load storefront data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', channel: 'public' }));
      };
      ws.onmessage = () => {
        void loadCatalog();
      };
    } catch {
      // ignore ws errors
    }
    return () => ws?.close();
  }, [loadCatalog]);

  // Handle QR entry query params (?source=qr_menu, ?tableToken=..., ?channel=dine_in)
  useEffect(() => {
    const params = new URLSearchParams(search);
    const source = params.get('source');
    const qrToken = params.get('tableToken') || params.get('table');
    const ch = params.get('channel');
    if (source) {
      try {
        sessionStorage.setItem('seven_eleven_order_source', source);
      } catch {
        // ignore
      }
      trackCommerceEvent('qr_entry', { source, channel: ch || 'menu' });
    }
    if (ch === 'dine_in' || ch === 'takeaway' || ch === 'delivery') {
      setChannel(ch);
    }
    if (qrToken) {
      setChannel('dine_in');
      void apiRequest<{ table: DiningTablePublic }>(
        `/api/v1/public/tables/verify/${encodeURIComponent(qrToken)}`,
      )
        .then((res) => setTableSelection(res.table.id, qrToken))
        .catch(() => {});
    }
  }, [search, setChannel, setTableSelection]);

  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`;

  // Route-level SEO metadata & noindex discipline
  useEffect(() => {
    if (norm.startsWith('/product/')) return; // Handled directly by ProductDetailPage
    const brand = settings?.business?.fullName || 'Seven Eleven Café & Chinese';
    if (norm === '/' || norm === '/index.html/') {
      applyRouteSeo({
        title: `${brand} | Digital Menu & Online Ordering — Baner, Pune`,
        description:
          'Freshly brewed café beverages, hearty breakfast bites, wok-tossed Indo-Chinese, dum biryani & curated combos at Seven Eleven Café & Chinese, Baner, Pune.',
        canonicalPath: '/',
      });
    } else if (norm.startsWith('/menu/')) {
      applyRouteSeo({
        title: `Digital Menu | ${brand}`,
        description:
          'Browse 154+ live INR menu items across 22 categories — café drinks, burgers, sandwiches, Chinese wok, biryani & value combos.',
        canonicalPath: norm,
      });
      trackCommerceEvent('menu_viewed', { route: norm });
    } else if (norm === '/offers/') {
      applyRouteSeo({
        title: `Today's Offers & Combos | ${brand}`,
        description: 'Explore active verified combos and promotions at Seven Eleven Café & Chinese, Baner, Pune.',
        canonicalPath: '/offers/',
      });
    } else if (norm === '/locate-us/' || norm.startsWith('/branch/')) {
      applyRouteSeo({
        title: `Locate Us — Baner, Pune | ${brand}`,
        description:
          'Find Seven Eleven Café & Chinese near Ganraj Chowk, Mhalunge Road, Baner, Pune – 411045. Check live channels, timings & directions.',
        canonicalPath: norm,
      });
    } else if (norm === '/faq/') {
      applyRouteSeo({
        title: `FAQ & Help | ${brand}`,
        description: 'Answers about Dine-In QR ordering, Takeaway counter pickup, allergens, and payment options.',
        canonicalPath: '/faq/',
      });
    } else if (
      norm === '/cart/' ||
      norm === '/checkout/' ||
      norm.startsWith('/account/') ||
      norm === '/order-confirmation/'
    ) {
      applyRouteSeo({
        title: `${norm.replace(/\//g, '').replace(/-/g, ' ') || 'Order'} | ${brand}`,
        description: 'Private customer session and order checkout at Seven Eleven Café & Chinese.',
        canonicalPath: norm,
        noindex: true,
      });
    } else if (norm === '/track-order/') {
      applyRouteSeo({
        title: `Track Your Order | ${brand}`,
        description: 'Check live kitchen preparation and counter pickup status for your 7/11 Café order.',
        canonicalPath: '/track-order/',
      });
    } else if (norm === '/about/' || norm === '/contact/' || norm === '/gallery/') {
      applyRouteSeo({
        title: `${norm.replace(/\//g, '').toUpperCase()} | ${brand}`,
        description: `Discover ${brand} in Baner, Pune — fresh café & Indo-Chinese kitchen.`,
        canonicalPath: norm,
      });
    } else if (norm === '/terms/' || norm === '/refund-policy/' || norm === '/delivery-policy/' || norm === '/privacy-policy/') {
      applyRouteSeo({
        title: `Policies | ${brand}`,
        description: `Storefront policies for ${brand}, Baner, Pune.`,
        canonicalPath: norm,
      });
    }
  }, [norm, settings?.business?.fullName]);

  const featuredProducts = products.filter((p) => p.isFeatured);

  let page: React.ReactNode;
  if (norm === '/' || norm === '/index.html/') {
    page = (
      <HomePage
        business={settings?.business ?? null}
        heroSlides={heroSlides}
        categories={categories}
        featuredProducts={featuredProducts}
        combos={combos}
        channels={channels}
        cmsSections={cmsSections}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm.startsWith('/product/')) {
    const slug = decodeURIComponent(norm.slice('/product/'.length).replace(/\/+$/, ''));
    page = slug ? <ProductDetailPage slug={slug} /> : <NotFoundPage />;
  } else if (norm === '/menu/') {
    page = (
      <MenuPage
        menuGroupFilter={null}
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/menu/cafe/') {
    page = (
      <MenuPage
        menuGroupFilter="cafe"
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/menu/breakfast/') {
    page = (
      <MenuPage
        menuGroupFilter="breakfast"
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/menu/chinese/') {
    page = (
      <MenuPage
        menuGroupFilter="chinese"
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/menu/biryani/') {
    page = (
      <MenuPage
        menuGroupFilter="biryani"
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/menu/combos/') {
    page = (
      <MenuPage
        menuGroupFilter="combos"
        categories={categories}
        products={products}
        combos={combos}
        loading={loading}
        onCustomizeProduct={setCustomizingProduct}
      />
    );
  } else if (norm === '/offers/') {
    page = <OffersPage combos={combos} />;
  } else if (norm === '/locate-us/') {
    page = <BranchDirectoryPage />;
  } else if (norm.startsWith('/branch/')) {
    const bSlug = decodeURIComponent(norm.slice('/branch/'.length).replace(/\/+$/, ''));
    page = <BranchDirectoryPage branchSlug={bSlug} />;
  } else if (norm === '/faq/') {
    page = <FaqPage />;
  } else if (norm === '/account/' || norm.startsWith('/account/')) {
    page = <CustomerAccountPage />;
  } else if (norm === '/cart/') {
    page = <CartPage />;
  } else if (norm === '/checkout/') {
    page = <CheckoutPage channels={channels} storeOpen={storeOpen} />;
  } else if (norm === '/order-confirmation/') {
    page = <OrderConfirmationPage />;
  } else if (norm === '/track-order/') {
    page = <TrackOrderPage />;
  } else if (norm === '/about/') {
    page = <AboutPage business={settings?.business ?? null} />;
  } else if (norm === '/gallery/') {
    page = <GalleryPage />;
  } else if (norm === '/contact/') {
    page = <ContactPage business={settings?.business ?? null} />;
  } else if (norm === '/privacy-policy/') {
    page = <PrivacyPolicyPage business={settings?.business ?? null} />;
  } else if (norm === '/terms/') {
    page = (
      <LegalPolicyPage
        slug="terms"
        fallbackTitle="Terms & Conditions"
        business={settings?.business ?? null}
      />
    );
  } else if (norm === '/refund-policy/') {
    page = (
      <LegalPolicyPage
        slug="refund-policy"
        fallbackTitle="Cancellation & Refund Policy"
        business={settings?.business ?? null}
      />
    );
  } else if (norm === '/delivery-policy/') {
    page = (
      <LegalPolicyPage
        slug="delivery-policy"
        fallbackTitle="Delivery & Serviceability Policy"
        business={settings?.business ?? null}
      />
    );
  } else {
    page = <NotFoundPage />;
  }

  return (
    <CustomerLayout
      settings={settings}
      channels={channels}
      storeOpen={storeOpen}
      storeClosureMessage={storeClosureMessage}
    >
      {page}
      {customizingProduct && (
        <ProductCustomizeModal
          key={customizingProduct.id}
          product={customizingProduct}
          relatedProducts={featuredProducts.length > 0 ? featuredProducts : products}
          onSelectRelated={setCustomizingProduct}
          onClose={() => setCustomizingProduct(null)}
        />
      )}
    </CustomerLayout>
  );
}
