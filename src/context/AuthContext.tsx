import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest } from '../lib/api';

export interface StaffProfile {
  id: number;
  uid?: string;
  email: string;
  displayName?: string | null;
  storeId?: number;
  roles: string[];
  permissions: string[];
}

interface AuthContextValue {
  firebaseUser: User | null;
  staff: StaffProfile | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutStaff: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  hasAnyPermission: (perms: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  staff: null,
  loading: true,
  error: null,
  signInWithGoogle: async () => {},
  signOutStaff: async () => {},
  refreshProfile: async () => {},
  hasPermission: () => false,
  hasAnyPermission: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStaffProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setStaff(null);
      setError(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<{ user: StaffProfile }>('/api/v1/admin/me', { auth: true });
      setStaff(me.user);
      setError(null);
    } catch (err) {
      setStaff(null);
      setError(err instanceof Error ? err.message : 'Unable to verify staff account.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setLoading(true);
      void loadStaffProfile(user);
    });
    return () => unsub();
  }, [loadStaffProfile]);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }, []);

  const signOutStaff = useCallback(async () => {
    await signOut(auth);
    setStaff(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadStaffProfile(auth.currentUser);
  }, [loadStaffProfile]);

  const hasPermission = useCallback(
    (perm: string) => {
      if (!staff) return false;
      if (staff.roles.includes('owner_super_admin')) return true;
      return staff.permissions.includes(perm);
    },
    [staff],
  );

  const hasAnyPermission = useCallback(
    (perms: string[]) => perms.some((p) => hasPermission(p)),
    [hasPermission],
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        staff,
        loading,
        error,
        signInWithGoogle,
        signOutStaff,
        refreshProfile,
        hasPermission,
        hasAnyPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
