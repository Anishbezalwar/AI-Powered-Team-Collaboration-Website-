import React, { useId, useState } from 'react';
import { Eye, EyeOff, Search, X, Calendar } from 'lucide-react';

interface FieldWrapperProps {
  label?: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

export const FieldWrapper: React.FC<FieldWrapperProps> = ({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}) => (
  <div className="space-y-1.5 w-full">
    {label && (
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[var(--text-secondary)]">
        {label}
        {required && <span aria-hidden="true" className="text-[#D95870] ml-0.5">*</span>}
      </label>
    )}
    {children}
    {error ? (
      <p className="text-[11px] text-[#D95870]" role="alert">
        {error}
      </p>
    ) : hint ? (
      <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>
    ) : null}
  </div>
);

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, id, required, className = '', ...rest }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;

    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3 text-[var(--text-muted)] pointer-events-none flex items-center">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={fieldId}
            required={required}
            aria-invalid={Boolean(error)}
            className={`anix-input ${leftIcon ? 'pl-9' : ''} ${
              error ? '!border-[#D95870]' : ''
            } ${className}`}
            {...rest}
          />
        </div>
      </FieldWrapper>
    );
  }
);
Input.displayName = 'Input';

export interface PasswordInputProps extends Omit<InputProps, 'type'> {}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ label, error, hint, id, required, className = '', ...rest }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;
    const [visible, setVisible] = useState(false);

    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <div className="relative flex items-center">
          <input
            ref={ref}
            id={fieldId}
            type={visible ? 'text' : 'password'}
            required={required}
            aria-invalid={Boolean(error)}
            className={`anix-input pr-10 ${error ? '!border-[#D95870]' : ''} ${className}`}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute right-1.5 w-7 h-7 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </FieldWrapper>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string | null;
  hint?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, id, required, className = '', ...rest }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;

    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <textarea
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error)}
          className={`anix-input resize-y ${error ? '!border-[#D95870]' : ''} ${className}`}
          {...rest}
        />
      </FieldWrapper>
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  options?: Array<{ value: string; label: string; disabled?: boolean }>;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, options, id, required, className = '', children, ...rest }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;

    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error)}
          className={`anix-input cursor-pointer ${error ? '!border-[#D95870]' : ''} ${className}`}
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
);
Select.displayName = 'Select';

export interface DatePickerProps extends Omit<InputProps, 'type' | 'leftIcon'> {}

export const DatePicker: React.FC<DatePickerProps> = (props) => (
  <Input type="date" leftIcon={<Calendar className="w-3.5 h-3.5" />} {...props} />
);

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  onClear?: () => void;
}

export const SearchInput: React.FC<SearchInputProps> = ({ value, onClear, className = '', ...rest }) => (
  <div className="relative flex items-center w-full">
    <Search className="w-3.5 h-3.5 absolute left-3 text-[var(--text-muted)] pointer-events-none" aria-hidden="true" />
    <input
      type="search"
      value={value}
      className={`anix-input pl-9 ${value && onClear ? 'pr-8' : ''} ${className}`}
      {...rest}
    />
    {value && onClear && (
      <button
        type="button"
        onClick={onClear}
        aria-label="Clear search"
        className="absolute right-1.5 w-6 h-6 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);
