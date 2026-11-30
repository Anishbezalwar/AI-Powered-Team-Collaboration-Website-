import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, RefreshCw, Upload, X } from 'lucide-react';
import { Button } from './Button.js';

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded-lg bg-[var(--surface-3)] ${className}`} />
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-1)]/60 p-8 text-center flex flex-col items-center justify-center gap-2.5">
    {icon && (
      <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
        {icon}
      </div>
    )}
    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
    <p className="text-xs text-[var(--text-muted)] max-w-sm leading-relaxed">{description}</p>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to load data', message, onRetry }) => (
  <div
    role="alert"
    className="rounded-xl border border-[#D95870]/35 bg-[#D95870]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
  >
    <div className="flex items-start gap-3">
      <AlertCircle className="w-5 h-5 text-[#D95870] shrink-0 mt-0.5" />
      <div className="space-y-0.5">
        <h3 className="text-xs font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs text-[#F4A2B1]">{message}</p>
      </div>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
        Retry
      </Button>
    )}
  </div>
);

interface ToastRecord {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastRecord, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({ pushToast: () => {} });

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const pushToast = useCallback((toast: Omit<ToastRecord, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-16 sm:bottom-5 right-4 z-[70] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              className="pointer-events-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-xl p-3.5 flex items-start gap-2.5"
            >
              {t.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[#17A879] shrink-0 mt-0.5" />
              ) : t.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#D95870] shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#4F7CFF] shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</div>
                {t.message && <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{t.message}</p>}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const NotificationItemCard: React.FC<{
  notification: any;
  onOpen: () => void;
  onMarkRead?: () => void;
}> = ({ notification, onOpen, onMarkRead }) => {
  const isUnread = !notification.readAt;
  const message =
    notification.payload?.message ||
    `${notification.actorName || 'Someone'} updated ${notification.payload?.issueKey || 'an item'}`;

  return (
    <div
      className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
        isUnread
          ? 'bg-[#4F7CFF]/[0.06] border-[#4F7CFF]/30'
          : 'bg-[var(--surface-1)] border-[var(--border)]'
      }`}
    >
      <button type="button" onClick={onOpen} className="text-left flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          {isUnread && <span className="w-2 h-2 rounded-full bg-[#4F7CFF] shrink-0" />}
          <span className="text-xs font-semibold text-[var(--text-primary)]">{message}</span>
        </div>
        <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
          <span>{notification.payload?.projectName || notification.resourceType}</span>
          <span>·</span>
          <span>{new Date(notification.createdAt).toLocaleString()}</span>
        </div>
      </button>
      {isUnread && onMarkRead && (
        <Button variant="ghost" size="xs" onClick={onMarkRead}>
          Mark read
        </Button>
      )}
    </div>
  );
};

export const FileUpload: React.FC<{
  accept?: string;
  label?: string;
  onFileSelected: (file: File) => void;
}> = ({ accept, label = 'Attach file', onFileSelected }) => (
  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer transition-colors">
    <Upload className="w-3.5 h-3.5" />
    <span>{label}</span>
    <input
      type="file"
      accept={accept}
      className="sr-only"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onFileSelected(file);
        e.currentTarget.value = '';
      }}
    />
  </label>
);
