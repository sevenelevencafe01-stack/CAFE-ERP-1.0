import React from 'react';
import { RouterProvider, useRouter } from './lib/router';
import { AuthProvider } from './context/AuthContext';
import { CustomerAuthProvider } from './context/CustomerAuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './components/ui';
import { CustomerPortal } from './customer/CustomerPortal';
import { KioskPage } from './customer/KioskPage';
import { MobileUserAppPage } from './customer/MobileUserAppPage';
import { StorefrontErrorBoundary } from './customer/CommerceDirectoryPages';
import { AdminPortal } from './admin/AdminPortal';

function AppRoutes() {
  const { pathname } = useRouter();
  if (
    pathname.startsWith('/admin-panel') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/pos') ||
    pathname.startsWith('/kds')
  ) {
    return <AdminPortal />;
  }
  if (pathname.startsWith('/kiosk')) {
    return <KioskPage />;
  }
  if (pathname.startsWith('/mobile-app') || pathname === '/app' || pathname.startsWith('/app/')) {
    return <MobileUserAppPage />;
  }
  return <CustomerPortal />;
}

export default function App() {
  return (
    <StorefrontErrorBoundary>
      <RouterProvider>
        <AuthProvider>
          <CustomerAuthProvider>
            <CartProvider>
              <ToastProvider>
                <AppRoutes />
              </ToastProvider>
            </CartProvider>
          </CustomerAuthProvider>
        </AuthProvider>
      </RouterProvider>
    </StorefrontErrorBoundary>
  );
}
