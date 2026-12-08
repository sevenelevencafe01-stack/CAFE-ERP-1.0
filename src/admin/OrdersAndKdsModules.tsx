import React, { useEffect, useState, useCallback } from 'react';
import {
  Printer,
  RefreshCw,
  Banknote,
  RotateCcw,
  ChefHat,
  Flame,
  CheckCircle2,
  Bell,
  ClipboardList,
  Clock,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';
import { apiRequest, formatInr, formatIstTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  ConfirmationDialog,
  CurrencyFormatter,
  ModalDialog,
  StatusBadge,
  resolveOrderTone,
  useToast,
} from '../components/ui';

interface AdminOrder {
  id: number;
  orderNumber: string;
  channel: string;
  status: string;
  paymentStatus: string;
  paymentMethodLabel: string;
  customerNameSnapshot: string | null;
  customerPhoneSnapshot: string | null;
  pickupToken: string | null;
  tableId: number | null;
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
    productNameSnapshot: string;
    variantNameSnapshot: string | null;
    quantity: number;
    unitPricePaise: number;
    lineSubtotalPaise: number;
    specialInstructions: string | null;
  }>;
  payments?: Array<{
    id: number;
    amountPaise: number;
    modeCode?: string;
    referenceNumber?: string | null;
    status: string;
    recordedAt: string;
  }>;
}

const NEXT_ACTIONS: Record<string, Array<{ to: string; label: string; style?: string }>> = {
  new: [
    { to: 'accepted', label: 'Accept Order', style: 'bg-[#652900] text-[#FFFFFF] hover:bg-[#4E1F00]' },
    { to: 'rejected', label: 'Reject', style: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]' },
  ],
  placed: [
    { to: 'accepted', label: 'Accept Order', style: 'bg-[#652900] text-[#FFFFFF] hover:bg-[#4E1F00]' },
    { to: 'rejected', label: 'Reject', style: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]' },
  ],
  accepted: [
    { to: 'preparing', label: 'Start Preparing', style: 'bg-[#A65B26] text-[#FFFFFF] hover:bg-[#652900]' },
    { to: 'cancelled', label: 'Cancel', style: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]' },
  ],
  preparing: [
    { to: 'ready', label: 'Mark Ready', style: 'bg-[#166534] text-[#FFFFFF] hover:bg-[#14532D]' },
    { to: 'cancelled', label: 'Cancel', style: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]' },
  ],
  ready: [
    { to: 'served', label: 'Served (Dine-In)', style: 'bg-[#4E1F00] text-[#FFFFFF]' },
    { to: 'collected', label: 'Collected (Takeaway)', style: 'bg-[#4E1F00] text-[#FFFFFF]' },
    { to: 'out_for_delivery', label: 'Out for Delivery', style: 'bg-[#B45309] text-[#FFFFFF]' },
    { to: 'completed', label: 'Complete', style: 'bg-[#166534] text-[#FFFFFF]' },
  ],
  out_for_delivery: [
    { to: 'delivered', label: 'Mark Delivered', style: 'bg-[#166534] text-[#FFFFFF]' },
  ],
  served: [{ to: 'completed', label: 'Complete Order', style: 'bg-[#166534] text-[#FFFFFF]' }],
  collected: [{ to: 'completed', label: 'Complete Order', style: 'bg-[#166534] text-[#FFFFFF]' }],
  delivered: [{ to: 'completed', label: 'Complete Order', style: 'bg-[#166534] text-[#FFFFFF]' }],
};

