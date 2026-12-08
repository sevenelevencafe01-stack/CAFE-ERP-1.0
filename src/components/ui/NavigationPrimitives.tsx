import React from 'react';

export interface MobileNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  badge?: number;
  onClick: () => void;
}

export function MobileBottomNav({
  items,
  ariaLabel = 'Mobile navigation',
}: {
  items: MobileNavItem[];
  ariaLabel?: string;
}) {
  return (
    <nav
      aria-label={ariaLabel}
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 espresso-chrome text-[#FFF5E9] border-t border-[#D99A58]/25 px-2 py-1.5 no-print"
    >
      <div
        className="grid gap-1 max-w-md mx-auto"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] py-1 px-1 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                item.active
                  ? 'bg-[#A65B26] text-[#FFFFFF]'
                  : 'text-[#F5DCC0]/85 hover:text-[#FFFFFF]'
              }`}
            >
              <span className="relative">
                <Icon className="h-4 w-4 mb-0.5" aria-hidden="true" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D99A58] text-[#321508] text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
