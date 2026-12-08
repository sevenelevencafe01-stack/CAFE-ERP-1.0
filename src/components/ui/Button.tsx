import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'creamGold';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#652900] text-[#FFFFFF] border border-[#652900] hover:bg-[#4E1F00] shadow-xs',
  secondary:
    'bg-[#F5DCC0] text-[#321508] border border-[#E7CEB5] hover:bg-[#ECC9A4]',
  outline:
    'bg-[#FFFFFF] text-[#321508] border border-[#E7CEB5] hover:bg-[#FFF5E9] hover:border-[#A65B26]',
  ghost:
    'bg-transparent text-[#321508] border border-transparent hover:bg-[#F5DCC0]/70',
  danger:
    'bg-[#B91C1C] text-[#FFFFFF] border border-[#B91C1C] hover:bg-[#991B1B]',
  success:
    'bg-[#166534] text-[#FFFFFF] border border-[#166534] hover:bg-[#14532D]',
  creamGold:
    'btn-cream-gold text-[#321508] font-bold',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-[40px] px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'min-h-[48px] px-6 py-3 text-sm sm:text-base rounded-full gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'default' | 'primary' | 'danger' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

const ICON_VARIANT: Record<NonNullable<IconButtonProps['variant']>, string> = {
  default: 'bg-[#FFFFFF] text-[#321508] border border-[#E7CEB5] hover:bg-[#F5DCC0]',
  primary: 'bg-[#652900] text-[#FFFFFF] border border-[#652900] hover:bg-[#4E1F00]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]',
  dark: 'bg-white/10 text-[#FFF5E9] border border-white/15 hover:bg-white/20',
};

const ICON_SIZE: Record<NonNullable<IconButtonProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-full',
};

export function IconButton({
  label,
  variant = 'default',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${ICON_VARIANT[variant]} ${ICON_SIZE[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
