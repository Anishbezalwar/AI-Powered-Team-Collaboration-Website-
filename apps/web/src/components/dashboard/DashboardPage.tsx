import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  Plus,
  Send,
  Users,
  Video,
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
  ProgressRing,
  Skeleton,
  StatusBadge,
  useToast,
} from '../ui/index.js';
import { navigate } from '../../router.js';

interface DashboardPageProps {
  currentUser: any;
  currentRole: string;
  currentTenant: any;
  projects: any[];
  onOpenAssignModal: () => void;
  onOpenCreateIssue: () => void;
  onOpenCreateDocument: () => void;
  onOpenIssue: (issue: any) => void;
  refreshTrigger?: number;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function daysLabel(dueIso?: string): { text: string; urgent: boolean } {
  if (!dueIso) return { text: 'No deadline', urgent: false };
  const today = new Date().toISOString().slice(0, 10);
  const due = dueIso.slice(0, 10);
  const diffDays = Math.round((new Date(due).getTime() - new Date(today).getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { text: `Overdue ${Math.abs(diffDays)}d`, urgent: true };
  if (diffDays === 0) return { text: 'Due today', urgent: true };
  if (diffDays === 1) return { text: 'Due tomorrow', urgent: false };
  return { text: `In ${diffDays} days`, urgent: false };
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  currentUser,
  currentRole,
  currentTenant,
  projects,
  onOpenAssignModal,
  onOpenCreateIssue,
  onOpenCreateDocument,
  onOpenIssue,
  refreshTrigger = 0,
}) => {
  const { pushToast } = useToast();
  const [myTasks, setMyTasks] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [activeSprint, setActiveSprint] = useState<{ project: any; sprint: any } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const firstName = (currentUser?.fullName || 'Workspace Member').split(/[\s(]/)[0];
  const todayIso = new Date().toISOString().slice(0, 10);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tasksRes, analyticsRes, meetingsRes] = await Promise.all([
        can(currentRole, Permissions.ISSUE_READ) ? api.issues.listMine() : Promise.resolve([]),
        can(currentRole, Permissions.ANALYTICS_READ) ? api.analytics.get({ range: '30d' }) : Promise.resolve(null),
        can(currentRole, Permissions.MEETING_READ) ? api.meetings.list().catch(() => []) : Promise.resolve([]),
      ]);

      setMyTasks(tasksRes || []);
      setAnalytics(analyticsRes);
      setMeetings(meetingsRes || []);

      // Inspect primary project sprints for the Active Sprint widget
      if (projects.length > 0 && can(currentRole, Permissions.PROJECT_READ)) {
        const firstProj = projects[0];
        const sprints = await api.projects.listSprints(firstProj.id).catch(() => []);
        const running = (sprints || []).find((s: any) => s.status === 'active') || (sprints || [])[0] || null;
        setActiveSprint(running ? { project: firstProj, sprint: running } : null);
      } else {
        setActiveSprint(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard workspace overview.');
    } finally {
      setLoading(false);
    }
  }, [currentRole, projects]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  const openMyTasks = useMemo(() => myTasks.filter((t) => t.status !== 'done'), [myTasks]);
  const overdueMyTasks = useMemo(
    () => openMyTasks.filter((t) => t.due_date && t.due_date.slice(0, 10) < todayIso),
    [openMyTasks, todayIso]
  );

  const upcomingDeadlines = useMemo(
    () =>
      openMyTasks
        .filter((t) => Boolean(t.due_date))
        .slice(0, 5),
    [openMyTasks]
  );

  const activeSprintMetric = useMemo(() => {
    if (!activeSprint?.sprint || !analytics?.sprintVelocity) return null;
    return analytics.sprintVelocity.find((s: any) => s.id === activeSprint.sprint.id) || null;
  }, [activeSprint, analytics]);

  const sprintPct = useMemo(() => {
    if (!activeSprintMetric || activeSprintMetric.totalIssues === 0) return 0;
    return Math.round((activeSprintMetric.doneIssues / activeSprintMetric.totalIssues) * 100);
  }, [activeSprintMetric]);

  const liveMeetings = useMemo(() => meetings.filter((m) => m.status === 'active'), [meetings]);

  const toggleTaskDone = async (task: any) => {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    const prev = myTasks;
    setMyTasks((cur) => cur.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    try {
      await api.issues.update(task.id, { status: nextStatus, version: task.version });
      pushToast({
        tone: 'success',
        title: `${task.issue_key} marked ${nextStatus === 'done' ? 'Done' : 'To Do'}`,
      });
    } catch (err: any) {
      setMyTasks(prev);
      pushToast({ tone: 'error', title: 'Could not update task', message: err?.message });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Greeting & primary CTA header (Interface 03) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <Badge tone="blue">{currentRole}</Badge>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {currentTenant?.name || 'Workspace'} command center — real-time sprint velocity, personal tasks, and team delegation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can(currentRole, Permissions.DOC_CREATE) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenCreateDocument}
              leftIcon={<BookOpen className="w-3.5 h-3.5" />}
            >
              New Document
            </Button>
          )}
          {can(currentRole, Permissions.ISSUE_CREATE) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenCreateIssue}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Create Issue
            </Button>
          )}
          {can(currentRole, Permissions.ISSUE_ASSIGN) && (
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenAssignModal}
              leftIcon={<Send className="w-3.5 h-3.5" />}
            >
              Assign Task
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadDashboard} />}

      {/* 4 real-data KPI cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => navigate('/app/my-tasks')}
            className="text-left rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:border-[#4F7CFF]/50 p-4 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>My open tasks</span>
              <CheckSquare className="w-4 h-4 text-[#4F7CFF]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[var(--text-primary)]">{openMyTasks.length}</span>
              {overdueMyTasks.length > 0 && <Badge tone="danger">{overdueMyTasks.length} overdue</Badge>}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <span>View task queue</span>
              <ArrowRight className="w-3 h-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/analytics')}
            className="text-left rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:border-[#22C6D8]/50 p-4 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Completed (30d)</span>
              <BarChart3 className="w-4 h-4 text-[#22C6D8]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[var(--text-primary)]">
                {analytics?.summary?.completedTasks ?? 0}
              </span>
              <Badge tone="neutral">{analytics?.summary?.openIssues ?? 0} open total</Badge>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <span>Avg cycle: {analytics?.summary?.avgCycleTimeDays ?? 0}d</span>
              <ArrowRight className="w-3 h-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/projects')}
            className="text-left rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:border-[#9270F8]/50 p-4 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Active projects</span>
              <FolderKanban className="w-4 h-4 text-[#9270F8]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[var(--text-primary)]">
                {projects.filter((p) => p.status !== 'archived').length}
              </span>
              <Badge tone="violet">{projects.length} total</Badge>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <span>Open project directory</span>
              <ArrowRight className="w-3 h-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/meetings')}
            className="text-left rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:border-[#17A879]/50 p-4 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Active huddles</span>
              <Video className="w-4 h-4 text-[#17A879]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[var(--text-primary)]">{liveMeetings.length}</span>
              <Badge tone={liveMeetings.length > 0 ? 'success' : 'neutral'}>
                {liveMeetings.length > 0 ? 'Live now' : 'Standby'}
              </Badge>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
              <span>Join or schedule room</span>
              <ArrowRight className="w-3 h-3" />
            </div>
          </button>
        </div>
      )}

      {/* Main 2-column command grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* My Tasks focus card */}
          <Card padding="none">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#4F7CFF]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">My Tasks</h2>
                <Badge tone="neutral">{openMyTasks.length} open</Badge>
              </div>
              <Button variant="ghost" size="xs" onClick={() => navigate('/app/my-tasks')} rightIcon={<ArrowRight className="w-3 h-3" />}>
                See all
              </Button>
            </div>

            <div className="p-3 space-y-2">
              {loading ? (
                <Skeleton className="h-36 rounded-lg" />
              ) : openMyTasks.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="w-5 h-5" />}
                  title="All caught up"
                  description="You have no open tasks assigned right now."
                  action={
                    can(currentRole, Permissions.ISSUE_ASSIGN) ? (
                      <Button variant="secondary" size="sm" onClick={onOpenAssignModal}>
                        Assign a new task
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                openMyTasks.slice(0, 5).map((task) => {
                  const due = daysLabel(task.due_date);
                  return (
                    <div
                      key={task.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 hover:border-[var(--border-strong)] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors"
                    >
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                        {can(currentRole, Permissions.ISSUE_TRANSITION) && (
                          <button
                            type="button"
                            onClick={() => toggleTaskDone(task)}
                            aria-label={`Mark ${task.issue_key} done`}
                            className="w-4 h-4 mt-0.5 sm:mt-0 rounded border border-[var(--border-strong)] hover:border-[#17A879] flex items-center justify-center shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenIssue(task)}
                            className="text-xs font-semibold text-[var(--text-primary)] hover:text-[#7EA3FF] truncate block w-full text-left"
                          >
                            <span className="font-mono text-[#7EA3FF] mr-1.5">{task.issue_key}</span>
                            {task.title}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-muted)]">
                            <span>{task.project_name}</span>
                            {task.due_date && (
                              <span className={due.urgent ? 'text-[#F0738A] font-medium' : ''}>• {due.text}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <PriorityBadge priority={task.priority} />
                        <StatusBadge status={task.status} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* Active Sprint card with ProgressRing */}
          <Card padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#22C6D8]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Active Sprint</h2>
              </div>
              {activeSprint && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => navigate(`/app/projects/${activeSprint.project.id}/board`)}
                  rightIcon={<ArrowRight className="w-3 h-3" />}
                >
                  Open board
                </Button>
              )}
            </div>

            {!activeSprint ? (
              <EmptyState
                icon={<FolderKanban className="w-5 h-5" />}
                title="No active sprint"
                description="Start a sprint from your project backlog to track burndown and delivery velocity here."
                action={
                  projects[0] ? (
                    <Button variant="secondary" size="sm" onClick={() => navigate(`/app/projects/${projects[0].id}/backlog`)}>
                      Manage sprints
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <ProgressRing value={sprintPct} size={92} strokeWidth={9} label={`${sprintPct}% sprint completion`} />
                <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                  <div>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="text-sm font-bold text-[var(--text-primary)]">{activeSprint.sprint.name}</span>
                      <Badge tone={activeSprint.sprint.status === 'active' ? 'success' : 'neutral'}>
                        {activeSprint.sprint.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {activeSprint.project.key} — {activeSprint.sprint.goal || activeSprint.project.name}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-left">
                    <div className="rounded-lg bg-[var(--surface-2)] px-2.5 py-2 border border-[var(--border)]">
                      <div className="text-[10px] text-[var(--text-muted)]">Issues done</div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        {activeSprintMetric?.doneIssues ?? 0} / {activeSprintMetric?.totalIssues ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-2)] px-2.5 py-2 border border-[var(--border)]">
                      <div className="text-[10px] text-[var(--text-muted)]">Points</div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        {activeSprintMetric?.completedPoints ?? 0} / {activeSprintMetric?.committedPoints ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-2)] px-2.5 py-2 border border-[var(--border)]">
                      <div className="text-[10px] text-[var(--text-muted)]">Target end</div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        {activeSprint.sprint.end_date ? activeSprint.sprint.end_date.slice(0, 10) : 'Flexible'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right secondary column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Upcoming deadlines */}
          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#D88A17]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Upcoming Deadlines</h2>
              </div>
              {can(currentRole, Permissions.ISSUE_ASSIGN) && (
                <Button variant="ghost" size="xs" onClick={() => navigate('/app/assigned-by-me')}>
                  Delegated
                </Button>
              )}
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">No scheduled task deadlines approaching.</p>
            ) : (
              <div className="space-y-2">
                {upcomingDeadlines.map((t) => {
                  const due = daysLabel(t.due_date);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenIssue(t)}
                      className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-[var(--border-strong)] px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">{t.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono">{t.issue_key}</div>
                      </div>
                      <Badge tone={due.urgent ? 'danger' : 'warning'}>
                        {due.urgent && <AlertCircle className="w-3 h-3" />}
                        {due.text}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Team workload snapshot */}
          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#9270F8]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Team Workload</h2>
              </div>
              <Button variant="ghost" size="xs" onClick={() => navigate('/app/analytics')}>
                Full report
              </Button>
            </div>

            {!analytics?.workloadByMember || analytics.workloadByMember.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">No active teammate workload recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {analytics.workloadByMember.slice(0, 5).map((member: any) => {
                  const maxOpen = Math.max(1, analytics.workloadByMember[0]?.openCount || 1);
                  const pct = Math.round((member.openCount / maxOpen) * 100);
                  return (
                    <div key={member.userId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={member.fullName} size="xs" />
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {member.fullName?.split(' (')[0]}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">{member.role}</span>
                        </div>
                        <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                          {member.openCount} open
                          {member.overdueCount > 0 ? ` (${member.overdueCount} late)` : ''}
                        </span>
                      </div>
                      <ProgressBar
                        value={pct}
                        tone={member.overdueCount > 0 ? 'warning' : 'blue'}
                        heightClass="h-1.5"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
