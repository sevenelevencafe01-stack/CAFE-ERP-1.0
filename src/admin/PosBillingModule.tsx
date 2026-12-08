import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  List,
  Plus,
  Minus,
  Trash2,
  UtensilsCrossed,
  Package,
  Banknote,
  QrCode,
  Tag,
  User,
  Printer,
  Clock,
  Store,
  Receipt,
  ChefHat,
  BarChart3,
  ClipboardList,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import { apiRequest, formatInr } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  resolveEffectivePrice,
  type DiningTablePublic,
  type ProductVariantDto,
  type PublicCategory,
  type PublicProduct,
} from '../customer/types';
import {
  Button,
  CurrencyFormatter,
  ModalDialog,
  QuantitySelector,
  SafeImage,
  SearchField,
  StatusBadge,
  useToast,
} from '../components/ui';

interface PosLine {
  key: string;
  productId: number;
  variantId: number | null;
  name: string;
  variantLabel: string | null;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
}

interface HeldPosTicket {
  id: string;
  label: string;
  heldAt: string;
  channel: 'dine_in' | 'takeaway';
  tableId: number | null;
  covers: number;
  customerName: string;
  customerPhone: string;
  couponCode: string;
  lines: PosLine[];
}

const POS_GROUPS = [
  { key: 'all', label: 'All Items' },
  { key: 'cafe', label: 'Beverages' },
  { key: 'breakfast', label: 'Snacks & Burgers' },
  { key: 'chinese', label: 'Chinese' },
  { key: 'biryani', label: 'Biryani' },
  { key: 'combos', label: 'Combos' },
];

