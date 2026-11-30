import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PriorityBadge,
  ProgressBar,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
} from '../ui/index.js';
import { navigate } from '../../router.js';

interface MyTasksPageProps {
  currentUser: any;
  currentRole: string;
  projects: any[];
  onOpenAssignModal: () => void;
  onOpenIssue: (issue: any) => void;
  refreshTrigger?: number;
}

const STATUS_OPTIONS = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'In Review' },
  { value: 'done', label: 'Done' },
];

export const MyTasksPage: React.FC<MyTasksPageProps> = ({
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

  const [tab, setTab] = useState<'all' | 'pending' | 'in_progress' | 'done' | 'overdue' | 'high'>('all');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');

  const todayIso = new Date().toISOString().slice(0, 10);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api.issues.listMine();
      setTasks(rows || []);
    } catch (err: any) {
      setError(err?.message || 'Could not load your tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, refreshTrigger]);

  const isOverdue = (t: any) => Boolean(t.due_date && t.due_date.slice(0, 10) < todayIso && t.status !== 'done');

  const counts = useMemo(() => {
    const pending = tasks.filter((t) => t.status === 'backlog' || t.status === 'todo').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const overdue = tasks.filter(isOverdue).length;
    const high = tasks.filter((t) => (t.priority === 'urgent' || t.priority === 'high') && t.status !== 'done').length;
    return { all: tasks.length, pending, in_progress: inProgress, done, overdue, high };
  }, [tasks, todayIso]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (projectFilter !== 'all' && t.project_id !== projectFilter) return false;
      if (tab === 'pending' && t.status !== 'backlog' && t.status !== 'todo') return false;
      if (tab === 'in_progress' && t.status !== 'in_progress' && t.status !== 'review') return false;
      if (tab === 'done' && t.status !== 'done') return false;
      if (tab === 'overdue' && !isOverdue(t)) return false;
      if (tab === 'high' && ((t.priority !== 'urgent' && t.priority !== 'high') || t.status === 'done')) return false;
      if (q) {
        const hay = `${t.issue_key} ${t.title} ${t.project_name || ''} ${t.task_category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, projectFilter, tab, search, todayIso]);

  const handleStatusChange = async (task: any, nextStatus: string) => {
    const prevTasks = tasks;
    const optimisticProgress =
      nextStatus === 'done' ? 100 : nextStatus === 'review' ? 80 : nextStatus === 'in_progress' ? 45 : nextStatus === 'todo' ? 10 : 0;

    setTasks((cur) =>
      cur.map((item) => (item.id === task.id ? { ...item, status: nextStatus, progress: optimisticProgress } : item))
    );

    try {
      const updated = await api.issues.update(task.id, {
        status: nextStatus,
        version: task.version,
      });
      setTasks((cur) => cur.map((item) => (item.id === task.id ? { ...item, ...updated } : item)));
      pushToast({
        tone: 'success',
        title: `${task.issue_key} updated`,
        message: `Moved to ${STATUS_OPTIONS.find((s) => s.value === nextStatus)?.label || nextStatus}.`,
      });
    } catch (err: any) {
      setTasks(prevTasks);
      pushToast({ tone: 'error', title: 'Update failed', message: err?.message || 'Reverted status' });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">My Tasks</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Work items and delegated tasks assigned directly to you across projects.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {can(currentRole, Permissions.ISSUE_ASSIGN) && (
            <>
              <Button variant="secondary" size="sm" onClick={() => navigate('/app/assigned-by-me')}>
                Assigned by me
              </Button>
              <Button variant="primary" size="sm" onClick={onOpenAssignModal} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Assign Task
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Quick summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Active queue</div>
          <div className="text-xl font-bold text-[var(--text-primary)]">{counts.pending + counts.in_progress}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">{counts.in_progress} currently in progress</div>
        </Card>
        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Overdue</div>
          <div className={`text-xl font-bold ${counts.overdue > 0 ? 'text-[#F0738A]' : 'text-[var(--text-primary)]'}`}>
            {counts.overdue}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">Past target deadline</div>
        </Card>
        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">High & Urgent</div>
          <div className="text-xl font-bold text-[#E8A338]">{counts.high}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">Open priority items</div>
        </Card>
        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Completed</div>
          <div className="text-xl font-bold text-[#26C690]">{counts.done}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {tasks.length > 0 ? Math.round((counts.done / tasks.length) * 100) : 0}% of assigned items
          </div>
        </Card>
      </div>

      <div className="space-y-3">
        <Tabs
          variant="pills"
          activeId={tab}
          onChange={(id) => setTab(id as any)}
          items={[
            { id: 'all', label: 'All', count: counts.all },
            { id: 'pending', label: 'Pending', count: counts.pending },
            { id: 'in_progress', label: 'In Progress', count: counts.in_progress },
            { id: 'high', label: 'High Priority', count: counts.high },
            { id: 'overdue', label: 'Overdue', count: counts.overdue },
            { id: 'done', label: 'Completed', count: counts.done },
          ]}
        />

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search tasks by key, title, category, or project…"
            />
          </div>
          <div className="sm:w-56">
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
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadTasks} />}

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title={tasks.length === 0 ? 'No tasks assigned yet' : 'No tasks match your filters'}
          description={
            tasks.length === 0
              ? 'When teammates assign tasks to you or you pick up work from a board, they will appear here.'
              : 'Try clearing the search query or switching status filter tabs.'
          }
          action={
            search || projectFilter !== 'all' || tab !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setTab('all');
                  setSearch('');
                  setProjectFilter('all');
                }}
              >
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const overdue = isOverdue(task);
            const progress = typeof task.progress === 'number' ? task.progress : task.status === 'done' ? 100 : 10;
            return (
              <Card
                key={task.id}
                padding="sm"
                className="hover:border-[var(--border-strong)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenIssue(task)}
                      className="font-mono text-xs font-semibold text-[#7EA3FF] hover:underline"
                    >
                      {task.issue_key}
                    </button>
                    {task.project_name && <Badge tone="neutral">{task.project_name}</Badge>}
                    {task.task_category && <Badge tone="cyan">{task.task_category}</Badge>}
                    <PriorityBadge priority={task.priority} />
                    <StatusBadge status={task.status} isOverdue={overdue} />
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenIssue(task)}
                    className="block text-left text-sm font-semibold text-[var(--text-primary)] hover:text-[#7EA3FF] transition-colors line-clamp-2"
                  >
                    {task.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar name={task.reporter_name} size="xs" />
                      Assigned by <strong className="text-[var(--text-secondary)]">{task.reporter_name?.split(' (')[0] || 'Teammate'}</strong>
                    </span>
                    {task.due_date && (
                      <span className={`inline-flex items-center gap-1 ${overdue ? 'text-[#F0738A] font-semibold' : ''}`}>
                        {overdue ? <AlertCircle className="w-3 h-3" /> : <Calendar className="w-3 h-3" />}
                        Due {task.due_date.slice(0, 10)}
                      </span>
                    )}
                    {task.estimate_points != null && <span>{task.estimate_points} pts</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:shrink-0">
                  <div className="w-24 hidden md:block space-y-1">
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Progress</span>
                      <span>{progress}%</span>
                    </div>
                    <ProgressBar value={progress} tone={task.status === 'done' ? 'success' : overdue ? 'danger' : 'blue'} />
                  </div>

                  {can(currentRole, Permissions.ISSUE_TRANSITION) ? (
                    <select
                      aria-label={`Change status for ${task.issue_key}`}
                      value={task.status}
                      onChange={(e) => handleStatusChange(task, e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[#4F7CFF]"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Read-only
                    </span>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(`/app/projects/${task.project_id}/issues/${task.issue_key}`)}
                    aria-label={`Open ${task.issue_key}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
