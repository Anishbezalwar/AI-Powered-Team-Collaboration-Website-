import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { Button, IconButton } from './Button.js';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  mobileSheet?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const MODAL_WIDTHS: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
};

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  mobileSheet = false,
  footer,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      prevFocused?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex ${
            mobileSheet ? 'items-end sm:items-center justify-center p-0 sm:p-4' : 'items-center justify-center p-4'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: mobileSheet ? 28 : 10, scale: mobileSheet ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: mobileSheet ? 28 : 10, scale: mobileSheet ? 1 : 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 w-full ${MODAL_WIDTHS[size]} bg-[var(--surface-1)] border border-[var(--border-strong)] shadow-2xl flex flex-col max-h-[92vh] ${
              mobileSheet ? 'rounded-t-2xl sm:rounded-2xl' : 'rounded-2xl'
            }`}
          >
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border)] shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--text-primary)] leading-tight">{title}</h2>
                {subtitle && <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>}
              </div>
              <IconButton label="Close modal" onClick={onClose} size="sm">
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <div className="p-5 overflow-y-auto flex-1">{children}</div>

            {footer && (
              <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)]/60 rounded-b-2xl shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'right' | 'left';
  widthClass?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  side = 'right',
  widthClass = 'max-w-xl',
  headerExtra,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex ${side === 'right' ? 'justify-end' : 'justify-start'}`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: side === 'right' ? '100%' : '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: side === 'right' ? '100%' : '-100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 w-full ${widthClass} h-full bg-[var(--surface-1)] ${
              side === 'right' ? 'border-l' : 'border-r'
            } border-[var(--border-strong)] shadow-2xl flex flex-col`}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">{title}</h2>
                {subtitle && <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {headerExtra}
                <IconButton label="Close panel" onClick={onClose} size="sm">
                  <X className="w-4 h-4" />
                </IconButton>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};

interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  targetName?: string;
  description: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  targetName,
  description,
  confirmLabel = 'Confirm',
  variant = 'danger',
  loading = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <div className="flex items-center justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant={variant} size="sm" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    }
  >
    <div className="flex items-start gap-3">
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
          variant === 'danger' ? 'bg-[#D95870]/15 text-[#D95870]' : 'bg-[#4F7CFF]/15 text-[#4F7CFF]'
        }`}
      >
        <AlertTriangle className="w-5 h-5" />
      </div>
      <div className="space-y-1.5 text-xs">
        {targetName && (
          <div className="font-semibold text-[var(--text-primary)]">
            Target: <span className="font-mono text-[#4F7CFF]">{targetName}</span>
          </div>
        )}
        <p className="text-[var(--text-secondary)] leading-relaxed">{description}</p>
      </div>
    </div>
  </Modal>
);

export const Dropdown: React.FC<{
  open: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, trigger, align = 'right', widthClass = 'w-56', children }) => (
  <div className="relative inline-block">
    {trigger}
    {open && (
      <>
        <div className="fixed inset-0 z-40" onClick={onClose} />
        <div
          className={`absolute z-50 mt-1.5 ${align === 'right' ? 'right-0' : 'left-0'} ${widthClass} rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-xl p-1.5`}
        >
          {children}
        </div>
      </>
    )}
  </div>
);

export const Popover = Dropdown;

export const Tooltip: React.FC<{ content: string; children: React.ReactNode }> = ({ content, children }) => (
  <span className="inline-flex" title={content}>
    {children}
  </span>
);
