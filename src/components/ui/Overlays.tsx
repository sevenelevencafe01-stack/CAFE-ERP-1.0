import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, XCircle, Info, Upload } from 'lucide-react';
import { Button } from './Button';

/* Accessible Modal Dialog (Escape key + ARIA dialog) */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#321508]/65 backdrop-blur-[2px] no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E7CEB5] flex items-start justify-between gap-3 bg-[#FFF5E9]">
          <div className="min-w-0">
            <h2 className="font-semibold text-base sm:text-lg text-[#321508] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#795548] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#795548] hover:text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E7CEB5] bg-[#FFF5E9] flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* Confirmation Dialog (replaces window.confirm / window.prompt safely in iframes) */
export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  inputLabel,
  inputPlaceholder,
  inputValue,
  onInputChange,
  inputRequired = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputValue?: string;
  onInputChange?: (v: string) => void;
  inputRequired?: boolean;
}) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            size="sm"
            loading={loading}
            disabled={Boolean(inputRequired && !inputValue?.trim())}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-[#321508] leading-relaxed">{message}</p>
        {inputLabel && onInputChange && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#321508]">{inputLabel}</label>
            <input
              type="text"
              value={inputValue || ''}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder={inputPlaceholder}
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E7CEB5] rounded-xl focus:outline-none focus:border-[#652900]"
            />
          </div>
        )}
      </div>
    </ModalDialog>
  );
}

/* Slide-Over Drawer */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  side = 'right',
  dark = false,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'left' | 'right';
  dark?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex ${side === 'right' ? 'justify-end' : 'justify-start'} no-print`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0 bg-[#321508]/65 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        className={`relative z-10 w-full max-w-md h-full shadow-2xl flex flex-col ${
          dark
            ? 'espresso-chrome text-[#FFF5E9] border-l border-[#D99A58]/25'
            : 'bg-[#FFFFFF] text-[#321508] border-l border-[#E7CEB5]'
        }`}
      >
        <div
          className={`px-5 py-4 flex items-center justify-between gap-3 border-b ${
            dark ? 'border-white/10' : 'border-[#E7CEB5]'
          }`}
        >
          <div className="min-w-0">
            <h2 className={`font-display font-bold text-lg truncate ${dark ? 'text-[#F2C98A]' : 'text-[#321508]'}`}>
              {title}
            </h2>
            {subtitle && (
              <p className={`text-xs truncate ${dark ? 'text-[#F5DCC0]/80' : 'text-[#795548]'}`}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className={`p-1.5 rounded-lg cursor-pointer ${
              dark ? 'hover:bg-white/10 text-[#FFF5E9]' : 'hover:bg-[#F5DCC0] text-[#321508]'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className={`p-4 border-t ${dark ? 'bg-[#240E05] border-[#D99A58]/20' : 'bg-[#FFF5E9] border-[#E7CEB5]'}`}>
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

/* Toast Notification System */
interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

const ToastContext = createContext<{
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
}>({ pushToast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print"
      >
        {toasts.map((t) => {
          const styles =
            t.tone === 'success'
              ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#166534]'
              : t.tone === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : t.tone === 'warning'
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                  : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]';
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'error'
                ? XCircle
                : t.tone === 'warning'
                  ? AlertTriangle
                  : Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold ${styles}`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                aria-label="Dismiss notification"
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* Lightweight Accessible Tooltip */
export function Tooltip({
  content,
  children,
}: {
  content: string;
  children: React.ReactNode;
}) {
  return (
    <span className="relative group inline-flex items-center" title={content}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-[#321508] text-[#FFF5E9] text-[11px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-40 shadow-md"
      >
        {content}
      </span>
    </span>
  );
}

/* Standardized Image Uploader Control */
export function ImageUploader({
  label = 'Upload Image',
  accept = 'image/webp,image/jpeg,image/png',
  disabled = false,
  onFileSelect,
}: {
  label?: string;
  accept?: string;
  disabled?: boolean;
  onFileSelect: (file: File) => void;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7CEB5] bg-[#FFF5E9] hover:bg-[#F5DCC0] text-xs font-semibold text-[#321508] transition-colors ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <Upload className="h-3.5 w-3.5 text-[#652900]" aria-hidden="true" />
      <span>{label}</span>
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFileSelect(f);
          e.target.value = '';
        }}
      />
    </label>
  );
}
