import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  FolderPlus,
  Kanban,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Send,
  Shield,
  Sun,
  Video,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { Avatar, Breadcrumb, BreadcrumbItem, Button, Dropdown, NotificationItemCard } from '../ui/index.js';
import { AnixMark } from './AnixMark.js';
import { navigate } from '../../router.js';
import type { RealtimeConnectionStatus } from '../../hooks/useRealtime.js';

interface HeaderProps {
  breadcrumbs: BreadcrumbItem[];
  currentTenant: any;
  currentUser: any;
  currentRole: string;
  allMemberships: any[];
  realtimeStatus: RealtimeConnectionStatus;
  theme: 'dark' | 'light';
  notifications: any[];
  unreadCount: number;
  onToggleTheme: () => void;
  onSwitchTenant: (tenantId: string) => void;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  onAssignTask: () => void;
  onCreateIssue: () => void;
  onCreateProject: () => void;
  onCreateChannel: () => void;
  onCreateDocument: () => void;
  onStartMeeting: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenNotificationTarget: (notification: any) => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  breadcrumbs,
  currentTenant,
  currentUser,
  currentRole,
  allMemberships,
  realtimeStatus,
  theme,
  notifications,
  unreadCount,
  onToggleTheme,
  onSwitchTenant,
  onOpenSearch,
  onOpenMobileMenu,
  onAssignTask,
  onCreateIssue,
  onCreateProject,
  onCreateChannel,
  onCreateDocument,
  onStartMeeting,
  onMarkNotificationRead,
  onMarkAllRead,
  onOpenNotificationTarget,
  onLogout,
}) => {
  const [orgOpen, setOrgOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const canAssign = can(currentRole, Permissions.ISSUE_ASSIGN);
  const canCreateIssue = can(currentRole, Permissions.ISSUE_CREATE);
  const canCreateProject = can(currentRole, Permissions.PROJECT_CREATE);
  const canCreateChannel = can(currentRole, Permissions.CHANNEL_CREATE);
  const canCreateDoc = can(currentRole, Permissions.DOC_CREATE);

  const statusMeta =
    realtimeStatus === 'connected'
      ? { label: 'Live', dot: 'bg-[#17A879]', text: 'text-[#17A879]' }
      : realtimeStatus === 'reconnecting'
      ? { label: 'Syncing', dot: 'bg-[#D88A17]', text: 'text-[#D88A17]' }
      : { label: 'Offline', dot: 'bg-[#D95870]', text: 'text-[#D95870]' };

  const memberships = allMemberships?.length
    ? allMemberships
    : currentTenant
    ? [{ tenant_id: currentTenant.id, tenant_name: currentTenant.name, role: currentRole }]
    : [];

  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 border-b border-[var(--border)] bg-[var(--surface-1)]/95 backdrop-blur flex items-center justify-between gap-3 z-30">
      {/* Left: Mobile Menu + Brand/Breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="md:hidden">
          <AnixMark size={24} />
        </div>

        <div className="hidden md:flex items-center gap-2 min-w-0">
          {memberships.length > 1 ? (
            <Dropdown
              open={orgOpen}
              onClose={() => setOrgOpen(false)}
              align="left"
              widthClass="w-60"
              trigger={
                <button
                  type="button"
                  onClick={() => setOrgOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text-secondary)]"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#4F7CFF]" />
                  <span className="truncate max-w-[140px]">{currentTenant?.name}</span>
                  <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
                </button>
              }
            >
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Switch workspace
              </div>
              {memberships.map((m: any) => {
                const isCurrent = m.tenant_id === currentTenant?.id;
                return (
                  <button
                    key={m.tenant_id}
                    type="button"
                    onClick={() => {
                      onSwitchTenant(m.tenant_id);
                      setOrgOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left ${
                      isCurrent
                        ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{m.tenant_name}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{m.role}</div>
                    </div>
                    {isCurrent && <Check className="w-3.5 h-3.5 text-[#4F7CFF] shrink-0" />}
                  </button>
                );
              })}
            </Dropdown>
          ) : null}

          <Breadcrumb items={breadcrumbs} />
        </div>
      </div>

      {/* Center: Global Search */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="hidden sm:flex items-center justify-between gap-3 w-56 lg:w-80 h-8 px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--border-strong)] text-xs text-[var(--text-muted)] transition-colors"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Search or run a command</span>
        </span>
        <kbd aria-hidden="true" className="px-1.5 py-0.5 rounded bg-[var(--surface-3)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
          Ctrl K
        </kbd>
      </button>

      {/* Right: Create, Live Status, Notifications, Profile */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search"
          className="sm:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Create Menu */}
        <Dropdown
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          widthClass="w-52"
          trigger={
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen((v) => !v)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              <span className="hidden sm:inline">Create</span>
            </Button>
          }
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Create in {currentTenant?.name || 'workspace'}
          </div>
          {canAssign && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                onAssignTask();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] font-medium"
            >
              <Send className="w-3.5 h-3.5 text-[#4F7CFF]" />
              Assign Task
            </button>
          )}
          {canCreateIssue && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                onCreateIssue();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              <Kanban className="w-3.5 h-3.5 text-[#22C6D8]" />
              New Issue
            </button>
          )}
          {canCreateProject && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                onCreateProject();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#9270F8]" />
              New Project
            </button>
          )}
          {canCreateChannel && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                onCreateChannel();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#17A879]" />
              New Channel
            </button>
          )}
          {canCreateDoc && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                onCreateDocument();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#D88A17]" />
              New Document
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreateOpen(false);
              onStartMeeting();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <Video className="w-3.5 h-3.5 text-[#17A879]" />
            Start Meeting
          </button>
        </Dropdown>

        {/* Live Status Pill */}
        <span
          title={`Realtime status: ${statusMeta.label}`}
          className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[11px] font-medium text-[var(--text-secondary)]"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
          <span>{statusMeta.label}</span>
        </span>

        {/* Notifications Popover */}
        <Dropdown
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          widthClass="w-80 sm:w-96"
          trigger={
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#325CE0] text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          }
        >
          <div className="flex items-center justify-between px-2.5 py-2 border-b border-[var(--border)]">
            <span className="text-xs font-bold text-[var(--text-primary)]">Notifications</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[11px] text-[#4F7CFF] hover:underline"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  navigate('/app/notifications');
                }}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                View all
              </button>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto p-2 space-y-2">
            {notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                You are caught up on notifications.
              </div>
            ) : (
              notifications.slice(0, 5).map((n) => (
                <NotificationItemCard
                  key={n.id}
                  notification={n}
                  onOpen={() => {
                    setNotifOpen(false);
                    onOpenNotificationTarget(n);
                  }}
                  onMarkRead={() => onMarkNotificationRead(n.id)}
                />
              ))
            )}
          </div>
        </Dropdown>

        {/* Profile Menu */}
        <Dropdown
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          widthClass="w-60"
          trigger={
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-2 p-1 rounded-lg hover:bg-[var(--surface-hover)]"
            >
              <span className="sr-only">Account menu</span>
              <span aria-hidden="true">
                <Avatar name={currentUser?.fullName} size="sm" />
              </span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)] hidden sm:block" />
            </button>
          }
        >
          <div className="px-3 py-2 border-b border-[var(--border)] mb-1">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              {currentUser?.fullName}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">{currentUser?.email}</div>
            <div className="mt-1 inline-flex px-1.5 py-0.5 rounded bg-[#4F7CFF]/15 text-[#4F7CFF] text-[10px] font-semibold">
              {currentRole} · {currentTenant?.name}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate('/app/settings/security');
            }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <Shield className="w-3.5 h-3.5 text-[#4F7CFF]" />
            Personal Security & MFA
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleTheme();
            }}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[#D88A17]" /> : <Moon className="w-3.5 h-3.5 text-[#4F7CFF]" />}
              Appearance
            </span>
            <span className="text-[10px] uppercase font-mono text-[var(--text-muted)]">{theme}</span>
          </button>

          <div className="my-1 border-t border-[var(--border)]" />

          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              onLogout();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[#D95870] hover:bg-[#D95870]/10 font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </Dropdown>
      </div>
    </header>
  );
};
