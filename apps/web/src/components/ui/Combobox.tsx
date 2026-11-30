import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { FieldWrapper } from './Input.js';

export interface ComboboxOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'success' | 'neutral' | 'warning';
  avatarText?: string;
  disabled?: boolean;
}

interface ComboboxProps {
  label?: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  emptyText?: string;
}

export const Combobox: React.FC<ComboboxProps> = ({
  label,
  required,
  error,
  hint,
  placeholder = 'Select an option…',
  searchPlaceholder = 'Search…',
  options,
  value,
  onChange,
  disabled = false,
  emptyText = 'No matching results',
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchInputRef.current?.focus(), 20);
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!disabled) setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filtered[highlightIndex];
      if (chosen && !chosen.disabled) {
        onChange(chosen.value);
        setOpen(false);
        setQuery('');
      }
    }
  };

  return (
    <FieldWrapper label={label} htmlFor={id} error={error} hint={hint} required={required}>
      <div className="relative" ref={rootRef} onKeyDown={handleKeyDown}>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => !disabled && setOpen((v) => !v)}
          className={`anix-input flex items-center justify-between gap-2 text-left ${
            error ? '!border-[#D95870]' : ''
          }`}
        >
          {selected ? (
            <span className="flex items-center gap-2 min-w-0">
              {selected.avatarText && (
                <span className="w-5 h-5 rounded-full bg-[#4F7CFF]/20 text-[#4F7CFF] text-[10px] font-bold flex items-center justify-center shrink-0">
                  {selected.avatarText}
                </span>
              )}
              <span className="truncate font-medium text-[var(--text-primary)]">{selected.label}</span>
              {selected.badge && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#17A879]/15 text-[#17A879] font-medium shrink-0">
                  {selected.badge}
                </span>
              )}
            </span>
          ) : (
            <span className="text-[var(--text-muted)] truncate">{placeholder}</span>
          )}
          <ChevronDown className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div
            role="listbox"
            className="absolute z-50 left-0 right-0 mt-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-xl overflow-hidden"
          >
            <div className="p-2 border-b border-[var(--border)] flex items-center gap-2 bg-[var(--surface-1)]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
            </div>

            <div className="max-h-56 overflow-y-auto p-1.5 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-5 text-center text-xs text-[var(--text-muted)]">{emptyText}</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => {
                        if (opt.disabled) return;
                        onChange(opt.value);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                        isSelected
                          ? 'bg-[#4F7CFF]/15 border border-[#4F7CFF]/35'
                          : isHighlighted
                          ? 'bg-[var(--surface-3)] border border-transparent'
                          : 'border border-transparent hover:bg-[var(--surface-hover)]'
                      } disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {opt.avatarText && (
                          <span className="w-7 h-7 rounded-full bg-[#4F7CFF]/20 text-[#4F7CFF] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {opt.avatarText}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {opt.label}
                          </div>
                          {opt.subtitle && (
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{opt.subtitle}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                              opt.badgeTone === 'warning'
                                ? 'bg-[#D88A17]/15 text-[#D88A17]'
                                : opt.badgeTone === 'neutral'
                                ? 'bg-[var(--surface-3)] text-[var(--text-secondary)]'
                                : 'bg-[#17A879]/15 text-[#17A879]'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#4F7CFF]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </FieldWrapper>
  );
};
