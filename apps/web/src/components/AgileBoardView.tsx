import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Keyboard,
  Layers,
  Plus,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  PriorityBadge,
  SearchInput,
  Select,
  useToast,
} from './ui/index.js';

interface AgileBoardViewProps {
  project: any;
  issues: any[];
  currentRole: string;
  onRefresh: () => void;
  onSelectIssue: (issue: any) => void;
  onCreateIssue: () => void;
}

const COLUMNS: Array<{ id: string; title: string; dot: string }> = [
  { id: 'backlog', title: 'Backlog', dot: 'bg-[#64748B]' },
  { id: 'todo', title: 'To Do', dot: 'bg-[#22C6D8]' },
  { id: 'in_progress', title: 'In Progress', dot: 'bg-[#4F7CFF]' },
  { id: 'review', title: 'In Review', dot: 'bg-[#9270F8]' },
  { id: 'done', title: 'Done', dot: 'bg-[#17A879]' },
];

export const AgileBoardView: React.FC<AgileBoardViewProps> = ({
  project,
  issues,
  currentRole,
  onRefresh,
  onSelectIssue,
  onCreateIssue,
}) => {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [labelFilter, setLabelFilter] = useState('all');
  const [groupBy, setGroupBy] = useState<'none' | 'priority'>('none');

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [grabbedId, setGrabbedId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [optimisticOverrides, setOptimisticOverrides] = useState<Record<string, string>>({});

  const canTransition = can(currentRole, Permissions.ISSUE_TRANSITION);
  const todayIso = new Date().toISOString().slice(0, 10);

  const uniqueAssignees = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of issues) {
      if (i.assignee_id && i.assignee_name) map.set(i.assignee_id, i.assignee_name.split(' (')[0]);
    }
    return Array.from(map.entries());
  }, [issues]);

  const uniqueLabels = useMemo(() => {
    const set = new Set<string>();
    for (const i of issues) {
      for (const lbl of i.labels || []) set.add(lbl);
    }
    return Array.from(set).sort();
  }, [issues]);

  const resolvedIssues = useMemo(
    () =>
      issues.map((i) => (optimisticOverrides[i.id] ? { ...i, status: optimisticOverrides[i.id] } : i)),
    [issues, optimisticOverrides]
  );

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resolvedIssues.filter((i) => {
      if (assigneeFilter === 'unassigned' && i.assignee_id) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'unassigned' && i.assignee_id !== assigneeFilter) return false;
      if (priorityFilter !== 'all' && i.priority !== priorityFilter) return false;
      if (labelFilter !== 'all' && !(i.labels || []).includes(labelFilter)) return false;
      if (q) {
        const hay = `${i.issue_key} ${i.title} ${i.task_category || ''} ${i.assignee_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resolvedIssues, assigneeFilter, priorityFilter, labelFilter, search]);

  const moveIssue = async (issue: any, targetStatus: string) => {
    if (!canTransition) {
      pushToast({ tone: 'error', title: 'Read-only access', message: 'Your role cannot change issue columns.' });
      return;
    }
    if (issue.status === targetStatus) return;

    const colTitle = COLUMNS.find((c) => c.id === targetStatus)?.title || targetStatus;
    setOptimisticOverrides((prev) => ({ ...prev, [issue.id]: targetStatus }));
    setLiveAnnouncement(`Moving ${issue.issue_key} to ${colTitle}`);

    try {
      await api.issues.update(issue.id, { status: targetStatus, version: issue.version });
      setLiveAnnouncement(`${issue.issue_key} moved to ${colTitle}`);
      await onRefresh();
    } catch (err: any) {
      setLiveAnnouncement(`Failed to move ${issue.issue_key}`);
      pushToast({
        tone: 'error',
        title: 'Column transition reverted',
        message: err?.message || 'Unable to move card.',
      });
    } finally {
      setOptimisticOverrides((prev) => {
        const next = { ...prev };
        delete next[issue.id];
        return next;
      });
    }
  };

  const handleCardKeyDown = (e: React.KeyboardEvent, issue: any) => {
    if (!canTransition) return;
    const isGrabbingKey = e.key === ' ';
    if (isGrabbingKey && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault();
      if (grabbedId === issue.id) {
        setGrabbedId(null);
        setLiveAnnouncement(`Released ${issue.issue_key}`);
      } else {
        setGrabbedId(issue.id);
        setLiveAnnouncement(
          `Grabbed ${issue.issue_key}. Use Left or Right Arrow keys to move columns, Space to release.`
        );
      }
      return;
    }

    if (grabbedId === issue.id) {
      const idx = COLUMNS.findIndex((c) => c.id === issue.status);
      if (e.key === 'ArrowRight' && idx < COLUMNS.length - 1) {
        e.preventDefault();
        moveIssue(issue, COLUMNS[idx + 1].id);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        moveIssue(issue, COLUMNS[idx - 1].id);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setGrabbedId(null);
        setLiveAnnouncement(`Cancelled move for ${issue.issue_key}`);
      }
    }
  };

  const renderIssueCard = (issue: any) => {
    const colIndex = COLUMNS.findIndex((c) => c.id === issue.status);
    const isGrabbed = grabbedId === issue.id;
    const isOverdue = Boolean(issue.due_date && issue.due_date.slice(0, 10) < todayIso && issue.status !== 'done');

    return (
      <div
        key={issue.id}
        tabIndex={0}
        role="article"
        aria-label={`${issue.issue_key}: ${issue.title}`}
        draggable={canTransition}
        onDragStart={() => setDraggedId(issue.id)}
        onDragEnd={() => setDraggedId(null)}
        onKeyDown={(e) => handleCardKeyDown(e, issue)}
        className={`rounded-xl border p-3 bg-[var(--surface-2)] transition-all space-y-2.5 focus:outline-none focus:ring-2 focus:ring-[#4F7CFF] ${
          isGrabbed
            ? 'border-[#4F7CFF] ring-2 ring-[#4F7CFF]/50 shadow-lg'
            : 'border-[var(--border)] hover:border-[var(--border-strong)]'
        } ${canTransition ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-[11px] font-semibold text-[#7EA3FF]">{issue.issue_key}</span>
            <Badge tone="neutral">{issue.task_category || issue.type}</Badge>
          </div>
          {canTransition && (
            <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                disabled={colIndex <= 0}
                onClick={() => moveIssue(issue, COLUMNS[colIndex - 1].id)}
                aria-label={`Move ${issue.issue_key} left`}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={colIndex >= COLUMNS.length - 1}
                onClick={() => moveIssue(issue, COLUMNS[colIndex + 1].id)}
                aria-label={`Move ${issue.issue_key} right`}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectIssue(issue)}
          className="text-left block w-full text-xs font-semibold text-[var(--text-primary)] hover:text-[#7EA3FF] leading-snug line-clamp-2"
        >
          {issue.title}
        </button>

        {issue.labels && issue.labels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {issue.labels.slice(0, 3).map((lbl: string) => (
              <span
                key={lbl}
                className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-3)] text-[var(--text-secondary)]"
              >
                #{lbl}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
          <div className="flex items-center gap-1.5">
            <PriorityBadge priority={issue.priority} />
            {issue.estimate_points != null && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-3)] text-[var(--text-secondary)] font-mono">
                {issue.estimate_points}pt
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {issue.due_date && (
              <span
                className={`text-[10px] inline-flex items-center gap-0.5 ${
                  isOverdue ? 'text-[#F0738A] font-semibold' : 'text-[var(--text-muted)]'
                }`}
              >
                <Calendar className="w-2.5 h-2.5" />
                {issue.due_date.slice(5, 10)}
              </span>
            )}
            {issue.assignee_name && <Avatar name={issue.assignee_name} size="xs" />}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Board Filter & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder={`Search ${project?.key || ''} board…`}
          />
          <Select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All assignees' },
              { value: 'unassigned', label: 'Unassigned' },
              ...uniqueAssignees.map(([id, name]) => ({ value: id, label: name })),
            ]}
          />
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All priorities' },
              { value: 'urgent', label: 'Urgent' },
              { value: 'high', label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low', label: 'Low' },
            ]}
          />
          <Select
            aria-label="Filter by label"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All labels' },
              ...uniqueLabels.map((l) => ({ value: l, label: `#${l}` })),
            ]}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant={groupBy === 'priority' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setGroupBy((g) => (g === 'none' ? 'priority' : 'none'))}
            leftIcon={<Layers className="w-3.5 h-3.5" />}
          >
            {groupBy === 'priority' ? 'Swimlanes: Priority' : 'Group: None'}
          </Button>
          {can(currentRole, Permissions.ISSUE_CREATE) && (
            <Button variant="primary" size="sm" onClick={onCreateIssue} leftIcon={<Plus className="w-3.5 h-3.5" />}>
              Add Issue
            </Button>
          )}
        </div>
      </div>

      {canTransition && (
        <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5 text-[#4F7CFF]" />
          <span>Tip: Drag cards between columns, or focus a card and press Space + Arrow keys / inline arrow buttons to transition.</span>
        </div>
      )}

      {issues.length === 0 ? (
        <EmptyState
          title="Board has no work items yet"
          description="Create an issue or assign a task into this project to start organizing sprints across the 5 workflow stages."
          action={
            can(currentRole, Permissions.ISSUE_CREATE) ? (
              <Button variant="primary" size="sm" onClick={onCreateIssue}>
                Create first issue
              </Button>
            ) : undefined
          }
        />
      ) : groupBy === 'priority' ? (
        <div className="space-y-5">
          {(['urgent', 'high', 'medium', 'low'] as const).map((prio) => {
            const laneIssues = filteredIssues.filter((i) => i.priority === prio);
            if (laneIssues.length === 0) return null;
            return (
              <div key={prio} className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <PriorityBadge priority={prio} />
                  <span className="text-xs text-[var(--text-muted)]">{laneIssues.length} items</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {COLUMNS.map((col) => {
                    const colItems = laneIssues.filter((i) => i.status === col.id);
                    return (
                      <div
                        key={col.id}
                        onDragOver={(e: React.DragEvent) => {
                          if (canTransition) e.preventDefault();
                        }}
                        onDrop={() => {
                          const dragged = issues.find((i) => i.id === draggedId);
                          if (dragged) moveIssue(dragged, col.id);
                        }}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 min-h-[120px] space-y-2"
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                            {col.title}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">{colItems.length}</span>
                        </div>
                        {colItems.map(renderIssueCard)}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
          {COLUMNS.map((col) => {
            const colIssues = filteredIssues.filter((i) => i.status === col.id);
            return (
              <section
                key={col.id}
                aria-label={`${col.title} column`}
                onDragOver={(e: React.DragEvent) => {
                  if (canTransition) e.preventDefault();
                }}
                onDrop={() => {
                  const dragged = issues.find((i) => i.id === draggedId);
                  if (dragged) moveIssue(dragged, col.id);
                }}
                className="w-72 shrink-0 snap-start rounded-xl border border-[var(--border)] bg-[var(--surface-1)] flex flex-col max-h-[calc(100vh-18rem)]"
              >
                <div className="px-3.5 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)]/70 rounded-t-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h3 className="text-xs font-bold text-[var(--text-primary)]">{col.title}</h3>
                  </div>
                  <Badge tone="neutral">{colIssues.length}</Badge>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1 min-h-[220px]">
                  {colIssues.length === 0 ? (
                    <div className="h-24 rounded-lg border border-dashed border-[var(--border)] flex items-center justify-center text-[11px] text-[var(--text-muted)]">
                      Drop issue here
                    </div>
                  ) : (
                    colIssues.map(renderIssueCard)
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
