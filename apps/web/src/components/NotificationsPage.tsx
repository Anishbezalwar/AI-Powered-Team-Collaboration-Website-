import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Sliders, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  NotificationItemCard,
  Select,
  Skeleton,
  Tabs,
  useToast,
} from './ui/index.js';
import { navigate } from '../router.js';

interface NotificationsPageProps {
  onUnreadCountChange?: (count: number) => void;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({ onUnreadCountChange }) => {
  const { pushToast } = useToast();
  const [category, setCategory] = useState<'all' | 'unread' | 'tasks' | 'mentions' | 'security'>('all');
  const [items, setItems] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [prefs, setPrefs] = useState<any>({
    taskAssigned: true,
    issueUpdated: true,
    mentions: true,
    securityAlerts: true,
    digestMode: 'instant',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, prefRes] = await Promise.all([
        api.notifications.list(category),
        api.notifications.getPreferences(),
      ]);
      setItems(listRes.items || []);
      setUnreadCount(listRes.unreadCount || 0);
      onUnreadCountChange?.(listRes.unreadCount || 0);
      setPrefs(prefRes);
    } catch (err: any) {
      setError(err?.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [category, onUnreadCountChange]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleOpenNotification = async (item: any) => {
    try {
      if (!item.readAt) {
        await api.notifications.markRead(item.id);
        setUnreadCount((c) => {
          const next = Math.max(0, c - 1);
          onUnreadCountChange?.(next);
          return next;
        });
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n))
        );
      }
      if (item.payload?.link) {
        navigate(item.payload.link);
      }
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      await loadAll();
      pushToast({ tone: 'success', title: 'All notifications marked read' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Action failed', message: err?.message });
    }
  };

  const handleClearRead = async () => {
    try {
      const res = await api.notifications.clearRead();
      await loadAll();
      pushToast({ tone: 'info', title: `Cleared ${res.deletedCount || 0} read notification(s)` });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Clear failed', message: err?.message });
    }
  };

  const updatePref = async (patch: Record<string, any>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setSavingPrefs(true);
    try {
      const saved = await api.notifications.updatePreferences(next);
      setPrefs(saved);
      pushToast({ tone: 'success', title: 'Notification preferences saved' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Save failed', message: err?.message });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Notifications Inbox</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Real-time alerts for delegated tasks, mentions, sprint transitions, and workspace security events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            leftIcon={<CheckCheck className="w-3.5 h-3.5" />}
          >
            Mark all read
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearRead}
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          >
            Clear read
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Tabs
            variant="pills"
            activeId={category}
            onChange={(id) => setCategory(id as any)}
            items={[
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread', count: unreadCount },
              { id: 'tasks', label: 'Tasks' },
              { id: 'mentions', label: 'Mentions' },
              { id: 'security', label: 'Security' },
            ]}
          />

          {error && <ErrorState message={error} onRetry={loadAll} />}

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-5 h-5" />}
              title="Inbox is empty"
              description="Notifications for assigned tasks, channel mentions, and security alerts appear here in real time."
            />
          ) : (
            <div className="space-y-2">
              {items.map((item) => (
                <NotificationItemCard
                  key={item.id}
                  notification={item}
                  onOpen={() => handleOpenNotification(item)}
                  onMarkRead={async () => {
                    await api.notifications.markRead(item.id);
                    await loadAll();
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Persisted Preferences Panel */}
        <aside className="lg:col-span-4">
          <Card padding="md" className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <Sliders className="w-4 h-4 text-[#4F7CFF]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Delivery Preferences
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { key: 'taskAssigned', label: 'Task assignments & reassignments', desc: 'Alert immediately when work is delegated to you.' },
                { key: 'issueUpdated', label: 'Issue status & priority updates', desc: 'Receive updates on tracked work you follow.' },
                { key: 'mentions', label: '@Mentions & thread replies', desc: 'Alert when teammates tag you in channels or comments.' },
                { key: 'securityAlerts', label: 'Account & MFA security alerts', desc: 'Login, session revocation, and password changes.' },
              ].map((row) => (
                <label key={row.key} className="flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">{row.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{row.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={Boolean(prefs[row.key])}
                    onChange={(e) => updatePref({ [row.key]: e.target.checked })}
                    className="mt-1 rounded"
                  />
                </label>
              ))}

              <Select
                label="Email / summary cadence"
                value={prefs.digestMode || 'instant'}
                disabled={savingPrefs}
                onChange={(e) => updatePref({ digestMode: e.target.value })}
                options={[
                  { value: 'instant', label: 'Instant in-app push' },
                  { value: 'hourly', label: 'Hourly digest' },
                  { value: 'daily', label: 'Daily summary' },
                ]}
              />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
};
