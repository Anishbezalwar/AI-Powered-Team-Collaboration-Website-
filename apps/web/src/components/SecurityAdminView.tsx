import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileSearch,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  DataTable,
  DataTableColumn,
  Drawer,
  EmptyState,
  Input,
  Modal,
  SearchInput,
  Select,
  Tabs,
  useToast,
} from './ui/index.js';
import { PermissionDeniedState } from './shell/SystemStates.js';
import { navigate } from '../router.js';

interface SecurityAdminViewProps {
  currentUser: any;
  currentRole: string;
  activeTab: 'members' | 'audit' | 'security' | 'settings';
  onTenantUpdated?: () => Promise<void> | void;
}

export const SecurityAdminView: React.FC<SecurityAdminViewProps> = ({
  currentUser,
  currentRole,
  activeTab,
  onTenantUpdated,
}) => {
  const { pushToast } = useToast();
  const canAudit = can(currentRole, Permissions.AUDIT_READ);
  const canManageUsers = can(currentRole, Permissions.USER_MANAGE);
  const canSecurity = can(currentRole, Permissions.SECURITY_MANAGE);
  const canSettings = can(currentRole, Permissions.TENANT_SETTINGS);
  const hasAnyAdmin = canAudit || canManageUsers || canSecurity || canSettings;

  // Members state
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'Member' | 'Admin' | 'Guest'>('Member');
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<any | null>(null);

  // Audit state
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditWindow, setAuditWindow] = useState<'all' | '24h' | '7d' | '30d'>('all');
  const [auditVerify, setAuditVerify] = useState<any | null>(null);
  const [inspectedEvent, setInspectedEvent] = useState<any | null>(null);

  // Security scanner state
  const [pentestReport, setPentestReport] = useState<any | null>(null);
  const [runningPentest, setRunningPentest] = useState(false);

  // Settings state
  const [tenantName, setTenantName] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [tenantPlan, setTenantPlan] = useState('Enterprise');
  const [savingTenant, setSavingTenant] = useState(false);

  const loadTabData = useCallback(async () => {
    if (!hasAnyAdmin) return;
    try {
      if (activeTab === 'members' && canManageUsers) {
        const [u, inv] = await Promise.all([
          api.admin.listUsers(),
          api.admin.listInvitations().catch(() => []),
        ]);
        setMembers(u || []);
        setInvitations(inv || []);
      } else if (activeTab === 'audit' && canAudit) {
        const [ev, ver] = await Promise.all([
          api.admin.getAuditEvents({ q: auditSearch, window: auditWindow }),
          api.admin.verifyAudit(),
        ]);
        setAuditEvents(ev || []);
        setAuditVerify(ver);
      } else if (activeTab === 'settings' && canSettings) {
        const t = await api.admin.getTenant();
        setTenantName(t.name || '');
        setTenantSlug(t.slug || '');
        setTenantPlan(t.plan || 'Enterprise');
      }
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load admin data', message: err?.message });
    }
  }, [hasAnyAdmin, activeTab, canManageUsers, canAudit, canSettings, auditSearch, auditWindow, pushToast]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  if (!hasAnyAdmin) {
    return (
      <PermissionDeniedState
        title="Admin & Security Center restricted"
        description="Only Organization Owners and Administrators can inspect audit hash chains, member governance, or isolation probes."
      />
    );
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.admin.inviteUser({ email: inviteEmail.trim(), role: inviteRole });
      setLastInviteLink(res.invitation?.inviteLink || null);
      setInviteEmail('');
      await loadTabData();
      pushToast({ tone: 'success', title: 'Invitation issued', message: res.invitation?.email });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Invite failed', message: err?.message });
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await api.admin.updateRole(userId, role);
      await loadTabData();
      pushToast({ tone: 'success', title: 'Role updated', message: `Assigned role ${role}` });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Role update failed', message: err?.message });
    }
  };

  const handleToggleUserStatus = async (u: any) => {
    try {
      await api.admin.updateUserStatus(u.id, !u.isActive);
      await loadTabData();
      pushToast({
        tone: 'info',
        title: u.isActive ? 'Member suspended' : 'Member reactivated',
        message: u.email,
      });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Status update failed', message: err?.message });
    }
  };

  const handleRemoveUser = async () => {
    if (!removeTarget) return;
    try {
      await api.admin.removeUser(removeTarget.id);
      setRemoveTarget(null);
      await loadTabData();
      pushToast({ tone: 'info', title: 'Member removed' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Remove failed', message: err?.message });
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(api.admin.exportAuditCsvUrl({ q: auditSearch, window: auditWindow }), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'worknexus-audit-ledger.csv';
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ tone: 'success', title: 'Audit CSV downloaded' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Export failed', message: err?.message });
    }
  };

  const handleRunPentest = async () => {
    setRunningPentest(true);
    try {
      const report = await api.admin.runPenetrationTest();
      setPentestReport(report);
      pushToast({ tone: 'success', title: 'Isolation probe suite completed' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Probe execution failed', message: err?.message });
    } finally {
      setRunningPentest(false);
    }
  };

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTenant(true);
    try {
      await api.admin.updateTenant({ name: tenantName.trim(), slug: tenantSlug.trim() });
      await onTenantUpdated?.();
      pushToast({ tone: 'success', title: 'Organization settings updated' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Update failed', message: err?.message });
    } finally {
      setSavingTenant(false);
    }
  };

  const auditColumns: DataTableColumn<any>[] = [
    {
      key: 'action',
      header: 'Action',
      render: (e) => <Badge tone="blue">{e.action}</Badge>,
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (e) => <span className="text-xs font-medium text-[var(--text-primary)]">{e.actor_email || 'system'}</span>,
    },
    {
      key: 'resource',
      header: 'Resource',
      render: (e) => (
        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          {e.resource_type}:{(e.resource_id || '').slice(0, 8)}
        </span>
      ),
    },
    {
      key: 'hash',
      header: 'Event Hash',
      render: (e) => <span className="font-mono text-[11px] text-[#22C6D8]">{(e.event_hash || '').slice(0, 14)}…</span>,
    },
    {
      key: 'time',
      header: 'Timestamp',
      render: (e) => <span className="text-[11px] text-[var(--text-muted)]">{new Date(e.created_at).toLocaleString()}</span>,
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Admin & Security Governance</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tenant-scoped access management, SHA-256 tamper-evident ledger verification, and cross-tenant isolation probes.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadTabData} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Sync
        </Button>
      </div>

      <Tabs
        activeId={activeTab}
        onChange={(id) => navigate(`/app/admin/${id}`)}
        items={[
          ...(canManageUsers ? [{ id: 'members', label: 'Members', icon: <Users className="w-3.5 h-3.5" /> }] : []),
          ...(canAudit ? [{ id: 'audit', label: 'Audit Ledger', icon: <FileSearch className="w-3.5 h-3.5" /> }] : []),
          ...(canSecurity ? [{ id: 'security', label: 'Security Scanner', icon: <Shield className="w-3.5 h-3.5" /> }] : []),
          ...(canSettings ? [{ id: 'settings', label: 'Workspace Settings', icon: <Settings className="w-3.5 h-3.5" /> }] : []),
        ]}
      />

      {/* MEMBERS TAB */}
      {activeTab === 'members' && canManageUsers && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Directory ({members.length} members)</h2>
            {can(currentRole, Permissions.USER_INVITE) && (
              <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)} leftIcon={<UserPlus className="w-3.5 h-3.5" />}>
                Invite Member
              </Button>
            )}
          </div>

          <DataTable
            getRowKey={(m) => m.id}
            rows={members}
            columns={[
              {
                key: 'user',
                header: 'Member',
                render: (m) => (
                  <div className="flex items-center gap-2.5">
                    <Avatar name={m.full_name} size="sm" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">{m.full_name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{m.email}</div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                render: (m) =>
                  can(currentRole, Permissions.ROLE_ASSIGN) && m.id !== currentUser?.id ? (
                    <select
                      aria-label={`Role for ${m.email}`}
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                      className="h-7 px-2 rounded border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs"
                    >
                      <option value="Owner" disabled={currentRole !== 'Owner'}>Owner</option>
                      <option value="Admin">Admin</option>
                      <option value="Member">Member</option>
                      <option value="Guest">Guest</option>
                    </select>
                  ) : (
                    <Badge tone="blue">{m.role}</Badge>
                  ),
              },
              {
                key: 'mfa',
                header: '2FA',
                render: (m) => (
                  <Badge tone={m.mfaEnabled ? 'success' : 'neutral'}>{m.mfaEnabled ? 'Protected' : 'Off'}</Badge>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (m) => (
                  <Badge tone={m.isActive ? 'success' : 'danger'}>{m.isActive ? 'Active' : 'Suspended'}</Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (m) =>
                  m.id === currentUser?.id ? (
                    <span className="text-[11px] text-[var(--text-muted)]">You</span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <Button variant="secondary" size="xs" onClick={() => handleToggleUserStatus(m)}>
                        {m.isActive ? 'Suspend' : 'Reactivate'}
                      </Button>
                      <Button variant="danger" size="xs" onClick={() => setRemoveTarget(m)} aria-label={`Remove ${m.email}`}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  ),
              },
            ]}
          />

          {invitations.length > 0 && (
            <Card padding="md" className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Pending Invitations ({invitations.length})
              </h3>
              <div className="space-y-1.5">
                {invitations.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2">
                    <span>
                      <strong>{inv.email}</strong> • {inv.role}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Expires {new Date(inv.expires_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* AUDIT LEDGER TAB */}
      {activeTab === 'audit' && canAudit && (
        <div className="space-y-4">
          {auditVerify && (
            <Card
              padding="sm"
              className={`flex flex-wrap items-center justify-between gap-3 ${
                auditVerify.isValid ? 'border-[#17A879]/40 bg-[#17A879]/10' : 'border-[#D95870]/40 bg-[#D95870]/10'
              }`}
            >
              <div className="flex items-center gap-2.5 text-xs">
                {auditVerify.isValid ? (
                  <ShieldCheck className="w-4 h-4 text-[#26C690]" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-[#D95870]" />
                )}
                <div>
                  <strong className="text-[var(--text-primary)]">{auditVerify.status}</strong>
                  <span className="text-[var(--text-secondary)] ml-2">
                    Verified {auditVerify.checkedCount} chained SHA-256 ledger event(s).
                  </span>
                </div>
              </div>
              <Button variant="secondary" size="xs" onClick={handleExportCsv} leftIcon={<Download className="w-3.5 h-3.5" />}>
                Export CSV
              </Button>
            </Card>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-8">
              <SearchInput
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                onClear={() => setAuditSearch('')}
                placeholder="Filter audit ledger by actor, action, resource ID, or payload…"
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                aria-label="Time filter"
                value={auditWindow}
                onChange={(e) => setAuditWindow(e.target.value as any)}
                options={[
                  { value: 'all', label: 'All events' },
                  { value: '24h', label: 'Last 24 hours' },
                  { value: '7d', label: 'Last 7 days' },
                  { value: '30d', label: 'Last 30 days' },
                ]}
              />
            </div>
          </div>

          <DataTable
            columns={auditColumns}
            rows={auditEvents}
            getRowKey={(e) => e.id}
            onRowClick={(e) => setInspectedEvent(e)}
            emptyState={<EmptyState title="No audit events found" description="Try broadening your search or time range." />}
          />
        </div>
      )}

      {/* SECURITY SCANNER TAB */}
      {activeTab === 'security' && canSecurity && (
        <div className="space-y-4">
          <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Cross-Tenant Isolation & Session Security Probes</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Executes live multi-tenant boundary, membership injection, document scoping, and revoked-session checks against active server guards.
              </p>
            </div>
            <Button variant="primary" size="sm" loading={runningPentest} onClick={handleRunPentest} leftIcon={<Shield className="w-3.5 h-3.5" />}>
              Run Isolation Probes
            </Button>
          </Card>

          {pentestReport && (
            <div className="space-y-3">
              <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3 border-[#17A879]/40 bg-[#17A879]/10">
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-[#26C690]" />
                  <strong className="text-[var(--text-primary)]">{pentestReport.summary}</strong>
                  <Badge tone="neutral">
                    SQL Driver: {pentestReport.postgresRlsRuntime?.driver || 'sqlite-tenant-dal'}
                  </Badge>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Target adversary: {pentestReport.targetAdversaryTenant}
                </span>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(pentestReport.tests || []).map((t: any) => (
                  <Card key={t.testName} padding="sm" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">{t.testName}</span>
                      <Badge tone={t.status === 'PASS' ? 'success' : 'danger'}>{t.status}</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{t.attackVector}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Result: <strong>{t.actual}</strong> — {t.evidence}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SETTINGS TAB */}
      {activeTab === 'settings' && canSettings && (
        <Card padding="md" className="max-w-xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Workspace Organization Settings</h2>
            <Badge tone="violet">{tenantPlan}</Badge>
          </div>
          <form onSubmit={handleSaveTenant} className="space-y-3.5">
            <Input label="Workspace name" required value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
            <Input
              label="Workspace slug"
              required
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
              hint="Lowercase alphanumeric & dashes"
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={savingTenant}>
                Save organization settings
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Hash Inspection Drawer */}
      <Drawer
        open={Boolean(inspectedEvent)}
        onClose={() => setInspectedEvent(null)}
        title="Cryptographic Audit Event"
        subtitle={inspectedEvent?.action}
      >
        {inspectedEvent && (
          <div className="p-5 space-y-4 text-xs">
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--text-muted)]">Previous Block Hash (`prev_hash`)</div>
              <div className="font-mono break-all rounded-lg bg-[var(--surface-2)] border border-[var(--border)] p-2.5 text-[var(--text-secondary)]">
                {inspectedEvent.prev_hash}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--text-muted)]">SHA-256 Event Hash (`event_hash`)</div>
              <div className="font-mono break-all rounded-lg bg-[var(--surface-2)] border border-[#4F7CFF]/40 p-2.5 text-[#7EA3FF]">
                {inspectedEvent.event_hash}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] text-[var(--text-muted)]">Metadata & Payload</div>
              <pre className="rounded-lg bg-[#090E18] border border-[var(--border)] p-3 font-mono text-[11px] text-[#E2E8F0] overflow-x-auto">
                {JSON.stringify(
                  {
                    actor: inspectedEvent.actor_email,
                    resourceType: inspectedEvent.resource_type,
                    resourceId: inspectedEvent.resource_id,
                    ipAddress: inspectedEvent.ip_address,
                    details: inspectedEvent.details,
                    createdAt: inspectedEvent.created_at,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        )}
      </Drawer>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setLastInviteLink(null);
        }}
        title="Invite Workspace Member"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setInviteOpen(false)}>
              Close
            </Button>
            <Button type="submit" form="invite-member-form" variant="primary" size="sm">
              Generate invite
            </Button>
          </div>
        }
      >
        <form id="invite-member-form" onSubmit={handleInvite} className="space-y-3.5">
          <Input
            label="Work email"
            type="email"
            required
            placeholder="teammate@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            autoFocus
          />
          <Select
            label="Workspace role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as any)}
            options={[
              { value: 'Member', label: 'Member (Projects, Tasks, Chat, Docs, Meetings)' },
              { value: 'Admin', label: 'Admin (+ User Governance, Audit & Security)' },
              { value: 'Guest', label: 'Guest (Read-only & Chat Participation)' },
            ]}
          />
          {lastInviteLink && (
            <div className="rounded-xl border border-[#17A879]/40 bg-[#17A879]/10 p-3 space-y-2 text-xs">
              <div className="font-semibold text-[#26C690]">Invitation link created:</div>
              <div className="font-mono break-all text-[var(--text-primary)]">{lastInviteLink}</div>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}${lastInviteLink}`).catch(() => {});
                  pushToast({ tone: 'info', title: 'Invite URL copied' });
                }}
                leftIcon={<Copy className="w-3 h-3" />}
              >
                Copy link
              </Button>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveUser}
        title="Remove member from workspace?"
        targetName={removeTarget?.email}
        description="Removes this member's access and immediately terminates their active workspace sessions."
        confirmLabel="Remove member"
      />
    </div>
  );
};