export function OrdersModule({ refreshSignal }: { refreshSignal: number }) {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [payModalOrder, setPayModalOrder] = useState<AdminOrder | null>(null);
  const [refundPaymentId, setRefundPaymentId] = useState<number | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [payMode, setPayMode] = useState<'cash' | 'manual_upi'>('cash');
  const [payAmountRupees, setPayAmountRupees] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (channelFilter !== 'all') qs.set('channel', channelFilter);
    const res = await apiRequest<{ orders: AdminOrder[] }>(`/api/v1/admin/orders?${qs.toString()}`, {
      auth: true,
    });
    setOrders(res.orders);
    if (selectedOrder) {
      const updated = res.orders.find((o) => o.id === selectedOrder.id);
      if (updated) setSelectedOrder(updated);
    }
  }, [statusFilter, channelFilter, selectedOrder?.id]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const transition = async (orderId: number, toStatus: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}/transition`, {
        method: 'POST',
        auth: true,
        body: { toStatus },
      });
      await load();
      const text = `Order moved to ${toStatus.replace(/_/g, ' ')}.`;
      setMsg(text);
      pushToast(text, 'success');
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Transition failed.';
      setMsg(text);
      pushToast(text, 'error');
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalOrder) return;
    setBusy(true);
    setMsg(null);
    try {
      const amountPaise = Math.round(Number(payAmountRupees) * 100);
      await apiRequest('/api/v1/admin/payments', {
        method: 'POST',
        auth: true,
        body: {
          orderId: payModalOrder.id,
          paymentModeCode: payMode,
          amountPaise,
          referenceNumber: payRef.trim() || undefined,
          notes: payNote.trim() || undefined,
        },
      });
      setPayModalOrder(null);
      setPayRef('');
      setPayNote('');
      await load();
      setMsg('Manual payment recorded.');
      pushToast('Manual payment recorded.', 'success');
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Failed to record payment.';
      setMsg(text);
      pushToast(text, 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmRefund = async () => {
    if (!refundPaymentId || !refundReason.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/payments/${refundPaymentId}/refund`, {
        method: 'POST',
        auth: true,
        body: { reason: refundReason.trim() },
      });
      setRefundPaymentId(null);
      setRefundReason('');
      await load();
      setMsg('Manual refund logged in audit trail.');
      pushToast('Manual refund logged.', 'success');
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Refund failed.';
      setMsg(text);
      pushToast(text, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#321508]">Central Order Management</h1>
          <p className="text-xs text-[#795548]">
            Manage Dine-In, Takeaway &amp; Delivery orders, kitchen workflow, and manual counter/COD payments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
          >
            <option value="all">All Channels</option>
            <option value="dine_in">Dine-In</option>
            <option value="takeaway">Takeaway</option>
            <option value="delivery">Delivery</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl text-[#321508]"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="accepted">Accepted</option>
            <option value="preparing">Preparing</option>
            <option value="ready">Ready</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Sync
          </Button>
        </div>
      </div>

      {msg && (
        <div role="status" className="p-3 rounded-xl bg-[#F5DCC0] border border-[#D99A58]/60 text-xs font-semibold text-[#321508]">
          {msg}
        </div>
      )}

      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
              <tr>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Mode / Guest</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Settlement</th>
                <th className="px-4 py-3 font-semibold text-right">Payable / Paid</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7CEB5]/70">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#795548]">
                    No orders match this filter.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => {
                  const balance = Math.max(0, ord.netPayablePaise - ord.paidPaise);
                  const actions = NEXT_ACTIONS[ord.status] || [];
                  return (
                    <tr key={ord.id} className="hover:bg-[#FFF5E9]">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(ord)}
                          className="font-mono font-bold text-[#652900] hover:underline cursor-pointer"
                        >
                          {ord.orderNumber}
                        </button>
                        <div className="text-[11px] text-[#795548]">{formatIstTime(ord.placedAt)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold capitalize text-[#321508]">
                          {ord.channel.replace('_', '-')}
                        </div>
                        <div className="text-[11px] text-[#795548]">
                          {ord.customerNameSnapshot || (ord.tableId ? `Table #${ord.tableId}` : 'Guest')}
                          {ord.customerPhoneSnapshot ? ` · ${ord.customerPhoneSnapshot}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={ord.status.replace(/_/g, ' ')}
                          tone={resolveOrderTone(ord.status)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={ord.paymentStatus.toUpperCase()}
                          tone={resolveOrderTone(ord.paymentStatus)}
                        />
                        <div className="text-[11px] text-[#795548] mt-1">{ord.paymentMethodLabel}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <CurrencyFormatter paise={ord.netPayablePaise} className="font-bold text-[#321508] block" />
                        <div className="text-[11px] text-[#166534] font-semibold">
                          Paid: {formatInr(ord.paidPaise)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {actions.slice(0, 2).map((act) => (
                            <button
                              key={act.to}
                              type="button"
                              disabled={busy}
                              onClick={() => void transition(ord.id, act.to)}
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                act.style || 'bg-[#652900] text-[#FFFFFF]'
                              }`}
                            >
                              {act.label}
                            </button>
                          ))}
                          {balance > 0 && hasPermission('payments:record') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalOrder(ord);
                                setPayAmountRupees((balance / 100).toFixed(2));
                              }}
                              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-[#166534] hover:bg-[#14532D] text-[#FFFFFF] text-[11px] font-semibold cursor-pointer"
                            >
                              <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Collect</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(ord)}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E7CEB5] bg-[#FFFFFF] text-[11px] font-semibold text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Modal */}
      <ModalDialog
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.orderNumber}` : 'Order Details'}
        subtitle={
          selectedOrder
            ? `${formatIstTime(selectedOrder.placedAt)} · ${selectedOrder.channel.replace('_', '-')} · ${selectedOrder.paymentMethodLabel}`
            : undefined
        }
        maxWidth="max-w-2xl"
        footer={
          selectedOrder && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2 no-print">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                leftIcon={<Printer className="h-3.5 w-3.5" />}
              >
                Print Bill
              </Button>
              <div className="flex flex-wrap gap-2">
                {(NEXT_ACTIONS[selectedOrder.status] || []).map((act) => (
                  <button
                    key={act.to}
                    type="button"
                    disabled={busy}
                    onClick={() => void transition(selectedOrder.id, act.to)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      act.style || 'bg-[#652900] text-[#FFFFFF]'
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          )
        }
      >
        {selectedOrder && (
          <div className="space-y-5">
            <div className="space-y-2">
              {selectedOrder.items.map((item) => (
                <div key={item.id} className="flex justify-between text-xs py-1.5 border-b border-[#E7CEB5]/70">
                  <div>
                    <span className="font-semibold text-[#321508]">
                      {item.quantity} × {item.productNameSnapshot}
                    </span>
                    {item.variantNameSnapshot && (
                      <span className="text-[#795548]"> ({item.variantNameSnapshot})</span>
                    )}
                    {item.specialInstructions && (
                      <div className="text-[11px] italic text-[#795548]">Note: {item.specialInstructions}</div>
                    )}
                  </div>
                  <CurrencyFormatter paise={item.lineSubtotalPaise} className="font-bold text-[#321508]" />
                </div>
              ))}
            </div>

            <div className="text-xs space-y-1.5 bg-[#FFF5E9] border border-[#E7CEB5] p-4 rounded-xl">
              <div className="flex justify-between">
                <span>Subtotal + Add-ons</span>
                <CurrencyFormatter
                  paise={selectedOrder.grossPaise + selectedOrder.addonsPaise}
                  className="font-semibold"
                />
              </div>
              {selectedOrder.discountPaise > 0 && (
                <div className="flex justify-between text-[#166534] font-semibold">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatInr(selectedOrder.discountPaise)}</span>
                </div>
              )}
              {selectedOrder.deliveryChargePaise > 0 && (
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <CurrencyFormatter paise={selectedOrder.deliveryChargePaise} />
                </div>
              )}
              <div className="flex justify-between">
                <span>Tax</span>
                <CurrencyFormatter paise={selectedOrder.taxPaise} />
              </div>
              <div className="flex justify-between font-bold text-sm pt-2 border-t border-[#E7CEB5]">
                <span>Net Payable</span>
                <CurrencyFormatter paise={selectedOrder.netPayablePaise} className="text-[#652900]" />
              </div>
              <div className="flex justify-between text-[#166534] font-bold">
                <span>Manual Payments Recorded</span>
                <CurrencyFormatter paise={selectedOrder.paidPaise} />
              </div>
            </div>

            {selectedOrder.payments && selectedOrder.payments.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase text-[#795548] mb-2">Payment Ledger</h3>
                <div className="space-y-1.5">
                  {selectedOrder.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#FFFFFF] border border-[#E7CEB5]"
                    >
                      <span>
                        <strong>{formatInr(p.amountPaise)}</strong> · {p.status.toUpperCase()}
                        {p.referenceNumber ? ` · Ref: ${p.referenceNumber}` : ''}
                      </span>
                      {p.status === 'recorded' && hasPermission('payments:refund') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundPaymentId(p.id);
                            setRefundReason('');
                          }}
                          className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Refund</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDialog>

      {/* Manual Payment Collection Modal */}
      <ModalDialog
        open={Boolean(payModalOrder)}
        onClose={() => setPayModalOrder(null)}
        title={payModalOrder ? `Record Payment · ${payModalOrder.orderNumber}` : 'Record Payment'}
        subtitle={
          payModalOrder
            ? `Balance remaining: ${formatInr(
                Math.max(0, payModalOrder.netPayablePaise - payModalOrder.paidPaise),
              )}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        {payModalOrder && (
          <form onSubmit={recordPayment} className="space-y-4">
            <div>
              <label htmlFor="admin-pay-mode" className="block text-xs font-semibold text-[#321508] mb-1">
                Payment Mode
              </label>
              <select
                id="admin-pay-mode"
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as 'cash' | 'manual_upi')}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
              >
                <option value="cash">Cash (Counter / COD)</option>
                <option value="manual_upi">Manual UPI / Counter QR</option>
              </select>
            </div>
            <div>
              <label htmlFor="admin-pay-amount" className="block text-xs font-semibold text-[#321508] mb-1">
                Amount Received (INR)
              </label>
              <input
                id="admin-pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmountRupees}
                onChange={(e) => setPayAmountRupees(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="admin-pay-ref" className="block text-xs font-semibold text-[#321508] mb-1">
                UPI UTR / Receipt Ref (Optional)
              </label>
              <input
                id="admin-pay-ref"
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g., UPI-412345678"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
              />
            </div>
            <div>
              <label htmlFor="admin-pay-note" className="block text-xs font-semibold text-[#321508] mb-1">
                Cashier Note
              </label>
              <input
                id="admin-pay-note"
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl"
              />
            </div>
            <Button type="submit" variant="success" size="lg" fullWidth loading={busy}>
              {busy ? 'Recording…' : 'Confirm Manual Payment'}
            </Button>
          </form>
        )}
      </ModalDialog>

      {/* Accessible Refund Confirmation Dialog (Replaces window.prompt safely) */}
      <ConfirmationDialog
        open={refundPaymentId !== null}
        onClose={() => {
          setRefundPaymentId(null);
          setRefundReason('');
        }}
        onConfirm={() => void confirmRefund()}
        title="Log Manual Refund"
        message="This records an audited manual refund entry against the selected payment ledger item."
        confirmLabel="Log Refund"
        destructive
        loading={busy}
        inputLabel="Refund Reason (Required for Audit Trail)"
        inputPlaceholder="e.g., Duplicate payment entry / guest cancellation"
        inputValue={refundReason}
        onInputChange={setRefundReason}
        inputRequired
      />
    </div>
  );
}

