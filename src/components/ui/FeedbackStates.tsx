import React, { useState } from 'react';
import { AlertTriangle, Inbox, UtensilsCrossed } from 'lucide-react';
import { Button } from './Button';

/* Loading Skeleton matching card / table geometry */
export function LoadingSkeleton({
  variant = 'cards',
  count = 4,
}: {
  variant?: 'cards' | 'rows' | 'kpis';
  count?: number;
}) {
  if (variant === 'kpis') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-busy="true" aria-label="Loading metrics">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3 animate-pulse">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#F5DCC0]" />
              <div className="h-3.5 w-28 rounded bg-[#F5DCC0]" />
            </div>
            <div className="h-7 w-24 rounded bg-[#E7CEB5]" />
            <div className="h-3 w-36 rounded bg-[#F5DCC0]/70" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'rows') {
    return (
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] divide-y divide-[#E7CEB5]" aria-busy="true" aria-label="Loading list">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-40 rounded bg-[#F5DCC0]" />
              <div className="h-3 w-64 rounded bg-[#F5DCC0]/60" />
            </div>
            <div className="h-8 w-20 rounded-lg bg-[#E7CEB5]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-busy="true" aria-label="Loading menu items">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden animate-pulse">
          <div className="aspect-[4/3] bg-[#F5DCC0]/75" />
          <div className="p-4 space-y-2.5">
            <div className="h-4 w-3/4 rounded bg-[#E7CEB5]" />
            <div className="h-3 w-full rounded bg-[#F5DCC0]" />
            <div className="pt-2 flex items-center justify-between">
              <div className="h-5 w-16 rounded bg-[#E7CEB5]" />
              <div className="h-8 w-24 rounded-full bg-[#F5DCC0]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* Empty State */
export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] py-12 px-6 text-center max-w-xl mx-auto">
      <div className="h-12 w-12 rounded-2xl bg-[#F5DCC0] text-[#652900] flex items-center justify-center mx-auto mb-3.5">
        {icon || <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h2 className="font-display font-bold text-lg text-[#321508]">{title}</h2>
      <p className="text-xs sm:text-sm text-[#795548] mt-1.5 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="primary" size="md" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/* Error State */
export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FEF2F2] rounded-2xl border border-[#FECACA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-bold text-[#B91C1C]">{title}</h3>
          <p className="text-xs text-[#7F1D1D] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}

/* Resilient Image with Zero-Broken-Image Policy fallback */
export function SafeImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#F5DCC0] text-[#795548] p-3 text-center ${className}`}
      >
        <UtensilsCrossed className="h-5 w-5 text-[#A65B26] mb-1" aria-hidden="true" />
        <span className="text-[10px] font-semibold line-clamp-1">{alt || '7/11 Café'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
