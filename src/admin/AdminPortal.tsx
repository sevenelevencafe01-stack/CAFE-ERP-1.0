import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Receipt,
  ClipboardList,
  ChefHat,
  UtensilsCrossed,
  Tags,
  Boxes,
  Sliders,
  BarChart3,
  Globe,
  Settings,
  LogOut,
  Volume2,
  VolumeX,
  Menu as MenuIcon,
  X,
  ExternalLink,
  ShieldCheck,
  Monitor,
  BookOpen,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppLink, useRouter } from '../lib/router';
import { DashboardModule } from './DashboardModule';
import { PosBillingModule } from './PosBillingModule';
import { OrdersModule, KdsModule } from './OrdersAndKdsModules';
import { CategoriesAndOffersModule } from './CatalogModules';
import { MenuManagementModule } from './MenuManagementModule';
import { RecipeCostingSopModule } from './RecipeCostingSopModule';
import { SupplyChainModule } from './SupplyChainModules';
import {
  ChannelsTablesZonesModule,
  ReportsAndExpensesModule,
  CmsAndHeroModule,
  SettingsUsersAuditModule,
} from './OperationsAndSettingsModules';
import { Breadcrumb, Button, ErrorState, MobileBottomNav } from '../components/ui';

type AdminTab =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'kds'
  | 'products'
  | 'categories'
  | 'recipes_costing'
  | 'supply'
  | 'channels'
  | 'reports'
  | 'cms'
  | 'settings';

type NavGroup = 'Operations' | 'Catalog & Menu' | 'Supply Chain' | 'Finance & Reports' | 'Platform & Settings';

interface AdminNavItem {
  id: AdminTab;
  group: NavGroup;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  anyPerm: string[];
}

const NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', group: 'Operations', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, anyPerm: ['dashboard:read'] },
  { id: 'pos', group: 'Operations', label: 'POS Billing', shortLabel: 'POS', icon: Receipt, anyPerm: ['orders:read', 'payments:record'] },
  { id: 'orders', group: 'Operations', label: 'Live Orders', shortLabel: 'Orders', icon: ClipboardList, anyPerm: ['orders:read', 'orders:delivery'] },
  { id: 'kds', group: 'Operations', label: 'Kitchen Display (KDS)', shortLabel: 'KDS', icon: ChefHat, anyPerm: ['kds:read', 'orders:read'] },
  { id: 'products', group: 'Catalog & Menu', label: 'Menu & Catalog ERP', shortLabel: 'Menu', icon: UtensilsCrossed, anyPerm: ['catalog:read'] },
  { id: 'categories', group: 'Catalog & Menu', label: 'Offers & Coupons', shortLabel: 'Offers', icon: Tags, anyPerm: ['catalog:read', 'offers:manage'] },
  { id: 'recipes_costing', group: 'Supply Chain', label: 'Recipes, Costing & SOPs', shortLabel: 'BOM/SOP', icon: BookOpen, anyPerm: ['recipes:read', 'sop:read', 'costing:read', 'inventory:read'] },
  { id: 'supply', group: 'Supply Chain', label: 'Purchases & Stock Ledger', shortLabel: 'Stock', icon: Boxes, anyPerm: ['inventory:read', 'purchases:read'] },
  { id: 'reports', group: 'Finance & Reports', label: 'Reports & Expenses', shortLabel: 'Reports', icon: BarChart3, anyPerm: ['reports:read', 'expenses:manage'] },
  { id: 'channels', group: 'Platform & Settings', label: 'Channels & Tables', shortLabel: 'Tables', icon: Sliders, anyPerm: ['channels:manage'] },
  { id: 'cms', group: 'Platform & Settings', label: 'Website CMS & Hero', shortLabel: 'CMS', icon: Globe, anyPerm: ['cms:manage'] },
  { id: 'settings', group: 'Platform & Settings', label: 'Users, Roles & Audit', shortLabel: 'Settings', icon: Settings, anyPerm: ['settings:manage', 'users:manage', 'audit:read'] },
];

const NAV_GROUPS: NavGroup[] = [
  'Operations',
  'Catalog & Menu',
  'Supply Chain',
  'Finance & Reports',
  'Platform & Settings',
];

function resolveTabFromRoute(pathname: string, search: string): AdminTab {
  if (pathname.startsWith('/pos')) return 'pos';
  if (pathname.startsWith('/kds')) return 'kds';
  const param = new URLSearchParams(search).get('tab') as AdminTab | null;
  if (param && NAV_ITEMS.some((n) => n.id === param)) return param;
  return 'dashboard';
}

