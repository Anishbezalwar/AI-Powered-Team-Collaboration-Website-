import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  RefreshCw,
  Table as TableIcon,
  Users,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  ProgressBar,
  Select,
  Skeleton,
} from '../ui/index.js';
import { PermissionDeniedState } from '../shell/SystemStates.js';

interface AnalyticsPageProps {
  currentRole: string;
  projects: any[];
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ currentRole, projects }) => {
  const [data, setData] = useState<any | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [range, setRange] = useState('30d');
  const [projectId, setProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [status, setStatus] = useState('');

  const [velocityAsTable, setVelocityAsTable] = useState(false);
  const [priorityAsTable, setPriorityAsTable] = useState(false);
  const [trendAsTable, setTrendAsTable] = useState(false);

  const allowed = can(currentRole, Permissions.ANALYTICS_READ);

  const loadAnalytics = useCallback(async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [res, cols] = await Promise.all([
        api.analytics.get({ range, projectId, assigneeId, status }),
        api.channels.colleagues().catch(() => []),
      ]);
      setData(res);
      setMembers(cols || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load workspace analytics.');
    } finally {
      setLoading(false);
    }
  }, [allowed, range, projectId, assigneeId, status]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (!allowed) {
    return (
      <PermissionDeniedState
        title="Analytics restricted"
        description="Your current role does not have analytics read permissions."
      />
    );
  }

  const summary = data?.summary || {};
  const sprints: any[] = data?.sprintVelocity || [];
  const prio = data?.priorityDistribution || { urgent: 0, high: 0, medium: 0, low: 0, totalOpen: 0 };
  const trend: any[] = data?.activityTrend || [];
  const workload: any[] = data?.workloadByMember || [];

  const maxPoints = Math.max(1, ...sprints.map((s) => Math.max(s.committedPoints || 0, s.completedPoints || 0)));
  const maxTrend = Math.max(1, ...trend.map((t) => t.events || 0));

  const trendPolyline =
    trend.length > 1
      ? trend
          .map((pt, i) => {
            const x = (i / (trend.length - 1)) * 540 + 20;
            const y = 140 - ((pt.events || 0) / maxTrend) * 110;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Workspace Analytics & Insights</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Live sprint delivery, priority distribution, security audit velocity, and team capacity from SQL metrics.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadAnalytics} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh metrics
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Select
          label="Time window"
          value={range}
          onChange={(e) => setRange(e.target.value)}
          options={[
            { value: '7d', label: 'Last 7 days' },
            { value: '30d', label: 'Last 30 days' },
            { value: '90d', label: 'Last 90 days' },
            { value: 'all', label: 'All time' },
          ]}
        />
        <Select
          label="Project"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          options={[
            { value: '', label: 'All workspace projects' },
            ...projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` })),
          ]}
        />
        <Select
          label="Assignee"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          options={[
            { value: '', label: 'All members' },
            ...members.map((m) => ({ value: m.id, label: m.full_name?.split(' (')[0] || m.email })),
          ]}
        />
        <Select
          label="Workflow stage"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: '', label: 'All stages' },
            { value: 'backlog', label: 'Backlog' },
            { value: 'todo', label: 'To Do' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'review', label: 'In Review' },
            { value: 'done', label: 'Done' },
          ]}
        />
      </div>

      {error && <ErrorState message={error} onRetry={loadAnalytics} />}

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Card padding="sm">
              <div className="text-[11px] text-[var(--text-muted)]">Completed ({range})</div>
              <div className="text-2xl font-bold text-[#26C690] mt-1">{summary.completedTasks ?? 0}</div>
            </Card>
            <Card padding="sm">
              <div className="text-[11px] text-[var(--text-muted)]">Open Issues</div>
              <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">{summary.openIssues ?? 0}</div>
            </Card>
            <Card padding="sm">
              <div className="text-[11px] text-[var(--text-muted)]">Urgent Open</div>
              <div className="text-2xl font-bold text-[#F0738A] mt-1">{summary.urgentOpen ?? 0}</div>
            </Card>
            <Card padding="sm">
              <div className="text-[11px] text-[var(--text-muted)]">Overdue</div>
              <div className="text-2xl font-bold text-[#E8A338] mt-1">{summary.overdueCount ?? 0}</div>
            </Card>
            <Card padding="sm">
              <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                <Clock className="w-3 h-3" /> Avg Cycle Time
              </div>
              <div className="text-2xl font-bold text-[#7EA3FF] mt-1">{summary.avgCycleTimeDays ?? 0}d</div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Sprint Velocity Chart + Table toggle */}
            <Card padding="md" className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#4F7CFF]" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">Sprint Velocity (Story Points)</h2>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setVelocityAsTable((v) => !v)}
                  leftIcon={<TableIcon className="w-3.5 h-3.5" />}
                >
                  {velocityAsTable ? 'Chart view' : 'View as table'}
                </Button>
              </div>

              {sprints.length === 0 ? (
                <EmptyState title="No sprints recorded" description="Create sprints inside a project backlog to chart velocity." />
              ) : velocityAsTable ? (
                <DataTable
                  getRowKey={(s) => s.id}
                  rows={sprints}
                  columns={[
                    { key: 'name', header: 'Sprint', render: (s) => <span className="font-semibold text-[var(--text-primary)]">{s.name}</span> },
                    { key: 'status', header: 'State', render: (s) => <Badge tone="neutral">{s.status}</Badge> },
                    { key: 'committed', header: 'Committed', render: (s) => `${s.committedPoints} pts` },
                    { key: 'completed', header: 'Completed', render: (s) => `${s.completedPoints} pts` },
                    { key: 'issues', header: 'Issues', render: (s) => `${s.doneIssues}/${s.totalIssues}` },
                  ]}
                />
              ) : (
                <div className="space-y-3">
                  <svg viewBox="0 0 560 190" className="w-full h-48" role="img" aria-label="Sprint velocity bar chart">
                    <line x1="28" y1="150" x2="540" y2="150" stroke="var(--border-strong)" strokeWidth="1" />
                    {sprints.slice(-6).map((sp, i, arr) => {
                      const slotW = 500 / Math.max(1, arr.length);
                      const baseX = 40 + i * slotW;
                      const hCommit = Math.max(4, (sp.committedPoints / maxPoints) * 115);
                      const hDone = Math.max(4, (sp.completedPoints / maxPoints) * 115);
                      return (
                        <g key={sp.id}>
                          <rect x={baseX} y={150 - hCommit} width={18} height={hCommit} rx={4} fill="rgba(79,124,255,0.35)" />
                          <rect x={baseX + 22} y={150 - hDone} width={18} height={hDone} rx={4} fill="#17A879" />
                          <text x={baseX + 20} y="168" textAnchor="middle" fill="var(--text-muted)" fontSize="10">
                            {sp.name.slice(0, 12)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                  <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#4F7CFF]/50" /> Committed pts
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#17A879]" /> Completed pts
                    </span>
                  </div>
                </div>
              )}
            </Card>

            {/* Open Priority Mix */}
            <Card padding="md" className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Open Priority Breakdown</h2>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setPriorityAsTable((v) => !v)}
                  leftIcon={<TableIcon className="w-3.5 h-3.5" />}
                >
                  {priorityAsTable ? 'Chart view' : 'View as table'}
                </Button>
              </div>

              {priorityAsTable ? (
                <DataTable
                  getRowKey={(r) => r.label}
                  rows={[
                    { label: 'Urgent', count: prio.urgent },
                    { label: 'High', count: prio.high },
                    { label: 'Medium', count: prio.medium },
                    { label: 'Low', count: prio.low },
                  ]}
                  columns={[
                    { key: 'label', header: 'Priority', render: (r) => r.label },
                    { key: 'count', header: 'Open Issues', render: (r) => r.count },
                    {
                      key: 'pct',
                      header: 'Share',
                      render: (r) => `${prio.totalOpen ? Math.round((r.count / prio.totalOpen) * 100) : 0}%`,
                    },
                  ]}
                />
              ) : (
                <div className="space-y-3">
                  {[
                    { label: 'Urgent', count: prio.urgent, tone: 'danger' as const },
                    { label: 'High', count: prio.high, tone: 'warning' as const },
                    { label: 'Medium', count: prio.medium, tone: 'blue' as const },
                    { label: 'Low', count: prio.low, tone: 'success' as const },
                  ].map((row) => {
                    const pct = prio.totalOpen > 0 ? Math.round((row.count / prio.totalOpen) * 100) : 0;
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                          <span className="text-[var(--text-muted)]">
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <ProgressBar value={pct} tone={row.tone} heightClass="h-2" />
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Activity Trend SVG Sparkline */}
            <Card padding="md" className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#22C6D8]" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">Audit & Event Activity Trend</h2>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setTrendAsTable((v) => !v)}
                  leftIcon={<TableIcon className="w-3.5 h-3.5" />}
                >
                  {trendAsTable ? 'Chart view' : 'View as table'}
                </Button>
              </div>

              {trendAsTable ? (
                <div className="max-h-56 overflow-y-auto">
                  <DataTable
                    getRowKey={(r) => r.date}
                    rows={trend.filter((t) => t.events > 0)}
                    columns={[
                      { key: 'date', header: 'Date', render: (r) => <span className="font-mono">{r.date}</span> },
                      { key: 'events', header: 'Recorded Events', render: (r) => r.events },
                    ]}
                    emptyState={<EmptyState title="No events in range" description="Workspace audit events appear daily." />}
                  />
                </div>
              ) : (
                <svg viewBox="0 0 580 165" className="w-full h-44" role="img" aria-label="Workspace daily event trend">
                  <line x1="20" y1="140" x2="560" y2="140" stroke="var(--border-strong)" strokeWidth="1" />
                  {trendPolyline && (
                    <polyline
                      fill="none"
                      stroke="#22C6D8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={trendPolyline}
                    />
                  )}
                  <text x="20" y="158" fill="var(--text-muted)" fontSize="10">
                    {trend[0]?.date || ''}
                  </text>
                  <text x="560" y="158" textAnchor="end" fill="var(--text-muted)" fontSize="10">
                    {trend[trend.length - 1]?.date || ''} (Peak: {maxTrend}/day)
                  </text>
                </svg>
              )}
            </Card>

            {/* Workload By Member */}
            <Card padding="md" className="lg:col-span-6 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#9270F8]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Workload by Active Teammate</h2>
              </div>
              {workload.length === 0 ? (
                <EmptyState title="No teammate assignments" description="Assign tasks to view per-member workload." />
              ) : (
                <div className="space-y-3">
                  {workload.map((m) => (
                    <div key={m.userId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={m.fullName} size="xs" />
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {m.fullName?.split(' (')[0]}
                          </span>
                          <Badge tone="neutral">{m.role}</Badge>
                        </div>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {m.openCount} open • {m.points} pts
                          {m.overdueCount > 0 && <span className="text-[#F0738A] ml-1">({m.overdueCount} late)</span>}
                        </span>
                      </div>
                      <ProgressBar
                        value={Math.min(100, Math.round((m.openCount / Math.max(1, workload[0]?.openCount || 1)) * 100))}
                        tone={m.overdueCount > 0 ? 'warning' : 'blue'}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
