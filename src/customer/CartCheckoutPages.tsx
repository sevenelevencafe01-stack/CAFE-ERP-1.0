import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  ShoppingBag,
  Tag,
  Trash2,
  UtensilsCrossed,
  Package,
  Truck,
  ArrowRight,
  Banknote,
} from 'lucide-react';
import { useRouter } from '../lib/router';
import { apiRequest, formatInr } from '../lib/api';
import { useCart, type DeliveryCheckResult, type OrderChannel } from '../context/CartContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { trackCommerceEvent } from '../lib/seoAndAnalytics';
import type { DiningTablePublic, PublicServiceChannel } from './types';
import {
  Button,
  CurrencyFormatter,
  EmptyState,
  ErrorState,
  QuantitySelector,
  SafeImage,
  StatusBadge,
} from '../components/ui';

export function CartPage() {
  const { navigate } = useRouter();
  const {
    items,
    channel,
    couponCode,
    setCouponCode,
    updateQty,
    removeItem,
    quote,
    quoteLoading,
    quoteError,
    localSubtotalPaise,
    refreshQuote,
  } = useCart();
  const [couponInput, setCouponInput] = useState(couponCode);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => ws?.send(JSON.stringify({ type: 'subscribe', channel: 'public' }));
      ws.onmessage = (evt) => {
        if (typeof evt.data === 'string' && evt.data.includes('catalog:updated')) {
          void refreshQuote();
        }
      };
    } catch {
      // ignore ws errors
    }
    return () => ws?.close();
  }, [refreshQuote]);

  const priceChanged = Boolean(quote && quote.grossPaise + quote.addonsPaise !== localSubtotalPaise);

  if (items.length === 0) {
    return (
      <div className="bg-[#FFF5E9] min-h-[70vh] px-4 py-16 flex items-center justify-center">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Your Cart is Empty"
          description="Add freshly brewed café drinks, breakfast bites, wok Chinese, or aromatic biryani from our live digital menu."
          actionLabel="Browse Digital Menu"
          onAction={() => navigate('/menu/')}
        />
      </div>
    );
  }

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#D99A58] font-semibold">
              7/11 Café · Order Review
            </p>
            <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-0.5">
              Your Cart
            </h1>
          </div>
          <span className="px-3.5 py-1.5 rounded-full bg-[#4E1F00] border border-[#D99A58]/35 text-xs font-semibold text-[#FFF5E9] capitalize">
            {channel.replace('_', '-')}
          </span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Cart Items */}
        <div className="lg:col-span-7 space-y-3">
          {items.map((item) => {
            const addonsUnit = item.addons.reduce((s, a) => s + a.pricePaise, 0);
            const lineTotal = (item.unitPricePaise + addonsUnit) * item.quantity;
            return (
              <div
                key={item.lineKey}
                className="cafe-card rounded-2xl p-4 flex gap-3.5 items-center"
              >
                <SafeImage
                  src={item.imageUrl}
                  alt={item.productName}
                  className="h-20 w-20 rounded-xl object-cover bg-[#F5DCC0] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-sm sm:text-base text-[#321508] truncate">
                        {item.productName}
                      </h2>
                      {item.variantName && (
                        <p className="text-xs text-[#795548]">{item.variantName}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.lineKey)}
                      className="text-[#795548] hover:text-[#B91C1C] p-1.5 rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label={`Remove ${item.productName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {item.addons.length > 0 && (
                    <p className="text-xs text-[#795548] mt-1">
                      + {item.addons.map((a) => `${a.name} (${formatInr(a.pricePaise)})`).join(', ')}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p className="text-xs italic text-[#795548] mt-0.5">
                      Note: {item.specialInstructions}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <QuantitySelector
                      value={item.quantity}
                      itemName={item.productName}
                      onDecrement={() => updateQty(item.lineKey, item.quantity - 1)}
                      onIncrement={() => updateQty(item.lineKey, item.quantity + 1)}
                    />
                    <CurrencyFormatter
                      paise={lineTotal}
                      className="font-bold text-base text-[#652900]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Promo Code & Bill Summary */}
        <div className="lg:col-span-5">
          <div className="cafe-card rounded-2xl p-6 space-y-4 sticky top-24">
            <h2 className="font-display font-bold text-lg text-[#321508]">Promo &amp; Bill Summary</h2>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <label htmlFor="cart-coupon-input" className="sr-only">
                  Promo Code
                </label>
                <Tag
                  className="h-4 w-4 text-[#795548] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="cart-coupon-input"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter promo code"
                  className="w-full min-h-[42px] pl-10 pr-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                />
              </div>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setCouponCode(couponInput.trim());
                  void refreshQuote();
                }}
              >
                Apply
              </Button>
            </div>

            {quote?.couponError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
                {quote.couponError}
              </p>
            )}
            {quote?.appliedOffer && (
              <div className="flex items-center gap-2 text-xs text-[#166534] bg-[#ECFDF3] border border-[#BBF7D0] rounded-xl p-3 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-[#166534] shrink-0" aria-hidden="true" />
                <span>
                  {quote.appliedOffer.name} applied · You save {formatInr(quote.appliedOffer.discountPaise)}!
                </span>
              </div>
            )}
            {priceChanged && quote && (
              <div
                role="status"
                className="flex items-start gap-2 text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 font-medium"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Menu prices were updated since you added items ({formatInr(localSubtotalPaise)} →{' '}
                  <strong>{formatInr(quote.grossPaise + quote.addonsPaise)}</strong>). Live verified menu prices apply at checkout.
                </span>
              </div>
            )}
            {quoteError && (
              <ErrorState
                title="Price verification note"
                message={quoteError}
                onRetry={() => void refreshQuote()}
              />
            )}

            <div className="space-y-2.5 text-sm pt-2 border-t border-[#E7CEB5]">
              <div className="flex justify-between">
                <span className="text-[#795548]">Items Subtotal</span>
                <CurrencyFormatter
                  paise={quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise}
                  className="font-semibold text-[#321508]"
                />
              </div>
              {quote && quote.discountPaise > 0 && (
                <div className="flex justify-between text-[#166534] font-semibold">
                  <span>Promo Savings</span>
                  <span className="tabular-nums">
                    -<CurrencyFormatter paise={quote.discountPaise} />
                  </span>
                </div>
              )}
              {quote && quote.deliveryChargePaise > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#795548]">Delivery Charge</span>
                  <CurrencyFormatter paise={quote.deliveryChargePaise} />
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#795548]">{quote?.taxName || 'Tax (0%)'}</span>
                <CurrencyFormatter paise={quote?.taxPaise ?? 0} />
              </div>
              <div className="flex justify-between items-center text-base font-bold pt-3 border-t border-[#E7CEB5]">
                <span className="text-[#321508]">Total Payable</span>
                <CurrencyFormatter
                  paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                  className="text-xl text-[#652900]"
                />
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={quoteLoading}
              onClick={() => navigate('/checkout/')}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {quoteLoading ? 'Verifying Server Prices…' : 'Proceed to Checkout'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPage({
  channels,
  storeOpen,
}: {
  channels: PublicServiceChannel[];
  storeOpen: boolean;
}) {
  const { navigate, search } = useRouter();
  const {
    items,
    channel,
    setChannel,
    couponCode,
    tableId,
    tableQrToken,
    setTableSelection,
    setDeliveryInput,
    quote,
    localSubtotalPaise,
    clearCart,
    refreshQuote,
  } = useCart();

  const { account, token: customerToken, addresses } = useCustomerAuth();
  const [tables, setTables] = useState<DiningTablePublic[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<
    Array<{
      code: string;
      label: string;
      status: 'LIVE' | 'BLOCKED' | 'INTERFACE_ONLY';
      description: string;
      channels: string[];
    }>
  >([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [deliveryCheck, setDeliveryCheck] = useState<DeliveryCheckResult | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(`order-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  // Pre-fill signed-in customer details & default saved address
  useEffect(() => {
    if (account) {
      setCustomerName((prev) => prev || account.fullName);
      setCustomerPhone((prev) => prev || account.phone || '');
    }
    if (addresses.length > 0 && !addressLine) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      if (def) {
        setAddressLine(def.addressLine);
        setPinCode(def.pinCode);
        setAreaName(def.areaName || '');
        setLandmark(def.landmark || '');
      }
    }
  }, [account, addresses, addressLine]);

  useEffect(() => {
    trackCommerceEvent('begin_checkout', { channel, itemCount: items.length });
    void apiRequest<{ tables: DiningTablePublic[] }>('/api/v1/public/tables')
      .then((res) => setTables(res.tables))
      .catch(() => {});
    void apiRequest<{ methods: typeof paymentMethods }>(`/api/v1/public/payments/methods?channel=${channel}`)
      .then((res) => setPaymentMethods(res.methods || []))
      .catch(() => {});
  }, [channel, items.length]);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => ws?.send(JSON.stringify({ type: 'subscribe', channel: 'public' }));
      ws.onmessage = (evt) => {
        if (typeof evt.data === 'string' && evt.data.includes('catalog:updated')) {
          void refreshQuote();
        }
      };
    } catch {
      // ignore ws errors
    }
    return () => ws?.close();
  }, [refreshQuote]);

  const checkoutPriceChanged = Boolean(quote && quote.grossPaise + quote.addonsPaise !== localSubtotalPaise);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const qrToken = params.get('table');
    if (qrToken) {
      setChannel('dine_in');
      void apiRequest<{ table: DiningTablePublic }>(`/api/v1/public/tables/verify/${encodeURIComponent(qrToken)}`)
        .then((res) => setTableSelection(res.table.id, qrToken))
        .catch(() => {});
    }
  }, [search, setChannel, setTableSelection]);

  const activeChannel = channels.find((c) => c.channel === channel);
  const channelEnabled = storeOpen && (activeChannel ? activeChannel.isEnabled : channel !== 'delivery');

  const paymentLabel =
    channel === 'delivery'
      ? 'Cash on Delivery (COD)'
      : channel === 'dine_in'
        ? 'Pay at Billing Counter'
        : 'Pay at Pickup Counter';

  const handleCheckDelivery = async () => {
    setCheckingDelivery(true);
    setSubmitError(null);
    try {
      const result = await apiRequest<DeliveryCheckResult>('/api/v1/public/delivery/check', {
        method: 'POST',
        body: {
          pinCode: pinCode.trim() || undefined,
          areaName: areaName.trim() || undefined,
          latitude: lat,
          longitude: lng,
          subtotalPaise: quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise,
        },
      });
      setDeliveryCheck(result);
      setDeliveryInput({
        pinCode: pinCode.trim() || undefined,
        areaName: areaName.trim() || undefined,
        latitude: lat,
        longitude: lng,
      });
      void refreshQuote();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to check delivery availability.');
    } finally {
      setCheckingDelivery(false);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setSubmitError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
      },
      () => setSubmitError('Unable to read GPS location. Please enter your PIN code and area.'),
    );
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!channelEnabled) {
      setSubmitError(activeChannel?.closureMessage || 'Selected ordering channel is currently disabled.');
      return;
    }
    if (channel === 'dine_in' && !tableId && !tableQrToken) {
      setSubmitError('Please select your dining table before placing a Dine-In order.');
      return;
    }
    if (channel !== 'dine_in' && (!customerName.trim() || !customerPhone.trim())) {
      setSubmitError('Please enter your name and mobile number.');
      return;
    }
    if (channel === 'delivery' && (!addressLine.trim() || !pinCode.trim())) {
      setSubmitError('Please enter your full delivery address and PIN code.');
      return;
    }

    setSubmitting(true);
    try {
      let orderSource = 'website';
      try {
        const storedSrc = sessionStorage.getItem('seven_eleven_order_source');
        if (storedSrc) orderSource = storedSrc;
        else if (window.matchMedia('(display-mode: standalone)').matches) orderSource = 'pwa';
      } catch {
        // ignore
      }
      const reqHeaders: Record<string, string> = {
        'Idempotency-Key': idempotencyKeyRef.current,
      };
      if (customerToken) {
        reqHeaders.Authorization = `Bearer ${customerToken}`;
      }
      const res = await apiRequest<{
        order: {
          id: number;
          orderNumber: string;
          trackingToken: string;
          channel: string;
          status: string;
          paymentStatus: string;
          paymentMethodLabel: string;
          pickupToken: string | null;
          netPayablePaise: number;
          placedAt: string;
        };
      }>('/api/v1/public/orders', {
        method: 'POST',
        headers: reqHeaders,
        body: {
          channel,
          orderSource,
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? undefined,
            quantity: i.quantity,
            addonIds: i.addons.map((a) => a.addonId),
            specialInstructions: i.specialInstructions || undefined,
          })),
          couponCode: couponCode.trim() || undefined,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          tableId: channel === 'dine_in' ? tableId : null,
          tableQrToken: channel === 'dine_in' ? tableQrToken : null,
          deliveryAddress:
            channel === 'delivery'
              ? {
                  addressLine: addressLine.trim(),
                  landmark: landmark.trim() || undefined,
                  pinCode: pinCode.trim(),
                  areaName: areaName.trim() || undefined,
                  latitude: lat,
                  longitude: lng,
                }
              : null,
          specialInstructions: specialInstructions.trim() || undefined,
        },
      });

      trackCommerceEvent('purchase', {
        orderNumber: res.order.orderNumber,
        channel: res.order.channel,
        valueInr: Number((res.order.netPayablePaise / 100).toFixed(2)),
      });
      try {
        sessionStorage.setItem('seven_eleven_last_order', JSON.stringify(res.order));
      } catch {
        // ignore
      }
      clearCart();
      navigate(`/order-confirmation/?token=${encodeURIComponent(res.order.trackingToken)}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-[#FFF5E9] min-h-[70vh] px-4 py-16 flex items-center justify-center">
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No Items in Cart"
          description="Add dishes from our digital menu before proceeding to checkout."
          actionLabel="Go to Menu"
          onAction={() => navigate('/menu/')}
        />
      </div>
    );
  }

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#D99A58] font-semibold">
            7/11 Café · Baner, Pune
          </p>
          <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-0.5">
            Checkout
          </h1>
        </div>
      </div>

      <form
        onSubmit={handlePlaceOrder}
        className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-7"
      >
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Ordering Mode */}
          <section className="cafe-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display font-bold text-lg text-[#321508] mb-3.5">
              1. Ordering Mode
            </h2>
            <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Ordering mode">
              {(
                [
                  { id: 'dine_in', label: 'Dine-In', icon: UtensilsCrossed },
                  { id: 'takeaway', label: 'Takeaway', icon: Package },
                  { id: 'delivery', label: 'Delivery', icon: Truck },
                ] as Array<{ id: OrderChannel; label: string; icon: React.ComponentType<{ className?: string }> }>
              ).map(({ id, label, icon: Icon }) => {
                const chInfo = channels.find((c) => c.channel === id);
                const enabled = storeOpen && (chInfo ? chInfo.isEnabled : id !== 'delivery');
                const selected = channel === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setChannel(id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#652900] bg-[#F5DCC0] ring-1 ring-[#652900]'
                        : 'border-[#E7CEB5] bg-[#FFFFFF] hover:bg-[#FFF5E9]'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#652900] mb-1.5" aria-hidden="true" />
                    <div className="font-bold text-sm text-[#321508]">{label}</div>
                    <div className="mt-1">
                      <StatusBadge
                        label={enabled ? 'Available' : 'Off'}
                        tone={enabled ? 'success' : 'error'}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {!channelEnabled && (
              <div
                role="alert"
                className="mt-4 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-medium flex items-start gap-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {activeChannel?.closureMessage ||
                    'This ordering channel is currently disabled by store management. Please switch to an active mode.'}
                </span>
              </div>
            )}
          </section>

          {/* 2. Guest / Table / Address */}
          <section className="cafe-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#321508]">
              2.{' '}
              {channel === 'dine_in'
                ? 'Table & Guest Details'
                : channel === 'takeaway'
                  ? 'Pickup Contact'
                  : 'Delivery Address'}
            </h2>

            {channel === 'dine_in' && (
              <div>
                <label htmlFor="checkout-table" className="block text-xs font-semibold text-[#321508] mb-1.5">
                  Select Dining Table <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="checkout-table"
                  value={tableId ?? ''}
                  onChange={(e) => setTableSelection(e.target.value ? Number(e.target.value) : null, null)}
                  required
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                >
                  <option value="">Choose your table…</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name} ({t.capacity} seats{t.area ? ` · ${t.area}` : ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#321508] mb-1.5">
                  Full Name {channel !== 'dine_in' ? <span className="text-[#B91C1C]">*</span> : '(Optional)'}
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required={channel !== 'dine_in'}
                  placeholder="Your name"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                />
              </div>
              <div>
                <label htmlFor="checkout-phone" className="block text-xs font-semibold text-[#321508] mb-1.5">
                  Mobile Number {channel !== 'dine_in' ? <span className="text-[#B91C1C]">*</span> : '(Optional)'}
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required={channel !== 'dine_in'}
                  placeholder="+91 9XXXXXXXXX"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                />
              </div>
            </div>

            {channel === 'delivery' && (
              <div className="space-y-3 pt-2 border-t border-[#E7CEB5]">
                {addresses.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#652900]">
                      Use a Saved Address
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {addresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setAddressLine(addr.addressLine);
                            setPinCode(addr.pinCode);
                            setAreaName(addr.areaName || '');
                            setLandmark(addr.landmark || '');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] hover:border-[#652900] text-xs font-semibold text-[#321508] cursor-pointer"
                        >
                          {addr.label || 'Saved'} · {addr.pinCode}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#321508] mb-1.5">
                    Full Street Address / Flat / Building <span className="text-[#B91C1C]">*</span>
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={2}
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    required
                    placeholder="Flat no., Building name, Street, Baner, Pune"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="checkout-pin" className="block text-xs font-semibold text-[#321508] mb-1.5">
                      PIN Code <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="checkout-pin"
                      type="text"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      required
                      placeholder="411045"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-area" className="block text-xs font-semibold text-[#321508] mb-1.5">
                      Area / Locality
                    </label>
                    <input
                      id="checkout-area"
                      type="text"
                      value={areaName}
                      onChange={(e) => setAreaName(e.target.value)}
                      placeholder="Baner"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-landmark" className="block text-xs font-semibold text-[#321508] mb-1.5">
                      Landmark
                    </label>
                    <input
                      id="checkout-landmark"
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Ganraj Mangal Karyalaya"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUseGps}
                    leftIcon={<MapPin className="h-3.5 w-3.5 text-[#652900]" />}
                  >
                    {lat != null ? `GPS: ${lat}, ${lng}` : 'Use Current GPS (Optional)'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={checkingDelivery}
                    onClick={() => void handleCheckDelivery()}
                  >
                    {checkingDelivery ? 'Checking…' : 'Check Delivery Availability'}
                  </Button>
                </div>

                {deliveryCheck && (
                  <div
                    className={`p-3 rounded-xl text-xs border font-medium ${
                      deliveryCheck.serviceable
                        ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#166534]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    }`}
                  >
                    {deliveryCheck.serviceable ? (
                      <span>
                        Serviceable zone: <strong>{deliveryCheck.zoneName}</strong> · Delivery fee:{' '}
                        <strong>{formatInr(deliveryCheck.deliveryChargePaise ?? 0)}</strong>
                        {deliveryCheck.distanceKm != null &&
                          ` (${deliveryCheck.distanceKm.toFixed(1)} km straight-line)`}
                      </span>
                    ) : (
                      <span>{deliveryCheck.reason || 'Delivery is not available for this location.'}</span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="checkout-notes" className="block text-xs font-semibold text-[#321508] mb-1.5">
                Kitchen / Serving Instructions (Optional)
              </label>
              <input
                id="checkout-notes"
                type="text"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="Any special preparation or serving notes…"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508] focus:outline-none focus:border-[#652900]"
              />
            </div>
          </section>

          {/* 3. Payment Method (Honest Live Settlement & Gateway Readiness) */}
          <section className="cafe-card rounded-2xl p-5 sm:p-6 space-y-3">
            <h2 className="font-display font-bold text-lg text-[#321508]">
              3. Payment Method
            </h2>
            <div className="p-4 rounded-xl bg-[#F5DCC0] border border-[#D99A58]/60 flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#652900] text-[#FFF5E9] flex items-center justify-center shrink-0">
                <Banknote className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="text-sm">
                <div className="font-bold text-[#321508] flex items-center gap-2">
                  <span>{paymentLabel}</span>
                  <CheckCircle2 className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                </div>
                <p className="text-xs text-[#795548] mt-1 leading-relaxed">
                  No online payment is charged here. Settle offline via Cash or Counter UPI directly at Seven Eleven Café &amp; Chinese.
                </p>
              </div>
            </div>
            {paymentMethods.filter((m) => m.status !== 'LIVE').length > 0 && (
              <div className="space-y-1.5 pt-1">
                {paymentMethods
                  .filter((m) => m.status !== 'LIVE')
                  .map((m) => (
                    <div
                      key={m.code}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-xs text-[#795548]"
                    >
                      <span>{m.label}</span>
                      <span className="font-semibold text-[11px] uppercase">
                        {m.status === 'INTERFACE_ONLY' ? 'Online Gateway Not Active Yet' : 'Blocked (Delivery Off)'}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Summary Panel */}
        <div className="lg:col-span-5">
          <div className="espresso-chrome text-[#FFF5E9] rounded-2xl p-6 space-y-4 sticky top-24 border border-[#D99A58]/25 shadow-lg">
            <h2 className="font-display font-bold text-lg text-[#F2C98A]">
              Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} items)
            </h2>

            <div className="divide-y divide-white/10 max-h-60 overflow-y-auto pr-1">
              {items.map((item) => {
                const addonsUnit = item.addons.reduce((s, a) => s + a.pricePaise, 0);
                return (
                  <div key={item.lineKey} className="py-2.5 flex justify-between text-xs gap-2">
                    <span className="text-[#FFF5E9]">
                      <strong className="text-[#F2C98A]">{item.quantity} ×</strong> {item.productName}
                      {item.variantName ? ` (${item.variantName})` : ''}
                    </span>
                    <CurrencyFormatter
                      paise={(item.unitPricePaise + addonsUnit) * item.quantity}
                      className="font-bold shrink-0 text-[#FFFFFF]"
                    />
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 text-sm pt-3 border-t border-white/15">
              <div className="flex justify-between text-[#F5DCC0]">
                <span>Subtotal</span>
                <CurrencyFormatter
                  paise={quote ? quote.grossPaise + quote.addonsPaise : localSubtotalPaise}
                  className="font-semibold text-[#FFFFFF]"
                />
              </div>
              {quote && quote.discountPaise > 0 && (
                <div className="flex justify-between text-[#86EFAC]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -<CurrencyFormatter paise={quote.discountPaise} />
                  </span>
                </div>
              )}
              {quote && quote.deliveryChargePaise > 0 && (
                <div className="flex justify-between text-[#F5DCC0]">
                  <span>Delivery Charge</span>
                  <CurrencyFormatter paise={quote.deliveryChargePaise} />
                </div>
              )}
              <div className="flex justify-between text-[#F5DCC0]">
                <span>{quote?.taxName || 'Tax (0%)'}</span>
                <CurrencyFormatter paise={quote?.taxPaise ?? 0} />
              </div>
              <div className="flex justify-between items-center text-base font-bold pt-3 border-t border-white/15">
                <span className="text-[#FFF5E9]">Net Payable</span>
                <CurrencyFormatter
                  paise={quote ? quote.netPayablePaise : localSubtotalPaise}
                  className="text-xl text-[#F2C98A]"
                />
              </div>
            </div>

            {checkoutPriceChanged && quote && (
              <div
                role="status"
                className="p-3 rounded-xl bg-[#FFFBEB]/15 border border-[#F2C98A]/50 text-xs text-[#F2C98A]"
              >
                Live menu prices updated ({formatInr(localSubtotalPaise)} →{' '}
                <strong>{formatInr(quote.grossPaise + quote.addonsPaise)}</strong>). Verified server total applies.
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#7F1D1D]/60 border border-[#FCA5A5]/40 text-xs text-[#FEE2E2]"
              >
                {submitError}
              </div>
            )}

            <Button
              type="submit"
              variant="creamGold"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!channelEnabled}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {submitting ? 'Confirming Order…' : `Place ${channel.replace('_', '-')} Order`}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