export function AdminPortal() {
  const { pathname, search } = useRouter();
  const { firebaseUser, staff, loading, error, signInWithGoogle, signOutStaff, hasAnyPermission } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>(() => resolveTabFromRoute(pathname, search));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  useEffect(() => {
    setActiveTab(resolveTabFromRoute(pathname, search));
  }, [pathname, search]);

  useEffect(() => {
    if (!staff) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', channel: 'admin' }));
        ws?.send(JSON.stringify({ type: 'subscribe', channel: 'kds' }));
      };
      ws.onmessage = (evt) => {
        setRefreshSignal((s) => s + 1);
        if (soundEnabled && typeof evt.data === 'string' && evt.data.includes('order:new')) {
          try {
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            osc.frequency.value = 880;
            osc.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
          } catch {
            // ignore
          }
        }
      };
    } catch {
      // ignore
    }
    return () => ws?.close();
  }, [staff, soundEnabled]);

  const permittedNav = NAV_ITEMS.filter((item) => hasAnyPermission(item.anyPerm));

  useEffect(() => {
    if (permittedNav.length > 0 && !permittedNav.some((n) => n.id === activeTab)) {
      setActiveTab(permittedNav[0].id);
    }
  }, [permittedNav, activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFF5E9] flex items-center justify-center text-sm font-semibold text-[#795548]">
        Verifying staff ERP session…
      </div>
    );
  }

  if (!firebaseUser || !staff) {
    return (
      <div className="min-h-screen espresso-chrome flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFFFFF] rounded-2xl border border-[#D99A58]/40 p-7 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/images/brand/logo.webp"
              alt="Seven Eleven Café"
              className="h-12 w-12 rounded-xl object-contain bg-[#321508] p-1 border border-[#D99A58]/40 shrink-0"
            />
            <div>
              <h1 className="font-display font-bold text-xl text-[#321508]">7/11 Café Digital ERP 1.0</h1>
              <p className="text-xs text-[#795548]">Super Admin · POS · KDS · Inventory Console</p>
            </div>
          </div>

          {error && <ErrorState title="Authentication Error" message={error} />}

          {!firebaseUser ? (
            <div className="space-y-4">
              <p className="text-xs text-[#795548] leading-relaxed">
                Sign in with your authorized staff Google account. Module permissions are enforced by the 8-role PostgreSQL RBAC matrix.
              </p>
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => void signInWithGoogle()}
                leftIcon={<ShieldCheck className="h-4 w-4 text-[#F2C98A]" />}
              >
                Sign In with Google
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[#795548] leading-relaxed">
                Signed in as <strong className="text-[#321508]">{firebaseUser.email}</strong>, but your account does not have an active ERP role assigned yet. Ask the Owner / Super Admin to grant access.
              </p>
              <Button variant="outline" size="md" fullWidth onClick={() => void signOutStaff()}>
                Sign Out
              </Button>
            </div>
          )}

          <div className="pt-3 border-t border-[#E7CEB5] flex flex-wrap items-center justify-between gap-2 text-xs">
            <AppLink to="/" className="font-semibold text-[#652900] hover:underline">
              ← Website
            </AppLink>
            <AppLink to="/mobile-app/" className="font-semibold text-[#652900] hover:underline">
              User Mobile App
            </AppLink>
            <AppLink to="/kiosk/" className="font-semibold text-[#A65B26] hover:underline">
              Kiosk →
            </AppLink>
          </div>
        </div>
      </div>
    );
  }

  const activeNavMeta = permittedNav.find((n) => n.id === activeTab) || permittedNav[0];
  const staffDisplayFirst = (staff.displayName || staff.email || 'Staff').split(/[\s@]/)[0];

  const mobileNavItems = [
    ...permittedNav.slice(0, 4).map((tab) => ({
      id: tab.id,
      label: tab.shortLabel,
      icon: tab.icon,
      active: activeTab === tab.id,
      onClick: () => setActiveTab(tab.id),
    })),
    {
      id: 'more',
      label: 'More',
      icon: MenuIcon,
      active: sidebarOpen,
      onClick: () => setSidebarOpen(true),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFF5E9] text-[#321508] flex pb-16 lg:pb-0">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#321508] focus:text-[#FFF5E9] focus:text-xs focus:font-semibold"
      >
        Skip to workspace content
      </a>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#321508]/65 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Deep Espresso Enterprise Sidebar */}
      <aside
        aria-label="ERP Navigation"
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 espresso-chrome text-[#FFF5E9] flex flex-col shrink-0 transition-transform lg:translate-x-0 border-r border-[#D99A58]/20 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/images/brand/logo.webp"
              alt="7/11 Café"
              className="h-9 w-9 rounded-xl object-contain bg-[#240E05] p-1 border border-[#D99A58]/35 shrink-0"
            />
            <div className="truncate">
              <div className="font-display font-bold text-sm text-[#F2C98A] truncate">7/11 Café ERP</div>
              <div className="text-[10px] text-[#F5DCC0]/80 uppercase tracking-wider truncate">
                {staff.roles[0]?.replace(/_/g, ' ') || 'Staff'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {NAV_GROUPS.map((groupName) => {
            const groupItems = permittedNav.filter((i) => i.group === groupName);
            if (groupItems.length === 0) return null;
            return (
              <div key={groupName}>
                <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#D99A58]/80">
                  {groupName}
                </div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          setActiveTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left cursor-pointer ${
                          active
                            ? 'bg-[#A65B26] text-[#FFFFFF]'
                            : 'text-[#FFF5E9]/80 hover:bg-white/10 hover:text-[#FFFFFF]'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FFF5E9]' : 'text-[#D99A58]'}`} aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1 bg-[#240E05]/70">
          <AppLink
            to="/mobile-app/"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[#F5DCC0] hover:bg-white/10"
          >
            <span className="flex items-center gap-2">
              <Smartphone className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
              <span>User Mobile App</span>
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </AppLink>
          <AppLink
            to="/kiosk/"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[#F5DCC0] hover:bg-white/10"
          >
            <span className="flex items-center gap-2">
              <Monitor className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
              <span>Self-Order Kiosk</span>
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </AppLink>
          <AppLink
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[#F5DCC0] hover:bg-white/10"
          >
            <span>Customer Storefront</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </AppLink>
          <button
            type="button"
            onClick={() => void signOutStaff()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#FFF5E9]/85 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
            <span className="truncate">Sign Out ({staffDisplayFirst})</span>
          </button>
        </div>
      </aside>

      {/* Main Warm Ivory Enterprise Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-15 bg-[#FFFFFF] border-b border-[#E7CEB5] px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#F5DCC0] text-[#321508] border border-[#E7CEB5] cursor-pointer"
              aria-label="Open ERP navigation"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <Breadcrumb
                items={[
                  { label: '7/11 Café · Baner', onClick: () => setActiveTab('dashboard') },
                  ...(activeNavMeta ? [{ label: activeNavMeta.group }, { label: activeNavMeta.label }] : []),
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-pressed={soundEnabled}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] text-xs font-semibold text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
              title="Toggle new order alert chime"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#795548]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'Alerts On' : 'Muted'}</span>
            </button>
            <a
              href="/api/v1/docs"
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E7CEB5] bg-[#FFFFFF] text-xs font-semibold text-[#652900] hover:bg-[#F5DCC0]"
            >
              API Docs
            </a>
          </div>
        </header>

        <main id="admin-main-content" className="flex-1 p-4 sm:p-6 max-w-[1480px] w-full mx-auto">
          {activeTab === 'dashboard' && <DashboardModule onOpenOrder={() => setActiveTab('orders')} />}
          {activeTab === 'pos' && <PosBillingModule onSwitchTab={(t) => setActiveTab(t)} />}
          {activeTab === 'orders' && <OrdersModule refreshSignal={refreshSignal} />}
          {activeTab === 'kds' && <KdsModule refreshSignal={refreshSignal} />}
          {activeTab === 'products' && <MenuManagementModule />}
          {activeTab === 'categories' && <CategoriesAndOffersModule />}
          {activeTab === 'recipes_costing' && <RecipeCostingSopModule />}
          {activeTab === 'supply' && <SupplyChainModule />}
          {activeTab === 'channels' && <ChannelsTablesZonesModule />}
          {activeTab === 'reports' && <ReportsAndExpensesModule />}
          {activeTab === 'cms' && <CmsAndHeroModule />}
          {activeTab === 'settings' && <SettingsUsersAuditModule />}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav items={mobileNavItems} ariaLabel="Mobile Admin Navigation" />
    </div>
  );
}
