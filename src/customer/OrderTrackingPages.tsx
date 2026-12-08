import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  Printer,
  RefreshCw,
  Search,
  ChefHat,
  ArrowRight,
} from 'lucide-react';
import { AppLink, useRouter } from '../lib/router';
import { apiRequest, formatIstTime } from '../lib/api';
import {
  Button,
  CurrencyFormatter,
  ErrorState,
  LoadingSkeleton,
  OrderStatusTimeline,
  StatusBadge,
  resolveOrderTone,
} from '../components/ui';

interface TrackedOrder {
  orderNumber: string;
  trackingToken: string;
  channel: string;
  status: string;
  paymentStatus: string;
  paymentMethodLabel: string;
  pickupToken: string | null;
  table: { code: string; name: string } | null;
  grossPaise: number;
  addonsPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  taxPaise: number;
  netPayablePaise: number;
  paidPaise: number;
  specialInstructions: string | null;
  placedAt: string;
  items: Array<{
    id: number;
    productName: string;
    variantName: string | null;
    quantity: number;
    unitPricePaise: number;
    lineSubtotalPaise: number;
    addons: Array<{ addonName: string; pricePaise: number }>;
  }>;
  history: Array<{ fromStatus: string | null; toStatus: string; note: string | null; changedAt: string }>;
}

