import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { apiRequest } from '../lib/api';

export type OrderChannel = 'dine_in' | 'takeaway' | 'delivery';

export interface CartAddonSelection {
  addonId: number;
  name: string;
  pricePaise: number;
}

export interface CartLine {
  lineKey: string;
  productId: number;
  variantId?: number | null;
  productName: string;
  variantName?: string | null;
  imageUrl?: string | null;
  unitPricePaise: number;
  quantity: number;
  addons: CartAddonSelection[];
  specialInstructions?: string;
}

export interface DeliveryCheckInput {
  pinCode?: string;
  areaName?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface DeliveryCheckResult {
  serviceable: boolean;
  reason?: string;
  zoneId?: number;
  zoneName?: string;
  deliveryChargePaise?: number;
  minOrderPaise?: number;
  estimatedMins?: number;
  distanceKm?: number | null;
  distanceMethod?: string;
}

export interface ServerQuote {
  channel: OrderChannel;
  paymentMethodLabel: string;
  items: Array<{
    productId: number;
    variantId: number | null;
    productName: string;
    variantName: string | null;
    unitPricePaise: number;
    quantity: number;
    lineSubtotalPaise: number;
    addonsTotalPaise: number;
    addons: Array<{ addonId: number; name: string; pricePaise: number }>;
    specialInstructions: string | null;
  }>;
  grossPaise: number;
  addonsPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  taxPaise: number;
  taxName: string;
  taxRateBps: number;
  taxInclusive: boolean;
  netPayablePaise: number;
  appliedOffer: { offerId: number; code: string | null; name: string; discountPaise: number } | null;
  couponError: string | null;
  delivery: DeliveryCheckResult | null;
}

interface CartContextValue {
  items: CartLine[];
  channel: OrderChannel;
  couponCode: string;
  deliveryInput: DeliveryCheckInput;
  tableId: number | null;
  tableQrToken: string | null;
  drawerOpen: boolean;
  quote: ServerQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  totalCount: number;
  localSubtotalPaise: number;
  setChannel: (ch: OrderChannel) => void;
  setCouponCode: (code: string) => void;
  setDeliveryInput: (input: DeliveryCheckInput) => void;
  setTableSelection: (tableId: number | null, qrToken?: string | null) => void;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<CartLine, 'lineKey'>) => void;
  updateQty: (lineKey: string, qty: number) => void;
  removeItem: (lineKey: string) => void;
  clearCart: () => void;
  refreshQuote: () => Promise<ServerQuote | null>;
}

const STORAGE_KEY = 'seven_eleven_cart_v1';

const CartContext = createContext<CartContextValue | null>(null);

function makeLineKey(item: Omit<CartLine, 'lineKey'>): string {
  const addonSig = [...item.addons]
    .sort((a, b) => a.addonId - b.addonId)
    .map((a) => String(a.addonId))
    .join(',');
  return `${item.productId}|${item.variantId ?? 'base'}|${addonSig}|${(item.specialInstructions || '').trim()}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) return parsed.items;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [channel, setChannelState] = useState<OrderChannel>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.channel === 'dine_in' || parsed.channel === 'takeaway' || parsed.channel === 'delivery') {
          return parsed.channel;
        }
      }
    } catch {
      // ignore
    }
    return 'dine_in';
  });

  const [couponCode, setCouponCode] = useState('');
  const [deliveryInput, setDeliveryInput] = useState<DeliveryCheckInput>({});
  const [tableId, setTableId] = useState<number | null>(null);
  const [tableQrToken, setTableQrToken] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ items, channel }));
    } catch {
      // ignore
    }
  }, [items, channel]);

  const setChannel = useCallback((ch: OrderChannel) => {
    setChannelState(ch);
  }, []);

  const setTableSelection = useCallback((id: number | null, qrToken?: string | null) => {
    setTableId(id);
    if (qrToken !== undefined) setTableQrToken(qrToken);
  }, []);

  const addItem = useCallback((incoming: Omit<CartLine, 'lineKey'>) => {
    const key = makeLineKey(incoming);
    setItems((prev) => {
      const existing = prev.find((i) => i.lineKey === key);
      if (existing) {
        return prev.map((i) =>
          i.lineKey === key ? { ...i, quantity: i.quantity + incoming.quantity } : i,
        );
      }
      return [...prev, { ...incoming, lineKey: key }];
    });
    setDrawerOpen(true);
  }, []);

  const updateQty = useCallback((lineKey: string, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => i.lineKey !== lineKey));
      return;
    }
    setItems((prev) => prev.map((i) => (i.lineKey === lineKey ? { ...i, quantity: qty } : i)));
  }, []);

  const removeItem = useCallback((lineKey: string) => {
    setItems((prev) => prev.filter((i) => i.lineKey !== lineKey));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setCouponCode('');
    setQuote(null);
  }, []);

  const refreshQuote = useCallback(async (): Promise<ServerQuote | null> => {
    if (items.length === 0) {
      setQuote(null);
      setQuoteError(null);
      return null;
    }
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const res = await apiRequest<ServerQuote>('/api/v1/public/cart/quote', {
        method: 'POST',
        body: {
          channel,
          couponCode: couponCode.trim() || undefined,
          delivery:
            channel === 'delivery' && (deliveryInput.pinCode || deliveryInput.areaName)
              ? deliveryInput
              : undefined,
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? undefined,
            quantity: i.quantity,
            addonIds: i.addons.map((a) => a.addonId),
            specialInstructions: i.specialInstructions || undefined,
          })),
        },
      });
      setQuote(res);
      return res;
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Unable to calculate server quote');
      setQuote(null);
      return null;
    } finally {
      setQuoteLoading(false);
    }
  }, [items, channel, couponCode, deliveryInput]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refreshQuote();
    }, 180);
    return () => clearTimeout(t);
  }, [refreshQuote]);

  const totalCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
  const localSubtotalPaise = useMemo(
    () =>
      items.reduce((sum, i) => {
        const addonsUnit = i.addons.reduce((aSum, a) => aSum + a.pricePaise, 0);
        return sum + (i.unitPricePaise + addonsUnit) * i.quantity;
      }, 0),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        channel,
        couponCode,
        deliveryInput,
        tableId,
        tableQrToken,
        drawerOpen,
        quote,
        quoteLoading,
        quoteError,
        totalCount,
        localSubtotalPaise,
        setChannel,
        setCouponCode,
        setDeliveryInput,
        setTableSelection,
        setDrawerOpen,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        refreshQuote,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
