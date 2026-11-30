import React from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Home,
  Layers,
  Menu,
  MessageSquare,
  Send,
  Settings2,
  Shield,
  Video,
  X,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { AnixMark } from './AnixMark.js';
import { Avatar, Modal } from '../ui/index.js';
import { AppRoute, navigate } from '../../router.js';

export interface NavEntry {
  id: string;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  visible: boolean;
  matches: (route: AppRoute) => boolean;
}

interface SidebarProps {
  route: AppRoute;
  role: string;
  tenant: any;
  selectedProjectId?: string;
  selectedChannelId?: string;
  myOpenTasksCount: number;
  unreadChatCount: number;
  unreadNotifCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileMoreOpen: boolean;
  onSetMobileMoreOpen: (open: boolean) => void;
}

export function buildNavEntries({
  role,
  selectedProjectId,
  selectedChannelId,
  myOpenTasksCount,
  unreadChatCount,
  unreadNotifCount,
}: {
  role: string;
  selectedProjectId?: string;
  selectedChannelId?: string;
  myOpenTasksCount: number;
  unreadChatCount: number;
  unreadNotifCount: number;
}): NavEntry[] {
  const canAssign = can(role, Permissions.ISSUE_ASSIGN);
  const canAdmin = can(role, Permissions.AUDIT_READ) || can(role, Permissions.USER_MANAGE) || can(role, Permissions.SECURITY_MANAGE);

  const entries: NavEntry[] = [
    {
      id: 'home',
      label: 'Home',
      to: '/app',
      icon: Home,
      visible: true,
      matches: (r) => r.page === 'dashboard',
    },
    {
      id: 'my-tasks',
      label: 'My Tasks',
      to: '/app/my-tasks',
      icon: CheckSquare,
      badge: myOpenTasksCount,
      visible: true,
      matches: (r) => r.page === 'my-tasks',
    },
    {
      id: 'assigned-by-me',
      label: 'Assigned by Me',
      to: '/app/assigned-by-me',
      icon: Send,
      visible: canAssign,
      matches: (r) => r.page === 'assigned-by-me',
    },
    {
      id: 'projects',
      label: 'Projects',
      to: '/app/projects',
      icon: FolderKanban,
      visible: true,
      matches: (r) => r.page === 'projects' || (r.page === 'project-detail' && r.tab !== 'backlog'),
    },
    {
      id: 'backlog',
      label: 'Backlog',
      to: selectedProjectId ? `/app/projects/${selectedProjectId}/backlog` : '/app/backlog',
      icon: Layers,
      visible: true,
      matches: (r) => r.page === 'backlog' || (r.page === 'project-detail' && r.tab === 'backlog'),
    },
    {
      id: 'chat',
      label: 'Chat',
      to: selectedChannelId ? `/app/chat/${selectedChannelId}` : '/app/chat',
      icon: MessageSquare,
      badge: unreadChatCount,
      visible: true,
      matches: (r) => r.page === 'chat',
    },
    {
      id: 'meetings',
      label: 'Meetings',
      to: '/app/meetings',
      icon: Video,
      visible: true,
      matches: (r) => r.page === 'meetings',
    },
    {
      id: 'knowledge',
      label: 'Knowledge',
      to: '/app/docs',
      icon: BookOpen,
      visible: true,
      matches: (r) => r.page === 'docs',
    },
    {
      id: 'analytics',
      label: 'Analytics',
      to: '/app/analytics',
      icon: BarChart3,
      visible: can(role, Permissions.ANALYTICS_READ),
      matches: (r) => r.page === 'analytics',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      to: '/app/notifications',
      icon: Bell,
      badge: unreadNotifCount,
      visible: true,
      matches: (r) => r.page === 'notifications',
    },
    {
      id: 'security',
      label: 'Security',
      to: '/app/settings/security',
      icon: Shield,
      visible: true,
      matches: (r) => r.page === 'security',
    },
    {
      id: 'admin',
      label: 'Administration',
      to: '/app/admin/audit',
      icon: Settings2,
      visible: canAdmin,
      matches: (r) => r.page === 'admin',
    },
  ];
  return entries.filter((item) => item.visible);
}

export const Sidebar: React.FC<SidebarProps> = ({
  route,
  role,
  tenant,
  selectedProjectId,
  selectedChannelId,
  myOpenTasksCount,
  unreadChatCount,
  unreadNotifCount,
  collapsed,
  onToggleCollapse,
  mobileMoreOpen,
  onSetMobileMoreOpen,
}) => {
  const items = buildNavEntries({
    role,
    selectedProjectId,
    selectedChannelId,
    myOpenTasksCount,
    unreadChatCount,
    unreadNotifCount,
  });

  const mobilePrimaryIds = new Set(['home', 'my-tasks', 'chat', 'knowledge']);
  const mobilePrimary = items.filter((item) => mobilePrimaryIds.has(item.id));
  const mobileSecondary = items.filter((item) => !mobilePrimaryIds.has(item.id));

  return (
    <>
      {/* Desktop / Tablet Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--surface-1)] transition-all duration-200 select-none ${
          collapsed ? 'w-[68px]' : 'w-[236px]'
        }`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--border)] shrink-0">
          <button
            type="button"
            onClick={() => navigate('/app')}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <AnixMark size={28} showWordmark={!collapsed} />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.matches(route);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.to)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] border border-[#4F7CFF]/30'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] border border-transparent'
                } ${collapsed ? 'justify-center' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4F7CFF]' : 'text-[var(--text-muted)]'}`} />
                {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#325CE0] text-white leading-none">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border)] shrink-0">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 px-1.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
              <Avatar name={tenant?.name || 'Workspace'} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {tenant?.name || 'Workspace'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {role} · {tenant?.plan || 'Enterprise'}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <Avatar name={tenant?.name || 'Workspace'} size="sm" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[var(--surface-1)]/95 backdrop-blur border-t border-[var(--border)] flex items-center justify-around px-1"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active = item.matches(route);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.to)}
              className={`relative flex flex-col items-center justify-center gap-0.5 flex-1 py-1 text-[10px] font-medium ${
                active ? 'text-[#4F7CFF]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[60px]">
                {item.id === 'my-tasks' ? 'Tasks' : item.id === 'knowledge' ? 'Docs' : item.label}
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute top-1 right-1/4 w-4 h-4 rounded-full bg-[#325CE0] text-white text-[9px] font-bold flex items-center justify-center">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSetMobileMoreOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 text-[10px] font-medium ${
            mobileMoreOpen ? 'text-[#4F7CFF]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Navigation Sheet */}
      <Modal
        open={mobileMoreOpen}
        onClose={() => onSetMobileMoreOpen(false)}
        title="Workspace Navigation"
        subtitle={`${tenant?.name || 'Workspace'} · ${role}`}
        mobileSheet
      >
        <div className="grid grid-cols-2 gap-2 pb-2">
          {mobileSecondary.map((item) => {
            const Icon = item.icon;
            const active = item.matches(route);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigate(item.to);
                  onSetMobileMoreOpen(false);
                }}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#4F7CFF]/15 border-[#4F7CFF]/40 text-[var(--text-primary)]'
                    : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-4 h-4 text-[#4F7CFF] shrink-0" />
                <span className="truncate flex-1">{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#325CE0] text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => onSetMobileMoreOpen(false)}
          className="mt-2 w-full py-2 rounded-lg border border-[var(--border)] text-xs text-[var(--text-muted)] flex items-center justify-center gap-1.5"
        >
          <X className="w-3.5 h-3.5" /> Close
        </button>
      </Modal>
    </>
  );
};
