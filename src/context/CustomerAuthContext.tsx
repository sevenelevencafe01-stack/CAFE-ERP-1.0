import React, { createContext, useCallback, useContext, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth as firebaseAuth } from '../lib/firebase';
import { apiRequest } from '../lib/api';

export interface CustomerAccount {
  id: number;
  customerId: number | null;
  email: string;
  phone: string | null;
  fullName: string;
  emailVerified: boolean;
  marketingOptIn: boolean;
  preferredBranchId: number | null;
  createdAt: string;
}

export interface CustomerSavedAddress {
  id: number;
  label: string | null;
  recipientName: string | null;
  mobileNumber: string | null;
  flatHouseNo: string | null;
  building: string | null;
  street: string | null;
  addressLine: string;
  landmark: string | null;
  areaName: string | null;
  city: string | null;
  state: string | null;
  pinCode: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
}

export interface CustomerFavoriteItem {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  sellingPricePaise: number;
  primaryImageUrl: string | null;
  dietary: string;
  isAvailable: boolean;
  isActive: boolean;
}

interface CustomerAuthContextValue {
  account: CustomerAccount | null;
  token: string | null;
  addresses: CustomerSavedAddress[];
  favorites: CustomerFavoriteItem[];
  loading: boolean;
  register: (input: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    marketingOptIn?: boolean;
  }) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshAccountData: (overrideToken?: string) => Promise<void>;
  updateProfile: (patch: { fullName?: string; phone?: string; marketingOptIn?: boolean }) => Promise<void>;
  toggleFavorite: (productId: number) => Promise<boolean>;
  isFavorite: (productId: number) => boolean;
  customerApi: <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null);

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  // Security: Custom session Bearer token is held STRICTLY in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [addresses, setAddresses] = useState<CustomerSavedAddress[]>([]);
  const [favorites, setFavorites] = useState<CustomerFavoriteItem[]>([]);
  const [loading, setLoading] = useState(false);

  const customerApi = useCallback(
    async <T,>(path: string, opts: { method?: string; body?: unknown; tokenOverride?: string } = {}): Promise<T> => {
      const activeToken = opts.tokenOverride ?? token;
      const headers: Record<string, string> = {};
      if (activeToken) {
        headers.Authorization = `Bearer ${activeToken}`;
      }
      return apiRequest<T>(path, {
        method: opts.method || 'GET',
        body: opts.body,
        headers,
      });
    },
    [token],
  );

  const refreshAccountData = useCallback(
    async (overrideToken?: string) => {
      const active = overrideToken ?? token;
      if (!active) return;
      try {
        const [meRes, addrRes, favRes] = await Promise.all([
          customerApi<{ account: CustomerAccount }>('/api/v1/public/customer/me', { tokenOverride: active }),
          customerApi<{ addresses: CustomerSavedAddress[] }>('/api/v1/public/customer/addresses', {
            tokenOverride: active,
          }),
          customerApi<{ favorites: CustomerFavoriteItem[] }>('/api/v1/public/customer/favorites', {
            tokenOverride: active,
          }),
        ]);
        setAccount(meRes.account);
        setAddresses(addrRes.addresses || []);
        setFavorites(favRes.favorites || []);
      } catch {
        setToken(null);
        setAccount(null);
        setAddresses([]);
        setFavorites([]);
      }
    },
    [token, customerApi],
  );

  const register = useCallback(
    async (input: {
      fullName: string;
      email: string;
      phone?: string;
      password: string;
      marketingOptIn?: boolean;
    }) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ token: string; account: CustomerAccount }>(
          '/api/v1/public/customer/register',
          { method: 'POST', body: input },
        );
        setToken(res.token);
        setAccount(res.account);
        await refreshAccountData(res.token);
      } finally {
        setLoading(false);
      }
    },
    [refreshAccountData],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ token: string; account: CustomerAccount }>(
          '/api/v1/public/customer/login',
          { method: 'POST', body: { email, password } },
        );
        setToken(res.token);
        setAccount(res.account);
        await refreshAccountData(res.token);
      } finally {
        setLoading(false);
      }
    },
    [refreshAccountData],
  );

  const loginWithGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(firebaseAuth, provider);
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<{ token: string; account: CustomerAccount }>(
        '/api/v1/public/customer/google-login',
        { method: 'POST', body: { idToken } },
      );
      setToken(res.token);
      setAccount(res.account);
      await refreshAccountData(res.token);
    } finally {
      setLoading(false);
    }
  }, [refreshAccountData]);

  const logout = useCallback(async () => {
    if (token) {
      await customerApi('/api/v1/public/customer/logout', { method: 'POST' }).catch(() => {});
    }
    setToken(null);
    setAccount(null);
    setAddresses([]);
    setFavorites([]);
  }, [token, customerApi]);

  const updateProfile = useCallback(
    async (patch: { fullName?: string; phone?: string; marketingOptIn?: boolean }) => {
      const res = await customerApi<{ account: CustomerAccount }>('/api/v1/public/customer/profile', {
        method: 'PATCH',
        body: patch,
      });
      setAccount(res.account);
    },
    [customerApi],
  );

  const isFavorite = useCallback(
    (productId: number) => favorites.some((f) => f.productId === productId),
    [favorites],
  );

  const toggleFavorite = useCallback(
    async (productId: number): Promise<boolean> => {
      if (!token) return false;
      const already = favorites.some((f) => f.productId === productId);
      if (already) {
        await customerApi(`/api/v1/public/customer/favorites/${productId}`, { method: 'DELETE' });
      } else {
        await customerApi('/api/v1/public/customer/favorites', { method: 'POST', body: { productId } });
      }
      await refreshAccountData();
      return !already;
    },
    [token, favorites, customerApi, refreshAccountData],
  );

  return (
    <CustomerAuthContext.Provider
      value={{
        account,
        token,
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
        isFavorite,
        customerApi,
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth() {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error('useCustomerAuth must be used inside CustomerAuthProvider');
  return ctx;
}
