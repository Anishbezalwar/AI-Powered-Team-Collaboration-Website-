import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  Hash,
  Lock,
  MessageCircle,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import { useRealtime } from '../hooks/useRealtime.js';
import {
  Avatar,
  Badge,
  Button,
  Combobox,
  ConfirmationDialog,
  DatePicker,
  EmptyState,
  Input,
  Modal,
  PriorityBadge,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
  useToast,
} from './ui/index.js';
import { ThreadDrawer } from './ThreadDrawer.js';
import { navigate } from '../router.js';

interface ChannelsViewProps {
  currentUser: any;
  currentRole: string;
  projects: any[];
  selectedChannelId?: string;
  onSelectChannel: (channelId: string) => void;
  onOpenCreateChannel: () => void;
  onLaunchMeeting: (title: string, channelId: string) => void;
  onOpenIssue?: (issueKey: string, projectId?: string) => void;
  onUnreadTotalChange?: (totalUnread: number) => void;
}

const REACTION_EMOJIS = ['👍', '🚀', '✅', '❤️'];

export const ChannelsView: React.FC<ChannelsViewProps> = ({
  currentUser,
  currentRole,
  projects,
  selectedChannelId,
  onSelectChannel,
  onOpenCreateChannel,
  onLaunchMeeting,
  onOpenIssue,
  onUnreadTotalChange,
}) => {
  const { pushToast } = useToast();
  const { subscribe, joinChannel, startTyping, stopTyping } = useRealtime();

  const [channels, setChannels] = useState<any[]>([]);
  const [colleagues, setColleagues] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [channelSearch, setChannelSearch] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  const [threadParent, setThreadParent] = useState<any | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // Convert-to-issue modal
  const [convertMsg, setConvertMsg] = useState<any | null>(null);
  const [convProjectId, setConvProjectId] = useState('');
  const [convTitle, setConvTitle] = useState('');
  const [convPriority, setConvPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [convAssignee, setConvAssignee] = useState('');
  const [convDue, setConvDue] = useState('');
  const [converting, setConverting] = useState(false);

  // Start DM modal
  const [dmModalOpen, setDmModalOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || channels[0] || null,
    [channels, selectedChannelId]
  );

  const loadChannels = useCallback(async () => {
    try {
      const [chans, colls] = await Promise.all([api.channels.list(), api.channels.colleagues().catch(() => [])]);
      setChannels(chans || []);
      setColleagues(colls || []);
      const totalUnread = (chans || []).reduce((sum: number, c: any) => sum + (Number(c.unreadCount) || 0), 0);
      onUnreadTotalChange?.(totalUnread);

      if ((!selectedChannelId || !(chans || []).some((c: any) => c.id === selectedChannelId)) && chans?.[0]) {
        onSelectChannel(chans[0].id);
      }
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load channels', message: err?.message });
    }
  }, [selectedChannelId, onSelectChannel, onUnreadTotalChange, pushToast]);

  const loadMessages = useCallback(async () => {
    if (!activeChannel) return;
    setLoadingMsgs(true);
    try {
      const rows = await api.channels.getMessages(activeChannel.id, messageSearch.trim() || undefined);
      setMessages(rows || []);
      await api.channels.markRead(activeChannel.id).catch(() => {});
      setChannels((prev) =>
        prev.map((c) => (c.id === activeChannel.id ? { ...c, unreadCount: 0 } : c))
      );
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load messages', message: err?.message });
    } finally {
      setLoadingMsgs(false);
    }
  }, [activeChannel?.id, messageSearch, pushToast]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (!activeChannel) return;
    joinChannel(activeChannel.id);
    loadMessages();
  }, [activeChannel?.id, loadMessages, joinChannel]);

  // Live WS listeners
  useEffect(() => {
    const u1 = subscribe('message:new', (msg: any) => {
      if (msg.channelId === activeChannel?.id && !msg.parentId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      } else if (msg.senderId !== currentUser?.id) {
        setChannels((prev) =>
          prev.map((c) => (c.id === msg.channelId ? { ...c, unreadCount: (c.unreadCount || 0) + 1 } : c))
        );
      }
    });
    const u2 = subscribe('message:updated', (msg: any) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, content: msg.content, isEdited: true } : m))
      );
    });
    const u3 = subscribe('message:deleted', (data: any) => {
      setMessages((prev) => prev.filter((m) => m.id !== data.messageId));
    });
    const u4 = subscribe('message:reaction', (data: any) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, reactions: data.reactions } : m))
      );
    });
    const u5 = subscribe('message:pinned', (data: any) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, isPinned: data.isPinned } : m))
      );
    });
    const u6 = subscribe('channel:created', () => {
      loadChannels();
    });
    const u7 = subscribe('typing:update', (data: any) => {
      if (data.channelId === activeChannel?.id && data.userId !== currentUser?.id) {
        setTypingUser(data.isTyping ? data.userName || 'Teammate' : null);
      }
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
    };
  }, [activeChannel?.id, currentUser?.id, loadChannels, subscribe]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const match = val.match(/@([A-Za-z0-9._-]*)$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);

    if (activeChannel) {
      const displayName = currentUser?.fullName?.split(' (')[0] || 'Member';
      if (val.trim()) startTyping(activeChannel.id, displayName);
      else stopTyping(activeChannel.id, displayName);
    }
  };

  const insertMention = (fullName: string) => {
    const firstWord = fullName.split(/[\s(]/)[0];
    setDraft((prev) => prev.replace(/@([A-Za-z0-9._-]*)$/, `@${firstWord} `));
    setMentionQuery(null);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || !draft.trim()) return;
    setSending(true);
    try {
      await api.channels.sendMessage(activeChannel.id, {
        content: draft.trim(),
        clientMessageId: crypto.randomUUID(),
      });
      setDraft('');
      setMentionQuery(null);
      stopTyping(activeChannel.id, currentUser?.fullName?.split(' (')[0] || 'Member');
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Message failed', message: err?.message });
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!editContent.trim()) return;
    try {
      await api.channels.editMessage(msgId, editContent.trim());
      setEditingMsgId(null);
      await loadMessages();
      pushToast({ tone: 'success', title: 'Message edited' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Edit failed', message: err?.message });
    }
  };

  const handleDeleteMsg = async () => {
    if (!deleteTarget) return;
    try {
      await api.channels.deleteMessage(deleteTarget.id);
      setDeleteTarget(null);
      await loadMessages();
      pushToast({ tone: 'info', title: 'Message deleted' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Delete failed', message: err?.message });
    }
  };

  const handleReaction = async (msgId: string, emoji: string) => {
    try {
      await api.channels.toggleReaction(msgId, emoji);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Reaction failed', message: err?.message });
    }
  };

  const handleTogglePin = async (msgId: string) => {
    try {
      await api.channels.togglePin(msgId);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Pin failed', message: err?.message });
    }
  };

  const handleOpenConvert = (msg: any) => {
    setConvertMsg(msg);
    setConvProjectId(activeChannel?.project_id || projects[0]?.id || '');
    setConvTitle(msg.content.slice(0, 100));
    setConvPriority('medium');
    setConvAssignee('');
    setConvDue('');
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertMsg || !convProjectId || convTitle.trim().length < 3) return;
    setConverting(true);
    try {
      const created = await api.channels.convertToIssue(convertMsg.id, {
        projectId: convProjectId,
        title: convTitle.trim(),
        description: `Converted from #${activeChannel?.name || 'channel'} message:\n\n> ${convertMsg.content}`,
        type: 'task',
        priority: convPriority,
        assigneeId: convAssignee || undefined,
        dueDate: convDue || undefined,
      });
      pushToast({
        tone: 'success',
        title: `Created ${created.issue_key}`,
        message: 'Linked task card added directly into conversation.',
      });
      setConvertMsg(null);
      await loadMessages();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Conversion failed', message: err?.message });
    } finally {
      setConverting(false);
    }
  };

  const handleStartDm = async (targetUserId: string) => {
    try {
      const dm = await api.channels.createDm(targetUserId);
      setDmModalOpen(false);
      await loadChannels();
      onSelectChannel(dm.id);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not open DM', message: err?.message });
    }
  };

  const visibleChannels = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    return channels.filter((c) => {
      const display = (c.isDm ? c.dmUserName || c.name : c.name || '').toLowerCase();
      return !q || display.includes(q);
    });
  }, [channels, channelSearch]);

  const standardChannels = visibleChannels.filter((c) => !c.isDm);
  const dmChannels = visibleChannels.filter((c) => c.isDm);
  const displayMessages = showPinnedOnly ? messages.filter((m) => m.isPinned) : messages;

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    return colleagues
      .filter((u) => (u.full_name || u.email || '').toLowerCase().includes(mentionQuery))
      .slice(0, 5);
  }, [colleagues, mentionQuery]);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-[var(--app-bg)]">
      {/* Left Channels & DMs Sidebar */}
      <aside className="w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface-1)] hidden md:flex flex-col">
        <div className="p-3 border-b border-[var(--border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Workspace Chat</h2>
            {can(currentRole, Permissions.CHANNEL_CREATE) && (
              <Button variant="ghost" size="xs" onClick={onOpenCreateChannel} aria-label="New channel">
                <Plus className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
          <SearchInput
            value={channelSearch}
            onChange={(e) => setChannelSearch(e.target.value)}
            onClear={() => setChannelSearch('')}
            placeholder="Filter channels…"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          <div className="space-y-0.5">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Channels ({standardChannels.length})
            </div>
            {standardChannels.map((ch) => {
              const active = activeChannel?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChannel(ch.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    active
                      ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {ch.isPrivate ? <Lock className="w-3.5 h-3.5 text-[#D88A17] shrink-0" /> : <Hash className="w-3.5 h-3.5 text-[#4F7CFF] shrink-0" />}
                    <span className="truncate">{ch.name}</span>
                  </span>
                  {ch.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#325CE0] text-white">
                      {ch.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5">
            <div className="px-2 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <span>Direct Messages ({dmChannels.length})</span>
              <button
                type="button"
                onClick={() => setDmModalOpen(true)}
                aria-label="Start direct message"
                className="text-[#4F7CFF] hover:text-white"
              >
                <UserPlus className="w-3.5 h-3.5" />
              </button>
            </div>
            {dmChannels.map((ch) => {
              const active = activeChannel?.id === ch.id;
              const label = (ch.dmUserName || ch.name || '').split(' (')[0];
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChannel(ch.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    active
                      ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Avatar name={label} size="xs" />
                    <span className="truncate">{label}</span>
                  </span>
                  {ch.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#325CE0] text-white">
                      {ch.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Chat Pane */}
      <section className="flex-1 flex flex-col min-w-0">
        {!activeChannel ? (
          <div className="p-6 flex-1 flex items-center justify-center">
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title="No channel selected"
              description="Select or create a workspace channel to start collaborating."
            />
          </div>
        ) : (
          <>
            {/* Channel Header */}
            <header className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-1)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <select
                  aria-label="Switch channel"
                  value={activeChannel.id}
                  onChange={(e) => onSelectChannel(e.target.value)}
                  className="md:hidden anix-input w-44 text-xs"
                >
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.isDm ? `@ ${c.dmUserName || c.name}` : `# ${c.name}`}
                    </option>
                  ))}
                </select>
                <div className="hidden md:flex items-center gap-2 min-w-0">
                  {activeChannel.isPrivate ? <Lock className="w-4 h-4 text-[#D88A17]" /> : <Hash className="w-4 h-4 text-[#4F7CFF]" />}
                  <h1 className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {activeChannel.isDm ? activeChannel.dmUserName?.split(' (')[0] || activeChannel.name : activeChannel.name}
                  </h1>
                  {activeChannel.topic && (
                    <span className="text-xs text-[var(--text-muted)] truncate hidden xl:inline">
                      — {activeChannel.topic}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-44 sm:w-56">
                  <SearchInput
                    value={messageSearch}
                    onChange={(e) => setMessageSearch(e.target.value)}
                    onClear={() => setMessageSearch('')}
                    placeholder="Search channel…"
                  />
                </div>
                <Button
                  variant={showPinnedOnly ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setShowPinnedOnly((p) => !p)}
                  leftIcon={<Pin className="w-3.5 h-3.5" />}
                >
                  Pinned
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDmModalOpen(true)}
                  className="md:hidden"
                >
                  DM
                </Button>
                {can(currentRole, Permissions.MEETING_CREATE) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onLaunchMeeting(`${activeChannel.name} Huddle`, activeChannel.id)}
                    leftIcon={<Video className="w-3.5 h-3.5 text-[#17A879]" />}
                  >
                    <span className="hidden sm:inline">Start Huddle</span>
                  </Button>
                )}
              </div>
            </header>

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {loadingMsgs ? (
                <p className="text-xs text-[var(--text-muted)]">Loading messages…</p>
              ) : displayMessages.length === 0 ? (
                <EmptyState
                  icon={<MessageCircle className="w-5 h-5" />}
                  title={showPinnedOnly ? 'No pinned messages' : 'No messages yet'}
                  description={
                    showPinnedOnly
                      ? 'Pin key decisions or announcements to highlight them here.'
                      : 'Kick off the conversation or convert action items directly into tracked tasks.'
                  }
                />
              ) : (
                displayMessages.map((m) => {
                  const isOwn = m.senderId === currentUser?.id;
                  const canDel = isOwn || can(currentRole, Permissions.MESSAGE_DELETE);
                  const canPin = can(currentRole, Permissions.MESSAGE_PIN);
                  const canConvert = can(currentRole, Permissions.MESSAGE_CONVERT);

                  return (
                    <div
                      key={m.id}
                      className={`group rounded-xl border p-3 transition-colors space-y-2 ${
                        m.isPinned
                          ? 'border-[#D88A17]/40 bg-[#D88A17]/5'
                          : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--surface-1)]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Avatar name={m.senderName} size="md" />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[var(--text-primary)]">
                                {(m.senderName || 'Member').split(' (')[0]}
                              </span>
                              <span className="text-[10px] text-[var(--text-muted)]">
                                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {m.isPinned && <Badge tone="warning">Pinned</Badge>}
                            </div>

                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              {REACTION_EMOJIS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => handleReaction(m.id, em)}
                                  className="px-1.5 py-0.5 rounded hover:bg-[var(--surface-3)] text-xs"
                                  aria-label={`React with ${em}`}
                                >
                                  {em}
                                </button>
                              ))}
                              <Button variant="ghost" size="xs" onClick={() => setThreadParent(m)}>
                                Reply
                              </Button>
                              {canPin && (
                                <Button variant="ghost" size="xs" onClick={() => handleTogglePin(m.id)}>
                                  {m.isPinned ? 'Unpin' : 'Pin'}
                                </Button>
                              )}
                              {canConvert && !m.convertedToIssueId && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => handleOpenConvert(m)}
                                  leftIcon={<CheckSquare className="w-3 h-3 text-[#22C6D8]" />}
                                >
                                  Create Task
                                </Button>
                              )}
                              {isOwn && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(m.id);
                                    setEditContent(m.content);
                                  }}
                                  aria-label="Edit message"
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDel && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(m)}
                                  aria-label="Delete message"
                                  className="p-1 text-[var(--text-muted)] hover:text-[#D95870]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {editingMsgId === m.id ? (
                            <div className="space-y-2 pt-1">
                              <Textarea
                                rows={2}
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                              />
                              <div className="flex gap-2">
                                <Button size="xs" variant="primary" onClick={() => handleSaveEdit(m.id)}>
                                  Save edit
                                </Button>
                                <Button size="xs" variant="ghost" onClick={() => setEditingMsgId(null)}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                              {m.content}
                              {m.isEdited && <span className="text-[10px] text-[var(--text-muted)] ml-1.5">(edited)</span>}
                            </p>
                          )}

                          {/* Converted Task Card */}
                          {m.convertedToIssueId && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenIssue
                                  ? onOpenIssue(m.linkedIssueKey || m.convertedToIssueId, m.linkedIssueProjectId)
                                  : navigate(`/app/projects/${m.linkedIssueProjectId}/issues/${m.linkedIssueKey}`)
                              }
                              className="mt-1.5 w-full max-w-md text-left rounded-xl border border-[#4F7CFF]/35 bg-[#4F7CFF]/10 px-3 py-2 flex items-center justify-between gap-2 hover:border-[#4F7CFF]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#7EA3FF]">
                                  <CheckSquare className="w-3 h-3" />
                                  <span>Converted to Tracked Task</span>
                                  <span className="font-mono">{m.linkedIssueKey}</span>
                                </div>
                                <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                                  {m.linkedIssueTitle || 'View linked task'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.linkedIssueStatus && <StatusBadge status={m.linkedIssueStatus} />}
                                {m.linkedIssuePriority && <PriorityBadge priority={m.linkedIssuePriority} />}
                                <ExternalLink className="w-3 h-3 text-[#7EA3FF]" />
                              </div>
                            </button>
                          )}

                          {/* Reactions & Thread summary */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {(m.reactions || []).map((r: any) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => handleReaction(m.id, r.emoji)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border ${
                                  (r.users || []).includes(currentUser?.id)
                                    ? 'border-[#4F7CFF] bg-[#4F7CFF]/15 text-[var(--text-primary)]'
                                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)]'
                                }`}
                              >
                                <span>{r.emoji}</span>
                                <span>{r.count}</span>
                              </button>
                            ))}

                            {m.replyCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setThreadParent(m)}
                                className="text-[11px] font-medium text-[#7EA3FF] hover:underline"
                              >
                                {m.replyCount} {m.replyCount === 1 ? 'reply' : 'replies'} →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            {can(currentRole, Permissions.MESSAGE_SEND) && (
              <div className="p-3 border-t border-[var(--border)] bg-[var(--surface-1)] relative">
                {typingUser && (
                  <div className="text-[11px] text-[var(--text-muted)] pb-1">{typingUser} is typing…</div>
                )}

                {mentionMatches.length > 0 && (
                  <div className="absolute bottom-full left-3 mb-1 w-64 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-xl p-1 z-20">
                    {mentionMatches.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => insertMention(u.full_name || u.email)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--surface-hover)] flex items-center gap-2 text-xs"
                      >
                        <Avatar name={u.full_name} size="xs" />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {u.full_name?.split(' (')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    placeholder={`Message ${activeChannel.isDm ? activeChannel.dmUserName?.split(' (')[0] : `#${activeChannel.name}`} (@ to mention)…`}
                    className="anix-input flex-1"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={sending}
                    disabled={!draft.trim()}
                    leftIcon={<Send className="w-3.5 h-3.5" />}
                  >
                    Send
                  </Button>
                </form>
              </div>
            )}
          </>
        )}
      </section>

      <ThreadDrawer
        channelId={activeChannel?.id || ''}
        parentMessage={threadParent}
        currentUser={currentUser}
        currentRole={currentRole}
        onClose={() => setThreadParent(null)}
        onReplySent={loadMessages}
      />

      {/* Start DM modal */}
      <Modal
        open={dmModalOpen}
        onClose={() => setDmModalOpen(false)}
        title="Start Direct Message"
        subtitle="Open a private encrypted thread with any active workspace teammate"
        size="sm"
      >
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {colleagues
            .filter((c) => c.id !== currentUser?.id)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleStartDm(c.id)}
                className="w-full text-left rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:border-[#4F7CFF] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={c.full_name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {c.full_name?.split(' (')[0]}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">{c.email}</div>
                  </div>
                </div>
                <Badge tone="neutral">{c.role}</Badge>
              </button>
            ))}
        </div>
      </Modal>

      {/* Convert message to Issue / Task modal */}
      <Modal
        open={Boolean(convertMsg)}
        onClose={() => setConvertMsg(null)}
        title="Convert Message to Tracked Task"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConvertMsg(null)}>
              Cancel
            </Button>
            <Button type="submit" form="convert-msg-form" variant="primary" size="sm" loading={converting}>
              Create & link task
            </Button>
          </div>
        }
      >
        <form id="convert-msg-form" onSubmit={handleConvertSubmit} className="space-y-3.5">
          <Select
            label="Target project"
            value={convProjectId}
            onChange={(e) => setConvProjectId(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` }))}
          />
          <Input
            label="Task title"
            required
            value={convTitle}
            onChange={(e) => setConvTitle(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Priority"
              value={convPriority}
              onChange={(e) => setConvPriority(e.target.value as any)}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
            <DatePicker label="Due date" value={convDue} onChange={(e) => setConvDue(e.target.value)} />
          </div>
          <Combobox
            label="Assignee (optional)"
            value={convAssignee}
            onChange={setConvAssignee}
            options={colleagues.map((c) => ({
              value: c.id,
              label: c.full_name?.split(' (')[0] || c.email,
              subtitle: c.email,
              badge: c.role,
            }))}
          />
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteMsg}
        title="Delete message?"
        description="This permanently removes the message and its replies from the channel."
        confirmLabel="Delete message"
      />
    </div>
  );
};
