import React, { useState } from 'react';
import {
  Shield,
  Search,
  Users,
  Building2,
  LogOut,
  Smartphone,
  KeyRound,
  CheckCircle2,
  ChevronDown,
  Zap,
  Video,
  Bell,
  Plus,
  Kanban,
  FileText,
  MessageSquare,
} from 'lucide-react';

interface HeaderProps {
  currentTenant: any;
  currentUser: any;
  currentRole: string;
  allMemberships: any[];
  onSwitchTenant: (tenantId: string) => void;
  onSwitchRole: (role: string) => void;
  onOpenSearch: () => void;
  onOpenSecurity: () => void;
  onOpenMfa: () => void;
  onOpenSessions: () => void;
  onStartInstantMeeting?: () => void;
  onCreateIssue?: () => void;
  onAssignTask?: () => void;
  onCreateChannel?: () => void;
  onCreateDocument?: () => void;
  onLogout: () => void;
}

const ROLE_COLORS: Record<string, string> = {
  Owner:  '#4F7CFF',
  Admin:  '#9270F8',
  Member: '#17A879',
  Guest:  '#8190A5',
};

export const Header: React.FC<HeaderProps> = ({
  currentTenant,
  currentUser,
  currentRole,
  allMemberships,
  onSwitchTenant,
  onSwitchRole,
  onOpenSearch,
  onOpenSecurity,
  onOpenMfa,
  onOpenSessions,
  onStartInstantMeeting,
  onCreateIssue,
  onAssignTask,
  onCreateChannel,
  onCreateDocument,
  onLogout,
}) => {
  const [tenantOpen,  setTenantOpen]  = useState(false);
  const [roleOpen,    setRoleOpen]    = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen,  setCreateOpen]  = useState(false);

  const roles = ['Owner', 'Admin', 'Member', 'Guest'];
  const tenants = [
    { id: '11111111-1111-1111-1111-111111111111', name: 'Acme Corporation',  initial: 'AC' },
    { id: '22222222-2222-2222-2222-222222222222', name: 'Stark Industries',  initial: 'SI' },
  ];

  const closeAll = () => {
    setTenantOpen(false);
    setRoleOpen(false);
    setProfileOpen(false);
    setCreateOpen(false);
  };

  const userInitials = currentUser?.fullName
    ?.split(' ')
    .map((n: string) => n[0])
    .slice(0, 2)
    .join('') || '?';

  const roleColor = ROLE_COLORS[currentRole] || '#8190A5';

  return (
    <header
      className="shrink-0 flex items-center justify-between px-4 z-40"
      style={{
        height: 56,
        background: 'rgba(8,13,22,0.92)',
        borderBottom: '1px solid var(--border)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        position: 'sticky',
        top: 0,
      }}
    >
      {/* ── LEFT: Tenant + Role ── */}
      <div className="flex items-center gap-2">

        {/* Tenant Switcher */}
        <div className="relative">
          <button
            onClick={() => { setTenantOpen(!tenantOpen); setRoleOpen(false); setProfileOpen(false); setCreateOpen(false); }}
            className="flex items-center gap-2 btn btn-ghost btn-sm"
            style={{ fontSize: 13 }}
          >
            <div
              className="w-5 h-5 rounded flex items-center justify-center text-xs font-bold shrink-0"
              style={{ background: 'linear-gradient(135deg,#4F7CFF,#9270F8)', color: '#fff' }}
            >
              {currentTenant?.name?.[0] || 'A'}
            </div>
            <span
              className="hidden sm:inline truncate max-w-28"
              style={{ color: 'var(--text-secondary)', fontSize: 13 }}
            >
              {currentTenant?.name || 'Organization'}
            </span>
            <ChevronDown
              className="w-3 h-3 transition-transform"
              style={{
                color: 'var(--text-muted)',
                transform: tenantOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
            />
          </button>

          {tenantOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={closeAll} />
              <div className="dropdown-menu absolute left-0 mt-1 z-50">
                <div className="dropdown-label">Switch Organization</div>
                {tenants.map((t) => {
                  const isCurrent = currentTenant?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => { onSwitchTenant(t.id); closeAll(); }}
                      className="dropdown-item w-full"
                      style={isCurrent ? { color: 'var(--brand-blue)', fontWeight: 600 } : {}}
                    >
                      <div
                        className="w-5 h-5 rounded flex items-center justify-center text-xs font-bold shrink-0"
                        style={{ background: 'linear-gradient(135deg,#4F7CFF,#9270F8)', color: '#fff' }}
                      >
                        {t.initial}
                      </div>
                      <span className="truncate">{t.name}</span>
                      {isCurrent && <CheckCircle2 className="ml-auto w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-blue)' }} />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="divider-v h-4" />

        {/* Role Simulator */}
        <div className="relative">
          <button
            onClick={() => { setRoleOpen(!roleOpen); setTenantOpen(false); setProfileOpen(false); setCreateOpen(false); }}
            className="flex items-center gap-1.5 btn btn-sm"
            style={{
              background: `${roleColor}14`,
              color: roleColor,
              borderColor: `${roleColor}28`,
              fontSize: 12,
              padding: '4px 10px',
            }}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>
              <span style={{ opacity: 0.7 }}>Role: </span>
              <strong>{currentRole}</strong>
            </span>
            <ChevronDown
              className="w-3 h-3"
              style={{ transform: roleOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 160ms' }}
            />
          </button>

          {roleOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={closeAll} />
              <div className="dropdown-menu absolute left-0 mt-1 z-50" style={{ minWidth: 160 }}>
                <div className="dropdown-label">Simulate Role (RBAC)</div>
                {roles.map((r) => {
                  const rColor = ROLE_COLORS[r] || '#8190A5';
                  return (
                    <button
                      key={r}
                      onClick={() => { onSwitchRole(r); closeAll(); }}
                      className="dropdown-item w-full"
                      style={currentRole === r ? { color: rColor, fontWeight: 600 } : {}}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: rColor }}
                      />
                      {r}
                      {currentRole === r && <CheckCircle2 className="ml-auto w-3.5 h-3.5" style={{ color: rColor }} />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── CENTER: Global Search ── */}
      <button
        onClick={onOpenSearch}
        className="hidden md:flex items-center gap-3 transition"
        style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-control)',
          padding: '7px 14px',
          fontSize: 13,
          color: 'var(--text-disabled)',
          width: 280,
          cursor: 'pointer',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-strong)';
          (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
          (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-disabled)';
        }}
      >
        <Search className="w-3.5 h-3.5 shrink-0" />
        <span className="flex-1 text-left truncate">Search issues, messages, docs…</span>
        <kbd>Ctrl K</kbd>
      </button>

      {/* ── RIGHT: Actions ── */}
      <div className="flex items-center gap-2">

        {/* Meet Now */}
        {onStartInstantMeeting && (
          <button
            onClick={onStartInstantMeeting}
            className="btn btn-success btn-sm"
            style={{ fontSize: 12 }}
          >
            <Video className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Meet Now</span>
          </button>
        )}

        {/* Quick Create */}
        <div className="relative">
          <button
            onClick={() => { setCreateOpen(!createOpen); setTenantOpen(false); setRoleOpen(false); setProfileOpen(false); }}
            className="btn btn-primary btn-sm"
            style={{ fontSize: 12 }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Create</span>
          </button>

          {createOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={closeAll} />
              <div className="dropdown-menu absolute right-0 mt-1 z-50" style={{ minWidth: 200 }}>
                <div className="dropdown-label">Create New</div>
                {onAssignTask && (currentRole === 'Owner' || currentRole === 'Admin') && (
                  <button onClick={() => { onAssignTask(); closeAll(); }} className="dropdown-item w-full">
                    <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: '#D88A17' }} />Assign Task
                  </button>
                )}
                <button onClick={() => { onCreateIssue?.(); closeAll(); }} className="dropdown-item w-full">
                  <Kanban className="w-3.5 h-3.5 shrink-0" style={{ color: '#4F7CFF' }} />Issue
                </button>
                <button onClick={() => { onCreateChannel?.(); closeAll(); }} className="dropdown-item w-full">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: '#22C6D8' }} />Channel
                </button>
                <button onClick={() => { onCreateDocument?.(); closeAll(); }} className="dropdown-item w-full">
                  <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: '#9270F8' }} />Document
                </button>
              </div>
            </>
          )}
        </div>

        {/* Security */}
        <button
          onClick={onOpenSecurity}
          className="btn btn-ghost btn-icon"
          data-tip="Security & Audit Center"
        >
          <Shield className="w-4 h-4" style={{ color: '#D88A17' }} />
        </button>

        {/* Profile */}
        <div className="relative">
          <button
            onClick={() => { setProfileOpen(!profileOpen); setTenantOpen(false); setRoleOpen(false); setCreateOpen(false); }}
            className="flex items-center gap-2 btn btn-ghost btn-sm"
          >
            <div
              className="avatar avatar-sm"
              style={{ fontSize: 10 }}
            >
              {userInitials}
            </div>
            <span
              className="hidden lg:inline text-xs font-medium truncate max-w-24"
              style={{ color: 'var(--text-secondary)' }}
            >
              {currentUser?.fullName}
            </span>
            <ChevronDown
              className="w-3 h-3"
              style={{ color: 'var(--text-muted)', transform: profileOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 160ms' }}
            />
          </button>

          {profileOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={closeAll} />
              <div className="dropdown-menu absolute right-0 mt-1 z-50" style={{ minWidth: 220 }}>
                {/* User info */}
                <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {currentUser?.fullName}
                  </div>
                  <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {currentUser?.email}
                  </div>
                  <div className="mt-1.5">
                    <span
                      className="chip"
                      style={{
                        background: `${roleColor}14`,
                        color: roleColor,
                        borderColor: `${roleColor}28`,
                        fontSize: 10,
                      }}
                    >
                      {currentRole}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => { onOpenSessions(); closeAll(); }}
                  className="dropdown-item w-full"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" style={{ color: '#4F7CFF' }} />
                  Active Sessions
                </button>
                <button
                  onClick={() => { onOpenMfa(); closeAll(); }}
                  className="dropdown-item w-full"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" style={{ color: '#17A879' }} />
                  MFA Configuration
                </button>
                <button
                  onClick={() => { onOpenSecurity(); closeAll(); }}
                  className="dropdown-item w-full"
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: '#D88A17' }} />
                  Security Center
                </button>

                <div className="dropdown-separator" />

                <button
                  onClick={() => { onLogout(); closeAll(); }}
                  className="dropdown-item danger w-full"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
