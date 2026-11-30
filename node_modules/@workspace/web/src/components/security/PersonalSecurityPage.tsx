import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Copy,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { api } from '../../api.js';
import {
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  EmptyState,
  Input,
  Modal,
  PasswordInput,
  Skeleton,
  useToast,
} from '../ui/index.js';

interface PersonalSecurityPageProps {
  currentUser: any;
  onUserRefresh?: () => Promise<void> | void;
  onSignedOutAll?: () => void;
}

export const PersonalSecurityPage: React.FC<PersonalSecurityPageProps> = ({
  currentUser,
  onUserRefresh,
  onSignedOutAll,
}) => {
  const { pushToast } = useToast();
  const [sessions, setSessions] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [recoveryStatus, setRecoveryStatus] = useState<{ total: number; remaining: number }>({ total: 0, remaining: 0 });
  const [loading, setLoading] = useState(true);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [revokeOthersOnPass, setRevokeOthersOnPass] = useState(true);
  const [changingPass, setChangingPass] = useState(false);

  // MFA Setup state
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; qrCode: string } | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [enablingMfa, setEnablingMfa] = useState(false);

  // Disable MFA modal
  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableTotp, setDisableTotp] = useState('');
  const [disablingMfa, setDisablingMfa] = useState(false);

  // Regenerate recovery codes modal
  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [regenTotp, setRegenTotp] = useState('');
  const [regenerating, setRegenerating] = useState(false);

  // Confirmations
  const [revokeSessionTarget, setRevokeSessionTarget] = useState<any | null>(null);
  const [signOutAllConfirm, setSignOutAllConfirm] = useState<'others' | 'all' | null>(null);

  const loadSecurityData = useCallback(async () => {
    setLoading(true);
    try {
      const [sess, act, rec] = await Promise.all([
        api.auth.getSessions(),
        api.auth.securityActivity(),
        api.auth.recoveryCodeStatus().catch(() => ({ total: 0, remaining: 0 })),
      ]);
      setSessions(sess || []);
      setActivity(act || []);
      setRecoveryStatus(rec);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load security state', message: err?.message });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    try {
      const res = await api.auth.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: revokeOthersOnPass,
      });
      setCurrentPassword('');
      setNewPassword('');
      pushToast({ tone: 'success', title: 'Password updated', message: res.message });
      await loadSecurityData();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Password change blocked', message: err?.message });
    } finally {
      setChangingPass(false);
    }
  };

  const handleStartMfaSetup = async () => {
    try {
      const res = await api.auth.setupMfa();
      setMfaSetup(res);
      setMfaCodeInput('');
      setRecoveryCodes(null);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'MFA setup failed', message: err?.message });
    }
  };

  const handleConfirmEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mfaCodeInput.trim().length !== 6) return;
    setEnablingMfa(true);
    try {
      const res = await api.auth.enableMfa(mfaCodeInput.trim());
      setRecoveryCodes(res.recoveryCodes || []);
      setMfaSetup(null);
      setMfaCodeInput('');
      await Promise.all([loadSecurityData(), onUserRefresh?.()]);
      pushToast({ tone: 'success', title: '2FA enabled', message: 'Save your recovery codes below.' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Invalid verification code', message: err?.message });
    } finally {
      setEnablingMfa(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisablingMfa(true);
    try {
      await api.auth.disableMfa({
        password: disablePassword || undefined,
        totpCode: disableTotp || undefined,
      });
      setDisableModalOpen(false);
      setDisablePassword('');
      setDisableTotp('');
      await Promise.all([loadSecurityData(), onUserRefresh?.()]);
      pushToast({ tone: 'info', title: 'TOTP 2FA disabled' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not disable 2FA', message: err?.message });
    } finally {
      setDisablingMfa(false);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegenerating(true);
    try {
      const res = await api.auth.regenerateRecoveryCodes(regenTotp.trim());
      setRecoveryCodes(res.recoveryCodes || []);
      setRegenModalOpen(false);
      setRegenTotp('');
      await loadSecurityData();
      pushToast({ tone: 'success', title: 'New recovery codes issued' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Regeneration failed', message: err?.message });
    } finally {
      setRegenerating(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!revokeSessionTarget) return;
    try {
      const res = await api.auth.revokeSession(revokeSessionTarget.id);
      setRevokeSessionTarget(null);
      if (res.revokedCurrent) {
        onSignedOutAll?.();
        return;
      }
      await loadSecurityData();
      pushToast({ tone: 'success', title: 'Session revoked' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Revoke failed', message: err?.message });
    }
  };

  const handleSignOutDevices = async () => {
    if (!signOutAllConfirm) return;
    const includeCurrent = signOutAllConfirm === 'all';
    try {
      const res = await api.auth.revokeAllSessions(includeCurrent);
      setSignOutAllConfirm(null);
      if (includeCurrent) {
        onSignedOutAll?.();
        return;
      }
      await loadSecurityData();
      pushToast({ tone: 'success', title: res.message || 'Other sessions signed out' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Failed to revoke sessions', message: err?.message });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Personal Security & Sessions</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage your NIST-compliant password, TOTP multi-factor authenticator, recovery codes, and active devices.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadSecurityData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* TOTP MFA + Recovery Codes */}
        <Card padding="md" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#4F7CFF]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Two-Factor Authentication (TOTP)</h2>
            </div>
            <Badge tone={currentUser?.mfaEnabled ? 'success' : 'warning'}>
              {currentUser?.mfaEnabled ? 'Enabled' : 'Not configured'}
            </Badge>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Protect your workspace account with a 6-digit RFC 6238 authenticator app (1Password, Bitwarden, Google Authenticator, or Authy).
          </p>

          {currentUser?.mfaEnabled ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#17A879]/35 bg-[#17A879]/10 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#26C690]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    Recovery codes remaining: <strong>{recoveryStatus.remaining}</strong> / {recoveryStatus.total}
                  </span>
                </div>
                <Button variant="secondary" size="xs" onClick={() => setRegenModalOpen(true)}>
                  Regenerate codes
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={handleStartMfaSetup}>
                  Rotate authenticator key
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDisableModalOpen(true)} leftIcon={<ShieldOff className="w-3.5 h-3.5" />}>
                  Disable 2FA
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="primary" size="sm" onClick={handleStartMfaSetup} leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}>
              Set up TOTP Authenticator
            </Button>
          )}

          {mfaSetup && (
            <div className="rounded-xl border border-[#4F7CFF]/40 bg-[var(--surface-2)] p-4 space-y-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                1. Scan this QR code or enter the Base32 key manually:
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={mfaSetup.qrCode}
                  alt="TOTP QR code"
                  className="w-32 h-32 rounded-lg border border-[var(--border-strong)] bg-white p-1"
                />
                <div className="space-y-2 flex-1 w-full">
                  <div className="font-mono text-xs break-all rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-2.5 text-[#7EA3FF]">
                    {mfaSetup.secret}
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      navigator.clipboard?.writeText(mfaSetup.secret).catch(() => {});
                      pushToast({ tone: 'info', title: 'Secret copied' });
                    }}
                    leftIcon={<Copy className="w-3 h-3" />}
                  >
                    Copy Base32 secret
                  </Button>
                </div>
              </div>

              <form onSubmit={handleConfirmEnableMfa} className="flex items-end gap-2 pt-2">
                <div className="flex-1">
                  <Input
                    label="2. Enter 6-digit code to activate"
                    value={mfaCodeInput}
                    onChange={(e) => setMfaCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="font-mono tracking-widest"
                  />
                </div>
                <Button type="submit" variant="primary" size="md" loading={enablingMfa} disabled={mfaCodeInput.length !== 6}>
                  Verify & Enable
                </Button>
              </form>
            </div>
          )}

          {recoveryCodes && (
            <div className="rounded-xl border border-[#D88A17]/40 bg-[#D88A17]/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#E8A338]">
                <span>Save these single-use recovery codes now</span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    navigator.clipboard?.writeText(recoveryCodes.join('\n')).catch(() => {});
                    pushToast({ tone: 'info', title: 'Recovery codes copied' });
                  }}
                >
                  Copy all
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-[var(--text-primary)]">
                {recoveryCodes.map((code) => (
                  <div key={code} className="rounded bg-[var(--surface-1)] px-2 py-1 border border-[var(--border)]">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Password Change */}
        <Card padding="md" className="lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <KeyRound className="w-4 h-4 text-[#22C6D8]" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Change Password (NIST SP 800-63B)</h2>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <PasswordInput
              label="Current password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <PasswordInput
              label="New password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint="Minimum 12 characters. Avoid common patterns or sequences."
            />
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={revokeOthersOnPass}
                onChange={(e) => setRevokeOthersOnPass(e.target.checked)}
                className="rounded"
              />
              <span>Sign out other active devices when password updates</span>
            </label>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={changingPass}>
                Update password
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Active Sessions */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-[#17A879]" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Active Sessions ({sessions.length})</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="xs" onClick={() => setSignOutAllConfirm('others')}>
              Sign out other devices
            </Button>
            <Button variant="danger" size="xs" onClick={() => setSignOutAllConfirm('all')} leftIcon={<LogOut className="w-3.5 h-3.5" />}>
              Sign out everywhere
            </Button>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-28 rounded-xl" />
        ) : sessions.length === 0 ? (
          <EmptyState title="No active sessions" description="Sign in again to issue a fresh device session." />
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--text-primary)] truncate">{s.deviceLabel}</span>
                    {s.isCurrent && <Badge tone="success">Current device</Badge>}
                    <Badge tone="neutral">{s.tenantName}</Badge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    IP: <span className="font-mono">{s.ipAddress || 'local'}</span> • Last active:{' '}
                    {new Date(s.lastSeenAt).toLocaleString()}
                  </div>
                </div>
                <Button variant="danger" size="xs" onClick={() => setRevokeSessionTarget(s)}>
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Personal Security Activity */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
          <Activity className="w-4 h-4 text-[#9270F8]" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Recent Personal Security Events</h2>
        </div>
        {activity.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No authentication or session events recorded yet.</p>
        ) : (
          <div className="space-y-1.5">
            {activity.map((ev) => (
              <div key={ev.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Badge tone="blue">{ev.action}</Badge>
                  <span className="text-[11px] text-[var(--text-muted)] font-mono">{ev.ip_address || '127.0.0.1'}</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">{new Date(ev.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Disable MFA Modal */}
      <Modal
        open={disableModalOpen}
        onClose={() => setDisableModalOpen(false)}
        title="Disable Two-Factor Authentication"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDisableModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="disable-mfa-form" variant="danger" size="sm" loading={disablingMfa}>
              Disable 2FA
            </Button>
          </div>
        }
      >
        <form id="disable-mfa-form" onSubmit={handleDisableMfa} className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Confirm with either your current password or a 6-digit TOTP code.
          </p>
          <PasswordInput label="Current password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} />
          <Input label="Or 6-digit TOTP code" value={disableTotp} onChange={(e) => setDisableTotp(e.target.value)} maxLength={6} />
        </form>
      </Modal>

      {/* Regenerate Recovery Codes Modal */}
      <Modal
        open={regenModalOpen}
        onClose={() => setRegenModalOpen(false)}
        title="Regenerate Recovery Codes"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRegenModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="regen-codes-form" variant="primary" size="sm" loading={regenerating}>
              Regenerate
            </Button>
          </div>
        }
      >
        <form id="regen-codes-form" onSubmit={handleRegenerateCodes} className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Existing unused recovery codes will be invalidated immediately.
          </p>
          <Input
            label="Current 6-digit TOTP code"
            required
            value={regenTotp}
            onChange={(e) => setRegenTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(revokeSessionTarget)}
        onClose={() => setRevokeSessionTarget(null)}
        onConfirm={handleRevokeSession}
        title="Revoke device session?"
        targetName={revokeSessionTarget?.deviceLabel}
        description="That device will immediately lose access and its active WebSocket will be terminated."
        confirmLabel="Revoke session"
      />

      <ConfirmationDialog
        open={Boolean(signOutAllConfirm)}
        onClose={() => setSignOutAllConfirm(null)}
        onConfirm={handleSignOutDevices}
        title={signOutAllConfirm === 'all' ? 'Sign out of ALL devices?' : 'Sign out other devices?'}
        description={
          signOutAllConfirm === 'all'
            ? 'You will be signed out on this browser as well as every other active device.'
            : 'Every other active device session will be terminated while keeping your current session signed in.'
        }
        confirmLabel="Confirm sign out"
      />
    </div>
  );
};
