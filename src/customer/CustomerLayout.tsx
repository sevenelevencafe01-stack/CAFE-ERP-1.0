import React, { useEffect, useRef, useState } from 'react';
import {
  ShoppingBag,
  Menu as MenuIcon,
  X,
  Phone,
  MapPin,
  Instagram,
  FileText,
  UtensilsCrossed,
  Package,
  Truck,
  Trash2,
  Shield,
  MessageCircle,
  Monitor,
  ArrowRight,
  Home as HomeIcon,
  BookOpen,
  Clock,
  Bell,
  LayoutGrid,
  Receipt,
  ChefHat,
  Smartphone,
  ChevronDown,
  User as UserIcon,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { useCart, type OrderChannel } from '../context/CartContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OfflineIndicator, PWAInstallButton } from '../components/pwa/PwaControls';
import {
  Button,
  CurrencyFormatter,
  DietaryIndicator,
  Drawer,
  MobileBottomNav,
  QuantitySelector,
  SafeImage,
  SearchField,
} from '../components/ui';
import type { PublicServiceChannel, PublicSettings } from './types';

interface CustomerLayoutProps {
  settings: PublicSettings | null;
  channels: PublicServiceChannel[];
  storeOpen: boolean;
  storeClosureMessage: string | null;
  children: React.ReactNode;
}

const PRIMARY_NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Menu', to: '/menu/' },
  { label: 'Offers', to: '/offers/' },
  { label: 'About Us', to: '/about/' },
  { label: 'Locate Us', to: '/locate-us/' },
];

