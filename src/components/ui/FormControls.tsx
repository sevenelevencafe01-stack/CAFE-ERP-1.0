import React, { useId } from 'react';
import { Search, X } from 'lucide-react';

interface FieldWrapperProps {
  id: string;
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}

function FieldWrapper({ id, label, required, hint, error, children, className = '' }: FieldWrapperProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-[#321508]">
          {label}
          {required && <span className="text-[#B91C1C] ml-0.5" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-[#795548]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const INPUT_BASE =
  'w-full min-h-[40px] px-3.5 py-2 text-sm bg-[#FFFFFF] text-[#321508] placeholder:text-[#795548]/70 border border-[#E7CEB5] rounded-xl transition-colors focus:outline-none focus:border-[#652900] focus:ring-2 focus:ring-[#652900]/15 disabled:bg-[#FFF5E9] disabled:opacity-60';

export interface TextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function TextInput({ label, hint, error, id, className = '', ...rest }: TextInputProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldWrapper id={fieldId} label={label} required={rest.required} hint={hint} error={error}>
      <input
        id={fieldId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={`${INPUT_BASE} ${error ? 'border-[#B91C1C] focus:border-[#B91C1C]' : ''} ${className}`}
        {...rest}
      />
    </FieldWrapper>
  );
}

export interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function NumberInput({ label, hint, error, id, className = '', ...rest }: NumberInputProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldWrapper id={fieldId} label={label} required={rest.required} hint={hint} error={error}>
      <input
        id={fieldId}
        type="number"
        aria-invalid={Boolean(error) || undefined}
        className={`${INPUT_BASE} tabular-nums ${error ? 'border-[#B91C1C]' : ''} ${className}`}
        {...rest}
      />
    </FieldWrapper>
  );
}

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Search…',
  ariaLabel = 'Search',
  inputRef,
  className = '',
}: SearchFieldProps) {
  return (
    <div className={`relative flex-1 min-w-0 ${className}`}>
      <Search
        className="h-4 w-4 text-[#795548] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm bg-[#FFFFFF] text-[#321508] placeholder:text-[#795548]/75 border border-[#E7CEB5] rounded-xl focus:outline-none focus:border-[#652900] focus:ring-2 focus:ring-[#652900]/15"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#795548] hover:text-[#321508] hover:bg-[#F5DCC0] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectDropdownProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  options?: SelectOption[];
}

export function SelectDropdown({
  label,
  hint,
  error,
  options,
  id,
  className = '',
  children,
  ...rest
}: SelectDropdownProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldWrapper id={fieldId} label={label} required={rest.required} hint={hint} error={error}>
      <select
        id={fieldId}
        aria-invalid={Boolean(error) || undefined}
        className={`${INPUT_BASE} cursor-pointer ${error ? 'border-[#B91C1C]' : ''} ${className}`}
        {...rest}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
    </FieldWrapper>
  );
}

export interface DatePickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function DatePicker({ label, hint, error, id, className = '', ...rest }: DatePickerProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldWrapper id={fieldId} label={label} required={rest.required} hint={hint} error={error}>
      <input
        id={fieldId}
        type="date"
        aria-invalid={Boolean(error) || undefined}
        className={`${INPUT_BASE} tabular-nums ${error ? 'border-[#B91C1C]' : ''} ${className}`}
        {...rest}
      />
    </FieldWrapper>
  );
}

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export function Checkbox({ label, description, id, className = '', ...rest }: CheckboxProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <label htmlFor={fieldId} className={`inline-flex items-start gap-2.5 cursor-pointer select-none ${className}`}>
      <input
        id={fieldId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-[#E7CEB5] accent-[#652900] cursor-pointer"
        {...rest}
      />
      <span className="text-sm text-[#321508] leading-snug">
        <span className="font-medium block">{label}</span>
        {description && <span className="text-xs text-[#795548] block">{description}</span>}
      </span>
    </label>
  );
}

export interface RadioButtonProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export function RadioButton({ label, description, id, className = '', ...rest }: RadioButtonProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <label htmlFor={fieldId} className={`inline-flex items-start gap-2.5 cursor-pointer select-none ${className}`}>
      <input
        id={fieldId}
        type="radio"
        className="mt-0.5 h-4 w-4 border-[#E7CEB5] accent-[#652900] cursor-pointer"
        {...rest}
      />
      <span className="text-sm text-[#321508] leading-snug">
        <span className="font-medium block">{label}</span>
        {description && <span className="text-xs text-[#795548] block">{description}</span>}
      </span>
    </label>
  );
}

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export function ToggleSwitch({ checked, onChange, label, disabled = false }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-[#166534]' : 'bg-[#E7CEB5]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
      <span className="text-xs sm:text-sm font-medium text-[#321508]">{label}</span>
    </button>
  );
}
