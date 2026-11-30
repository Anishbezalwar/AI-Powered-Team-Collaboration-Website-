import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Layers,
  Play,
  Plus,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DatePicker,
  EmptyState,
  Input,
  Modal,
  PriorityBadge,
  Select,
  StatusBadge,
  useToast,
} from '../ui/index.js';

interface BacklogSprintsPageProps {
  project: any;
  sprints: any[];
  issues: any[];
  currentRole: string;
  onRefresh: () => Promise<void> | void;
  onSelectIssue: (issue: any) => void;
  onCreateIssue: () => void;
}

export const BacklogSprintsPage: React.FC<BacklogSprintsPageProps> = ({
  project,
  sprints,
  issues,
  currentRole,
  onRefresh,
  onSelectIssue,
  onCreateIssue,
}) => {
  const { pushToast } = useToast();
  const canManageSprints = can(currentRole, Permissions.SPRINT_MANAGE);
  const canUpdateIssues = can(currentRole, Permissions.ISSUE_UPDATE);

  // Create / Edit Sprint modal
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<any | null>(null);
  const [sprintName, setSprintName] = useState('');
  const [sprintGoal, setSprintGoal] = useState('');
  const [sprintStart, setSprintStart] = useState('');
  const [sprintEnd, setSprintEnd] = useState('');
  const [savingSprint, setSavingSprint] = useState(false);

  // Complete Sprint carry-over modal
  const [completeTarget, setCompleteTarget] = useState<any | null>(null);
  const [carryOverTargetId, setCarryOverTargetId] = useState('backlog');
  const [completing, setCompleting] = useState(false);

  // Multi-select bulk edit
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkSprintId, setBulkSprintId] = useState('');
  const [applyingBulk, setApplyingBulk] = useState(false);

  const backlogIssues = useMemo(() => issues.filter((i) => !i.sprint_id), [issues]);

  const openCreateSprint = () => {
    setEditingSprint(null);
    setSprintName(`Sprint ${sprints.length + 1}`);
    setSprintGoal('');
    setSprintStart(new Date().toISOString().slice(0, 10));
    setSprintEnd(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
    setSprintModalOpen(true);
  };

  const openEditSprint = (sp: any) => {
    setEditingSprint(sp);
    setSprintName(sp.name || '');
    setSprintGoal(sp.goal || '');
    setSprintStart(sp.start_date ? sp.start_date.slice(0, 10) : '');
    setSprintEnd(sp.end_date ? sp.end_date.slice(0, 10) : '');
    setSprintModalOpen(true);
  };

  const handleSaveSprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sprintName.trim().length < 2) return;
    setSavingSprint(true);
    try {
      if (editingSprint) {
        await api.projects.updateSprint(editingSprint.id, {
          name: sprintName.trim(),
          goal: sprintGoal.trim() || null,
          startDate: sprintStart || null,
          endDate: sprintEnd || null,
        });
        pushToast({ tone: 'success', title: 'Sprint updated', message: sprintName.trim() });
      } else {
        await api.projects.createSprint(project.id, {
          name: sprintName.trim(),
          goal: sprintGoal.trim() || undefined,
          startDate: sprintStart || undefined,
          endDate: sprintEnd || undefined,
        });
        pushToast({ tone: 'success', title: 'Sprint created', message: sprintName.trim() });
      }
      setSprintModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Sprint update failed', message: err?.message });
    } finally {
      setSavingSprint(false);
    }
  };

  const handleStartSprint = async (sp: any) => {
    try {
      await api.projects.startSprint(sp.id);
      pushToast({ tone: 'success', title: `${sp.name} started`, message: 'Sprint is now active on the board.' });
      await onRefresh();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not start sprint', message: err?.message });
    }
  };

  const handleCompleteSprint = async () => {
    if (!completeTarget) return;
    setCompleting(true);
    try {
      const res = await api.projects.completeSprint(
        completeTarget.id,
        carryOverTargetId === 'backlog' ? undefined : carryOverTargetId
      );
      pushToast({
        tone: 'success',
        title: `${completeTarget.name} completed`,
        message: `${res.carriedOverCount || 0} unfinished issue(s) moved cleanly.`,
      });
      setCompleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not complete sprint', message: err?.message });
    } finally {
      setCompleting(false);
    }
  };

  const handleMoveToSprint = async (issue: any, sprintId: string | null) => {
    try {
      await api.issues.update(issue.id, { sprintId, version: issue.version });
      pushToast({
        tone: 'success',
        title: `${issue.issue_key} moved`,
        message: sprintId
          ? `Assigned to ${sprints.find((s) => s.id === sprintId)?.name || 'sprint'}`
          : 'Moved to product backlog',
      });
      await onRefresh();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Move failed', message: err?.message });
    }
  };

  const handleBulkApply = async () => {
    if (selectedIds.length === 0) return;
    if (!bulkStatus && !bulkPriority && !bulkSprintId) {
      pushToast({ tone: 'info', title: 'Select at least one field to bulk update' });
      return;
    }
    setApplyingBulk(true);
    try {
      const payload: Record<string, any> = { issueIds: selectedIds };
      if (bulkStatus) payload.status = bulkStatus;
      if (bulkPriority) payload.priority = bulkPriority;
      if (bulkSprintId) payload.sprintId = bulkSprintId === 'backlog' ? null : bulkSprintId;

      const res = await api.issues.bulkUpdate(payload);
      pushToast({ tone: 'success', title: `Updated ${res.updatedCount} issue(s)` });
      setSelectedIds([]);
      setBulkStatus('');
      setBulkPriority('');
      setBulkSprintId('');
      await onRefresh();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Bulk update failed', message: err?.message });
    } finally {
      setApplyingBulk(false);
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const renderIssueRow = (issue: any) => {
    const checked = selectedIds.includes(issue.id);
    return (
      <div
        key={issue.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 hover:border-[var(--border-strong)]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {canUpdateIssues && (
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleSelected(issue.id)}
              aria-label={`Select ${issue.issue_key}`}
              className="rounded border-[var(--border-strong)]"
            />
          )}
          <button
            type="button"
            onClick={() => onSelectIssue(issue)}
            className="font-mono text-xs font-semibold text-[#7EA3FF] hover:underline shrink-0"
          >
            {issue.issue_key}
          </button>
          <button
            type="button"
            onClick={() => onSelectIssue(issue)}
            className="text-xs font-medium text-[var(--text-primary)] hover:text-[#7EA3FF] truncate text-left"
          >
            {issue.title}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <PriorityBadge priority={issue.priority} />
          <StatusBadge status={issue.status} />
          {issue.estimate_points != null && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-3)] text-[var(--text-secondary)]">
              {issue.estimate_points}pt
            </span>
          )}
          {issue.assignee_name && <Avatar name={issue.assignee_name} size="xs" />}

          {canUpdateIssues && (
            <select
              aria-label={`Assign ${issue.issue_key} to sprint`}
              value={issue.sprint_id || ''}
              onChange={(e) => handleMoveToSprint(issue, e.target.value || null)}
              className="h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-1)] text-[11px] text-[var(--text-primary)]"
            >
              <option value="">Backlog</option>
              {sprints
                .filter((s) => s.status !== 'completed')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">Sprints & Product Backlog</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Plan iterations, move backlog stories into sprints, and bulk update priorities or status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManageSprints && (
            <Button variant="secondary" size="sm" onClick={openCreateSprint} leftIcon={<Layers className="w-3.5 h-3.5" />}>
              Create Sprint
            </Button>
          )}
          {can(currentRole, Permissions.ISSUE_CREATE) && (
            <Button variant="primary" size="sm" onClick={onCreateIssue} leftIcon={<Plus className="w-3.5 h-3.5" />}>
              New Issue
            </Button>
          )}
        </div>
      </div>

      {/* Bulk edit action bar */}
      {selectedIds.length > 0 && canUpdateIssues && (
        <Card padding="sm" className="border-[#4F7CFF]/50 bg-[#4F7CFF]/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            {selectedIds.length} issue(s) selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
            >
              <option value="">Status: keep</option>
              <option value="backlog">Backlog</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="review">In Review</option>
              <option value="done">Done</option>
            </select>
            <select
              aria-label="Bulk priority"
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
            >
              <option value="">Priority: keep</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              aria-label="Bulk sprint"
              value={bulkSprintId}
              onChange={(e) => setBulkSprintId(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
            >
              <option value="">Sprint: keep</option>
              <option value="backlog">Move to Backlog</option>
              {sprints
                .filter((s) => s.status !== 'completed')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    Move to {s.name}
                  </option>
                ))}
            </select>
            <Button variant="primary" size="xs" loading={applyingBulk} onClick={handleBulkApply}>
              Apply
            </Button>
            <Button variant="ghost" size="xs" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </Card>
      )}

      {/* Sprints list */}
      <div className="space-y-3.5">
        {sprints.map((sp) => {
          const spIssues = issues.filter((i) => i.sprint_id === sp.id);
          const totalPts = spIssues.reduce((sum, i) => sum + (Number(i.estimate_points) || 0), 0);
          const openCount = spIssues.filter((i) => i.status !== 'done').length;

          return (
            <Card key={sp.id} padding="md" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">{sp.name}</h3>
                    <Badge tone={sp.status === 'active' ? 'success' : sp.status === 'completed' ? 'neutral' : 'cyan'}>
                      {sp.status}
                    </Badge>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {spIssues.length} issues • {totalPts} pts
                    </span>
                  </div>
                  {sp.goal && <p className="text-xs text-[var(--text-muted)]">{sp.goal}</p>}
                  {(sp.start_date || sp.end_date) && (
                    <div className="text-[11px] text-[var(--text-muted)] font-mono">
                      {sp.start_date?.slice(0, 10) || '—'} → {sp.end_date?.slice(0, 10) || '—'}
                    </div>
                  )}
                </div>

                {canManageSprints && sp.status !== 'completed' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="ghost" size="xs" onClick={() => openEditSprint(sp)} leftIcon={<Edit3 className="w-3 h-3" />}>
                      Edit
                    </Button>
                    {sp.status === 'planned' && (
                      <Button
                        variant="success"
                        size="xs"
                        onClick={() => handleStartSprint(sp)}
                        leftIcon={<Play className="w-3 h-3" />}
                      >
                        Start Sprint
                      </Button>
                    )}
                    {sp.status === 'active' && (
                      <Button
                        variant="primary"
                        size="xs"
                        onClick={() => {
                          const nextPlanned = sprints.find((s) => s.status === 'planned' && s.id !== sp.id);
                          setCarryOverTargetId(nextPlanned?.id || 'backlog');
                          setCompleteTarget(sp);
                        }}
                        leftIcon={<CheckCircle2 className="w-3 h-3" />}
                      >
                        Complete Sprint ({openCount} open)
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {spIssues.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border)] rounded-lg">
                  No issues scoped to this sprint yet. Move items from the backlog below.
                </div>
              ) : (
                <div className="space-y-1.5">{spIssues.map(renderIssueRow)}</div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Backlog queue */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Product Backlog</h3>
            <Badge tone="neutral">{backlogIssues.length} items</Badge>
          </div>
        </div>

        {backlogIssues.length === 0 ? (
          <EmptyState
            title="Backlog is clear"
            description="Every issue in this project is assigned to a sprint."
          />
        ) : (
          <div className="space-y-1.5">{backlogIssues.map(renderIssueRow)}</div>
        )}
      </Card>

      {/* Create / Edit Sprint modal */}
      <Modal
        open={sprintModalOpen}
        onClose={() => setSprintModalOpen(false)}
        title={editingSprint ? `Edit ${editingSprint.name}` : 'Create Sprint'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSprintModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="sprint-form" variant="primary" size="sm" loading={savingSprint}>
              {editingSprint ? 'Save sprint' : 'Create sprint'}
            </Button>
          </div>
        }
      >
        <form id="sprint-form" onSubmit={handleSaveSprint} className="space-y-3.5">
          <Input
            label="Sprint name"
            required
            value={sprintName}
            onChange={(e) => setSprintName(e.target.value)}
          />
          <Input
            label="Sprint goal"
            placeholder="What milestone should ship by sprint end?"
            value={sprintGoal}
            onChange={(e) => setSprintGoal(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePicker label="Start date" value={sprintStart} onChange={(e) => setSprintStart(e.target.value)} />
            <DatePicker label="End date" value={sprintEnd} onChange={(e) => setSprintEnd(e.target.value)} />
          </div>
        </form>
      </Modal>

      {/* Complete Sprint carry-over modal */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title={`Complete ${completeTarget?.name || 'Sprint'}`}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCompleteTarget(null)} disabled={completing}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleCompleteSprint} loading={completing}>
              Complete & Move
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            Any unfinished issues in this sprint will carry over cleanly. Where should they go?
          </p>
          <Select
            label="Carry-over destination"
            value={carryOverTargetId}
            onChange={(e) => setCarryOverTargetId(e.target.value)}
            options={[
              { value: 'backlog', label: 'Product Backlog' },
              ...sprints
                .filter((s) => s.status === 'planned' && s.id !== completeTarget?.id)
                .map((s) => ({ value: s.id, label: `Next Sprint: ${s.name}` })),
            ]}
          />
        </div>
      </Modal>
    </div>
  );
};