export function OrderConfirmationPage() {
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const token = params.get('token') || '';
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let targetToken = token;
    if (!targetToken) {
      try {
        const saved = sessionStorage.getItem('seven_eleven_last_order');
        if (saved) targetToken = JSON.parse(saved).trackingToken || '';
      } catch {
        // ignore
      }
    }
    if (!targetToken) {
      setLoading(false);
      setError('No order confirmation token found.');
      return;
    }
    void apiRequest<{ order: TrackedOrder }>(`/api/v1/public/order-tracking/${encodeURIComponent(targetToken)}`)
      .then((res) => setOrder(res.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load order confirmation.'))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="bg-[#FFF5E9] min-h-[70vh] max-w-3xl mx-auto px-4 py-12">
        <LoadingSkeleton variant="rows" count={4} />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="bg-[#FFF5E9] min-h-[70vh] max-w-2xl mx-auto px-4 py-16 space-y-5">
        <ErrorState
          title="Order Confirmation Unavailable"
          message={error || 'Order not found.'}
        />
        <div className="text-center">
          <Button variant="primary" size="md" onClick={() => navigate('/menu/')}>
            Back to Menu
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="cafe-card rounded-2xl overflow-hidden shadow-md">
          {/* Espresso Confirmation Banner */}
          <div className="relative espresso-chrome text-[#FFF5E9] p-6 sm:p-8 overflow-hidden">
            <img
              src="/assets/images/hero/hero-3.webp"
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-20"
            />
            <div className="relative z-10 flex items-start gap-4">
              <div className="h-12 w-12 rounded-2xl bg-[#166534] text-[#FFFFFF] flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">
                  Order Confirmed · Sent to Kitchen
                </p>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#FFFFFF] mt-0.5">
                  Order #{order.orderNumber}
                </h1>
                <p className="text-xs text-[#F5DCC0] mt-1">
                  {formatIstTime(order.placedAt)} ·{' '}
                  <strong className="capitalize text-[#F2C98A]">{order.channel.replace('_', '-')}</strong>
                  {order.table ? ` · Table ${order.table.code}` : ''}
                  {order.pickupToken ? ` · Pickup Token: ${order.pickupToken}` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="p-4 rounded-xl bg-[#F5DCC0] border border-[#D99A58]/50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm text-[#321508]">
                  Settlement: {order.paymentMethodLabel}
                </div>
                <div className="mt-1">
                  <StatusBadge
                    label={`Payment: ${order.paymentStatus.toUpperCase()}`}
                    tone={resolveOrderTone(order.paymentStatus)}
                  />
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-[#795548] font-semibold">
                  Net Payable
                </div>
                <CurrencyFormatter
                  paise={order.netPayablePaise}
                  className="font-bold text-xl text-[#652900]"
                />
              </div>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#652900] mb-2.5">
                Ordered Items
              </h2>
              <div className="divide-y divide-[#E7CEB5] border-y border-[#E7CEB5]">
                {order.items.map((item) => (
                  <div key={item.id} className="py-2.5 flex justify-between text-sm gap-4">
                    <div>
                      <span className="font-semibold text-[#321508]">
                        {item.quantity} × {item.productName}
                        {item.variantName ? ` (${item.variantName})` : ''}
                      </span>
                      {item.addons.length > 0 && (
                        <div className="text-xs text-[#795548]">
                          + {item.addons.map((a) => a.addonName).join(', ')}
                        </div>
                      )}
                    </div>
                    <CurrencyFormatter
                      paise={item.lineSubtotalPaise}
                      className="font-semibold text-[#321508]"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1 text-sm">
                {order.discountPaise > 0 && (
                  <div className="flex justify-between text-[#166534] font-semibold">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -<CurrencyFormatter paise={order.discountPaise} />
                    </span>
                  </div>
                )}
                {order.deliveryChargePaise > 0 && (
                  <div className="flex justify-between text-[#795548]">
                    <span>Delivery Charge</span>
                    <CurrencyFormatter paise={order.deliveryChargePaise} />
                  </div>
                )}
                {order.taxPaise > 0 && (
                  <div className="flex justify-between text-[#795548]">
                    <span>Tax</span>
                    <CurrencyFormatter paise={order.taxPaise} />
                  </div>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#795548]">
                Tracking Token:{' '}
                <code className="font-mono font-bold text-[#321508] select-all">{order.trackingToken}</code>
              </span>
            </div>

            <div className="flex flex-wrap gap-3 no-print">
              <AppLink
                to={`/track-order/?token=${encodeURIComponent(order.trackingToken)}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#652900] text-[#FFFFFF] text-sm font-semibold hover:bg-[#4E1F00]"
              >
                <span>Track Live Status</span>
                <ArrowRight className="h-4 w-4" />
              </AppLink>
              <Button
                variant="outline"
                size="md"
                onClick={() => window.print()}
                leftIcon={<Printer className="h-4 w-4" />}
              >
                Print Receipt
              </Button>
              <Button variant="secondary" size="md" onClick={() => navigate('/menu/')}>
                Order More
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TrackOrderPage() {
  const { search, navigate } = useRouter();
  const initialToken = new URLSearchParams(search).get('token') || '';
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [activeToken, setActiveToken] = useState(initialToken);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrder = useCallback(async (tok: string) => {
    if (!tok) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: TrackedOrder }>(
        `/api/v1/public/order-tracking/${encodeURIComponent(tok)}`,
      );
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeToken) return;
    void fetchOrder(activeToken);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', channel: `order:${activeToken}` }));
      };
      ws.onmessage = () => {
        void fetchOrder(activeToken);
      };
    } catch {
      // fallback polling
    }

    const poll = setInterval(() => void fetchOrder(activeToken), 15000);
    return () => {
      clearInterval(poll);
      ws?.close();
    };
  }, [activeToken, fetchOrder]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    setActiveToken(cleaned);
    navigate(`/track-order/?token=${encodeURIComponent(cleaned)}`, { replace: true });
  };

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#D99A58] font-semibold">
            Real-Time Kitchen Status
          </p>
          <h1 className="font-display italic font-bold text-3xl text-[#F2C98A] mt-0.5">
            Track Your Order
          </h1>
          <p className="text-xs sm:text-sm text-[#F5DCC0]/85 mt-1">
            Enter your tracking token to follow live preparation at Seven Eleven Café &amp; Chinese.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-7 space-y-6">
        <form onSubmit={handleLookup} className="flex gap-2">
          <div className="relative flex-1">
            <label htmlFor="track-token-input" className="sr-only">
              Order tracking token
            </label>
            <Search
              className="h-4 w-4 text-[#795548] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="track-token-input"
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste your order tracking token…"
              className="w-full min-h-[44px] pl-11 pr-4 py-2.5 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl font-mono text-[#321508] focus:outline-none focus:border-[#652900]"
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            Track
          </Button>
        </form>

        {error && (
          <ErrorState
            title="Unable to locate order"
            message={error}
            onRetry={activeToken ? () => void fetchOrder(activeToken) : undefined}
          />
        )}

        {loading && !order && <LoadingSkeleton variant="rows" count={3} />}

        {order && (
          <div className="cafe-card rounded-2xl overflow-hidden shadow-md">
            <div className="relative h-36 sm:h-44 bg-[#321508] text-[#FFF5E9] flex items-end p-5 sm:p-6 overflow-hidden">
              <img
                src="/assets/images/hero/hero-2.webp"
                alt="Freshly Prepared Kitchen"
                className="absolute inset-0 w-full h-full object-cover opacity-45"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#240E05] via-[#321508]/60 to-transparent" />
              <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#D99A58] text-[#321508] text-[10px] font-bold uppercase tracking-wider mb-1">
                    {order.channel.replace('_', '-')}
                    {order.table ? ` · Table ${order.table.code}` : ''}
                    {order.pickupToken ? ` · Token ${order.pickupToken}` : ''}
                  </span>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#FFFFFF]">
                    Order #{order.orderNumber}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchOrder(activeToken)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sync Live</span>
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              <OrderStatusTimeline status={order.status} />

              {/* Status Callout */}
              <div className="p-4 rounded-xl bg-[#F5DCC0] border border-[#D99A58]/50 flex flex-wrap items-center gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-[#652900] text-[#FFF5E9] flex items-center justify-center shrink-0">
                  <ChefHat className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#321508] capitalize">
                      {order.status.replace(/_/g, ' ')}
                    </span>
                    <StatusBadge
                      label={order.paymentStatus.toUpperCase()}
                      tone={resolveOrderTone(order.paymentStatus)}
                    />
                  </div>
                  <p className="text-xs text-[#795548] mt-0.5">
                    {order.status === 'preparing'
                      ? 'Our chef is preparing your food fresh on the wok & café bar.'
                      : order.status === 'ready'
                        ? 'Your order is hot and ready for table service or counter pickup!'
                        : order.status === 'completed'
                          ? 'Thank you for dining with Seven Eleven Café & Chinese!'
                          : 'Order received at Seven Eleven Café & Chinese, Baner.'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-[#795548]">Net Payable</div>
                  <CurrencyFormatter
                    paise={order.netPayablePaise}
                    className="font-bold text-base text-[#652900]"
                  />
                </div>
              </div>

              {/* Order Items */}
              <div className="space-y-2 border-t border-[#E7CEB5] pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#652900]">
                  Order Summary
                </h3>
                {order.items.map((it) => (
                  <div key={it.id} className="flex justify-between text-xs text-[#321508]">
                    <span>
                      <strong>{it.quantity} ×</strong> {it.productName}
                      {it.variantName ? ` (${it.variantName})` : ''}
                    </span>
                    <CurrencyFormatter paise={it.lineSubtotalPaise} className="font-semibold" />
                  </div>
                ))}
              </div>

              {order.history.length > 0 && (
                <div className="pt-4 border-t border-[#E7CEB5]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#652900] mb-2.5">
                    Kitchen Timeline
                  </h3>
                  <ul className="space-y-2">
                    {order.history.map((h, i) => (
                      <li key={i} className="flex items-center justify-between text-xs text-[#321508] gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <Clock className="h-3.5 w-3.5 text-[#A65B26] shrink-0" aria-hidden="true" />
                          <strong className="uppercase">{h.toStatus.replace(/_/g, ' ')}</strong>
                          {h.note && <span className="text-[#795548] truncate">— {h.note}</span>}
                        </span>
                        <span className="text-[#795548] tabular-nums shrink-0">{formatIstTime(h.changedAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
