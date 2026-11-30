import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CheckCircle2,
  FileText,
  Flag,
  Flame,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../../api.js';
import {
  Badge,
  Button,
  Combobox,
  ComboboxOption,
  DatePicker,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '../ui/index.js';

interface AssignTaskModalProps {
  open: boolean;
  onClose: () => void;
  projects: any[];
  defaultProjectId?: string;
  defaultAssigneeId?: string;
  onAssigned?: (issue: any) => void;
}

const TASK_CATEGORIES = [
  'Development',
  'Bug Fix',
  'Research',
  'Testing',
  'Documentation',
  'Design',
  'Maintenance',
  'Other',
] as const;

const PRIORITIES: Array<{ value: 'Low' | 'Medium' | 'High' | 'Urgent'; label: string; color: string }> = [
  { value: 'Low', label: 'Low', color: 'border-[var(--border-strong)] text-[var(--text-secondary)]' },
  { value: 'Medium', label: 'Medium', color: 'border-[#4F7CFF]/50 text-[#7EA3FF] bg-[#4F7CFF]/10' },
  { value: 'High', label: 'High', color: 'border-[#D88A17]/50 text-[#E8A338] bg-[#D88A17]/10' },
  { value: 'Urgent', label: 'Urgent', color: 'border-[#D95870]/50 text-[#F0738A] bg-[#D95870]/10' },
];

const INITIAL_STATUSES: Array<{ value: 'backlog' | 'todo' | 'in_progress' | 'review'; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'backlog', label: 'Backlog' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'In Review' },
];

function addDaysIso(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
}