export function CustomerLayout({
  settings,
  channels,
  storeOpen,
  storeClosureMessage,
  children,
}: CustomerLayoutProps) {
  const { pathname, navigate } = useRouter();
  const {
    items,
    channel,
    setChannel,
    drawerOpen,
    setDrawerOpen,
    updateQty,
    removeItem,
    totalCount,
    quote,
    localSubtotalPaise,
    tableId,
  } = useCart();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [appsMenuOpen, setAppsMenuOpen] = useState(false);
  const appsMenuRef = useRef<HTMLDivElement | null>(null);
  const { account } = useCustomerAuth();

  useEffect(() => {
    if (!appsMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (appsMenuRef.current && !appsMenuRef.current.contains(e.target as Node)) {
        setAppsMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAppsMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [appsMenuOpen]);

  const biz = settings?.business;
  const whatsappClean = (biz?.whatsapp || '919322783432').replace(/[^0-9]/g, '');

  const channelMeta: Record<OrderChannel, { icon: React.ReactNode; label: string; payHint: string }> = {
    dine_in: {
      icon: <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />,
      label: 'Dine-In',
      payHint: 'Pay at Billing Counter',
    },
    takeaway: {
      icon: <Package className="h-3.5 w-3.5" aria-hidden="true" />,
      label: 'Takeaway',
      payHint: 'Pay at Pickup Counter',
    },
    delivery: {
      icon: <Truck className="h-3.5 w-3.5" aria-hidden="true" />,
      label: 'Delivery',
      payHint: 'Cash on Delivery (COD)',
    },
  };

  const activeChannelObj = channels.find((c) => c.channel === channel);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF5E9] text-[#321508] pb-16 lg:pb-0">
      {/* Skip to main content link for WCAG 2.2 AA keyboard users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#652900] focus:text-[#FFFFFF] focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Offline PWA connectivity banner */}
      <OfflineIndicator />

      {/* Store closed notice banner */}
      {!storeOpen && (
        <div
          role="status"
          className="bg-[#240E05] text-[#F5DCC0] text-xs sm:text-sm py-2 px-4 text-center border-b border-[#D99A58]/25"
        >
          {storeClosureMessage || 'Seven Eleven Café & Chinese is currently closed for online orders.'}
        </div>
      )}

      {/* Deep Espresso 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/20 shadow-sm no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Original 7/11 Café Logo & Brand Title */}
          <AppLink to="/" className="flex items-center gap-3 shrink-0 group whitespace-nowrap">
            <img
              src="/assets/images/brand/logo.webp"
              alt="7/11 Café — Seven Eleven"
              className="h-11 w-11 rounded-xl object-contain bg-[#240E05]/80 p-1 border border-[#D99A58]/35 shrink-0"
            />
            <span className="font-display font-bold text-lg tracking-wide text-[#F2C98A] group-hover:text-[#FFFFFF] transition-colors whitespace-nowrap">
              7/11 Café
            </span>
          </AppLink>

          {/* Zone 2: 5 Clean Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Main navigation">
            {PRIMARY_NAV_LINKS.map((link) => {
              const active =
                link.to === '/'
                  ? pathname === '/'
                  : pathname === link.to ||
                    (link.to === '/menu/' && pathname.startsWith('/menu/') && pathname !== '/menu/combos/');
              return (
                <AppLink
                  key={link.to}
                  to={link.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#F2C98A]' : 'text-[#FFF5E9]/85 hover:text-[#F2C98A]'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 rounded-full bg-[#D99A58]" />
                  )}
                </AppLink>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install + Account + ERP/Apps Quick Launcher + Primary Cart CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:block">
              <PWAInstallButton compact />
            </div>

            <AppLink
              to="/account/"
              aria-label={account ? `Customer account: ${account.fullName}` : 'Sign in to customer account'}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full border border-[#D99A58]/40 bg-[#240E05]/70 hover:bg-[#421C0B] text-[#F5DCC0] hover:text-[#FFFFFF] font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <UserIcon className="h-3.5 w-3.5 text-[#F2C98A]" aria-hidden="true" />
              <span className="max-w-[90px] truncate">
                {account ? account.fullName.split(' ')[0] : 'Account'}
              </span>
            </AppLink>

            {/* ERP & Platform Launcher Dropdown */}
            <div className="relative" ref={appsMenuRef}>
              <button
                type="button"
                onClick={() => setAppsMenuOpen((v) => !v)}
                aria-expanded={appsMenuOpen}
                aria-haspopup="menu"
                aria-label="Open ERP, POS, KDS and Mobile App views"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 rounded-full border border-[#D99A58]/50 bg-[#240E05]/85 hover:bg-[#421C0B] text-[#F5DCC0] hover:text-[#FFFFFF] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#F2C98A]" aria-hidden="true" />
                <span>ERP &amp; Apps</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#F2C98A] transition-transform ${appsMenuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {appsMenuOpen && (
                <div
                  role="menu"
                  aria-label="7/11 Café Platforms"
                  className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#FFFFFF] text-[#321508] border border-[#E7CEB5] shadow-2xl p-2 z-50"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#795548] border-b border-[#F5DCC0] mb-1">
                    7/11 Café ERP &amp; Displays
                  </div>
                  {[
                    {
                      to: '/mobile-app/',
                      title: 'User Mobile App',
                      desc: 'Customer mobile app UI (Menu, Combos, Cart & Track)',
                      icon: Smartphone,
                    },
                    {
                      to: '/admin-panel/',
                      title: 'Admin ERP Panel',
                      desc: 'Dashboard, Menu Master, BOM, Costing & SOPs',
                      icon: Shield,
                    },
                    {
                      to: '/pos/',
                      title: 'POS Billing Counter',
                      desc: 'Quick billing, Cash/UPI & Hold/Recall',
                      icon: Receipt,
                    },
                    {
                      to: '/kds/',
                      title: 'Kitchen Display (KDS)',
                      desc: 'Live kitchen queue & Approved SOPs',
                      icon: ChefHat,
                    },
                    {
                      to: '/kiosk/',
                      title: 'Self-Order Kiosk',
                      desc: 'Touch portrait ordering screen',
                      icon: Monitor,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <AppLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setAppsMenuOpen(false)}
                        className="flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FFF5E9] transition-colors group"
                      >
                        <div className="h-8 w-8 rounded-lg bg-[#F5DCC0] text-[#652900] group-hover:bg-[#652900] group-hover:text-[#FFFFFF] flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#321508] leading-snug">{item.title}</div>
                          <div className="text-[11px] text-[#795548] leading-snug">{item.desc}</div>
                        </div>
                      </AppLink>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn-cream-gold inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
              aria-label={`Open order cart, ${totalCount} items`}
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{totalCount > 0 ? 'Cart' : 'Order Now'}</span>
              <span className="tabular-nums px-1.5 py-0.5 rounded-full bg-[#321508] text-[#FFF5E9] text-[11px] leading-none">
                {totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#FFF5E9] hover:bg-white/10 cursor-pointer"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Service Channel & QR Table Context Strip */}
        <div className="bg-[#240E05]/90 border-t border-[#D99A58]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto" role="group" aria-label="Ordering mode">
              {(['dine_in', 'takeaway', 'delivery'] as OrderChannel[]).map((chKey) => {
                const info = channels.find((c) => c.channel === chKey);
                const enabled = info ? info.isEnabled : chKey !== 'delivery';
                const selected = channel === chKey;
                return (
                  <button
                    key={chKey}
                    type="button"
                    onClick={() => setChannel(chKey)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      selected
                        ? 'bg-[#F5DCC0] text-[#321508] border-[#D99A58]'
                        : enabled
                          ? 'bg-[#3E1A0A] text-[#FFF5E9] border-[#D99A58]/20 hover:border-[#D99A58]/50'
                          : 'bg-[#240E05] text-[#FFF5E9]/50 border-white/10 hover:text-[#FFF5E9]/80'
                    }`}
                  >
                    {channelMeta[chKey].icon}
                    <span>
                      {chKey === 'dine_in' && tableId
                        ? `Table #${tableId} · Dine-In`
                        : info?.displayName || channelMeta[chKey].label}
                    </span>
                    {!enabled && <span className="text-[10px] opacity-80">· Off</span>}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-[#F5DCC0]/90 hidden md:flex items-center gap-3 shrink-0">
              <span>{channelMeta[channel].payHint}</span>
              {tableId && (
                <a
                  href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                    `Hello 7/11 Café Baner, Table #${tableId} requests waiter/bill assistance.`,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#F2C98A] font-semibold hover:underline"
                >
                  <Bell className="h-3 w-3" aria-hidden="true" />
                  <span>Request Waiter / Bill</span>
                </a>
              )}
              {activeChannelObj && !activeChannelObj.isEnabled && (
                <span className="text-[#F2C98A] font-medium">
                  ({activeChannelObj.closureMessage || 'Channel paused'})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileNavOpen && (
          <div className="lg:hidden bg-[#321508] border-t border-[#D99A58]/20 px-4 py-3 space-y-1">
            {[
              ...PRIMARY_NAV_LINKS,
              { label: 'My Account', to: '/account/' },
              { label: 'FAQ & Help', to: '/faq/' },
              { label: 'Gallery', to: '/gallery/' },
              { label: 'Track Order', to: '/track-order/' },
            ].map((link) => (
              <AppLink
                key={link.to}
                to={link.to}
                onClick={() => setMobileNavOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#FFF5E9] hover:bg-[#421C0B]"
              >
                {link.label}
              </AppLink>
            ))}
            <div className="px-3 py-2">
              <PWAInstallButton />
            </div>
            <div className="pt-2.5 mt-2 border-t border-white/10 grid grid-cols-2 gap-2">
              <AppLink
                to="/mobile-app/"
                onClick={() => setMobileNavOpen(false)}
                className="col-span-2 flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#F5DCC0] text-[#321508]"
              >
                <Smartphone className="h-4 w-4 text-[#652900]" aria-hidden="true" />
                <span>Open User Mobile App</span>
              </AppLink>
              <AppLink
                to="/admin-panel/"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#652900] text-[#FFFFFF]"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>Admin ERP</span>
              </AppLink>
              <AppLink
                to="/pos/"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#421C0B] text-[#F2C98A]"
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
                <span>POS Billing</span>
              </AppLink>
              <AppLink
                to="/kds/"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#421C0B] text-[#F2C98A]"
              >
                <ChefHat className="h-4 w-4" aria-hidden="true" />
                <span>Kitchen (KDS)</span>
              </AppLink>
              <AppLink
                to="/kiosk/"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#421C0B] text-[#F2C98A]"
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>Self-Order Kiosk</span>
              </AppLink>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Deep Espresso Brand Footer */}
      <footer className="bg-[#321508] text-[#FFF5E9] border-t border-[#D99A58]/25 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/images/brand/logo.webp"
                alt="Seven Eleven Café & Chinese"
                className="h-12 w-12 rounded-xl object-contain bg-[#240E05] p-1 border border-[#D99A58]/30 shrink-0"
              />
              <div>
                <h2 className="font-display font-bold text-lg text-[#F2C98A]">
                  {biz?.fullName || 'Seven Eleven Café & Chinese'}
                </h2>
                <p className="text-xs text-[#F5DCC0]/80">Baner, Pune · Café &amp; Chinese Kitchen</p>
              </div>
            </div>
            <p className="text-xs text-[#FFF5E9]/80 leading-relaxed">
              {biz?.address ||
                'Seven Eleven Cafe & Chinese, Near City Care Medical, Ganraj Chowk, Mhalunge Road, Baner, Pune – 411045, Maharashtra, India.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#FFF5E9]/90">
              <a
                href={`tel:${biz?.phone || '+919322783432'}`}
                className="inline-flex items-center gap-1.5 hover:text-[#F2C98A]"
              >
                <Phone className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
                <span>{biz?.phone || '+91 9322783432'}</span>
              </a>
              <a
                href={`https://www.instagram.com/${(biz?.instagram || '@sevenelevencafeandchinese').replace(/^@/, '')}/`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#F2C98A]"
              >
                <Instagram className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
                <span>{biz?.instagram || '@sevenelevencafeandchinese'}</span>
              </a>
            </div>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-display font-bold text-base text-[#F2C98A] mb-3">Quick Links</h3>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs sm:text-sm text-[#FFF5E9]/85">
              <AppLink to="/" className="hover:text-[#F2C98A]">Home</AppLink>
              <AppLink to="/menu/" className="hover:text-[#F2C98A]">Digital Menu</AppLink>
              <AppLink to="/offers/" className="hover:text-[#F2C98A]">Offers &amp; Combos</AppLink>
              <AppLink to="/locate-us/" className="hover:text-[#F2C98A]">Locate Us</AppLink>
              <AppLink to="/account/" className="hover:text-[#F2C98A]">Customer Account</AppLink>
              <AppLink to="/track-order/" className="hover:text-[#F2C98A]">Track Order</AppLink>
              <AppLink to="/faq/" className="hover:text-[#F2C98A]">FAQ &amp; Help</AppLink>
              <AppLink to="/gallery/" className="hover:text-[#F2C98A]">Gallery</AppLink>
              <AppLink to="/mobile-app/" className="hover:text-[#F2C98A]">User Mobile App</AppLink>
              <AppLink to="/kiosk/" className="hover:text-[#F2C98A]">Self-Order Kiosk</AppLink>
              <AppLink to="/admin-panel/" className="hover:text-[#F2C98A]">Staff Admin ERP</AppLink>
              <AppLink to="/terms/" className="hover:text-[#F2C98A]">Terms &amp; Conditions</AppLink>
              <AppLink to="/refund-policy/" className="hover:text-[#F2C98A]">Refund Policy</AppLink>
              <AppLink to="/delivery-policy/" className="hover:text-[#F2C98A]">Delivery Policy</AppLink>
              <AppLink to="/privacy-policy/" className="hover:text-[#F2C98A]">Privacy Policy</AppLink>
            </div>
            <div className="mt-5">
              <a
                href="/assets/documents/cafe-menu.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D99A58]/45 text-xs font-semibold text-[#F5DCC0] hover:bg-[#421C0B] transition-colors"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Official 17-Page Menu PDF</span>
              </a>
            </div>
          </div>

          <div className="md:col-span-4 flex items-start gap-4 bg-[#240E05] rounded-2xl p-4 border border-[#D99A58]/20">
            <div className="bg-white p-2 rounded-xl shrink-0">
              <img
                src="/assets/qr/digital-menu-qr.png"
                alt="Scan for Digital Menu"
                className="h-20 w-20 object-contain"
              />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm text-[#F2C98A]">Scan Table Menu</h3>
              <p className="text-[11px] text-[#FFF5E9]/80 leading-relaxed mt-1 mb-2.5">
                Offline counter &amp; COD settlement. Dine-In orders settle at the billing counter; Takeaway settles at pickup.
              </p>
              <a
                href={
                  biz?.mapsSearch ||
                  'https://www.google.com/maps/search/?api=1&query=Seven+Eleven+Cafe+Chinese+Baner+Pune+411045'
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#F2C98A] hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Locate Us on Google Maps</span>
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-[#F5DCC0]/70">
          © {new Date().getFullYear()} {biz?.fullName || 'Seven Eleven Café & Chinese'}. All menu prices in INR (₹).
        </div>
      </footer>

      {/* WhatsApp Support Button */}
      <a
        href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
          'Hello Seven Eleven Café & Chinese, I have a question about the menu.',
        )}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-20 lg:bottom-5 right-4 z-30 h-12 w-12 rounded-full bg-[#166534] hover:bg-[#14532D] text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105 no-print"
      >
        <MessageCircle className="h-6 w-6" aria-hidden="true" />
      </a>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        ariaLabel="Customer mobile navigation"
        items={[
          {
            id: 'home',
            label: 'Home',
            icon: HomeIcon,
            active: pathname === '/',
            onClick: () => navigate('/'),
          },
          {
            id: 'menu',
            label: 'Menu',
            icon: BookOpen,
            active: pathname.startsWith('/menu'),
            onClick: () => navigate('/menu/'),
          },
          {
            id: 'cart',
            label: 'Cart',
            icon: ShoppingBag,
            active: pathname.startsWith('/cart') || drawerOpen,
            badge: totalCount,
            onClick: () => setDrawerOpen(true),
          },
          {
            id: 'track',
            label: 'Track',
            icon: Clock,
            active: pathname.startsWith('/track-order'),
            onClick: () => navigate('/track-order/'),
          },
        ]}
      />

      {/* Standardized Slide-Over Cart Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={`Your Cart (${totalCount})`}
        subtitle={`${channelMeta[channel].label} · ${channelMeta[channel].payHint}`}
        dark
        footer={
          items.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#F5DCC0]">
                <span>Subtotal</span>
                <CurrencyFormatter
                  paise={quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise}
                  className="font-semibold text-[#FFFFFF]"
                />
              </div>
              {quote && quote.discountPaise > 0 && (
                <div className="flex items-center justify-between text-xs text-[#86EFAC]">
                  <span>Discount</span>
                  <span className="font-semibold tabular-nums">
                    -<CurrencyFormatter paise={quote.discountPaise} />
                  </span>
                </div>
              )}
              {quote && quote.taxPaise > 0 && (
                <div className="flex items-center justify-between text-xs text-[#F5DCC0]">
                  <span>{quote.taxName}</span>
                  <CurrencyFormatter paise={quote.taxPaise} />
                </div>
              )}
              <div className="flex items-center justify-between text-base font-bold pt-2 border-t border-white/15">
                <span className="text-[#FFF5E9]">Total</span>
                <CurrencyFormatter
                  paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                  className="text-[#F2C98A]"
                />
              </div>
              <div className="pt-2 space-y-2">
                <Button
                  variant="creamGold"
                  size="lg"
                  fullWidth
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate('/checkout/');
                  }}
                >
                  Proceed to Checkout
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate('/cart/');
                  }}
                  className="w-full min-h-[38px] py-2 px-4 rounded-full border border-[#D99A58]/35 text-[#F5DCC0] text-xs font-semibold hover:bg-white/10 cursor-pointer"
                >
                  View Full Cart &amp; Promo Code
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="text-center py-14 px-4">
              <div className="h-14 w-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4">
                <ShoppingBag className="h-7 w-7 text-[#F2C98A]" aria-hidden="true" />
              </div>
              <p className="font-display font-bold text-lg text-[#FFFFFF]">Your cart is empty</p>
              <p className="text-xs text-[#F5DCC0]/80 mt-1.5 leading-relaxed">
                Explore freshly brewed café drinks, breakfast bites, wok Chinese &amp; dum biryani.
              </p>
              <div className="mt-5">
                <Button
                  variant="creamGold"
                  size="md"
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate('/menu/');
                  }}
                >
                  Browse Digital Menu
                </Button>
              </div>
            </div>
          ) : (
            items.map((item) => {
              const addonsUnit = item.addons.reduce((s, a) => s + a.pricePaise, 0);
              const lineTotal = (item.unitPricePaise + addonsUnit) * item.quantity;
              return (
                <div
                  key={item.lineKey}
                  className="bg-[#FFFFFF] text-[#321508] rounded-xl border border-[#E7CEB5] p-3 flex gap-3"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-14 w-14 rounded-lg object-cover shrink-0 bg-[#F5DCC0]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-xs sm:text-sm text-[#321508] leading-snug truncate">
                          {item.productName}
                        </h3>
                        {item.variantName && (
                          <p className="text-[11px] text-[#795548]">{item.variantName}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.lineKey)}
                        className="text-[#795548] hover:text-[#B91C1C] p-1 cursor-pointer"
                        aria-label={`Remove ${item.productName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {item.addons.length > 0 && (
                      <p className="text-[11px] text-[#795548] mt-0.5 truncate">
                        + {item.addons.map((a) => a.name).join(', ')}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="text-[11px] italic text-[#795548] mt-0.5 truncate">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <QuantitySelector
                        size="sm"
                        value={item.quantity}
                        itemName={item.productName}
                        onDecrement={() => updateQty(item.lineKey, item.quantity - 1)}
                        onIncrement={() => updateQty(item.lineKey, item.quantity + 1)}
                      />
                      <CurrencyFormatter paise={lineTotal} className="font-bold text-sm text-[#652900]" />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Drawer>
    </div>
  );
}

/* Backward-compatible wrappers backed by centralized UI primitives */
export function DietaryBadge({ dietary }: { dietary: string }) {
  return <DietaryIndicator dietary={dietary} />;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search for dishes, drinks, or combos…',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return <SearchField value={value} onChange={onChange} placeholder={placeholder} ariaLabel="Search menu" />;
}
