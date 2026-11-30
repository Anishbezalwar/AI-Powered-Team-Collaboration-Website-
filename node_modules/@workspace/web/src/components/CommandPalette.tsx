import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CheckSquare,
  FolderKanban,
  Hash,
  Home,
  MessageSquare,
  Plus,
  Search,
  Send,
  Shield,
  Users,
  Video,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import { Badge, Modal } from './ui/index.js';
import { navigate } from '../router.js';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  projects: any[];
  currentRole: string;
  onOpenAssignTask: () => void;
  onOpenCreateIssue: () => void;
  onOpenCreateDocument: () => void;
}

interface PaletteEntry {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  projects,
  currentRole,
  onOpenAssignTask,
  onOpenCreateIssue,
  onOpenCreateDocument,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    projects: any[];
    issues: any[];
    channels: any[];
    messages: any[];
    documents: any[];
    people: any[];
  }>({ projects: [], issues: [], channels: [], messages: [], documents: [], people: [] });
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const latestReqRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults({ projects: [], issues: [], channels: [], messages: [], documents: [], people: [] });
    setActiveIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults({ projects: [], issues: [], channels: [], messages: [], documents: [], people: [] });
      setSearching(false);
      return;
    }

    const reqId = ++latestReqRef.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      api.search
        .query(trimmed)
        .then((res) => {
          if (reqId === latestReqRef.current) setResults(res);
        })
        .catch(() => {})
        .finally(() => {
          if (reqId === latestReqRef.current) setSearching(false);
        });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  const entries: PaletteEntry[] = useMemo(() => {
    const go = (to: string) => {
      navigate(to);
      onClose();
    };

    if (query.trim().length < 2) {
      const quick: PaletteEntry[] = [
        { id: 'nav-home', category: 'Navigation', title: 'Home Dashboard', icon: <Home className="w-4 h-4 text-[#4F7CFF]" />, action: () => go('/app') },
        { id: 'nav-my-tasks', category: 'Navigation', title: 'My Tasks', icon: <CheckSquare className="w-4 h-4 text-[#22C6D8]" />, action: () => go('/app/my-tasks') },
        { id: 'nav-assigned', category: 'Navigation', title: 'Assigned By Me', icon: <Send className="w-4 h-4 text-[#4F7CFF]" />, action: () => go('/app/assigned-by-me') },
        { id: 'nav-projects', category: 'Navigation', title: 'Projects Directory', icon: <FolderKanban className="w-4 h-4 text-[#9270F8]" />, action: () => go('/app/projects') },
        { id: 'nav-chat', category: 'Navigation', title: 'Channels & Direct Messages', icon: <MessageSquare className="w-4 h-4 text-[#17A879]" />, action: () => go('/app/chat') },
        { id: 'nav-meetings', category: 'Navigation', title: 'Meetings & Video Huddles', icon: <Video className="w-4 h-4 text-[#17A879]" />, action: () => go('/app/meetings') },
        { id: 'nav-docs', category: 'Navigation', title: 'Knowledge Docs', icon: <BookOpen className="w-4 h-4 text-[#22C6D8]" />, action: () => go('/app/docs') },
        { id: 'nav-analytics', category: 'Navigation', title: 'Analytics & Insights', icon: <BarChart3 className="w-4 h-4 text-[#9270F8]" />, action: () => go('/app/analytics') },
        { id: 'nav-notifications', category: 'Navigation', title: 'Notifications Inbox', icon: <Bell className="w-4 h-4 text-[#D88A17]" />, action: () => go('/app/notifications') },
        { id: 'nav-security', category: 'Navigation', title: 'Personal Security & MFA', icon: <Shield className="w-4 h-4 text-[#D88A17]" />, action: () => go('/app/settings/security') },
      ];

      if (can(currentRole, Permissions.ISSUE_ASSIGN)) {
        quick.unshift({
          id: 'act-assign',
          category: 'Quick Action',
          title: 'Assign Task to Teammate',
          subtitle: 'Delegate tracked work with deadline and notification',
          icon: <Send className="w-4 h-4 text-[#4F7CFF]" />,
          action: () => {
            onClose();
            onOpenAssignTask();
          },
        });
      }
      if (can(currentRole, Permissions.ISSUE_CREATE)) {
        quick.splice(1, 0, {
          id: 'act-issue',
          category: 'Quick Action',
          title: 'Create New Issue',
          icon: <Plus className="w-4 h-4 text-[#22C6D8]" />,
          action: () => {
            onClose();
            onOpenCreateIssue();
          },
        });
      }
      if (can(currentRole, Permissions.DOC_CREATE)) {
        quick.splice(2, 0, {
          id: 'act-doc',
          category: 'Quick Action',
          title: 'Create Knowledge Document',
          icon: <BookOpen className="w-4 h-4 text-[#9270F8]" />,
          action: () => {
            onClose();
            onOpenCreateDocument();
          },
        });
      }
      return quick;
    }

    const list: PaletteEntry[] = [];
    for (const p of results.projects) {
      list.push({
        id: `p-${p.id}`,
        category: 'Projects',
        title: `${p.key} — ${p.name}`,
        subtitle: p.description,
        icon: <FolderKanban className="w-4 h-4 text-[#9270F8]" />,
        action: () => go(`/app/projects/${p.id}/overview`),
      });
    }
    for (const i of results.issues) {
      list.push({
        id: `i-${i.id}`,
        category: 'Issues & Tasks',
        title: `${i.issue_key} — ${i.title}`,
        subtitle: `${i.project_name} • ${i.status} • ${i.priority}`,
        icon: <CheckSquare className="w-4 h-4 text-[#4F7CFF]" />,
        action: () => go(`/app/projects/${i.project_id}/issues/${i.issue_key}`),
      });
    }
    for (const c of results.channels) {
      list.push({
        id: `c-${c.id}`,
        category: 'Channels',
        title: `#${c.name}`,
        subtitle: c.topic,
        icon: <Hash className="w-4 h-4 text-[#17A879]" />,
        action: () => go(`/app/chat/${c.id}`),
      });
    }
    for (const m of results.messages) {
      list.push({
        id: `m-${m.id}`,
        category: 'Messages',
        title: m.content,
        subtitle: `#${m.channel_name} • ${m.sender_name?.split(' (')[0]}`,
        icon: <MessageSquare className="w-4 h-4 text-[#22C6D8]" />,
        action: () => go(`/app/chat/${m.channel_id}`),
      });
    }
    for (const d of results.documents) {
      list.push({
        id: `d-${d.id}`,
        category: 'Documents',
        title: `${d.icon || '📄'} ${d.title}`,
        subtitle: `${d.space_name} • ${d.status}`,
        icon: <BookOpen className="w-4 h-4 text-[#22C6D8]" />,
        action: () => go(`/app/docs/${d.id}`),
      });
    }
    for (const u of results.people) {
      list.push({
        id: `u-${u.id}`,
        category: 'People',
        title: u.full_name?.split(' (')[0] || u.email,
        subtitle: `${u.email} • ${u.role}`,
        icon: <Users className="w-4 h-4 text-[#D88A17]" />,
        action: () => go('/app/chat'),
      });
    }
    return list;
  }, [query, results, currentRole, projects, onClose, onOpenAssignTask, onOpenCreateIssue, onOpenCreateDocument]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(Math.max(0, entries.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].action();
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Workspace Command Search" size="lg">
      <div className="space-y-3" onKeyDown={handleKeyDown}>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search issues, projects, channels, messages, docs, people, or commands…"
            className="anix-input pl-10"
          />
          {searching && (
            <span className="absolute right-3 text-[11px] text-[var(--text-muted)]">Searching…</span>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto space-y-1">
          {entries.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              {query.trim().length >= 2 ? `No workspace results found for "${query}".` : 'Start typing to search…'}
            </div>
          ) : (
            entries.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                  idx === activeIndex ? 'bg-[#4F7CFF]/15 border border-[#4F7CFF]/40' : 'hover:bg-[var(--surface-hover)] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0">{item.icon}</div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{item.title}</div>
                    {item.subtitle && <div className="text-[11px] text-[var(--text-muted)] truncate">{item.subtitle}</div>}
                  </div>
                </div>
                <Badge tone="neutral">{item.category}</Badge>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
