import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Send, Trash2 } from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { Avatar, Button, ConfirmationDialog, Drawer, useToast } from './ui/index.js';

interface ThreadDrawerProps {
  channelId: string;
  parentMessage: any | null;
  currentUser: any;
  currentRole: string;
  onClose: () => void;
  onReplySent?: () => void;
}

export const ThreadDrawer: React.FC<ThreadDrawerProps> = ({
  channelId,
  parentMessage,
  currentUser,
  currentRole,
  onClose,
  onReplySent,
}) => {
  const { pushToast } = useToast();
  const { subscribe } = useRealtime();
  const [replies, setReplies] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const loadReplies = useCallback(async () => {
    if (!parentMessage) return;
    setLoading(true);
    try {
      const data = await api.channels.getReplies(channelId, parentMessage.id);
      setReplies(data || []);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load thread', message: err?.message });
    } finally {
      setLoading(false);
    }
  }, [channelId, parentMessage, pushToast]);

  useEffect(() => {
    if (parentMessage) loadReplies();
  }, [parentMessage, loadReplies]);

  useEffect(() => {
    if (!parentMessage) return;
    const u1 = subscribe('message:new', (msg: any) => {
      if (msg.parentId === parentMessage.id) {
        setReplies((prev) => (prev.some((r) => r.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    const u2 = subscribe('message:updated', (msg: any) => {
      setReplies((prev) => prev.map((r) => (r.id === msg.id ? { ...r, content: msg.content, isEdited: true } : r)));
    });
    const u3 = subscribe('message:deleted', (data: any) => {
      setReplies((prev) => prev.filter((r) => r.id !== data.messageId));
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, [parentMessage, subscribe]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentMessage || !replyText.trim()) return;
    setSending(true);
    try {
      await api.channels.sendMessage(channelId, {
        content: replyText.trim(),
        parentId: parentMessage.id,
        clientMessageId: crypto.randomUUID(),
      });
      setReplyText('');
      onReplySent?.();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Reply failed', message: err?.message });
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (replyId: string) => {
    if (!editDraft.trim()) return;
    try {
      await api.channels.editMessage(replyId, editDraft.trim());
      setEditingId(null);
      await loadReplies();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Edit failed', message: err?.message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.channels.deleteMessage(deleteTarget.id);
      setDeleteTarget(null);
      await loadReplies();
      onReplySent?.();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Delete failed', message: err?.message });
    }
  };

  return (
    <>
      <Drawer
        open={Boolean(parentMessage)}
        onClose={onClose}
        title="Thread"
        subtitle={parentMessage ? `Started by ${(parentMessage.senderName || parentMessage.sender_name || '').split(' (')[0]}` : undefined}
        widthClass="max-w-md"
      >
        {parentMessage && (
          <div className="flex flex-col h-full">
            <div className="p-4 border-b border-[var(--border)] bg-[var(--surface-2)]/60 space-y-2">
              <div className="flex items-center gap-2">
                <Avatar name={parentMessage.senderName || parentMessage.sender_name} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {(parentMessage.senderName || parentMessage.sender_name || '').split(' (')[0]}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {new Date(parentMessage.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
              <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap">{parentMessage.content}</p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loading ? (
                <p className="text-xs text-[var(--text-muted)]">Loading replies…</p>
              ) : replies.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  No replies yet. Keep context tidy inside this thread.
                </p>
              ) : (
                replies.map((r) => {
                  const isOwn = r.senderId === currentUser?.id;
                  const canDel = isOwn || can(currentRole, Permissions.MESSAGE_DELETE);
                  return (
                    <div key={r.id} className="group flex items-start gap-2.5 text-xs">
                      <Avatar name={r.senderName || r.sender_name} size="xs" />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {(r.senderName || r.sender_name || '').split(' (')[0]}
                          </span>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {isOwn && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(r.id);
                                  setEditDraft(r.content);
                                }}
                                aria-label="Edit reply"
                                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {canDel && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(r)}
                                aria-label="Delete reply"
                                className="p-0.5 text-[var(--text-muted)] hover:text-[#D95870]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {editingId === r.id ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="anix-input text-xs"
                            />
                            <div className="flex gap-1.5">
                              <Button size="xs" variant="primary" onClick={() => handleSaveEdit(r.id)}>
                                Save
                              </Button>
                              <Button size="xs" variant="ghost" onClick={() => setEditingId(null)}>
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[var(--text-secondary)] whitespace-pre-wrap">
                            {r.content}
                            {r.isEdited && <span className="text-[10px] text-[var(--text-muted)] ml-1">(edited)</span>}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {can(currentRole, Permissions.MESSAGE_SEND) && (
              <form onSubmit={handleSend} className="p-3 border-t border-[var(--border)] bg-[var(--surface-2)] flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Reply in thread…"
                  className="anix-input flex-1 text-xs"
                />
                <Button type="submit" variant="primary" size="sm" loading={sending} disabled={!replyText.trim()}>
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete reply?"
        description="This removes the message reply from the thread for all participants."
        confirmLabel="Delete"
      />
    </>
  );
};