export const AssignTaskModal: React.FC<AssignTaskModalProps> = ({
  open,
  onClose,
  projects,
  defaultProjectId,
  defaultAssigneeId,
  onAssigned,
}) => {
  const { pushToast } = useToast();

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskType, setTaskType] = useState<(typeof TASK_CATEGORIES)[number]>('Development');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium');
  const [status, setStatus] = useState<'backlog' | 'todo' | 'in_progress' | 'review'>('todo');
  const [assigneeId, setAssigneeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimatePoints, setEstimatePoints] = useState<string>('');
  const [labelInput, setLabelInput] = useState('');
  const [labels, setLabels] = useState<string[]>([]);

  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>(undefined);
  const [showDrafts, setShowDrafts] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  // Reset form defaults when modal opens
  useEffect(() => {
    if (!open) return;
    const initialProj = defaultProjectId || projects[0]?.id || '';
    setProjectId(initialProj);
    setTitle('');
    setDescription('');
    setTaskType('Development');
    setPriority('Medium');
    setStatus('todo');
    setAssigneeId(defaultAssigneeId || '');
    setStartDate(addDaysIso(0));
    setDueDate(addDaysIso(5));
    setEstimatePoints('3');
    setLabelInput('');
    setLabels([]);
    setActiveDraftId(undefined);
    setShowDrafts(false);
    setIdempotencyKey(crypto.randomUUID());
    setErrorMsg(null);
    setTouched(false);

    api.issues.listDrafts().then(setDrafts).catch(() => setDrafts([]));
  }, [open, defaultProjectId, defaultAssigneeId, projects]);

  // Load project-eligible active non-guest members whenever projectId changes
  useEffect(() => {
    if (!open || !projectId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    setLoadingMembers(true);
    api.issues
      .listAssignableMembers(projectId)
      .then((rows) => {
        if (cancelled) return;
        setMembers(rows || []);
        setAssigneeId((prev) => {
          if (prev && rows.some((r: any) => r.id === prev)) return prev;
          if (defaultAssigneeId && rows.some((r: any) => r.id === defaultAssigneeId)) return defaultAssigneeId;
          return rows[0]?.id || '';
        });
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMembers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, projectId, defaultAssigneeId]);

  const memberOptions: ComboboxOption[] = useMemo(
    () =>
      members.map((m) => ({
        value: m.id,
        label: m.full_name?.split(' (')[0] || m.email,
        subtitle: m.email,
        badge: m.role,
        badgeTone: m.role === 'Owner' || m.role === 'Admin' ? 'success' : 'neutral',
        avatarText: (m.full_name || m.email || '?').slice(0, 2).toUpperCase(),
      })),
    [members]
  );

  const titleError = touched && title.trim().length < 3 ? 'Enter a clear task title (at least 3 characters).' : null;
  const dateError = startDate && dueDate && dueDate < startDate ? 'Due date must be on or after start date.' : null;
  const assigneeError = touched && !assigneeId ? 'Choose an active teammate for this assignment.' : null;

  const handleAddLabel = (raw?: string) => {
    const clean = (raw ?? labelInput).trim().replace(/^#/, '');
    if (!clean || labels.includes(clean) || labels.length >= 6) {
      setLabelInput('');
      return;
    }
    setLabels((prev) => [...prev, clean]);
    setLabelInput('');
  };

  const handleLoadDraft = (draft: any) => {
    if (draft.projectId) setProjectId(draft.projectId);
    setTitle(draft.title || '');
    setDescription(draft.description || '');
    if (TASK_CATEGORIES.includes(draft.type)) setTaskType(draft.type);
    if (['Low', 'Medium', 'High', 'Urgent'].includes(draft.priority)) setPriority(draft.priority);
    if (['backlog', 'todo', 'in_progress', 'review'].includes(draft.status)) setStatus(draft.status);
    if (draft.assigneeId) setAssigneeId(draft.assigneeId);
    setStartDate(draft.startDate || '');
    setDueDate(draft.dueDate || '');
    setEstimatePoints(draft.estimatePoints !== null && draft.estimatePoints !== undefined ? String(draft.estimatePoints) : '');
    setLabels(Array.isArray(draft.labels) ? draft.labels : []);
    setActiveDraftId(draft.id);
    setShowDrafts(false);
    setErrorMsg(null);
    pushToast({ tone: 'info', title: 'Draft loaded', message: draft.title || 'Untitled draft' });
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setErrorMsg(null);
    try {
      const saved = await api.issues.saveDraft({
        draftId: activeDraftId,
        projectId: projectId || undefined,
        title: title.trim(),
        description,
        type: taskType,
        priority,
        status,
        assigneeId,
        startDate,
        dueDate,
        estimatePoints: estimatePoints ? Number(estimatePoints) : null,
        labels,
      });
      setActiveDraftId(saved.id);
      const updated = await api.issues.listDrafts();
      setDrafts(updated);
      pushToast({ tone: 'success', title: 'Draft saved', message: 'You can resume this task assignment anytime.' });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save draft');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    try {
      await api.issues.deleteDraft(draftId);
      setDrafts((prev) => prev.filter((d) => d.id !== draftId));
      if (activeDraftId === draftId) setActiveDraftId(undefined);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not delete draft', message: err?.message });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErrorMsg(null);

    if (!projectId) {
      setErrorMsg('Please select a project.');
      return;
    }
    if (title.trim().length < 3 || !assigneeId || dateError) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.issues.assignTask({
        idempotencyKey,
        projectId,
        title: title.trim(),
        description: description.trim(),
        type: taskType,
        priority,
        status,
        assigneeId,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        estimatePoints: estimatePoints ? Number(estimatePoints) : undefined,
        labels,
        draftId: activeDraftId,
      });

      const assigneeName = memberOptions.find((m) => m.value === assigneeId)?.label || 'teammate';
      pushToast({
        tone: 'success',
        title: `Assigned ${created.issueKey || created.issue_key}`,
        message: `"${created.title}" assigned to ${assigneeName}.`,
      });
      setIdempotencyKey(crypto.randomUUID());
      onAssigned?.(created);
      onClose();
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : err?.message || 'Task assignment failed';
      setErrorMsg(msg);
      pushToast({ tone: 'error', title: 'Assignment blocked', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign Task"
      subtitle="Create and delegate tracked work with instant notification & assignment audit"
      size="lg"
      mobileSheet
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={savingDraft}
              onClick={handleSaveDraft}
              leftIcon={<Bookmark className="w-3.5 h-3.5" />}
            >
              {activeDraftId ? 'Update draft' : 'Save draft'}
            </Button>
            {drafts.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowDrafts((s) => !s)}
                leftIcon={<FileText className="w-3.5 h-3.5" />}
              >
                Drafts ({drafts.length})
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="secondary" size="md" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-task-form"
              variant="primary"
              size="md"
              loading={submitting}
              disabled={projects.length === 0}
              leftIcon={<Send className="w-3.5 h-3.5" />}
            >
              Assign task
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {showDrafts && drafts.length > 0 && (
          <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
              <span>Saved task drafts</span>
              <button
                type="button"
                onClick={() => setShowDrafts(false)}
                className="text-[11px] text-[#4F7CFF] hover:underline"
              >
                Hide
              </button>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {drafts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadDraft(d)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {d.title || 'Untitled task draft'}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {d.type || 'Development'} • {d.priority || 'Medium'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDraft(d.id)}
                    aria-label="Delete draft"
                    className="p-1 text-[var(--text-muted)] hover:text-[#D95870] rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#D95870]/40 bg-[#D95870]/10 px-3.5 py-2.5 text-xs text-[#F4A2B1]"
          >
            {errorMsg}
          </div>
        )}

        <form id="assign-task-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Project"
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={
                projects.length > 0
                  ? projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` }))
                  : [{ value: '', label: 'Create a project first' }]
              }
            />

            <Select
              label="Task category"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as (typeof TASK_CATEGORIES)[number])}
              options={TASK_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <Input
            label="Task title"
            required
            placeholder="e.g., Harden multi-tenant session revocation audit trail"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={titleError}
            maxLength={255}
            autoFocus
          />

          <Textarea
            label="Instructions & acceptance criteria"
            placeholder="Outline context, deliverables, edge cases, or linked docs…"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">Priority</span>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Task priority">
                {PRIORITIES.map((p) => {
                  const active = priority === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPriority(p.value)}
                      className={`px-2 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 transition-colors ${
                        active
                          ? p.color
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {p.value === 'Urgent' ? <Flame className="w-3 h-3" /> : <Flag className="w-3 h-3" />}
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Select
              label="Initial workflow stage"
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              options={INITIAL_STATUSES}
            />
          </div>

          <Combobox
            label="Assignee"
            required
            placeholder={loadingMembers ? 'Loading eligible teammates…' : 'Search teammate by name or email…'}
            searchPlaceholder="Filter active workspace members…"
            options={memberOptions}
            value={assigneeId}
            onChange={setAssigneeId}
            disabled={loadingMembers || !projectId}
            error={assigneeError}
            hint={
              !loadingMembers && projectId && members.length === 0
                ? 'No active non-guest members are eligible in this project.'
                : 'Active tenant teammates scoped to this project receive an immediate real-time notification.'
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
            <DatePicker
              label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <DatePicker
              label="Due date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              error={dateError}
            />
            <Input
              label="Effort (points)"
              type="number"
              min={0}
              max={100}
              placeholder="e.g. 5"
              value={estimatePoints}
              onChange={(e) => setEstimatePoints(e.target.value)}
              hint="Quick estimate (0-100 pts)"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <Calendar className="w-3.5 h-3.5 text-[#4F7CFF]" />
            <span>Quick due presets:</span>
            {[
              { label: 'Today', days: 0 },
              { label: '+3 days', days: 3 },
              { label: '+1 week', days: 7 },
              { label: '+2 weeks', days: 14 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  const target = addDaysIso(preset.days);
                  if (!startDate) setStartDate(addDaysIso(0));
                  setDueDate(target);
                }}
                className="px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] hover:border-[#4F7CFF] text-[var(--text-secondary)]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">Labels</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {labels.map((lbl) => (
                <Badge key={lbl} tone="blue">
                  <span>{lbl}</span>
                  <button
                    type="button"
                    onClick={() => setLabels((prev) => prev.filter((item) => item !== lbl))}
                    aria-label={`Remove label ${lbl}`}
                    className="ml-1 hover:text-white"
                  >
                    ×
                  </button>
                </Badge>
              ))}
              <input
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddLabel();
                  }
                }}
                placeholder="Add label + press Enter…"
                className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#4F7CFF]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
            <Sparkles className="w-4 h-4 text-[#22C6D8] shrink-0" />
            <span>
              Submissions use an idempotent request token (<code className="font-mono">{idempotencyKey.slice(0, 8)}</code>) to prevent duplicate tasks or notifications on slow connections.
            </span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#17A879] shrink-0 ml-auto" />
          </div>
        </form>
      </div>
    </Modal>
  );
};
