import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  AlertTriangle,
  IndianRupee,
  ShoppingBag,
  Clock,
  Wallet,
  Store,
  Boxes,
  TrendingUp,
} from 'lucide-react';
import { apiRequest, formatInr, formatIstTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  ChartContainer,
  CurrencyFormatter,
  ErrorState,
  KpiCard,
  LoadingSkeleton,
  StatusBadge,
  Tabs,
  resolveOrderTone,
} from '../components/ui';

interface DashboardData {
  kpis: {
    totalOrders: number;
    newOrders: number;
    preparingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    dineInCount: number;
    takeawayCount: number;
    deliveryCount: number;
    placedOrderValuePaise: number;
    netSalesPaise: number;
    actualCollectionsPaise: number;
    unpaidBalancePaise: number;
    cashCollectionsPaise: number;
    manualUpiCollectionsPaise: number;
    totalRefundsPaise: number;
    purchaseValuePaise: number;
    stockValuePaise: number;
    lowStockCount: number;
    wastageValuePaise: number;
  };
  lowStockItems: Array<{
    id: number;
    name: string;
    currentStockQty: number;
    reorderLevelQty: number;
  }>;
  topProducts: Array<{ name: string; quantity: number; revenuePaise: number }>;
  recentOrders: Array<{
    id: number;
    orderNumber: string;
    channel: string;
    status: string;
    paymentStatus: string;
    netPayablePaise: number;
    placedAt: string;
  }>;
}