interface KdsTicket {
  id: number;
  orderNumber: string;
  channel: string;
  status: string;
  tableCode: string | null;
  pickupToken: string | null;
  placedAt: string;
  specialInstructions: string | null;
  items: Array<{
    id: number;
    productName: string;
    variantName: string | null;
    quantity: number;
    specialInstructions: string | null;
    addons: string[];
  }>;
}

interface KdsApprovedSop {
  id: number;
  code: string;
  title: string;
  productId: number | null;
  productName: string;
  kitchenStation: string;
  versionNumber: number;
  requiredEquipment: string[];
  prepChecklist: string[];
  foodSafetyChecks: string | null;
  allergenHandlingNotes: string | null;
  steps: Array<{
    id: number;
    stepNumber: number;
    title: string;
    description: string;
    durationSecs: number | null;
    qualityCheckpoint: string | null;
  }>;
}

/* 4-Column High-Contrast Kitchen Display System */
export function KdsModule({ refreshSignal }: { refreshSignal: number }) {
  const [tickets, setTickets] = useState<KdsTicket[]>([]);
  const [servedTickets, setServedTickets] = useState<KdsTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sopModalOpen, setSopModalOpen] = useState(false);
  const [kdsSops, setKdsSops] = useState<KdsApprovedSop[]>([]);
  const [sopQuery, setSopQuery] = useState('');
  const [sopsLoading, setSopsLoading] = useState(false);

  const openApprovedSops = async (filterName = '') => {
    setSopQuery(filterName);
    setSopModalOpen(true);
    setSopsLoading(true);
    try {
      const res = await apiRequest<{ sops: KdsApprovedSop[] }>('/api/v1/admin/kds/sops', { auth: true });
      setKdsSops(res.sops);
    } catch {
      setKdsSops([]);
    } finally {
      setSopsLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ tickets: KdsTicket[] }>('/api/v1/admin/kds', { auth: true });
      setTickets(res.tickets);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const advance = async (ticket: KdsTicket, toStatus: string) => {
    await apiRequest(`/api/v1/admin/orders/${ticket.id}/transition`, {
      method: 'POST',
      auth: true,
      body: { toStatus },
    });
    if (['served', 'collected', 'completed'].includes(toStatus)) {
      setServedTickets((prev) => [{ ...ticket, status: toStatus }, ...prev.filter((p) => p.id !== ticket.id)].slice(0, 8));
    }
    await load();
  };

  const newOrders = tickets.filter((t) => ['new', 'placed', 'accepted'].includes(t.status));
  const preparingOrders = tickets.filter((t) => t.status === 'preparing');
  const readyOrders = tickets.filter((t) => t.status === 'ready');

  const urgentCount = [...newOrders, ...preparingOrders].filter(
    (t) => Math.max(0, Math.round((nowMs - new Date(t.placedAt).getTime()) / 60000)) >= 10,
  ).length;

  const avgPrepMins =
    tickets.length > 0
      ? Math.round(
          tickets.reduce(
            (sum, t) => sum + Math.max(1, (nowMs - new Date(t.placedAt).getTime()) / 60000),
            0,
          ) / tickets.length,
        )
      : 0;

  const columns = [
    {
      key: 'new',
      title: 'New Orders',
      items: newOrders,
      headerClass: 'bg-[#1D4ED8] text-[#FFFFFF]',
      icon: ClipboardList,
    },
    {
      key: 'preparing',
      title: 'Preparing',
      items: preparingOrders,
      headerClass: 'bg-[#B45309] text-[#FFFFFF]',
      icon: Flame,
    },
    {
      key: 'ready',
      title: 'Ready',
      items: readyOrders,
      headerClass: 'bg-[#166534] text-[#FFFFFF]',
      icon: Bell,
    },
    {
      key: 'served',
      title: 'Served',
      items: servedTickets,
      headerClass: 'bg-[#321508] text-[#FFF5E9]',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Espresso KDS Header */}
      <div className="espresso-chrome text-[#FFF5E9] rounded-2xl px-5 py-3.5 border border-[#D99A58]/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/assets/images/brand/logo.webp"
            alt="7/11 Café"
            className="h-9 w-9 rounded-xl object-contain bg-[#240E05] p-1 border border-[#D99A58]/30"
          />
          <div>
            <h1 className="font-display font-bold text-lg text-[#F2C98A] flex items-center gap-2">
              <ChefHat className="h-5 w-5" aria-hidden="true" />
              <span>Kitchen Display System (KDS)</span>
            </h1>
            <p className="text-[11px] text-[#F5DCC0]/80">
              Live Kitchen Queue · High-Contrast Ticket Pipeline (Zero Financial PII)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void openApprovedSops('')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#A65B26] hover:bg-[#8E4B1D] text-xs font-semibold text-[#FFFFFF] cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Approved SOPs</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Sync KOT</span>
          </button>
        </div>
      </div>

      {/* 4-Column Semantic KDS Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {columns.map((col) => {
          const HeaderIcon = col.icon;
          return (
            <div key={col.key} className="flex flex-col gap-3">
              <div
                className={`kds-chevron px-4 py-2.5 rounded-l-xl font-bold text-sm flex items-center gap-2 ${col.headerClass}`}
              >
                <HeaderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{col.title}</span>
                <span className="tabular-nums font-extrabold">({col.items.length})</span>
              </div>

              <div className="bg-[#F5DCC0]/55 rounded-2xl border border-[#E7CEB5] p-3 space-y-3 min-h-[360px]">
                {col.items.length === 0 ? (
                  <p className="text-xs text-[#795548] py-12 text-center">Queue clear</p>
                ) : (
                  col.items.map((t) => {
                    const mins = Math.max(0, Math.round((nowMs - new Date(t.placedAt).getTime()) / 60000));
                    const isUrgent = (col.key === 'preparing' || col.key === 'new') && mins >= 10;
                    const progressPct = Math.min(100, Math.round((mins / 15) * 100));
                    return (
                      <div
                        key={t.id}
                        className={`bg-[#FFFFFF] rounded-2xl p-3.5 space-y-2.5 border-2 ${
                          isUrgent
                            ? 'border-[#B91C1C]'
                            : col.key === 'ready'
                              ? 'border-[#166534]'
                              : col.key === 'preparing'
                                ? 'border-[#B45309]/70'
                                : 'border-[#E7CEB5]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`font-mono font-extrabold text-base ${isUrgent ? 'text-[#B91C1C]' : 'text-[#321508]'}`}>
                                #{t.pickupToken || t.orderNumber.split('-').pop()}
                              </span>
                              {isUrgent && <StatusBadge label="Urgent" tone="error" />}
                              {col.key === 'ready' && <StatusBadge label="Ready" tone="success" />}
                            </div>
                            <div className="text-[11px] text-[#795548] mt-0.5 tabular-nums">
                              {formatIstTime(t.placedAt)} · {mins}m elapsed
                            </div>
                          </div>

                          <span className="px-2.5 py-1 rounded-lg bg-[#F5DCC0] text-[#321508] text-[11px] font-bold whitespace-nowrap">
                            {t.tableCode ? `Table ${t.tableCode}` : t.channel === 'takeaway' ? 'Takeaway' : t.channel}
                          </span>
                        </div>

                        {col.key === 'preparing' && (
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-semibold">
                              <span className={isUrgent ? 'text-[#B91C1C]' : 'text-[#B45309]'}>
                                Prep Time: {mins}m
                              </span>
                              <span className="tabular-nums text-[#795548]">{progressPct}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-[#E7CEB5] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isUrgent ? 'bg-[#B91C1C]' : 'bg-[#B45309]'}`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <ul className="space-y-2 text-xs sm:text-sm border-y border-[#E7CEB5] py-2.5">
                          {t.items.map((it) => (
                            <li key={it.id} className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#321508]">
                                  {it.productName}
                                  {it.variantName ? ` (${it.variantName})` : ''}
                                </div>
                                {it.addons.length > 0 && (
                                  <div className="text-[11px] text-[#795548]">+ {it.addons.join(', ')}</div>
                                )}
                                {it.specialInstructions && (
                                  <div className="text-[11px] font-medium text-[#B45309]">
                                    Note: {it.specialInstructions}
                                  </div>
                                )}
                              </div>
                              <span className="font-extrabold text-[#652900] tabular-nums shrink-0 text-sm">
                                ×{it.quantity}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {t.specialInstructions && (
                          <p className="text-xs bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] px-2.5 py-1.5 rounded-lg font-medium">
                            {t.specialInstructions}
                          </p>
                        )}

                        {col.key !== 'served' && (
                          <div className="flex items-center gap-1.5 no-print">
                            {['new', 'placed'].includes(t.status) && (
                              <button
                                type="button"
                                onClick={() => void advance(t, 'accepted')}
                                className="flex-1 min-h-[42px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#FFFFFF] text-xs font-bold cursor-pointer"
                              >
                                Accept KOT
                              </button>
                            )}
                            {t.status === 'accepted' && (
                              <button
                                type="button"
                                onClick={() => void advance(t, 'preparing')}
                                className="flex-1 min-h-[42px] rounded-xl bg-[#B45309] hover:bg-[#92400E] text-[#FFFFFF] text-xs font-bold cursor-pointer"
                              >
                                Start Preparing
                              </button>
                            )}
                            {t.status === 'preparing' && (
                              <button
                                type="button"
                                onClick={() => void advance(t, 'ready')}
                                className="flex-1 min-h-[42px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-[#FFFFFF] text-xs font-bold cursor-pointer"
                              >
                                Mark Ready
                              </button>
                            )}
                            {t.status === 'ready' && (
                              <button
                                type="button"
                                onClick={() => void advance(t, t.channel === 'takeaway' ? 'collected' : 'served')}
                                className="flex-1 min-h-[42px] rounded-xl bg-[#166534] hover:bg-[#14532D] text-[#FFFFFF] text-xs font-bold cursor-pointer"
                              >
                                Mark Served / Picked Up
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => window.print()}
                              className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E7CEB5] bg-[#FFFFFF] text-[#321508] hover:bg-[#F5DCC0] flex items-center justify-center cursor-pointer"
                              aria-label="Print KOT"
                              title="Print KOT"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Espresso KDS Metrics Bar */}
      <div className="espresso-chrome text-[#FFF5E9] rounded-2xl px-5 py-3.5 border border-[#D99A58]/25 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="flex items-center gap-3">
          <ClipboardList className="h-5 w-5 text-[#F2C98A]" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Active Orders</div>
            <div className="text-xl font-bold tabular-nums">{tickets.length}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Clock className="h-5 w-5 text-[#F2C98A]" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Avg. Elapsed</div>
            <div className="text-xl font-bold tabular-nums">{avgPrepMins} min</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-[#FCA5A5]" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Urgent (&gt;10m)</div>
            <div className="text-xl font-bold text-[#FCA5A5] tabular-nums">{urgentCount}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-[#86EFAC]" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#F5DCC0]/75">Ready for Pickup</div>
            <div className="text-xl font-bold text-[#86EFAC] tabular-nums">{readyOrders.length}</div>
          </div>
        </div>
      </div>

      {/* KDS Approved Preparation SOP Quick View (Zero Pricing / Cost Exposure) */}
      <ModalDialog
        open={sopModalOpen}
        onClose={() => setSopModalOpen(false)}
        title="Approved Kitchen Preparation SOPs"
        subtitle="Read-only verified kitchen procedures · Zero pricing or cost data exposed"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <input
            value={sopQuery}
            onChange={(e) => setSopQuery(e.target.value)}
            placeholder="Filter by dish name, SOP title, or station…"
            className="w-full px-3 py-2 bg-[#FFF5E9] border border-[#E7CEB5] rounded-xl"
          />
          {sopsLoading ? (
            <p className="text-[#795548] text-center py-6">Loading approved kitchen SOPs…</p>
          ) : (
            (() => {
              const q = sopQuery.trim().toLowerCase();
              const visible = q
                ? kdsSops.filter((s) =>
                    `${s.title} ${s.productName} ${s.kitchenStation} ${s.code}`.toLowerCase().includes(q),
                  )
                : kdsSops;
              if (visible.length === 0) {
                return (
                  <p className="text-[#795548] text-center py-8">
                    No approved SOPs match yet. Draft SOPs remain hidden from KDS until approved by the Kitchen Supervisor / Owner.
                  </p>
                );
              }
              return (
                <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                  {visible.map((s) => (
                    <div key={s.id} className="p-4 rounded-xl bg-[#FFF5E9] border border-[#E7CEB5] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-[#321508]">{s.title}</div>
                          <div className="text-[11px] text-[#795548]">
                            {s.productName || 'Kitchen SOP'} · Station: {s.kitchenStation} · v{s.versionNumber}
                          </div>
                        </div>
                        <StatusBadge label="Approved" tone="success" />
                      </div>
                      {s.requiredEquipment.length > 0 && (
                        <div>
                          <strong className="text-[#652900]">Equipment:</strong> {s.requiredEquipment.join(', ')}
                        </div>
                      )}
                      {s.steps.length > 0 && (
                        <ol className="space-y-1.5 list-decimal pl-4">
                          {s.steps.map((st) => (
                            <li key={st.id}>
                              <strong>{st.title}</strong>
                              {st.durationSecs ? ` (${st.durationSecs}s)` : ''}: {st.description}
                              {st.qualityCheckpoint && (
                                <span className="block text-[#166534] font-semibold">QC: {st.qualityCheckpoint}</span>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                      {s.foodSafetyChecks && (
                        <div className="p-2 rounded-lg bg-[#ECFDF3] border border-[#BBF7D0] text-[#166534]">
                          <strong>Food Safety:</strong> {s.foodSafetyChecks}
                        </div>
                      )}
                      {s.allergenHandlingNotes && (
                        <div className="p-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                          <strong>Allergens:</strong> {s.allergenHandlingNotes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
