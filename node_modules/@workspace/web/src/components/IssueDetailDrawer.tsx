import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Copy,
  History,
  Link2,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import {
  Avatar,
  Badge,
  Button,
  Combobox,
  ConfirmationDialog,
  DatePicker,
  Drawer,
  Input,
  PriorityBadge,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  Textarea,
  useToast,
} from './ui/index.js';
import { navigate } from '../router.js';

interface IssueDetailContentProps {
  issueIdOrKey: string;
  currentRole: string;
  sprints?: any[];
  allIssues?: any[];
  onUpdated?: () => void;
  onDeleted?: () => void;
  onNavigateIssue?: (projectId: string, issueKey: string) => void;
}

export const IssueDetailContent: React.FC<IssueDetailContentProps> = ({
  issueIdOrKey,
  currentRole,
  sprints = [],
  allIssues = [],
  onUpdated,
  onDeleted,
  onNavigateIssue,
}) => {
  const { pushToast } = useToast();
  const [issue, setIssue] = useState<any | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'details' | 'comments' | 'links' | 'activity' | 'history'>('details');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkType, setLinkType] = useState<'blocks' | 'blocked_by' | 'relates_to' | 'duplicates'>('relates_to');
  const [linking, setLinking] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canUpdate = can(currentRole, Permissions.ISSUE_UPDATE);
  const canAssign = can(currentRole, Permissions.ISSUE_ASSIGN);
  const canTransition = can(currentRole, Permissions.ISSUE_TRANSITION);
  const canDelete = can(currentRole, Permissions.ISSUE_DELETE);
  const canLink = can(currentRole, Permissions.ISSUE_LINK);

  const loadDetail = useCallback(async () => {
    if (!issueIdOrKey) return;
    setLoading(true);
    try {
      const data = await api.issues.get(issueIdOrKey);
      setIssue(data);
      setTitle(data.title || '');
      setDescription(data.description || '');
      if (data.project_id) {
        const m = await api.issues.listAssignableMembers(data.project_id).catch(() => []);
        setMembers(m || []);
      }
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load issue', message: err?.message });
    } finally {
      setLoading(false);
    }
  }, [issueIdOrKey, pushToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const patchField = async (patch: Record<string, any>, toastMsg?: string) => {
    if (!issue) return;
    setSaving(true);
    try {
      await api.issues.update(issue.id, { ...patch, version: issue.version });
      await loadDetail();
      onUpdated?.();
      if (toastMsg) pushToast({ tone: 'success', title: toastMsg });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Update failed', message: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveText = () => {
    if (!issue || title.trim().length < 3) return;
    patchField({ title: title.trim(), description }, 'Issue details saved');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !commentText.trim()) return;
    setPostingComment(true);
    try {
      await api.issues.addComment(issue.id, commentText.trim());
      setCommentText('');
      await loadDetail();
      pushToast({ tone: 'success', title: 'Comment posted' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Comment failed', message: err?.message });
    } finally {
      setPostingComment(false);
    }
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !linkTargetId) return;
    setLinking(true);
    try {
      await api.issues.link(issue.id, { targetIssueId: linkTargetId, type: linkType });
      setLinkTargetId('');
      await loadDetail();
      pushToast({ tone: 'success', title: 'Dependency linked' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Link blocked', message: err?.message || 'Cycle or duplicate detected.' });
    } finally {
      setLinking(false);
    }
  };

  const handleDelete = async () => {
    if (!issue) return;
    setDeleting(true);
    try {
      await api.issues.delete(issue.id);
      pushToast({ tone: 'success', title: `${issue.issue_key} deleted` });
      setDeleteOpen(false);
      onUpdated?.();
      onDeleted?.();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Delete failed', message: err?.message });
    } finally {
      setDeleting(false);
    }
  };

  const copyShareUrl = () => {
    if (!issue) return;
    const url = `${window.location.origin}/app/projects/${issue.project_id}/issues/${issue.issue_key}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast({ tone: 'info', title: 'Issue link copied', message: issue.issue_key });
  };

  if (loading && !issue) {
    return (
      <div className="p-5 space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (!issue) {
    return <div className="p-6 text-xs text-[var(--text-muted)]">Issue not found in this workspace.</div>;
  }

  return (
    <div className="p-5 space-y-5">
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="blue">{issue.issue_key}</Badge>
          {issue.task_category && <Badge tone="cyan">{issue.task_category}</Badge>}
          <PriorityBadge priority={issue.priority} />
          <StatusBadge status={issue.status} />
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="xs" onClick={copyShareUrl} leftIcon={<Copy className="w-3 h-3" />}>
            Copy Link
          </Button>
          {canDelete && (
            <Button variant="danger" size="xs" onClick={() => setDeleteOpen(true)} leftIcon={<Trash2 className="w-3 h-3" />}>
              Delete
            </Button>
          )}
        </div>
      </div>

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as any)}
        items={[
          { id: 'details', label: 'Details' },
          { id: 'comments', label: 'Comments', count: issue.comments?.length || 0 },
          { id: 'links', label: 'Links', count: issue.links?.length || 0 },
          { id: 'activity', label: 'Activity', count: issue.activity?.length || 0 },
          { id: 'history', label: 'History', count: issue.history?.length || 0 },
        ]}
      />

      {tab === 'details' && (
        <div className="space-y-4">
          <Input
            label="Title"
            value={title}
            disabled={!canUpdate}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label="Description"
            rows={4}
            value={description}
            disabled={!canUpdate}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Context, acceptance criteria, or notes…"
          />
          {canUpdate && (title !== issue.title || description !== (issue.description || '')) && (
            <div className="flex justify-end">
              <Button variant="primary" size="sm" loading={saving} onClick={handleSaveText}>
                Save title & description
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[var(--border)]">
            <Select
              label="Workflow status"
              value={issue.status}
              disabled={!canTransition || saving}
              onChange={(e) => patchField({ status: e.target.value }, `Status -> ${e.target.value}`)}
              options={[
                { value: 'backlog', label: 'Backlog' },
                { value: 'todo', label: 'To Do' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'review', label: 'In Review' },
                { value: 'done', label: 'Done' },
              ]}
            />
            <Select
              label="Priority"
              value={issue.priority}
              disabled={!canUpdate || saving}
              onChange={(e) => patchField({ priority: e.target.value }, `Priority -> ${e.target.value}`)}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />

            <Combobox
              label="Assignee"
              disabled={!canAssign || saving}
              options={members.map((m) => ({
                value: m.id,
                label: m.full_name?.split(' (')[0] || m.email,
                subtitle: m.email,
                badge: m.role,
              }))}
              value={issue.assignee_id || ''}
              onChange={(val) =>
                patchField(
                  { assigneeId: val || null, reason: 'Updated in issue inspector' },
                  'Assignee updated'
                )
              }
              placeholder="Unassigned"
            />

            <Select
              label="Sprint"
              disabled={!canUpdate || saving}
              value={issue.sprint_id || ''}
              onChange={(e) => patchField({ sprintId: e.target.value || null }, 'Sprint updated')}
              options={[
                { value: '', label: 'Product Backlog' },
                ...sprints.map((s) => ({ value: s.id, label: `${s.name} (${s.status})` })),
              ]}
            />

            <DatePicker
              label="Start date"
              disabled={!canUpdate || saving}
              value={issue.start_date ? issue.start_date.slice(0, 10) : ''}
              onChange={(e) => patchField({ startDate: e.target.value || null }, 'Start date updated')}
            />
            <DatePicker
              label="Due date"
              disabled={!canUpdate || saving}
              value={issue.due_date ? issue.due_date.slice(0, 10) : ''}
              onChange={(e) => patchField({ dueDate: e.target.value || null }, 'Due date updated')}
            />
          </div>
        </div>
      )}

      {tab === 'comments' && (
        <div className="space-y-4">
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {!issue.comments || issue.comments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No discussion comments yet.</p>
            ) : (
              issue.comments.map((c: any) => (
                <div key={c.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Avatar name={c.author_name} size="xs" />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {c.author_name?.split(' (')[0] || 'Member'}
                      </span>
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {new Date(c.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{c.content}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddComment} className="space-y-2">
            <Textarea
              label="Add a comment"
              rows={2}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a status note, review question, or handoff summary…"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={postingComment}
                disabled={!commentText.trim()}
                leftIcon={<Send className="w-3.5 h-3.5" />}
              >
                Post comment
              </Button>
            </div>
          </form>
        </div>
      )}

      {tab === 'links' && (
        <div className="space-y-4">
          <div className="space-y-2">
            {!issue.links || issue.links.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No dependency links connected to this issue.</p>
            ) : (
              issue.links.map((lnk: any) => (
                <button
                  key={lnk.id}
                  type="button"
                  onClick={() =>
                    onNavigateIssue
                      ? onNavigateIssue(issue.project_id, lnk.target_issue_key)
                      : navigate(`/app/projects/${issue.project_id}/issues/${lnk.target_issue_key}`)
                  }
                  className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 flex items-center justify-between gap-2 hover:border-[#4F7CFF]/50"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge tone="violet">{lnk.type.replace('_', ' ')}</Badge>
                    <span className="font-mono text-xs text-[#7EA3FF] shrink-0">{lnk.target_issue_key}</span>
                    <span className="text-xs text-[var(--text-primary)] truncate">{lnk.target_title}</span>
                  </div>
                  <StatusBadge status={lnk.target_status} />
                </button>
              ))
            )}
          </div>

          {canLink && (
            <form onSubmit={handleAddLink} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-3">
              <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#4F7CFF]" />
                Add dependency link (DAG cycle-checked)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Select
                  label="Relationship"
                  value={linkType}
                  onChange={(e) => setLinkType(e.target.value as any)}
                  options={[
                    { value: 'relates_to', label: 'Relates to' },
                    { value: 'blocks', label: 'Blocks' },
                    { value: 'blocked_by', label: 'Blocked by' },
                    { value: 'duplicates', label: 'Duplicates' },
                  ]}
                />
                <Combobox
                  label="Target issue"
                  value={linkTargetId}
                  onChange={setLinkTargetId}
                  placeholder="Choose issue…"
                  options={allIssues
                    .filter((i) => i.id !== issue.id)
                    .map((i) => ({
                      value: i.id,
                      label: `${i.issue_key} — ${i.title}`,
                      badge: i.status,
                    }))}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" size="sm" loading={linking} disabled={!linkTargetId}>
                  Add link
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {!issue.activity || issue.activity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No audit events recorded for this issue yet.</p>
          ) : (
            issue.activity.map((ev: any) => (
              <div key={ev.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 p-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity className="w-3.5 h-3.5 text-[#22C6D8] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)] truncate">
                      {ev.actor_email} • <span className="font-mono text-[#7EA3FF]">{ev.action}</span>
                    </div>
                  </div>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {!issue.history || issue.history.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No assignment history recorded yet.</p>
          ) : (
            issue.history.map((h: any) => (
              <div key={h.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 p-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <History className="w-3 h-3 text-[#4F7CFF]" />
                    {h.changed_by_name?.split(' (')[0] || 'Member'}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">{new Date(h.created_at).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>{h.from_user_name?.split(' (')[0] || 'Unassigned'}</span>
                  <ArrowRight className="w-3 h-3 text-[#4F7CFF]" />
                  <strong className="text-[var(--text-primary)]">{h.to_user_name?.split(' (')[0] || 'Unassigned'}</strong>
                </div>
                {h.reason && <div className="text-[11px] text-[var(--text-muted)]">{h.reason}</div>}
              </div>
            ))
          )}
        </div>
      )}

      <ConfirmationDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete issue permanently?"
        targetName={`${issue.issue_key} — ${issue.title}`}
        description="This removes the issue, its dependency links, and discussion thread from the workspace."
        confirmLabel="Delete issue"
      />
    </div>
  );
};

interface IssueDetailDrawerProps {
  issue: any | null;
  onClose: () => void;
  currentRole: string;
  sprints?: any[];
  allIssues?: any[];
  onUpdated: () => void;
}

export const IssueDetailDrawer: React.FC<IssueDetailDrawerProps> = ({
  issue,
  onClose,
  currentRole,
  sprints,
  allIssues,
  onUpdated,
}) => (
  <Drawer
    open={Boolean(issue)}
    onClose={onClose}
    title={issue ? `${issue.issue_key} — ${issue.title}` : 'Issue Detail'}
    subtitle={issue?.project_name}
    widthClass="max-w-2xl"
    headerExtra={
      issue ? (
        <Button
          variant="secondary"
          size="xs"
          onClick={() => {
            onClose();
            navigate(`/app/projects/${issue.project_id}/issues/${issue.issue_key}`);
          }}
        >
          Full view
        </Button>
      ) : null
    }
  >
    {issue && (
      <IssueDetailContent
        issueIdOrKey={issue.id}
        currentRole={currentRole}
        sprints={sprints}
        allIssues={allIssues}
        onUpdated={onUpdated}
        onDeleted={onClose}
        onNavigateIssue={(pid, key) => {
          onClose();
          navigate(`/app/projects/${pid}/issues/${key}`);
        }}
      />
    )}
  </Drawer>
);