export function DashboardModule({
  onOpenOrder,
}: {
  onOpenOrder?: (orderId: number) => void;
}) {
  const { staff } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [channel, setChannel] = useState('all');
  const [days, setDays] = useState('30');
  const [chartTab, setChartTab] = useState<'sales' | 'orders' | 'collections'>('sales');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = new Date(Date.now() - Number(days) * 86400000).toISOString();
      const qs = new URLSearchParams({ from });
      if (channel !== 'all') qs.set('channel', channel);
      const res = await apiRequest<DashboardData>(`/api/v1/admin/dashboard?${qs.toString()}`, {
        auth: true,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [channel, days]);

  useEffect(() => {
    void load();
  }, [load]);

  const k = data?.kpis;
  const totalChannelOrders = Math.max(
    1,
    (k?.dineInCount ?? 0) + (k?.takeawayCount ?? 0) + (k?.deliveryCount ?? 0),
  );
  const dineInPct = Math.round(((k?.dineInCount ?? 0) / totalChannelOrders) * 100);
  const takeawayPct = Math.round(((k?.takeawayCount ?? 0) / totalChannelOrders) * 100);
  const deliveryPct = Math.max(0, 100 - dineInPct - takeawayPct);

  const firstName = (staff?.displayName || staff?.email || 'Admin').split(/[\s@]/)[0];

  const analyticsPoints = (() => {
    if (!data || data.recentOrders.length === 0) return [10, 10, 10, 10, 10, 10, 10];
    const buckets = [0, 0, 0, 0, 0, 0, 0];
    data.recentOrders.forEach((o, idx) => {
      const b = idx % 7;
      if (chartTab === 'orders') buckets[b] += 1;
      else if (chartTab === 'collections') buckets[b] += o.paymentStatus === 'paid' ? o.netPayablePaise : 0;
      else buckets[b] += o.netPayablePaise;
    });
    const maxV = Math.max(1, ...buckets);
    return buckets.map((v) => Math.max(12, Math.round((v / maxV) * 88)));
  })();

  const svgPath = (() => {
    const coords = analyticsPoints.map((y, i) => ({
      x: Math.round((i / (analyticsPoints.length - 1)) * 420),
      y: 110 - y,
    }));
    const line = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const area = `${line} L 420 115 L 0 115 Z`;
    return { line, area, coords };
  })();

  const radius = 44;
  const circ = 2 * Math.PI * radius;
  const dineArc = (dineInPct / 100) * circ;
  const takeArc = (takeawayPct / 100) * circ;
  const delArc = (deliveryPct / 100) * circ;

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#321508]">
            Welcome back, {firstName}
          </h1>
          <p className="text-xs text-[#795548] mt-0.5">
            Live PostgreSQL ERP metrics · Baner Flagship · Placed value, net sales &amp; manual collections tracked separately
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
          >
            <option value="1">Last 24 Hours</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </select>
          <select
            aria-label="Order channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
          >
            <option value="all">All Channels</option>
            <option value="dine_in">Dine-In</option>
            <option value="takeaway">Takeaway</option>
            <option value="delivery">Delivery</option>
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void load()}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Sync
          </Button>
        </div>
      </div>

      {error && <ErrorState title="Dashboard Load Failed" message={error} onRetry={() => void load()} />}

      {loading && !k && <LoadingSkeleton variant="kpis" count={4} />}

      {k && (
        <>
          {/* 4 Enterprise KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              icon={<IndianRupee className="h-4 w-4 text-[#652900]" />}
              label="Completed Net Sales"
              value={formatInr(k.netSalesPaise)}
              subtext={`${k.completedOrders} completed · ${k.cancelledOrders} cancelled`}
              sparkPoints={analyticsPoints}
              sparkStroke="#A65B26"
            />
            <KpiCard
              icon={<ShoppingBag className="h-4 w-4 text-[#652900]" />}
              label="Placed Order Value"
              value={formatInr(k.placedOrderValuePaise)}
              subtext={`${k.totalOrders} total orders in range`}
              sparkStroke="#D99A58"
            />
            <KpiCard
              icon={<Wallet className="h-4 w-4 text-[#166534]" />}
              label="Actual Collections"
              value={formatInr(k.actualCollectionsPaise)}
              subtext={`Cash ${formatInr(k.cashCollectionsPaise)} · UPI ${formatInr(k.manualUpiCollectionsPaise)}`}
              tone="success"
            />
            <KpiCard
              icon={<Clock className="h-4 w-4 text-[#B45309]" />}
              label="Active Kitchen / Unpaid"
              value={`${k.newOrders + k.preparingOrders} Active`}
              subtext={`Unpaid balance: ${formatInr(k.unpaidBalancePaise)}`}
              tone={k.unpaidBalancePaise > 0 ? 'warning' : 'default'}
            />
          </div>

          {/* Analytics Row: Area Chart + Channel Mix Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <ChartContainer
              className="lg:col-span-8"
              title="Sales & Order Analytics"
              subtitle="Live breakdown across recent order stream"
              action={
                <Tabs
                  ariaLabel="Chart metric"
                  active={chartTab}
                  onChange={setChartTab}
                  tabs={[
                    { id: 'sales', label: 'Sales' },
                    { id: 'orders', label: 'Orders' },
                    { id: 'collections', label: 'Collected' },
                  ]}
                />
              }
            >
              <div className="bg-[#FFF5E9]/50 rounded-xl border border-[#E7CEB5] p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#795548] mb-2">
                  <TrendingUp className="h-3.5 w-3.5 text-[#A65B26]" aria-hidden="true" />
                  <span>
                    Showing live{' '}
                    {chartTab === 'orders'
                      ? 'order count distribution'
                      : chartTab === 'collections'
                        ? 'collected payment buckets'
                        : 'order value buckets'}
                  </span>
                </div>
                <svg viewBox="0 0 420 120" className="w-full h-44 overflow-visible" role="img" aria-label="Sales analytics chart">
                  <defs>
                    <linearGradient id="caramelFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#A65B26" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#FFF5E9" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[25, 55, 85].map((y) => (
                    <line key={y} x1="0" y1={y} x2="420" y2={y} stroke="#E7CEB5" strokeDasharray="3 3" />
                  ))}
                  <path d={svgPath.area} fill="url(#caramelFill)" />
                  <path
                    d={svgPath.line}
                    fill="none"
                    stroke="#652900"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {svgPath.coords.map((pt, i) => (
                    <circle key={i} cx={pt.x} cy={pt.y} r="3.5" fill="#FFFFFF" stroke="#652900" strokeWidth="2" />
                  ))}
                </svg>
              </div>
            </ChartContainer>

            <ChartContainer
              className="lg:col-span-4 flex flex-col justify-between"
              title="Orders by Channel"
              subtitle="Dine-In, Takeaway & Delivery mix"
            >
              <div className="flex items-center justify-center my-4">
                <div className="relative h-32 w-32">
                  <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90" role="img" aria-label="Orders by channel donut">
                    <circle cx="55" cy="55" r={radius} fill="none" stroke="#F5DCC0" strokeWidth="14" />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#652900"
                      strokeWidth="14"
                      strokeDasharray={`${dineArc} ${circ}`}
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#A65B26"
                      strokeWidth="14"
                      strokeDasharray={`${takeArc} ${circ}`}
                      strokeDashoffset={-dineArc}
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#D99A58"
                      strokeWidth="14"
                      strokeDasharray={`${delArc} ${circ}`}
                      strokeDashoffset={-(dineArc + takeArc)}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-bold text-[#321508] tabular-nums">{k.totalOrders}</span>
                    <span className="text-[10px] font-semibold text-[#795548] uppercase">Orders</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                {[
                  { label: 'Dine-In', count: k.dineInCount, pct: dineInPct, color: '#652900' },
                  { label: 'Takeaway', count: k.takeawayCount, pct: takeawayPct, color: '#A65B26' },
                  { label: 'Delivery', count: k.deliveryCount, pct: deliveryPct, color: '#D99A58' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-[#321508]">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                      {row.label}
                    </span>
                    <span className="font-semibold tabular-nums text-[#795548]">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </ChartContainer>
          </div>

          {/* 3-Column Lower Operational Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Recent Orders */}
            <div className="lg:col-span-5 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7CEB5] flex items-center justify-between">
                <h2 className="font-semibold text-base text-[#321508]">Recent Orders</h2>
                <button
                  type="button"
                  onClick={() => onOpenOrder?.(0)}
                  className="text-xs font-semibold text-[#652900] hover:underline cursor-pointer"
                >
                  View All →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Order</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7CEB5]/70">
                    {data.recentOrders.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-8 text-center text-[#795548]">
                          No orders recorded in this window.
                        </td>
                      </tr>
                    ) : (
                      data.recentOrders.slice(0, 6).map((ord) => (
                        <tr
                          key={ord.id}
                          onClick={() => onOpenOrder?.(ord.id)}
                          className="hover:bg-[#FFF5E9] cursor-pointer"
                        >
                          <td className="px-4 py-2.5">
                            <div className="font-mono font-bold text-[#652900]">{ord.orderNumber}</div>
                            <div className="text-[11px] text-[#795548]">
                              {ord.channel.replace('_', '-')} · {formatIstTime(ord.placedAt)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge
                              label={ord.status.replace(/_/g, ' ')}
                              tone={resolveOrderTone(ord.status)}
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-[#321508]">
                            <CurrencyFormatter paise={ord.netPayablePaise} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Popular Items */}
            <div className="lg:col-span-4 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7CEB5]">
                <h2 className="font-semibold text-base text-[#321508]">Popular Items</h2>
              </div>
              <div className="p-4 space-y-2.5">
                {data.topProducts.length === 0 ? (
                  <p className="text-xs text-[#795548] py-6 text-center">No dish sales in selected window.</p>
                ) : (
                  data.topProducts.slice(0, 5).map((prod, idx) => (
                    <div
                      key={prod.name}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#FFF5E9]/60 border border-[#E7CEB5]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-6 w-6 rounded-full bg-[#652900] text-[#FFF5E9] text-[11px] font-bold flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#321508] truncate">{prod.name}</div>
                          <div className="text-[11px] text-[#795548] tabular-nums">{prod.quantity} sold</div>
                        </div>
                      </div>
                      <CurrencyFormatter
                        paise={prod.revenuePaise}
                        className="text-xs font-bold text-[#652900] shrink-0"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Low-Stock Alerts */}
            <div className="lg:col-span-3 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7CEB5] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                <h2 className="font-semibold text-base text-[#321508]">Low-Stock Alerts</h2>
              </div>
              <div className="p-4 space-y-3">
                {data.lowStockItems.length === 0 ? (
                  <p className="text-xs text-[#795548] py-6 text-center">
                    All raw material stocks are above reorder threshold.
                  </p>
                ) : (
                  data.lowStockItems.slice(0, 5).map((m) => {
                    const pct = Math.min(100, Math.round((m.currentStockQty / Math.max(1, m.reorderLevelQty)) * 100));
                    return (
                      <div key={m.id} className="space-y-1">
                        <div className="flex justify-between text-xs gap-2">
                          <span className="font-semibold text-[#321508] truncate">{m.name}</span>
                          <span className="tabular-nums font-bold text-[#B91C1C] shrink-0">
                            {m.currentStockQty}/{m.reorderLevelQty}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F5DCC0] overflow-hidden">
                          <div className="h-full rounded-full bg-[#B91C1C]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Bottom Espresso Business Overview Strip */}
          <div className="espresso-chrome text-[#FFF5E9] rounded-2xl p-4 sm:px-6 border border-[#D99A58]/25 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-white/10 text-[#F2C98A] flex items-center justify-center shrink-0">
                <Store className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Active Branch</div>
                <div className="text-sm font-bold text-[#FFFFFF]">Baner Flagship</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-white/10 text-[#F2C98A] flex items-center justify-center shrink-0">
                <Boxes className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Stock Valuation</div>
                <CurrencyFormatter paise={k.stockValuePaise} className="text-sm font-bold text-[#FFFFFF]" />
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Purchases Posted (GRN)</div>
              <CurrencyFormatter paise={k.purchaseValuePaise} className="text-sm font-bold text-[#F2C98A] block mt-0.5" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Kitchen Wastage / Refunds</div>
              <div className="text-sm font-bold text-[#FFFFFF] tabular-nums mt-0.5">
                {formatInr(k.wastageValuePaise)} · {formatInr(k.totalRefundsPaise)}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
