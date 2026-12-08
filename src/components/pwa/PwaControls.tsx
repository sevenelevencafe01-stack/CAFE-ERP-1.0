import React, { useEffect, useState } from 'react';
import { Download, WifiOff, Share, X, CheckCircle2 } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return online;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const iosDetected =
      /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
    setIsIOS(iosDetected);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
    return outcome;
  };

  return {
    canInstallNative: Boolean(deferredPrompt) && !isInstalled,
    isIOS: isIOS && !isInstalled,
    isInstalled,
    promptInstall,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstallNative, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[#86EFAC] font-medium px-2.5 py-1 rounded-full bg-white/10">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>App Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (canInstallNative) {
      await promptInstall();
    } else {
      setShowInstructions(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install 7/11 Café App"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-full border border-[#D99A58]/50 bg-[#421C0B] hover:bg-[#652900] text-[#F2C98A] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap'
            : 'inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full border border-[#D99A58]/55 bg-[#421C0B] hover:bg-[#652900] text-[#FFF5E9] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="h-3.5 w-3.5 text-[#F2C98A]" aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showInstructions && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install 7/11 Café Web App"
          className="fixed inset-0 z-50 bg-[#321508]/75 flex items-center justify-center p-4"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="bg-[#FFF5E9] text-[#321508] rounded-2xl max-w-md w-full p-6 border border-[#E7CEB5] shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#A65B26]">
                  Install 7/11 Café PWA
                </p>
                <h2 className="font-display font-bold text-xl text-[#321508] mt-0.5">
                  Add to Your Home Screen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg hover:bg-[#F5DCC0] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-[#321508]/90 space-y-2 list-decimal pl-5">
                <li>
                  Tap the <Share className="inline h-4 w-4 text-[#652900]" /> <strong>Share</strong> icon in Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> for instant one-tap menu access.
                </li>
              </ol>
            ) : (
              <p className="text-sm text-[#321508]/90 leading-relaxed">
                Open your browser menu (⋮ or address bar install icon) and select{' '}
                <strong>Install 7/11 Café</strong> or <strong>Add to Home Screen</strong>.
              </p>
            )}
            <p className="text-xs text-[#795548]">
              Note: Live order checkout, menu pricing, and table availability always verify directly with our server when online.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#7F1D1D] text-[#FEE2E2] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center border-b border-[#FCA5A5]/30"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        You are currently offline. Cached menu pages may be viewed, but placing orders and verifying live prices require an active internet connection.
      </span>
    </div>
  );
}
