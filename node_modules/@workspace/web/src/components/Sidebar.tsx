import React, { useEffect, useState } from 'react';
import {
  Kanban,
  MessageSquare,
  BookOpen,
  ShieldAlert,
  FolderKanban,
  FileText,
  Hash,
  Lock,
  Plus,
  Video,
  ChevronRight,
  Home,
  Inbox,
  BarChart3,
  Settings,
  HelpCircle,
  ChevronLeft,
  Users,
  Sparkles,
} from 'lucide-react';

export type ActiveTab = 'home' | 'agile' | 'channels' | 'meetings' | 'knowledge' | 'security';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  projects: any[];
  channels: any[];
  spaces: any[];
  meetings?: any[];
  selectedProjectId?: string;
  selectedChannelId?: string;
  selectedSpaceId?: string;
  onSelectProject: (id: string) => void;
  onSelectChannel: (id: string) => void;
  onSelectSpace: (id: string) => void;
  onOpenCreateIssue: () => void;
  onOpenCreateChannel: () => void;
  onStartInstantMeeting?: () => void;
}

const NAV_ITEMS = [
  { id: 'home',     label: 'Home',                 icon: Home,         color: '#8B9FFF' },
  { id: 'agile',    label: 'Projects & Board',    icon: Kanban,        color: '#4F7CFF' },
  { id: 'channels', label: 'Team Channels',        icon: MessageSquare, color: '#22C6D8' },
  { id: 'meetings', label: 'Meetings & Huddles',   icon: Video,         color: '#17A879' },
  { id: 'knowledge',label: 'Knowledge Base',       icon: BookOpen,      color: '#9270F8' },
  { id: 'security', label: 'Security & Audit',     icon: ShieldAlert,   color: '#D88A17' },
] as const;

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  projects,
  channels,
  spaces,
  meetings = [],
  selectedProjectId,
  selectedChannelId,
  selectedSpaceId,
  onSelectProject,
  onSelectChannel,
  onSelectSpace,
  onOpenCreateIssue,
  onOpenCreateChannel,
  onStartInstantMeeting,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 960px)').matches);

  useEffect(() => {
    const breakpoint = window.matchMedia('(max-width: 960px)');
    const syncSidebar = (event: MediaQueryListEvent | MediaQueryList) => setCollapsed(event.matches);
    syncSidebar(breakpoint);
    breakpoint.addEventListener('change', syncSidebar);
    return () => breakpoint.removeEventListener('change', syncSidebar);
  }, []);

  const regularChannels = channels.filter((c) => !c.isDm && !c.is_dm);
  const directMessages  = channels.filter((c) => c.isDm || c.is_dm);

  return (
    <aside
      className="flex flex-col border-r shrink-0 transition-all duration-240 select-none overflow-hidden"
      style={{
        width: collapsed ? 64 : 260,
        background: 'var(--surface-1)',
        borderRight: '1px solid var(--border)',
        transition: 'width 240ms cubic-bezier(0.16,1,0.3,1)',
      }}
    >
      {/* ── Top: Nav Header ── */}
      <div
        className="flex items-center px-3 py-3 shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        {!collapsed && (
          <div className="flex items-center gap-2 flex-1 overflow-hidden mr-1">
            {/* Compact wordmark */}
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-bold text-sm"
              style={{
                background: 'linear-gradient(135deg, #4F7CFF, #9270F8)',
                color: '#fff',
                fontFamily: 'var(--font-sans)',
              }}
            >
              A
            </div>
            <span
              className="text-sm font-bold truncate"
              style={{ color: 'var(--text-primary)', letterSpacing: '-0.01em' }}
            >
              ANIX OS
            </span>
            <span
              className="chip chip-blue ml-auto shrink-0"
              style={{ fontSize: 10, padding: '1px 6px' }}
            >
              WORKSPACE
            </span>
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="btn btn-ghost btn-icon-sm shrink-0 ml-auto"
          data-tip={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          style={{ color: 'var(--text-muted)' }}
        >
          {collapsed
            ? <ChevronRight className="w-4 h-4" />
            : <ChevronLeft  className="w-4 h-4" />
          }
        </button>
      </div>

      {/* ── Scrollable Body ── */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-1">

        {/* Primary Navigation */}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id as ActiveTab)}
              aria-label={item.label}
              data-tip={collapsed ? item.label : undefined}
              className="w-full text-left nav-item"
              style={
                isActive
                  ? {
                      background: `${item.color}18`,
                      color: item.color,
                      borderColor: `${item.color}28`,
                      fontWeight: 600,
                    }
                  : {}
              }
            >
              <Icon
                className="shrink-0"
                style={{
                  width: 16, height: 16,
                  color: isActive ? item.color : 'var(--text-muted)',
                }}
              />
              {!collapsed && (
                <span className="truncate text-xs">{item.label}</span>
              )}
              {!collapsed && item.id === 'channels' && channels.length > 0 && (
                <span
                  className="ml-auto chip chip-slate shrink-0"
                  style={{ fontSize: 10, padding: '1px 6px' }}
                >
                  {channels.length}
                </span>
              )}
            </button>
          );
        })}

        {/* ── Context Sub-trees ── */}
        {!collapsed && (
          <div className="mt-2 space-y-1" style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            {/* AGILE sub-tree */}
            {activeTab === 'agile' && (
              <div className="animate-slide-down">
                <div className="section-header">
                  <span className="section-label">Projects</span>
                  <button
                    onClick={onOpenCreateIssue}
                    className="btn btn-ghost btn-icon-sm"
                    data-tip="Create Issue"
                  >
                    <Plus className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                  </button>
                </div>
                {projects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onSelectProject(p.id)}
                    className={`nav-subitem w-full text-left ${selectedProjectId === p.id ? 'active' : ''}`}
                  >
                    <FolderKanban
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: selectedProjectId === p.id ? '#4F7CFF' : 'var(--text-muted)' }}
                    />
                    <span className="truncate text-xs">{p.name}</span>
                    <span
                      className="ml-auto font-mono shrink-0"
                      style={{ fontSize: 10, color: 'var(--text-disabled)' }}
                    >
                      {p.key}
                    </span>
                  </button>
                ))}
                {projects.length === 0 && (
                  <p className="px-3 py-1" style={{ fontSize: 11, color: 'var(--text-disabled)', fontStyle: 'italic' }}>
                    No projects yet
                  </p>
                )}
              </div>
            )}

            {/* CHANNELS sub-tree */}
            {activeTab === 'channels' && (
              <div className="animate-slide-down space-y-3">
                {/* Team channels */}
                <div>
                  <div className="section-header">
                    <span className="section-label">Channels</span>
                    <button
                      onClick={onOpenCreateChannel}
                      className="btn btn-ghost btn-icon-sm"
                      data-tip="New Channel"
                    >
                      <Plus className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                    </button>
                  </div>
                  {regularChannels.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onSelectChannel(c.id)}
                      className={`nav-subitem w-full text-left ${selectedChannelId === c.id ? 'active' : ''}`}
                    >
                      {c.is_private || c.isPrivate
                        ? <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: '#D88A17' }} />
                        : <Hash className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      }
                      <span className="truncate text-xs">{c.name}</span>
                    </button>
                  ))}
                </div>

                {/* Direct Messages */}
                <div>
                  <div className="section-header">
                    <span className="section-label">Direct Messages</span>
                  </div>
                  {directMessages.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onSelectChannel(c.id)}
                      className={`nav-subitem w-full text-left ${selectedChannelId === c.id ? 'active' : ''}`}
                    >
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                        style={{ background: 'linear-gradient(135deg,#4F7CFF,#9270F8)', color: '#fff' }}
                      >
                        {(c.dmUserName || c.name)?.[0]?.toUpperCase() || '?'}
                      </span>
                      <span className="truncate text-xs">
                        {c.dmUserName || c.name.replace('dm-', '')}
                      </span>
                    </button>
                  ))}
                  {directMessages.length === 0 && (
                    <p className="px-3 py-1" style={{ fontSize: 11, color: 'var(--text-disabled)', fontStyle: 'italic' }}>
                      No DMs yet
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* MEETINGS sub-tree */}
            {activeTab === 'meetings' && (
              <div className="animate-slide-down">
                <div className="section-header">
                  <span className="section-label">Quick Start</span>
                </div>
                <button
                  onClick={onStartInstantMeeting}
                  className="w-full btn btn-gradient text-xs"
                  style={{ justifyContent: 'flex-start', gap: 8, padding: '8px 12px', borderRadius: 8 }}
                >
                  <Video className="w-3.5 h-3.5 shrink-0" />
                  <span>Start Instant Meeting</span>
                  <Sparkles className="w-3 h-3 ml-auto shrink-0 opacity-70" />
                </button>
                <div
                  className="mt-3 p-3 rounded-xl"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    <Video className="w-3.5 h-3.5" style={{ color: '#7BA8FF' }} />
                    Team huddles
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Meet, capture notes, and sketch ideas together on the shared whiteboard.
                  </p>
                </div>
              </div>
            )}

            {/* KNOWLEDGE sub-tree */}
            {activeTab === 'knowledge' && (
              <div className="animate-slide-down">
                <div className="section-header">
                  <span className="section-label">Spaces</span>
                </div>
                {spaces.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onSelectSpace(s.id)}
                    className={`nav-subitem w-full text-left ${selectedSpaceId === s.id ? 'active' : ''}`}
                  >
                    <span className="shrink-0 text-sm">{s.icon || '📁'}</span>
                    <span className="truncate text-xs">{s.name}</span>
                  </button>
                ))}
                {spaces.length === 0 && (
                  <p className="px-3 py-1" style={{ fontSize: 11, color: 'var(--text-disabled)', fontStyle: 'italic' }}>
                    No spaces yet
                  </p>
                )}
              </div>
            )}

            {/* SECURITY sub-tree */}
            {activeTab === 'security' && (
              <div className="animate-slide-down">
                <div className="section-header">
                  <span className="section-label">Governance</span>
                </div>
                {['Users & Roles', 'Audit Ledger', 'Security Scanner', 'MFA Center', 'Organization'].map((item) => (
                  <button key={item} className="nav-subitem w-full text-left">
                    <span className="truncate text-xs">{item}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Workspace footer ── */}
      <div
        className="shrink-0 p-3"
        style={{ borderTop: '1px solid var(--border)', background: 'rgba(0,0,0,0.15)' }}
      >
        {!collapsed ? (
          <div className="flex items-center gap-2.5 px-1 py-1">
            <span className="sidebar-footer-mark"><Sparkles className="w-3.5 h-3.5" /></span>
            <span className="min-w-0">
              <strong className="block truncate" style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 650 }}>Your workspace</strong>
              <small className="block truncate" style={{ marginTop: 3, fontSize: 9, color: 'var(--text-disabled)' }}>Work · team · knowledge</small>
            </span>
          </div>
        ) : (
          <span className="sidebar-footer-mark mx-auto" aria-label="ANIX workspace"><Sparkles className="w-3.5 h-3.5" /></span>
        )}
      </div>
    </aside>
  );
};
