import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Minus,
  Plus,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ChefHat,
  Bell,
  UtensilsCrossed,
} from 'lucide-react';
import { formatInr } from '../../lib/api';
import { SafeImage } from './FeedbackStates';

/* Semantic Status Badge (Always includes icon + text, never hue-only) */
export type SemanticTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const TONE_MAP: Record<SemanticTone, { wrap: string; icon: React.ComponentType<{ className?: string }> }> = {
  success: {
    wrap: 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  warning: {
    wrap: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: AlertTriangle,
  },
  error: {
    wrap: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    icon: XCircle,
  },
  info: {
    wrap: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Info,
  },
  neutral: {
    wrap: 'bg-[#F5DCC0]/70 text-[#321508] border-[#E7CEB5]',
    icon: Info,
  },
};

export function resolveOrderTone(status: string): SemanticTone {
  const s = status.toLowerCase();
  if (['ready', 'served', 'collected', 'delivered', 'completed', 'paid', 'approved', 'active'].includes(s)) {
    return 'success';
  }
  if (['preparing', 'pending', 'partial', 'unpaid', 'out_for_delivery', 'low_stock', 'draft'].includes(s)) {
    return 'warning';
  }
  if (['cancelled', 'rejected', 'overdue', 'urgent', 'failed', 'refunded', 'inactive'].includes(s)) {
    return 'error';
  }
  return 'info';
}

export function StatusBadge({
  label,
  tone = 'neutral',
  showIcon = true,
  className = '',
}: {
  label: string;
  tone?: SemanticTone;
  showIcon?: boolean;
  className?: string;
}) {
  const cfg = TONE_MAP[tone];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold leading-tight whitespace-nowrap ${cfg.wrap} ${className}`}
    >
      {showIcon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}

/* Accessible FSSAI Dietary Indicator (never color alone — icon shape + text/sr label) */
export function DietaryIndicator({
  dietary,
  showLabel = false,
}: {
  dietary: string;
  showLabel?: boolean;
}) {
  if (dietary !== 'veg' && dietary !== 'non_veg' && dietary !== 'egg') {
    return null;
  }
  const isNonVeg = dietary === 'non_veg';
  const isEgg = dietary === 'egg';
  const color = isNonVeg ? '#B91C1C' : isEgg ? '#B45309' : '#166534';
  const label = isNonVeg ? 'Non-Veg' : isEgg ? 'Egg' : 'Veg';

  return (
    <span
      className="inline-flex items-center gap-1 shrink-0"
      title={label}
      aria-label={label}
    >
      <span
        className="inline-flex items-center justify-center h-4 w-4 rounded-[3px] border bg-white shrink-0"
        style={{ borderColor: color }}
        aria-hidden="true"
      >
        {isNonVeg ? (
          <span
            className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px]"
            style={{ borderBottomColor: color }}
          />
        ) : (
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        )}
      </span>
      {showLabel ? (
        <span className="text-[11px] font-semibold" style={{ color }}>
          {label}
        </span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </span>
  );
}

/* Consistent INR Currency Formatter */
export function CurrencyFormatter({
  paise,
  className = '',
  strikethrough = false,
}: {
  paise: number;
  className?: string;
  strikethrough?: boolean;
}) {
  return (
    <span className={`tabular-nums ${strikethrough ? 'line-through text-[#795548]' : ''} ${className}`}>
      {formatInr(paise)}
    </span>
  );
}

/* Touch-Friendly Quantity Selector */
export function QuantitySelector({
  value,
  onDecrement,
  onIncrement,
  min = 0,
  max = 99,
  size = 'md',
  itemName = 'item',
}: {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md' | 'lg';
  itemName?: string;
}) {
  const btnCls =
    size === 'sm'
      ? 'h-7 w-7'
      : size === 'lg'
        ? 'h-10 w-10'
        : 'h-8 w-8';

  return (
    <div
      className="inline-flex items-center bg-[#F5DCC0] rounded-full p-0.5 border border-[#E7CEB5]"
      role="group"
      aria-label={`Quantity for ${itemName}`}
    >
      <button
        type="button"
        onClick={onDecrement}
        disabled={value <= min}
        aria-label={`Decrease quantity of ${itemName}`}
        className={`${btnCls} rounded-full bg-[#FFFFFF] text-[#321508] hover:bg-[#FFF5E9] flex items-center justify-center cursor-pointer disabled:opacity-40`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="px-2.5 text-xs sm:text-sm font-bold text-[#321508] tabular-nums min-w-[28px] text-center">
        {value}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        disabled={value >= max}
        aria-label={`Increase quantity of ${itemName}`}
        className={`${btnCls} rounded-full bg-[#652900] text-[#FFFFFF] hover:bg-[#4E1F00] flex items-center justify-center cursor-pointer disabled:opacity-40`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* Enterprise KPI Card */
export function KpiCard({
  icon,
  label,
  value,
  subtext,
  tone = 'default',
  sparkPoints,
  sparkStroke = '#A65B26',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'success' | 'warning' | 'error';
  sparkPoints?: number[];
  sparkStroke?: string;
}) {
  const toneColor =
    tone === 'success'
      ? 'text-[#166534]'
      : tone === 'warning'
        ? 'text-[#B45309]'
        : tone === 'error'
          ? 'text-[#B91C1C]'
          : 'text-[#321508]';

  const sparkPath =
    sparkPoints && sparkPoints.length > 1
      ? sparkPoints
          .map(
            (p, i) =>
              `${i === 0 ? 'M' : 'L'} ${Math.round((i / (sparkPoints.length - 1)) * 72)} ${32 - Math.round((p / 100) * 26)}`,
          )
          .join(' ')
      : null;

  return (
    <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 sm:p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-[#F5DCC0]/75 flex items-center justify-center shrink-0">
            {icon}
          </span>
          <span className="text-xs font-semibold text-[#795548] truncate">{label}</span>
        </div>
        {sparkPath && (
          <svg viewBox="0 0 72 34" className="w-16 h-8 shrink-0" aria-hidden="true">
            <path
              d={sparkPath}
              fill="none"
              stroke={sparkStroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      <div>
        <div className={`text-2xl font-bold tabular-nums leading-tight ${toneColor}`}>{value}</div>
        {subtext && <p className="text-xs text-[#795548] mt-1 truncate">{subtext}</p>}
      </div>
    </div>
  );
}

/* Category Card */
export function CategoryCard({
  label,
  image,
  active = false,
  count,
  onClick,
}: {
  label: string;
  image: string;
  active?: boolean;
  count?: number;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group rounded-2xl p-2.5 border text-center transition-colors flex flex-col items-center cursor-pointer w-full ${
        active
          ? 'bg-[#652900] text-[#FFFFFF] border-[#652900]'
          : 'bg-[#FFFFFF] text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0]/60 hover:border-[#A65B26]'
      }`}
    >
      <div className="w-full aspect-square rounded-xl overflow-hidden bg-[#F5DCC0] mb-2">
        <SafeImage
          src={image}
          alt={label}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
        />
      </div>
      <span className="text-xs font-bold leading-tight line-clamp-1">{label}</span>
      {typeof count === 'number' && (
        <span className={`text-[11px] tabular-nums mt-0.5 ${active ? 'text-[#F5DCC0]' : 'text-[#795548]'}`}>
          {count} items
        </span>
      )}
    </button>
  );
}

/* Chart Container */
export function ChartContainer({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-semibold text-base text-[#321508]">{title}</h2>
          {subtitle && <p className="text-xs text-[#795548] mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* Responsive Data Table */
export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  sortKey,
  sortDir,
  onSort,
  onRowClick,
  emptyMessage = 'No records found.',
}: {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}) {
  return (
    <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm text-left border-collapse">
          <thead className="bg-[#F5DCC0]/65 text-[#795548] border-b border-[#E7CEB5]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 font-semibold whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                  }`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-[#321508] cursor-pointer"
                    >
                      <span>{col.header}</span>
                      <ArrowUpDown
                        className={`h-3.5 w-3.5 ${sortKey === col.key ? 'text-[#652900]' : 'opacity-50'}`}
                        aria-label={sortDir ? `Sorted ${sortDir}` : 'Sort'}
                      />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7CEB5]/70">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-[#795548]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`hover:bg-[#FFF5E9] transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* Pagination */
export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-3 text-xs">
      <span className="text-[#795548] tabular-nums">
        Page <strong className="text-[#321508]">{page}</strong> of {totalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E7CEB5] font-semibold text-[#321508] hover:bg-[#F5DCC0] disabled:opacity-40 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
}

/* Filter Panel */
export function FilterPanel({
  title = 'Filters',
  onReset,
  children,
  className = '',
}: {
  title?: string;
  onReset?: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 sm:p-5 space-y-4 ${className}`}>
      <div className="flex items-center justify-between pb-3 border-b border-[#E7CEB5]">
        <h2 className="font-semibold text-sm text-[#321508]">{title}</h2>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#652900] hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/* Breadcrumb */
export function Breadcrumb({ items }: { items: Array<{ label: string; onClick?: () => void }> }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#795548] min-w-0">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <span aria-hidden="true">/</span>}
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="hover:text-[#321508] hover:underline truncate cursor-pointer"
              >
                {item.label}
              </button>
            ) : (
              <span className={isLast ? 'font-semibold text-[#321508] truncate' : 'truncate'}>
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* Tabs */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel = 'Section tabs',
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F5DCC0]/75 border border-[#E7CEB5] overflow-x-auto no-scrollbar max-w-full"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selected
                ? 'bg-[#652900] text-[#FFFFFF] shadow-2xs'
                : 'text-[#321508] hover:bg-[#FFFFFF]/70'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span className={`ml-1.5 tabular-nums ${selected ? 'text-[#F5DCC0]' : 'text-[#795548]'}`}>
                ({tab.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* Order Status Timeline */
const TIMELINE_STEPS = [
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready', label: 'Ready', icon: Bell },
  { key: 'completed', label: 'Served', icon: UtensilsCrossed },
];

export function resolveOrderStage(status: string): number {
  if (['new', 'placed', 'accepted'].includes(status)) return 0;
  if (status === 'preparing') return 1;
  if (['ready', 'out_for_delivery'].includes(status)) return 2;
  if (['served', 'collected', 'delivered', 'completed'].includes(status)) return 3;
  return 0;
}

export function OrderStatusTimeline({ status }: { status: string }) {
  if (['cancelled', 'rejected'].includes(status)) {
    return (
      <div
        role="status"
        className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-sm font-semibold flex items-center gap-2.5"
      >
        <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>This order was {status}. Please call +91 9322783432 for assistance.</span>
      </div>
    );
  }

  const stageIdx = resolveOrderStage(status);
  return (
    <div className="relative pt-2" aria-label={`Order progress: ${status}`}>
      <div className="hidden sm:block absolute top-7 left-10 right-10 h-1 bg-[#E7CEB5] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#652900] transition-all duration-300"
          style={{ width: `${(stageIdx / (TIMELINE_STEPS.length - 1)) * 100}%` }}
        />
      </div>
      <ol className="grid grid-cols-4 gap-2 relative z-10">
        {TIMELINE_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const done = idx <= stageIdx;
          const current = idx === stageIdx;
          return (
            <li key={step.key} className="flex flex-col items-center text-center">
              <div
                aria-current={current ? 'step' : undefined}
                className={`h-11 w-11 rounded-full flex items-center justify-center border-2 transition-colors ${
                  done
                    ? 'bg-[#652900] text-[#FFF5E9] border-[#652900]'
                    : 'bg-[#FFF5E9] text-[#795548] border-[#E7CEB5]'
                } ${current ? 'ring-4 ring-[#D99A58]/40' : ''}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className={`text-xs font-semibold mt-2 ${done ? 'text-[#321508]' : 'text-[#795548]'}`}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
