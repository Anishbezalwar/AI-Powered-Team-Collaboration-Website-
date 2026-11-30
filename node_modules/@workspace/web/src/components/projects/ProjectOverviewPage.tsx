import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowLeft,
  Kanban,
  Layers,
  List as ListIcon,
  Plus,
  Send,
  Settings,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Combobox,
  ConfirmationDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  Input,
  PriorityBadge,
  ProgressRing,
  SearchInput,
  Skeleton,
  StatusBadge,
  Tabs,
  Textarea,
  useToast,
} from '../ui/index.js';
import { AgileBoardView } from '../AgileBoardView.js';
import { BacklogSprintsPage } from './BacklogSprintsPage.js';
import { IssueDetailContent } from '../IssueDetailDrawer.js';
import { navigate } from '../../router.js';

interface ProjectOverviewPageProps {
  projectId: string;
  tab: 'overview' | 'board' | 'backlog' | 'list' | 'issues' | 'activity' | 'settings';
  issueKey?: string;
  currentRole: string;
  onRefreshProjects: () => Promise<void> | void;
  onOpenAssignModal: (projectId: string) => void;
  onOpenCreateIssue: (projectId: string) => void;
  onSelectIssue: (issue: any) => void;
  refreshTrigger?: number;
}

export const ProjectOverviewPage: React.FC<ProjectOverviewPageProps> = ({
  projectId,
  tab,
  issueKey,
  currentRole,
  onRefreshProjects,
  onOpenAssignModal,
  onOpenCreateIssue,
  onSelectIssue,
  refreshTrigger = 0,
}) => {
  const { pushToast } = useToast();
  const [project, setProject] = useState<any | null>(null);
  const [issues, setIssues] = useState<any[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [listSearch, setListSearch] = useState('');

  // Project settings form state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLead, setEditLead] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [newMemberId, setNewMemberId] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const canUpdateProject = can(currentRole, Permissions.PROJECT_UPDATE);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [proj, iss, spr, colleagues] = await Promise.all([
        api.projects.get(projectId),
        api.issues.list({ projectId }),
        api.projects.listSprints(projectId),
        api.channels.colleagues().catch(() => []),
      ]);
      setProject(proj);
      setEditName(proj.name || '');
      setEditDesc(proj.description || '');
      setEditLead(proj.lead_id || '');
      setIssues(iss || []);
      setSprints(spr || []);
      setWorkspaceMembers(colleagues || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load project workspace.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshTrigger]);

  const stats = useMemo(() => {
    const total = issues.length;
    const done = issues.filter((i) => i.status === 'done').length;
    const inProgress = issues.filter((i) => i.status === 'in_progress' || i.status === 'review').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, pct };
  }, [issues]);

  const filteredListIssues = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return issues;
    return issues.filter((i) => `${i.issue_key} ${i.title} ${i.assignee_name || ''}`.toLowerCase().includes(q));
  }, [issues, listSearch]);

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || editName.trim().length < 2) return;
    setSavingSettings(true);
    try {
      await api.projects.update(project.id, {
        name: editName.trim(),
        description: editDesc,
        leadId: editLead || undefined,
      });
      await Promise.all([loadAll(), onRefreshProjects()]);
      pushToast({ tone: 'success', title: 'Project settings saved' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Save failed', message: err?.message });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!project) return;
    const nextStatus = project.status === 'archived' ? 'active' : 'archived';
    try {
      await api.projects.update(project.id, { status: nextStatus });
      setArchiveConfirm(false);
      await Promise.all([loadAll(), onRefreshProjects()]);
      pushToast({ tone: 'success', title: `Project ${nextStatus === 'archived' ? 'archived' : 'restored'}` });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Action failed', message: err?.message });
    }
  };

  const handleAddMember = async () => {
    if (!project || !newMemberId) return;
    setAddingMember(true);
    try {
      await api.projects.addMember(project.id, newMemberId);
      setNewMemberId('');
      await Promise.all([loadAll(), onRefreshProjects()]);
      pushToast({ tone: 'success', title: 'Member added to project' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not add member', message: err?.message });
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!project) return;
    try {
      await api.projects.removeMember(project.id, userId);
      await Promise.all([loadAll(), onRefreshProjects()]);
      pushToast({ tone: 'info', title: 'Member removed from project access list' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not remove member', message: err?.message });
    }
  };

  if (loading && !project) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <ErrorState message={error || 'Project not found.'} onRetry={loadAll} />
      </div>
    );
  }

  // Dedicated full-page Issue Detail route (/app/projects/:id/issues/:key)
  if (issueKey) {
    return (
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Breadcrumb
            items={[
              { label: 'Projects', onClick: () => navigate('/app/projects') },
              { label: `${project.key} — ${project.name}`, onClick: () => navigate(`/app/projects/${project.id}/board`) },
              { label: issueKey },
            ]}
          />
          <Button
            variant="secondary"
            size="xs"
            onClick={() => navigate(`/app/projects/${project.id}/board`)}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Back to Board
          </Button>
        </div>

        <Card padding="none">
          <IssueDetailContent
            issueIdOrKey={issueKey}
            currentRole={currentRole}
            sprints={sprints}
            allIssues={issues}
            onUpdated={loadAll}
            onDeleted={() => navigate(`/app/projects/${project.id}/issues`)}
            onNavigateIssue={(pid, key) => navigate(`/app/projects/${pid}/issues/${key}`)}
          />
        </Card>
      </div>
    );
  }

  const issueColumns: DataTableColumn<any>[] = [
    {
      key: 'key',
      header: 'Key',
      render: (i) => <span className="font-mono text-xs font-semibold text-[#7EA3FF]">{i.issue_key}</span>,
    },
    {
      key: 'title',
      header: 'Title',
      render: (i) => <span className="font-medium text-[var(--text-primary)]">{i.title}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (i) => <StatusBadge status={i.status} />,
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (i) => <PriorityBadge priority={i.priority} />,
    },
    {
      key: 'assignee',
      header: 'Assignee',
      render: (i) =>
        i.assignee_name ? (
          <div className="flex items-center gap-1.5">
            <Avatar name={i.assignee_name} size="xs" />
            <span className="text-xs text-[var(--text-secondary)]">{i.assignee_name.split(' (')[0]}</span>
          </div>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
        ),
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Unified Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">{project.key}</Badge>
            <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">{project.name}</h1>
            <Badge tone={project.status === 'archived' ? 'neutral' : 'success'}>{project.status}</Badge>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {project.description || 'Unified project workspace — overview, Kanban board, sprints, issues, and settings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {can(currentRole, Permissions.ISSUE_CREATE) && (
            <Button variant="secondary" size="sm" onClick={() => onOpenCreateIssue(project.id)} leftIcon={<Plus className="w-3.5 h-3.5" />}>
              Create Issue
            </Button>
          )}
          {can(currentRole, Permissions.ISSUE_ASSIGN) && (
            <Button variant="primary" size="sm" onClick={() => onOpenAssignModal(project.id)} leftIcon={<Send className="w-3.5 h-3.5" />}>
              Assign Task
            </Button>
          )}
        </div>
      </div>

      {/* Unified Sub-Navigation */}
      <Tabs
        activeId={tab}
        onChange={(next) => navigate(`/app/projects/${project.id}/${next}`)}
        items={[
          { id: 'overview', label: 'Overview' },
          { id: 'board', label: 'Board', icon: <Kanban className="w-3.5 h-3.5" /> },
          { id: 'backlog', label: 'Backlog & Sprints', icon: <Layers className="w-3.5 h-3.5" /> },
          { id: 'list', label: 'List', icon: <ListIcon className="w-3.5 h-3.5" /> },
          { id: 'issues', label: 'Issues', count: issues.length },
          { id: 'activity', label: 'Activity', icon: <Activity className="w-3.5 h-3.5" /> },
          { id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
        ]}
      />

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-5">
            <Card padding="md" className="flex flex-col sm:flex-row items-center gap-6">
              <ProgressRing value={stats.pct} size={96} strokeWidth={9} />
              <div className="grid grid-cols-3 gap-3 flex-1 w-full">
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <div className="text-[11px] text-[var(--text-muted)]">Total Issues</div>
                  <div className="text-xl font-bold text-[var(--text-primary)]">{stats.total}</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <div className="text-[11px] text-[var(--text-muted)]">Active Work</div>
                  <div className="text-xl font-bold text-[#7EA3FF]">{stats.inProgress}</div>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <div className="text-[11px] text-[var(--text-muted)]">Done</div>
                  <div className="text-xl font-bold text-[#26C690]">{stats.done}</div>
                </div>
              </div>
            </Card>

            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Recent Project Issues</h2>
                <Button variant="ghost" size="xs" onClick={() => navigate(`/app/projects/${project.id}/board`)}>
                  Open Board
                </Button>
              </div>
              {issues.length === 0 ? (
                <EmptyState
                  title="No issues in this project"
                  description="Create or assign a task to populate the overview."
                />
              ) : (
                <div className="space-y-2">
                  {issues.slice(0, 6).map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => onSelectIssue(i)}
                      className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 hover:border-[var(--border-strong)] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs text-[#7EA3FF] shrink-0">{i.issue_key}</span>
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate">{i.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PriorityBadge priority={i.priority} />
                        <StatusBadge status={i.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#4F7CFF]" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">Project Members</h2>
                </div>
                <Badge tone="neutral">{project.members?.length || 0}</Badge>
              </div>
              <div className="space-y-2">
                {(project.members || []).map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar name={m.full_name} size="xs" />
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)] truncate">{m.full_name?.split(' (')[0]}</div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate">{m.email}</div>
                      </div>
                    </div>
                    <Badge tone="neutral">{m.role}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'board' && (
        <AgileBoardView
          project={project}
          issues={issues}
          currentRole={currentRole}
          onRefresh={loadAll}
          onSelectIssue={onSelectIssue}
          onCreateIssue={() => onOpenCreateIssue(project.id)}
        />
      )}

      {tab === 'backlog' && (
        <BacklogSprintsPage
          project={project}
          sprints={sprints}
          issues={issues}
          currentRole={currentRole}
          onRefresh={loadAll}
          onSelectIssue={onSelectIssue}
          onCreateIssue={() => onOpenCreateIssue(project.id)}
        />
      )}

      {(tab === 'list' || tab === 'issues') && (
        <div className="space-y-3">
          <div className="max-w-md">
            <SearchInput
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              onClear={() => setListSearch('')}
              placeholder="Filter issues by key, title, or assignee…"
            />
          </div>
          <DataTable
            columns={issueColumns}
            rows={filteredListIssues}
            getRowKey={(i) => i.id}
            onRowClick={onSelectIssue}
            emptyState={
              <EmptyState
                title="No issues match your filter"
                description="Create an issue or clear the search filter."
              />
            }
          />
        </div>
      )}

      {tab === 'activity' && (
        <Card padding="md" className="space-y-2.5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Project Activity Log</h2>
          {!project.activity || project.activity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No project-level audit events recorded yet.</p>
          ) : (
            project.activity.map((ev: any) => (
              <div key={ev.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{ev.actor_email}</span>{' '}
                  <span className="font-mono text-[#7EA3FF]">{ev.action}</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">{new Date(ev.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </Card>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card padding="md" className="lg:col-span-7 space-y-4">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">General Settings</h2>
            <form onSubmit={handleSaveProject} className="space-y-3.5">
              <Input
                label="Project name"
                disabled={!canUpdateProject}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <Textarea
                label="Description"
                rows={3}
                disabled={!canUpdateProject}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
              <Combobox
                label="Project lead"
                disabled={!canUpdateProject}
                options={workspaceMembers.map((m) => ({
                  value: m.id,
                  label: m.full_name?.split(' (')[0] || m.email,
                  subtitle: m.email,
                }))}
                value={editLead}
                onChange={setEditLead}
              />
              {canUpdateProject && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => setArchiveConfirm(true)}
                    leftIcon={<Archive className="w-3.5 h-3.5" />}
                  >
                    {project.status === 'archived' ? 'Restore Project' : 'Archive Project'}
                  </Button>
                  <Button type="submit" variant="primary" size="sm" loading={savingSettings}>
                    Save project
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card padding="md" className="lg:col-span-5 space-y-4">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Project Access List</h2>
            {canUpdateProject && (
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Combobox
                    label="Add workspace teammate"
                    placeholder="Select member…"
                    value={newMemberId}
                    onChange={setNewMemberId}
                    options={workspaceMembers
                      .filter((m) => !(project.explicitMemberCount > 0 && project.members.some((pm: any) => pm.id === m.id)))
                      .map((m) => ({
                        value: m.id,
                        label: m.full_name?.split(' (')[0] || m.email,
                        subtitle: m.role,
                      }))}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  loading={addingMember}
                  disabled={!newMemberId}
                  onClick={handleAddMember}
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                >
                  Add
                </Button>
              </div>
            )}

            <div className="space-y-2">
              {(project.members || []).map((m: any) => (
                <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={m.full_name} size="xs" />
                    <span className="truncate font-medium text-[var(--text-primary)]">{m.full_name?.split(' (')[0]}</span>
                  </div>
                  {canUpdateProject && project.explicitMemberCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.id)}
                      aria-label={`Remove ${m.full_name}`}
                      className="p-1 text-[var(--text-muted)] hover:text-[#D95870]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <ConfirmationDialog
        open={archiveConfirm}
        onClose={() => setArchiveConfirm(false)}
        onConfirm={handleArchiveToggle}
        title={project.status === 'archived' ? 'Restore project?' : 'Archive project?'}
        targetName={`${project.key} — ${project.name}`}
        description={
          project.status === 'archived'
            ? 'Make this project active again across workspace views.'
            : 'Archive this project while preserving all historical issues, sprints, and audit logs.'
        }
        confirmLabel={project.status === 'archived' ? 'Restore' : 'Archive'}
        variant={project.status === 'archived' ? 'primary' : 'danger'}
      />
    </div>
  );
};
