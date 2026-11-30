import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  History,
  Plus,
  RefreshCw,
  Send,
  UserCheck,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Combobox,
  DataTable,
  DataTableColumn,
  DatePicker,
  EmptyState,
  ErrorState,
  PriorityBadge,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
} from '../ui/index.js';
import { PermissionDeniedState } from '../shell/SystemStates.js';
import { navigate } from '../../router.js';

interface AssignedByMePageProps {
  currentRole: string;
  projects: any[];
  onOpenAssignModal: () => void;
  onOpenIssue: (issue: any) => void;
  refreshTrigger?: number;
}

export const AssignedByMePage: React.FC<AssignedByMePageProps> = ({
  currentRole,
  projects,
  onOpenAssignModal,
  onOpenIssue,
  refreshTrigger = 0,
}) => {
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<'all' | 'pending' | 'in_progress' | 'review' | 'done' | 'overdue'>('all');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Reassign / quick-update state for selected task
  const [assignableMembers, setAssignableMembers] = useState<any[]>([]);
  const [reassignTarget, setReassignTarget] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [quickPriority, setQuickPriority] = useState('medium');
  const [quickDueDate, setQuickDueDate] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const hasAssignPermission = can(currentRole, Permissions.ISSUE_ASSIGN);
  const todayIso = new Date().toISOString().slice(0, 10);

  const loadTasks = useCallback(async () => {
    if (!hasAssignPermission) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await api.issues.listAssignedByMe();
      setTasks(rows || []);
      setSelectedId((prev) => {
        if (prev && rows.some((r: any) => r.id === prev)) return prev;
        return rows[0]?.id || null;
      });
    } catch (err: any) {
      setError(err?.message || 'Could not load delegated tasks.');
    } finally {
      setLoading(false);
    }
  }, [hasAssignPermission]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, refreshTrigger]);

  const isOverdue = (t: any) => Boolean(t.due_date && t.due_date.slice(0, 10) < todayIso && t.status !== 'done');

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      pending: tasks.filter((t) => t.status === 'todo' || t.status === 'backlog').length,
      in_progress: tasks.filter((t) => t.status === 'in_progress').length,
      review: tasks.filter((t) => t.status === 'review').length,
      done: tasks.filter((t) => t.status === 'done').length,
      overdue: tasks.filter(isOverdue).length,
    };
  }, [tasks, todayIso]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (projectFilter !== 'all' && t.project_id !== projectFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (tab === 'pending' && t.status !== 'todo' && t.status !== 'backlog') return false;
      if (tab === 'in_progress' && t.status !== 'in_progress') return false;
      if (tab === 'review' && t.status !== 'review') return false;
      if (tab === 'done' && t.status !== 'done') return false;
      if (tab === 'overdue' && !isOverdue(t)) return false;
      if (q) {
        const hay = `${t.issue_key} ${t.title} ${t.assignee_name || ''} ${t.project_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, projectFilter, priorityFilter, tab, search, todayIso]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedId) || filteredTasks[0] || null,
    [tasks, selectedId, filteredTasks]
  );

  // Sync quick-edit fields when selected task changes
  useEffect(() => {
    if (!selectedTask) return;
    setReassignTarget(selectedTask.assignee_id || '');
    setReassignReason('');
    setQuickPriority(selectedTask.priority || 'medium');
    setQuickDueDate(selectedTask.due_date ? selectedTask.due_date.slice(0, 10) : '');

    if (selectedTask.project_id) {
      api.issues
        .listAssignableMembers(selectedTask.project_id)
        .then((rows) => setAssignableMembers(rows || []))
        .catch(() => setAssignableMembers([]));
    }
  }, [selectedTask?.id, selectedTask?.project_id, selectedTask?.assignee_id, selectedTask?.priority, selectedTask?.due_date]);

  if (!hasAssignPermission) {
    return (
      <PermissionDeniedState
        title="Task delegation disabled for your role"
        description="Your current workspace role does not allow assigning or managing delegated tasks."
      />
    );
  }

  const handleSaveReassignment = async () => {
    if (!selectedTask) return;
    setSavingUpdate(true);
    try {
      const payload: Record<string, any> = {
        priority: quickPriority,
        dueDate: quickDueDate || null,
        version: selectedTask.version,
      };
      if (reassignTarget && reassignTarget !== selectedTask.assignee_id) {
        payload.assigneeId = reassignTarget;
        payload.reason = reassignReason.trim() || 'Reassigned via Assigned By Me';
      }

      await api.issues.update(selectedTask.id, payload);
      await loadTasks();
      pushToast({
        tone: 'success',
        title: `Updated ${selectedTask.issue_key}`,
        message: payload.assigneeId ? 'Task reassigned and history recorded.' : 'Priority & deadline updated.',
      });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Update failed', message: err?.message });
    } finally {
      setSavingUpdate(false);
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'task',
      header: 'Task',
      render: (row) => (
        <div className="space-y-0.5 max-w-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-[#7EA3FF]">{row.issue_key}</span>
            {row.task_category && <Badge tone="neutral">{row.task_category}</Badge>}
          </div>
          <div className="font-medium text-[var(--text-primary)] truncate">{row.title}</div>
          <div className="text-[11px] text-[var(--text-muted)] truncate">{row.project_name}</div>
        </div>
      ),
    },
    {
      key: 'assignee',
      header: 'Assignee',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Avatar name={row.assignee_name} size="sm" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--text-primary)] truncate">
              {row.assignee_name?.split(' (')[0] || 'Unassigned'}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] truncate">{row.assignee_email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} isOverdue={isOverdue(row)} />,
    },
    {
      key: 'due',
      header: 'Due Date',
      render: (row) => (
        <span className={`text-xs ${isOverdue(row) ? 'text-[#F0738A] font-semibold' : 'text-[var(--text-secondary)]'}`}>
          {row.due_date ? row.due_date.slice(0, 10) : '—'}
        </span>
      ),
    },
    {
      key: 'open',
      header: '',
      render: (row) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            onOpenIssue(row);
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Assigned By Me</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track delegated tasks, monitor progress, update deadlines, or reassign ownership with full history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadTasks} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={onOpenAssignModal} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Assign Task
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <Tabs
          variant="pills"
          activeId={tab}
          onChange={(id) => setTab(id as any)}
          items={[
            { id: 'all', label: 'All Assigned', count: counts.all },
            { id: 'pending', label: 'To Do / Backlog', count: counts.pending },
            { id: 'in_progress', label: 'In Progress', count: counts.in_progress },
            { id: 'review', label: 'In Review', count: counts.review },
            { id: 'overdue', label: 'Overdue', count: counts.overdue },
            { id: 'done', label: 'Completed', count: counts.done },
          ]}
        />

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search delegated tasks, issue key, or assignee…"
            />
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All projects' },
                ...projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` })),
              ]}
            />
          </div>
          <div className="sm:col-span-3">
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
          </div>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadTasks} />}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Skeleton className="h-72 lg:col-span-8 rounded-xl" />
          <Skeleton className="h-72 lg:col-span-4 rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-2.5">
            <DataTable
              columns={columns}
              rows={filteredTasks}
              getRowKey={(r) => r.id}
              selectedKey={selectedTask?.id || null}
              onRowClick={(row) => setSelectedId(row.id)}
              emptyState={
                <EmptyState
                  icon={<Send className="w-5 h-5" />}
                  title={tasks.length === 0 ? 'No tasks delegated yet' : 'No matching delegated tasks'}
                  description={
                    tasks.length === 0
                      ? 'Assign a task to a teammate to track deadlines, progress, and reassignment history here.'
                      : 'Adjust your status tabs or filters to see delegated tasks.'
                  }
                  action={
                    tasks.length === 0 ? (
                      <Button variant="primary" size="sm" onClick={onOpenAssignModal}>
                        Assign your first task
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <Card padding="md" className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#4F7CFF]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Assignment History
                  </h2>
                </div>
                {selectedTask && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => navigate(`/app/projects/${selectedTask.project_id}/issues/${selectedTask.issue_key}`)}
                    rightIcon={<ExternalLink className="w-3 h-3" />}
                  >
                    {selectedTask.issue_key}
                  </Button>
                )}
              </div>

              {!selectedTask ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Select any row to inspect reassignment audit events and update ownership.
                </p>
              ) : (
                <>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">{selectedTask.title}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={selectedTask.status} isOverdue={isOverdue(selectedTask)} />
                      <PriorityBadge priority={selectedTask.priority} />
                    </div>
                  </div>

                  {/* Quick reassignment & deadline editor */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-3">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#22C6D8]" />
                      Update ownership or schedule
                    </div>

                    <Combobox
                      label="Current assignee"
                      options={assignableMembers.map((m) => ({
                        value: m.id,
                        label: m.full_name?.split(' (')[0] || m.email,
                        subtitle: m.email,
                        badge: m.role,
                        avatarText: (m.full_name || m.email || '?').slice(0, 2).toUpperCase(),
                      }))}
                      value={reassignTarget}
                      onChange={setReassignTarget}
                      placeholder="Choose teammate…"
                    />

                    {reassignTarget !== selectedTask.assignee_id && (
                      <input
                        type="text"
                        value={reassignReason}
                        onChange={(e) => setReassignReason(e.target.value)}
                        placeholder="Optional handoff note…"
                        className="anix-input text-xs"
                      />
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        label="Priority"
                        value={quickPriority}
                        onChange={(e) => setQuickPriority(e.target.value)}
                        options={[
                          { value: 'low', label: 'Low' },
                          { value: 'medium', label: 'Medium' },
                          { value: 'high', label: 'High' },
                          { value: 'urgent', label: 'Urgent' },
                        ]}
                      />
                      <DatePicker
                        label="Due date"
                        value={quickDueDate}
                        onChange={(e) => setQuickDueDate(e.target.value)}
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full"
                      loading={savingUpdate}
                      onClick={handleSaveReassignment}
                    >
                      Save changes
                    </Button>
                  </div>

                  {/* Chronological history feed */}
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {(!selectedTask.history || selectedTask.history.length === 0) ? (
                      <div className="text-xs text-[var(--text-muted)]">No reassignment history recorded yet.</div>
                    ) : (
                      selectedTask.history.map((h: any) => (
                        <div
                          key={h.id}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5 space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {h.changed_by_name?.split(' (')[0] || 'Member'}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] inline-flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {h.created_at ? new Date(h.created_at).toLocaleString() : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                            {h.from_user_name ? (
                              <>
                                <span>{h.from_user_name.split(' (')[0]}</span>
                                <ArrowRight className="w-3 h-3 text-[#4F7CFF]" />
                                <span className="font-medium text-[var(--text-primary)]">
                                  {h.to_user_name?.split(' (')[0] || 'Unassigned'}
                                </span>
                              </>
                            ) : (
                              <span>
                                Initial assignment to{' '}
                                <strong className="text-[var(--text-primary)]">
                                  {h.to_user_name?.split(' (')[0] || 'Teammate'}
                                </strong>
                              </span>
                            )}
                          </div>
                          {h.reason && <div className="text-[11px] text-[var(--text-muted)]">{h.reason}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
};
