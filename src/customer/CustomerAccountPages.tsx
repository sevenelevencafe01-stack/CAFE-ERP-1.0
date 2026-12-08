import React, { useCallback, useEffect, useState } from 'react';
import {
  User,
  MapPin,
  Heart,
  Clock,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  Tag,
  Award,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { formatInr, formatIstTime } from '../lib/api';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCart } from '../context/CartContext';
import {
  Button,
  CurrencyFormatter,
  EmptyState,
  SafeImage,
  StatusBadge,
  resolveOrderTone,
  useToast,
} from '../components/ui';

type AccountTab = 'profile' | 'orders' | 'addresses' | 'favorites' | 'rewards';

interface CustomerOrderRow {
  id: number;
  orderNumber: string;
  trackingToken: string;
  channel: string;
  orderSource: string;
  status: string;
  paymentStatus: string;
  paymentMethodLabel: string;
  pickupToken: string | null;
  netPayablePaise: number;
  placedAt: string;
  items: Array<{
    id: number;
    productId: number | null;
    productName: string;
    variantName: string | null;
    quantity: number;
    lineSubtotalPaise: number;
  }>;
}

export function CustomerAccountPage() {
  const { navigate } = useRouter();
  const {
    account,
    addresses,
    favorites,
    loading,
    register,
    login,
    loginWithGoogle,
    logout,
    refreshAccountData,
    updateProfile,
    toggleFavorite,
    customerApi,
  } = useCustomerAuth();
  const { channel, addItem } = useCart();
  const { pushToast } = useToast();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Profile edit state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editMarketing, setEditMarketing] = useState(false);

  // New Address form
  const [addrLabel, setAddrLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrMobile, setAddrMobile] = useState('');
  const [addrFlat, setAddrFlat] = useState('');
  const [addrBuilding, setAddrBuilding] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrArea, setAddrArea] = useState('Baner');
  const [addrPin, setAddrPin] = useState('411045');
  const [addrInstructions, setAddrInstructions] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);
  const [addrError, setAddrError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!account) return;
    setLoadingOrders(true);
    try {
      const res = await customerApi<{ orders: CustomerOrderRow[] }>('/api/v1/public/customer/orders');
      setOrders(res.orders || []);
    } catch {
      // ignore
    } finally {
      setLoadingOrders(false);
    }
  }, [account, customerApi]);

  useEffect(() => {
    if (account) {
      setEditName(account.fullName);
      setEditPhone(account.phone || '');
      setEditMarketing(account.marketingOptIn);
      setAddrRecipient(account.fullName);
      setAddrMobile(account.phone || '');
      void loadOrders();
    }
  }, [account, loadOrders]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      if (authMode === 'register') {
        await register({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          marketingOptIn,
        });
        pushToast('Welcome to 7/11 Café! Account created.', 'success');
      } else {
        await login(email.trim(), password);
        pushToast('Signed in to your 7/11 Café account.', 'success');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    try {
      await loginWithGoogle();
      pushToast('Signed in with Google.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile({
        fullName: editName.trim(),
        phone: editPhone.trim(),
        marketingOptIn: editMarketing,
      });
      pushToast('Profile updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    try {
      await customerApi('/api/v1/public/customer/addresses', {
        method: 'POST',
        body: {
          label: addrLabel,
          recipientName: addrRecipient.trim(),
          mobileNumber: addrMobile.trim(),
          flatHouseNo: addrFlat.trim(),
          building: addrBuilding.trim(),
          street: addrStreet.trim(),
          landmark: addrLandmark.trim(),
          areaName: addrArea.trim(),
          city: 'Pune',
          state: 'Maharashtra',
          pinCode: addrPin.trim(),
          deliveryInstructions: addrInstructions.trim(),
          isDefault: addrDefault,
        },
      });
      setAddrFlat('');
      setAddrBuilding('');
      setAddrStreet('');
      setAddrLandmark('');
      setAddrInstructions('');
      await refreshAccountData();
      pushToast('Address saved to your account.', 'success');
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await customerApi(`/api/v1/public/customer/addresses/${id}`, { method: 'DELETE' });
    await refreshAccountData();
    pushToast('Address removed.', 'info');
  };

  const handleReorder = async (orderId: number) => {
    try {
      const res = await customerApi<{
        items: Array<{
          productId: number;
          variantId: number | null;
          productName: string;
          variantName: string | null;
          imageUrl: string | null;
          unitPricePaise: number;
          priceChanged: boolean;
          quantity: number;
          addons: Array<{ addonId: number; name: string; pricePaise: number }>;
          specialInstructions?: string;
        }>;
        skippedItems: Array<{ productName: string; reason: string }>;
        anyPriceChanged: boolean;
      }>(`/api/v1/public/customer/orders/${orderId}/reorder`, {
        method: 'POST',
        body: { channel },
      });

      if (res.items.length === 0) {
        pushToast('None of the items from this order are currently available.', 'error');
        return;
      }

      for (const it of res.items) {
        addItem({
          productId: it.productId,
          variantId: it.variantId,
          productName: it.productName,
          variantName: it.variantName,
          imageUrl: it.imageUrl,
          unitPricePaise: it.unitPricePaise,
          quantity: it.quantity,
          addons: it.addons,
          specialInstructions: it.specialInstructions,
        });
      }

      const noteParts: string[] = [`Added ${res.items.length} live-validated item(s) to cart.`];
      if (res.anyPriceChanged) noteParts.push('Updated to current live menu prices.');
      if (res.skippedItems.length > 0) {
        noteParts.push(`${res.skippedItems.length} unavailable item(s) skipped.`);
      }
      pushToast(noteParts.join(' '), 'success');
      navigate('/cart/');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to reorder.', 'error');
    }
  };

  if (!account) {
    return (
      <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
        <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
              Customer Portal · Optional Account
            </p>
            <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
              {authMode === 'login' ? 'Sign In to 7/11 Café' : 'Create Your Customer Account'}
            </h1>
            <p className="text-xs sm:text-sm text-[#F5DCC0]/85 mt-1">
              Save addresses, mark favorite dishes, view order history, and reorder faster. Guest checkout always remains available.
            </p>
          </div>
        </div>

        <div className="max-w-md mx-auto px-4 pt-8">
          <div className="cafe-card rounded-3xl p-6 sm:p-7 space-y-5 shadow-md">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F5DCC0]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  authMode === 'login' ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  authMode === 'register' ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#321508] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#321508] mb-1">Mobile Number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9XXXXXXXXX"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#321508] mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#321508] mb-1">
                  Password {authMode === 'register' ? '(min 8 characters)' : ''} *
                </label>
                <input
                  type="password"
                  required
                  minLength={authMode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
                />
              </div>

              {authMode === 'register' && (
                <label className="flex items-start gap-2 text-xs text-[#795548] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="mt-0.5 accent-[#652900]"
                  />
                  <span>Receive seasonal combo offers &amp; café updates (optional, unsubscribe anytime).</span>
                </label>
              )}

              <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </Button>
            </form>

            <div className="relative text-center my-2">
              <span className="text-[11px] text-[#795548] bg-[#FFFFFF] px-2 relative z-10">or</span>
              <div className="absolute inset-x-0 top-1/2 border-t border-[#E7CEB5]" />
            </div>

            <Button variant="outline" size="md" fullWidth onClick={() => void handleGoogleLogin()} loading={loading}>
              Continue with Google
            </Button>

            <p className="text-[11px] text-[#795548] flex items-center gap-1.5 justify-center">
              <ShieldCheck className="h-3.5 w-3.5 text-[#166534]" />
              <span>Sessions are verified server-side and never stored in browser localStorage.</span>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
              7/11 Café · Customer Account
            </p>
            <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-0.5">
              Hello, {account.fullName}
            </h1>
            <p className="text-xs text-[#F5DCC0]/80 mt-0.5">
              {account.email} {account.phone ? `· ${account.phone}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D99A58]/40 bg-white/5 hover:bg-white/15 text-xs font-semibold text-[#FFF5E9] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar Nav */}
        <aside className="lg:col-span-3">
          <div className="cafe-card rounded-2xl p-2 space-y-1">
            {(
              [
                ['orders', 'Order History & Reorder', Clock],
                ['addresses', `Saved Addresses (${addresses.length})`, MapPin],
                ['favorites', `Favorites (${favorites.length})`, Heart],
                ['profile', 'Profile & Preferences', User],
                ['rewards', 'Loyalty & Rewards', Award],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left cursor-pointer transition-colors ${
                  tab === key
                    ? 'bg-[#652900] text-[#FFFFFF]'
                    : 'text-[#321508] hover:bg-[#F5DCC0]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Account Panel */}
        <div className="lg:col-span-9 space-y-5">
          {tab === 'orders' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xl text-[#321508]">Your Orders</h2>
                <Button variant="outline" size="sm" onClick={() => void loadOrders()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
                  Refresh
                </Button>
              </div>
              {loadingOrders ? (
                <p className="text-xs text-[#795548]">Loading your order history…</p>
              ) : orders.length === 0 ? (
                <EmptyState
                  title="No orders linked to this account yet"
                  description="Place a Dine-In or Takeaway order while signed in to view live order history and quick reorder here."
                  actionLabel="Explore Menu"
                  onAction={() => navigate('/menu/')}
                />
              ) : (
                orders.map((ord) => (
                  <div key={ord.id} className="cafe-card rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-base text-[#321508]">Order #{ord.orderNumber}</div>
                        <div className="text-xs text-[#795548]">
                          {formatIstTime(ord.placedAt)} · <span className="capitalize">{ord.channel.replace('_', '-')}</span>
                          {ord.pickupToken ? ` · Token ${ord.pickupToken}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={ord.status.toUpperCase()} tone={resolveOrderTone(ord.status)} />
                        <CurrencyFormatter paise={ord.netPayablePaise} className="font-bold text-base text-[#652900]" />
                      </div>
                    </div>
                    <div className="text-xs text-[#321508]/90 divide-y divide-[#E7CEB5]/60 border-y border-[#E7CEB5]/60 py-1">
                      {ord.items.map((it) => (
                        <div key={it.id} className="py-1.5 flex justify-between">
                          <span>
                            {it.quantity} × {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ''}
                          </span>
                          <CurrencyFormatter paise={it.lineSubtotalPaise} />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <AppLink
                        to={`/track-order/?token=${encodeURIComponent(ord.trackingToken)}`}
                        className="px-3.5 py-2 rounded-xl border border-[#E7CEB5] text-xs font-semibold text-[#321508] hover:bg-[#F5DCC0]"
                      >
                        Track Status
                      </AppLink>
                      <Button variant="primary" size="sm" onClick={() => void handleReorder(ord.id)}>
                        Reorder (Live Prices)
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {tab === 'addresses' && (
            <section className="space-y-5">
              <div className="cafe-card rounded-2xl p-5 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#321508] flex items-center gap-2">
                  <Plus className="h-4 w-4 text-[#652900]" />
                  <span>Add Saved Address</span>
                </h2>
                {addrError && (
                  <p className="p-2.5 rounded-xl bg-[#FEF2F2] text-xs text-[#B91C1C] border border-[#FECACA]">
                    {addrError}
                  </p>
                )}
                <form onSubmit={handleAddAddress} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2 flex gap-2">
                    {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setAddrLabel(lbl)}
                        className={`px-3.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                          addrLabel === lbl
                            ? 'bg-[#652900] text-white border-[#652900]'
                            : 'bg-white text-[#321508] border-[#E7CEB5]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <input required value={addrRecipient} onChange={(e) => setAddrRecipient(e.target.value)} placeholder="Recipient Name *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input required value={addrMobile} onChange={(e) => setAddrMobile(e.target.value)} placeholder="Mobile Number *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input required value={addrFlat} onChange={(e) => setAddrFlat(e.target.value)} placeholder="Flat / House No. *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input value={addrBuilding} onChange={(e) => setAddrBuilding(e.target.value)} placeholder="Building / Society" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input required value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} placeholder="Street / Road *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input value={addrLandmark} onChange={(e) => setAddrLandmark(e.target.value)} placeholder="Landmark" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input required value={addrArea} onChange={(e) => setAddrArea(e.target.value)} placeholder="Locality / Area *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input required pattern="\d{6}" value={addrPin} onChange={(e) => setAddrPin(e.target.value)} placeholder="6-Digit PIN Code (411045) *" className="px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <input value={addrInstructions} onChange={(e) => setAddrInstructions(e.target.value)} placeholder="Delivery Instructions (Optional)" className="sm:col-span-2 px-3 py-2 border border-[#E7CEB5] rounded-xl bg-white" />
                  <label className="sm:col-span-2 flex items-center gap-2 text-[#321508]">
                    <input type="checkbox" checked={addrDefault} onChange={(e) => setAddrDefault(e.target.checked)} className="accent-[#652900]" />
                    <span>Set as default address</span>
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit" variant="primary" size="md">
                      Save Address
                    </Button>
                  </div>
                </form>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((a) => (
                  <div key={a.id} className="cafe-card rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#652900]">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{a.label || 'Saved'}</span>
                        {a.isDefault && <StatusBadge label="Default" tone="success" />}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(a.id)}
                        className="text-[#795548] hover:text-[#B91C1C] p-1 cursor-pointer"
                        aria-label="Delete address"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="text-xs font-semibold text-[#321508]">
                      {a.recipientName} {a.mobileNumber ? `· ${a.mobileNumber}` : ''}
                    </div>
                    <p className="text-xs text-[#795548] leading-relaxed">{a.addressLine}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'favorites' && (
            <section className="space-y-4">
              <h2 className="font-display font-bold text-xl text-[#321508]">Saved Favorite Dishes</h2>
              {favorites.length === 0 ? (
                <EmptyState
                  title="No favorites yet"
                  description="Tap the heart icon on any dish page to save your go-to coffee, snacks, or Chinese plates."
                  actionLabel="Browse Menu"
                  onAction={() => navigate('/menu/')}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {favorites.map((fav) => (
                    <div key={fav.id} className="cafe-card rounded-2xl p-3.5 flex items-center gap-3">
                      <SafeImage
                        src={fav.primaryImageUrl}
                        alt={fav.productName}
                        className="h-16 w-16 rounded-xl object-cover bg-[#F5DCC0] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <AppLink
                          to={`/product/${fav.productSlug}`}
                          className="font-bold text-sm text-[#321508] hover:text-[#652900] truncate block"
                        >
                          {fav.productName}
                        </AppLink>
                        <div className="text-xs font-bold text-[#652900] mt-0.5">
                          {formatInr(fav.sellingPricePaise)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleFavorite(fav.productId)}
                        className="p-2 rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                        aria-label="Remove favorite"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'profile' && (
            <section className="cafe-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[#321508]">Personal Details &amp; Preferences</h2>
              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-md">
                <div>
                  <label className="block text-xs font-semibold text-[#321508] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-[#E7CEB5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#321508] mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-[#E7CEB5] rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#321508]">
                  <input
                    type="checkbox"
                    checked={editMarketing}
                    onChange={(e) => setEditMarketing(e.target.checked)}
                    className="accent-[#652900]"
                  />
                  <span>Receive café combo announcements &amp; seasonal offers</span>
                </label>
                <Button type="submit" variant="primary" size="md" leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                  Save Profile
                </Button>
              </form>
            </section>
          )}

          {tab === 'rewards' && (
            <section className="cafe-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#F5DCC0] text-[#652900] flex items-center justify-center">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl text-[#321508]">
                    7/11 Café Rewards &amp; Loyalty
                  </h2>
                  <p className="text-xs text-[#795548]">Integration Slot Ready — Planned for Upcoming Phase</p>
                </div>
              </div>
              <p className="text-sm text-[#321508]/85 leading-relaxed">
                Our loyalty points and wallet program is scheduled for a future release and is not yet live. We do not display placeholder or synthetic point balances. In the meantime, check our active combo savings and promotional codes!
              </p>
              <AppLink
                to="/offers/"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#652900] text-white text-xs font-semibold hover:bg-[#4E1F00]"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>View Active Offers &amp; Combos</span>
              </AppLink>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
