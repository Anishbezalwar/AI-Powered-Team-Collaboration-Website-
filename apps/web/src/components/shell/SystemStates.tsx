import React from 'react';
import { AlertTriangle, Compass, ShieldAlert, WifiOff } from 'lucide-react';
import { Button } from '../ui/index.js';
import { navigate } from '../../router.js';
import type { RealtimeConnectionStatus } from '../../hooks/useRealtime.js';

export const ConnectionStatusBanner: React.FC<{ status: RealtimeConnectionStatus }> = ({ status }) => {
  if (status === 'connected') return null;

  const isOffline = status === 'offline';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-4 py-1.5 text-xs flex items-center justify-center gap-2 border-b ${
        isOffline
          ? 'bg-[#D95870]/15 border-[#D95870]/30 text-[#F4A2B1]'
          : 'bg-[#D88A17]/15 border-[#D88A17]/30 text-[#F0BE6D]'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {isOffline
          ? 'You appear offline. Changes cannot reach the server until connection returns.'
          : 'Realtime updates are reconnecting. Current workspace data will refresh when the connection is restored.'}
      </span>
    </div>
  );
};

export const WorkspaceDataBanner: React.FC<{
  failedAreas: string[];
  loading: boolean;
  onRetry: () => void;
}> = ({ failedAreas, loading, onRetry }) => {
  if (!failedAreas.length) return null;
  return (
    <div
      role="alert"
      className="px-4 py-2 border-b border-[#D88A17]/30 bg-[#D88A17]/10 text-[#F0BE6D] flex flex-wrap items-center justify-center gap-2 text-xs"
    >
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      <span>Could not load {failedAreas.join(', ')} from the workspace API.</span>
      <Button variant="ghost" size="xs" onClick={onRetry} disabled={loading}>
        {loading ? 'Retrying…' : 'Retry'}
      </Button>
    </div>
  );
};

export const PermissionDeniedState: React.FC<{
  title?: string;
  description?: string;
  onBack?: () => void;
}> = ({
  title = 'Access restricted',
  description = 'Your current workspace role does not allow viewing or performing actions on this page.',
  onBack = () => navigate('/app'),
}) => (
  <div className="flex-1 flex items-center justify-center p-6">
    <div className="max-w-md w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-xl bg-[#D95870]/15 border border-[#D95870]/30 text-[#D95870] flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-[var(--text-primary)]">{title}</h2>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={onBack}>
        Return to dashboard
      </Button>
    </div>
  </div>
);

export const NotFoundState: React.FC<{ path?: string; onHome?: () => void }> = ({
  path,
  onHome = () => navigate('/app'),
}) => (
  <div className="flex-1 flex items-center justify-center p-6">
    <div className="max-w-md w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-xl bg-[#4F7CFF]/15 border border-[#4F7CFF]/30 text-[#4F7CFF] flex items-center justify-center mx-auto">
        <Compass className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Page not found</h2>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          {path ? (
            <>
              No workspace view matches <code className="font-mono text-[var(--text-secondary)]">{path}</code>.
            </>
          ) : (
            'The requested resource does not exist or is not accessible in this workspace.'
          )}
        </p>
      </div>
      <div className="flex items-center justify-center gap-2">
        <Button variant="primary" size="sm" onClick={onHome}>
          Go to Home
        </Button>
      </div>
    </div>
  </div>
);

export const MaintenanceBanner: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;
  return (
    <div className="px-4 py-2 bg-[#D88A17]/15 border-b border-[#D88A17]/30 text-xs text-[#F0BE6D] flex items-center justify-center gap-2">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
};