export function PosBillingModule({
  onSwitchTab,
}: {
  onSwitchTab?: (tab: 'orders' | 'kds' | 'reports') => void;
}) {
  const { staff } = useAuth();
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [tables, setTables] = useState<DiningTablePublic[]>([]);
  const [activeGroup, setActiveGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [listMode, setListMode] = useState(false);

  const [channel, setChannel] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [tableId, setTableId] = useState<number | null>(null);
  const [covers, setCovers] = useState(2);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [showMeta, setShowMeta] = useState(false);
  const [lines, setLines] = useState<PosLine[]>([]);
  const [heldTickets, setHeldTickets] = useState<HeldPosTicket[]>([]);
  const [variantPickerProduct, setVariantPickerProduct] = useState<PublicProduct | null>(null);
  const [upiRef, setUpiRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void Promise.all([
      apiRequest<{ categories: PublicCategory[]; products: PublicProduct[] }>('/api/v1/public/products'),
      apiRequest<{ tables: DiningTablePublic[] }>('/api/v1/public/tables'),
    ])
      .then(([prodRes, tableRes]) => {
        setCategories(prodRes.categories);
        setProducts(prodRes.products.filter((p) => p.isAvailable));
        setTables(tableRes.tables);
        if (tableRes.tables.length > 0) setTableId(tableRes.tables[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowClock(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Keyboard shortcuts (F2 Search, F4 Clear, F6 Print)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setLines([]);
      } else if (e.key === 'F6') {
        e.preventDefault();
        window.print();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const groupCatIds = useMemo(() => {
    if (activeGroup === 'all') return null;
    return new Set(
      categories
        .filter((c) =>
          activeGroup === 'combos'
            ? c.menuGroup === 'combos' || c.slug.includes('combo')
            : c.menuGroup === activeGroup,
        )
        .map((c) => c.id),
    );
  }, [categories, activeGroup]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (groupCatIds && !groupCatIds.has(p.categoryId) && !(activeGroup === 'combos' && p.isComboProduct)) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.categoryName} ${p.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, groupCatIds, activeGroup, search]);

  const addProductVariant = (p: PublicProduct, variant: ProductVariantDto | null) => {
    const price = resolveEffectivePrice(p, channel, variant);
    const key = `${p.id}-${variant?.id ?? 'base'}`;
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          variantId: variant?.id ?? null,
          name: p.name,
          variantLabel: variant?.label ?? null,
          imageUrl: p.primaryImageUrl || p.images[0]?.imageUrl || null,
          unitPricePaise: price,
          quantity: 1,
        },
      ];
    });
  };

  const handleSelectProduct = (p: PublicProduct) => {
    if (p.variants.length > 1) {
      setVariantPickerProduct(p);
      return;
    }
    const defVar = p.variants.find((v) => v.isDefault) || p.variants[0] || null;
    addProductVariant(p, defVar);
  };

  const updateQty = (key: string, qty: number) => {
    setLines((prev) =>
      qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: qty } : l)),
    );
  };

  const holdCurrentBill = () => {
    if (lines.length === 0) return;
    const tbl = tables.find((t) => t.id === tableId);
    const ticket: HeldPosTicket = {
      id: `hold-${Date.now()}`,
      label:
        channel === 'dine_in'
          ? tbl
            ? `Table ${tbl.code}`
            : 'Dine-In'
          : customerName.trim() || 'Takeaway',
      heldAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      channel,
      tableId,
      covers,
      customerName,
      customerPhone,
      couponCode,
      lines,
    };
    setHeldTickets((prev) => [ticket, ...prev].slice(0, 6));
    setLines([]);
    setCustomerName('');
    setCustomerPhone('');
    setCouponCode('');
    pushToast(`Held ${ticket.label} draft in this POS session`, 'info');
  };

  const recallHeldBill = (ticket: HeldPosTicket) => {
    setChannel(ticket.channel);
    setTableId(ticket.tableId);
    setCovers(ticket.covers);
    setCustomerName(ticket.customerName);
    setCustomerPhone(ticket.customerPhone);
    setCouponCode(ticket.couponCode);
    setLines(ticket.lines);
    setHeldTickets((prev) => prev.filter((h) => h.id !== ticket.id));
    pushToast(`Recalled ${ticket.label}`, 'info');
  };

  const itemCount = lines.reduce((s, l) => s + l.quantity, 0);
  const subtotalPaise = lines.reduce((s, l) => s + l.unitPricePaise * l.quantity, 0);

  const settleOrder = async (mode: 'cash' | 'manual_upi') => {
    setErrMsg(null);
    setStatusMsg(null);
    if (lines.length === 0) {
      setErrMsg('Add at least one menu item to bill.');
      return;
    }
    if (channel === 'dine_in' && !tableId) {
      setErrMsg('Please select a dining table.');
      return;
    }
    setSubmitting(true);
    try {
      const orderRes = await apiRequest<{
        order: { id: number; orderNumber: string; netPayablePaise: number; pickupToken: string | null };
      }>('/api/v1/public/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          channel,
          items: lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId ?? undefined,
            quantity: l.quantity,
            addonIds: [],
          })),
          couponCode: couponCode.trim() || undefined,
          customerName: customerName.trim() || 'POS Walk-in Guest',
          customerPhone: customerPhone.trim() || '9322783432',
          tableId: channel === 'dine_in' ? tableId : null,
          specialInstructions: `POS Billing (${covers} covers)`,
        },
      });

      await apiRequest('/api/v1/admin/payments', {
        method: 'POST',
        auth: true,
        body: {
          orderId: orderRes.order.id,
          paymentModeCode: mode,
          amountPaise: orderRes.order.netPayablePaise,
          referenceNumber: mode === 'manual_upi' ? upiRef.trim() || 'COUNTER-UPI' : undefined,
          notes: `Settled via POS (${mode === 'cash' ? 'Cash' : 'Counter UPI'})`,
        },
      });

      const confirmation = `Order ${orderRes.order.orderNumber} billed & settled (${formatInr(
        orderRes.order.netPayablePaise,
      )} via ${mode === 'cash' ? 'Cash' : 'Counter UPI'})`;
      setStatusMsg(confirmation);
      pushToast(confirmation, 'success');
      setLines([]);
      setCouponCode('');
      setUpiRef('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'POS billing failed.';
      setErrMsg(msg);
      pushToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Espresso POS Header */}
      <div className="espresso-chrome text-[#FFF5E9] rounded-2xl p-3.5 sm:px-5 border border-[#D99A58]/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/assets/images/brand/logo.webp"
            alt="7/11 Café POS"
            className="h-10 w-10 rounded-xl object-contain bg-[#240E05] p-1 border border-[#D99A58]/30"
          />
          <div>
            <h1 className="font-display font-bold text-base sm:text-lg text-[#F2C98A] leading-tight">
              7/11 Café POS
            </h1>
            <p className="text-[11px] text-[#F5DCC0]/80">Quick-Service Billing &amp; Counter Settlement</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#240E05]/70 border border-[#D99A58]/20">
            <Store className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
            <span>Baner Flagship</span>
            <span className="text-white/25">|</span>
            <User className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
            <span>{(staff?.displayName || staff?.email || 'Cashier').split(/[\s@]/)[0]}</span>
            <span className="text-white/25">|</span>
            <Clock className="h-3.5 w-3.5 text-[#D99A58]" aria-hidden="true" />
            <span className="tabular-nums">
              {nowClock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>
      </div>

      {/* POS Quick Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#4E1F00] text-[#FFF5E9] px-3 py-2 rounded-xl border border-[#D99A58]/20">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FFFFFF] text-[#321508] text-xs font-bold">
            <Receipt className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
            <span>Billing</span>
          </span>
          <button
            type="button"
            onClick={() => onSwitchTab?.('orders')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F5DCC0] hover:bg-white/10 cursor-pointer"
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Orders</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab?.('kds')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F5DCC0] hover:bg-white/10 cursor-pointer"
          >
            <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
            <span>KOT / KDS</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab?.('reports')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F5DCC0] hover:bg-white/10 cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reports</span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-3 text-[11px] text-[#F5DCC0]/85">
          <span><strong className="text-[#F2C98A]">F2</strong> Search</span>
          <span><strong className="text-[#F2C98A]">F4</strong> Clear</span>
          <span><strong className="text-[#F2C98A]">F6</strong> Print</span>
        </div>
      </div>

      {/* Session Held Orders Bar */}
      {heldTickets.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#B45309] inline-flex items-center gap-1.5">
            <PauseCircle className="h-4 w-4" aria-hidden="true" />
            Held Orders (Session):
          </span>
          {heldTickets.map((ht) => (
            <button
              key={ht.id}
              type="button"
              onClick={() => recallHeldBill(ht)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] text-xs font-semibold text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
              <span>
                {ht.label} ({ht.lines.reduce((s, l) => s + l.quantity, 0)} items · {ht.heldAt})
              </span>
            </button>
          ))}
        </div>
      )}

      {statusMsg && (
        <div role="status" className="p-3 rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] text-[#166534] text-xs font-semibold">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-semibold">
          {errMsg}
        </div>
      )}

      {/* Main Split Touchscreen Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL: Category Tiles + Search + SKU Grid */}
        <div className="xl:col-span-7 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {POS_GROUPS.map((grp) => {
              const active = activeGroup === grp.key;
              return (
                <button
                  key={grp.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveGroup(grp.key)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
                      : 'bg-[#F5DCC0]/70 text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0]'
                  }`}
                >
                  {grp.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <SearchField
              inputRef={searchInputRef}
              value={search}
              onChange={setSearch}
              placeholder="Search item by name, category or SKU… (F2)"
              ariaLabel="Search POS catalog"
            />
            <div className="inline-flex rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] p-0.5">
              <button
                type="button"
                onClick={() => setListMode(false)}
                aria-pressed={!listMode}
                aria-label="Grid view"
                className={`p-2 rounded-lg cursor-pointer ${!listMode ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'}`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setListMode(true)}
                aria-pressed={listMode}
                aria-label="List view"
                className={`p-2 rounded-lg cursor-pointer ${listMode ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'}`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto pr-1">
            {listMode ? (
              <div className="divide-y divide-[#E7CEB5] border border-[#E7CEB5] rounded-xl bg-[#FFFFFF] overflow-hidden">
                {filteredProducts.slice(0, 100).map((p) => {
                  const defVar = p.variants.find((v) => v.isDefault) || p.variants[0] || null;
                  const price = resolveEffectivePrice(p, channel, defVar);
                  return (
                    <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[#FFF5E9]">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#321508] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#795548]">
                          {p.categoryName}
                          {p.variants.length > 1 ? ` · ${p.variants.length} portions` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <CurrencyFormatter paise={price} className="font-bold text-xs text-[#652900]" />
                        <Button variant="primary" size="sm" onClick={() => handleSelectProduct(p)}>
                          {p.variants.length > 1 ? 'Portion +' : '+ Add'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filteredProducts.slice(0, 60).map((p) => {
                  const defVar = p.variants.find((v) => v.isDefault) || p.variants[0] || null;
                  const price = resolveEffectivePrice(p, channel, defVar);
                  const img = p.primaryImageUrl || p.images[0]?.imageUrl || '/assets/images/food/cover.webp';
                  return (
                    <div
                      key={p.id}
                      className="bg-[#FFFFFF] rounded-xl border border-[#E7CEB5] overflow-hidden flex flex-col hover:border-[#A65B26] transition-colors"
                    >
                      <div className="aspect-[16/10] bg-[#F5DCC0] overflow-hidden relative">
                        <SafeImage src={img} alt={p.name} className="w-full h-full object-cover" />
                        {p.variants.length > 1 && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#321508]/85 text-[#F2C98A] text-[10px] font-semibold">
                            {p.variants.length} sizes
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 flex-1 flex flex-col">
                        <div className="text-xs font-semibold text-[#321508] line-clamp-1">{p.name}</div>
                        <div className="text-[11px] text-[#795548] truncate">{p.categoryName}</div>
                        <div className="mt-2.5 flex items-center justify-between gap-1.5">
                          <CurrencyFormatter paise={price} className="font-bold text-sm text-[#321508]" />
                          <button
                            type="button"
                            onClick={() => handleSelectProduct(p)}
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#652900] hover:bg-[#4E1F00] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Order Builder & Counter Settlement */}
        <div className="xl:col-span-5 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7CEB5]">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-lg text-[#321508]">New Order</h2>
              <StatusBadge label={`${itemCount} items`} tone="neutral" showIcon={false} />
            </div>
            <div className="inline-flex rounded-xl bg-[#F5DCC0] p-0.5 border border-[#E7CEB5]">
              <button
                type="button"
                onClick={() => setChannel('dine_in')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  channel === 'dine_in' ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'
                }`}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dine In</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('takeaway')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  channel === 'takeaway' ? 'bg-[#652900] text-[#FFFFFF]' : 'text-[#321508]'
                }`}
              >
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Takeaway</span>
              </button>
            </div>
          </div>

          {/* Table & Covers Row */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            {channel === 'dine_in' ? (
              <div>
                <label htmlFor="pos-table" className="block text-[11px] font-semibold uppercase text-[#795548] mb-1">
                  Table
                </label>
                <select
                  id="pos-table"
                  value={tableId ?? ''}
                  onChange={(e) => setTableId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] font-semibold text-[#321508]"
                >
                  <option value="">Select Table</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} ({t.name})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="pos-guest-name" className="block text-[11px] font-semibold uppercase text-[#795548] mb-1">
                  Guest Name
                </label>
                <input
                  id="pos-guest-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in guest"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] text-[#321508]"
                />
              </div>
            )}

            <div>
              <span className="block text-[11px] font-semibold uppercase text-[#795548] mb-1">Covers</span>
              <div className="inline-flex items-center bg-[#FFFFFF] border border-[#E7CEB5] rounded-lg w-full min-h-[38px] justify-between px-2">
                <button
                  type="button"
                  aria-label="Decrease covers"
                  onClick={() => setCovers((c) => Math.max(1, c - 1))}
                  className="h-7 w-7 rounded bg-[#F5DCC0] flex items-center justify-center cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-bold tabular-nums">{covers}</span>
                <button
                  type="button"
                  aria-label="Increase covers"
                  onClick={() => setCovers((c) => Math.min(20, c + 1))}
                  className="h-7 w-7 rounded bg-[#F5DCC0] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Ticket Line Items */}
          <div className="border-y border-[#E7CEB5] py-2 max-h-60 overflow-y-auto space-y-2">
            {lines.length === 0 ? (
              <p className="text-xs text-[#795548] text-center py-8">
                Tap items on the left to build a quick-service bill.
              </p>
            ) : (
              lines.map((l) => (
                <div key={l.key} className="flex items-center justify-between gap-2 text-xs py-1">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <SafeImage
                      src={l.imageUrl}
                      alt={l.name}
                      className="h-9 w-9 rounded-lg object-cover shrink-0 bg-[#F5DCC0]"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#321508] truncate">
                        {l.name}
                        {l.variantLabel ? ` (${l.variantLabel})` : ''}
                      </div>
                      <div className="text-[11px] text-[#795548] tabular-nums">
                        {formatInr(l.unitPricePaise)} each
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <QuantitySelector
                      size="sm"
                      value={l.quantity}
                      itemName={l.name}
                      onDecrement={() => updateQty(l.key, l.quantity - 1)}
                      onIncrement={() => updateQty(l.key, l.quantity + 1)}
                    />
                    <CurrencyFormatter
                      paise={l.unitPricePaise * l.quantity}
                      className="w-16 text-right font-bold text-[#321508]"
                    />
                    <button
                      type="button"
                      onClick={() => updateQty(l.key, 0)}
                      aria-label={`Remove ${l.name}`}
                      className="text-[#795548] hover:text-[#B91C1C] p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Utility Row (Clear | Hold | Promo/Guest | Print) */}
          <div className="grid grid-cols-4 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLines([])}
              className="min-h-[38px] px-2 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              disabled={lines.length === 0}
              onClick={holdCurrentBill}
              className="min-h-[38px] px-2 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] disabled:opacity-45 flex items-center justify-center gap-1 cursor-pointer"
            >
              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hold</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMeta((v) => !v)}
              className="min-h-[38px] px-2 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Promo</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-2 rounded-lg bg-[#FFF5E9] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
          </div>

          {showMeta && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] text-xs">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                aria-label="Coupon code"
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5]"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Guest phone"
                aria-label="Guest phone"
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5]"
              />
              <input
                type="text"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="UPI UTR ref"
                aria-label="UPI UTR reference"
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5]"
              />
            </div>
          )}

          {/* Totals & Payable Strip */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[#795548]">
              <span>Subtotal ({itemCount} items)</span>
              <CurrencyFormatter paise={subtotalPaise} className="font-bold text-[#321508]" />
            </div>
            <div className="flex justify-between text-[#795548]">
              <span>Tax</span>
              <span>Calculated per Store Policy</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#652900] text-[#FFFFFF] px-4 py-3 flex items-center justify-between">
            <span className="font-semibold text-sm">Total Payable</span>
            <CurrencyFormatter paise={subtotalPaise} className="font-bold text-xl sm:text-2xl text-[#F2C98A]" />
          </div>

          {/* Offline Counter Settlement Keys */}
          <div className="bg-[#321508] rounded-xl p-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={submitting || lines.length === 0}
              onClick={() => void settleOrder('cash')}
              className="btn-cream-gold min-h-[56px] py-3 px-3 rounded-xl font-bold text-sm flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Banknote className="h-5 w-5" aria-hidden="true" />
              <span>Cash Settlement</span>
            </button>
            <button
              type="button"
              disabled={submitting || lines.length === 0}
              onClick={() => void settleOrder('manual_upi')}
              className="btn-cream-gold min-h-[56px] py-3 px-3 rounded-xl font-bold text-sm flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              <span>Counter UPI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Portion / Variant Selector Modal for Multi-Variant POS Items */}
      <ModalDialog
        open={Boolean(variantPickerProduct)}
        onClose={() => setVariantPickerProduct(null)}
        title={variantPickerProduct?.name || 'Select Portion'}
        subtitle="Choose variant to add to current POS ticket"
        maxWidth="max-w-md"
      >
        {variantPickerProduct && (
          <div className="space-y-2.5">
            {variantPickerProduct.variants.map((v) => {
              const vPrice = resolveEffectivePrice(variantPickerProduct, channel, v);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    addProductVariant(variantPickerProduct, v);
                    setVariantPickerProduct(null);
                  }}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] hover:bg-[#F5DCC0] hover:border-[#652900] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <span className="font-semibold text-sm text-[#321508]">{v.label}</span>
                  <CurrencyFormatter paise={vPrice} className="font-bold text-sm text-[#652900]" />
                </button>
              );
            })}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
