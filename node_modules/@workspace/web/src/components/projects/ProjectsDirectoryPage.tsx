import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  FolderKanban,
  FolderPlus,
  LayoutGrid,
  List as ListIcon,
  RotateCcw,
  Settings,
  Users,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../../api.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  Input,
  Modal,
  Pagination,
  ProgressBar,
  SearchInput,
  Select,
  Textarea,
  useToast,
} from '../ui/index.js';
import { navigate } from '../../router.js';

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: any) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ open, onClose, onCreated }) => {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!key || key === suggestKey(name)) {
      setKey(suggestKey(val));
    }
  };

  const suggestKey = (text: string) =>
    text
      .replace(/[^A-Za-z0-9\s]/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w.slice(0, 2))
      .join('')
      .toUpperCase()
      .slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanKey = key.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanKey.length < 2 || name.trim().length < 2) {
      setError('Provide a project name and an uppercase alphanumeric key (2-10 chars).');
      return;
    }

    setLoading(true);
    try {
      const created = await api.projects.create({
        key: cleanKey,
        name: name.trim(),
        description: description.trim(),
      });
      pushToast({ tone: 'success', title: `Project ${created.key} created`, message: created.name });
      setName('');
      setKey('');
      setDescription('');
      onCreated(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to create project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Project"
      subtitle="Initialize an isolated board, sprint backlog, and paired team channel"
      size="md"
      mobileSheet
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="create-project-form" variant="primary" size="sm" loading={loading}>
            Create project
          </Button>
        </div>
      }
    >
      <form id="create-project-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
            {error}
          </div>
        )}
        <Input
          label="Project name"
          required
          placeholder="e.g. Zero Trust Edge Gateway"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          autoFocus
        />
        <Input
          label="Project key"
          required
          placeholder="e.g. EDGE"
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          maxLength={10}
          hint="Used for issue keys like EDGE-12. Uppercase letters & digits only."
        />
        <Textarea
          label="Description"
          rows={3}
          placeholder="Scope, key milestones, or architecture notes…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </Modal>
  );
};

interface ProjectsDirectoryPageProps {
  projects: any[];
  currentRole: string;
  onRefreshProjects: () => Promise<void> | void;
  onOpenCreateProject: () => void;
}

export const ProjectsDirectoryPage: React.FC<ProjectsDirectoryPageProps> = ({
  projects,
  currentRole,
  onRefreshProjects,
  onOpenCreateProject,
}) => {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'progress'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const pageSize = 9;

  const [archiveTarget, setArchiveTarget] = useState<any | null>(null);
  const [archiving, setArchiving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      const st = p.status || 'active';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const hay = `${p.key} ${p.name} ${p.description || ''} ${p.lead_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'progress') return (b.progressPct || 0) - (a.progressPct || 0);
      return (b.last_activity_at || b.created_at || '').localeCompare(a.last_activity_at || a.created_at || '');
    });
  }, [projects, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleToggleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    const nextStatus = archiveTarget.status === 'archived' ? 'active' : 'archived';
    try {
      await api.projects.update(archiveTarget.id, { status: nextStatus });
      await onRefreshProjects();
      pushToast({
        tone: 'success',
        title: `Project ${nextStatus === 'archived' ? 'archived' : 'restored'}`,
        message: `${archiveTarget.key} — ${archiveTarget.name}`,
      });
      setArchiveTarget(null);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Update failed', message: err?.message });
    } finally {
      setArchiving(false);
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'project',
      header: 'Project',
      render: (p) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Badge tone="blue">{p.key}</Badge>
            <span className="font-semibold text-[var(--text-primary)]">{p.name}</span>
            {p.status === 'archived' && <Badge tone="neutral">Archived</Badge>}
          </div>
          {p.description && <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">{p.description}</div>}
        </div>
      ),
    },
    {
      key: 'lead',
      header: 'Lead',
      render: (p) => (
        <div className="flex items-center gap-2">
          <Avatar name={p.lead_name} size="xs" />
          <span className="text-xs text-[var(--text-secondary)]">{p.lead_name?.split(' (')[0] || 'Lead'}</span>
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'Completion',
      render: (p) => (
        <div className="w-32 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--text-muted)]">
              {p.done_issues ?? 0}/{p.total_issues ?? 0}
            </span>
            <span className="font-semibold text-[var(--text-primary)]">{p.progressPct ?? 0}%</span>
          </div>
          <ProgressBar value={p.progressPct ?? 0} tone={(p.progressPct ?? 0) === 100 ? 'success' : 'blue'} />
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Quick Access',
      render: (p) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="xs" onClick={() => navigate(`/app/projects/${p.id}/board`)}>
            Board
          </Button>
          <Button variant="ghost" size="xs" onClick={() => navigate(`/app/projects/${p.id}/backlog`)}>
            Backlog
          </Button>
          {can(currentRole, Permissions.PROJECT_UPDATE) && (
            <Button variant="ghost" size="xs" onClick={() => setArchiveTarget(p)}>
              {p.status === 'archived' ? 'Restore' : 'Archive'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Projects Directory</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage delivery initiatives, Kanban workflows, sprint backlogs, and project access.
          </p>
        </div>
        {can(currentRole, Permissions.PROJECT_CREATE) && (
          <Button variant="primary" size="sm" onClick={onOpenCreateProject} leftIcon={<FolderPlus className="w-3.5 h-3.5" />}>
            New Project
          </Button>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div className="md:col-span-5">
          <SearchInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            onClear={() => setSearch('')}
            placeholder="Search by key, project name, or lead…"
          />
        </div>
        <div className="md:col-span-3">
          <Select
            aria-label="Filter projects by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            options={[
              { value: 'active', label: 'Active projects' },
              { value: 'archived', label: 'Archived projects' },
              { value: 'all', label: 'All projects' },
            ]}
          />
        </div>
        <div className="md:col-span-2">
          <Select
            aria-label="Sort projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            options={[
              { value: 'recent', label: 'Sort: Recent' },
              { value: 'name', label: 'Sort: Name' },
              { value: 'progress', label: 'Sort: Progress' },
            ]}
          />
        </div>
        <div className="md:col-span-2 flex justify-end gap-1">
          <Button
            variant={viewMode === 'grid' ? 'primary' : 'secondary'}
            size="sm"
            aria-label="Grid view"
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'secondary'}
            size="sm"
            aria-label="List view"
            onClick={() => setViewMode('list')}
          >
            <ListIcon className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {paged.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title={projects.length === 0 ? 'No projects created yet' : 'No projects match your filter'}
          description={
            projects.length === 0
              ? 'Create your first project to unlock boards, sprints, and task delegation.'
              : 'Adjust your search or status filter.'
          }
          action={
            projects.length === 0 && can(currentRole, Permissions.PROJECT_CREATE) ? (
              <Button variant="primary" size="sm" onClick={onOpenCreateProject}>
                Create first project
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'list' ? (
        <DataTable
          columns={columns}
          rows={paged}
          getRowKey={(p) => p.id}
          onRowClick={(p) => navigate(`/app/projects/${p.id}/overview`)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paged.map((p) => {
            const pct = p.progressPct ?? 0;
            return (
              <Card
                key={p.id}
                padding="md"
                className="flex flex-col justify-between gap-4 hover:border-[#4F7CFF]/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge tone="blue">{p.key}</Badge>
                      {p.status === 'archived' ? (
                        <Badge tone="neutral">Archived</Badge>
                      ) : (
                        <Badge tone="success">Active</Badge>
                      )}
                    </div>
                    {can(currentRole, Permissions.PROJECT_UPDATE) && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/app/projects/${p.id}/settings`)}
                          aria-label={`Project settings for ${p.name}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                        >
                          <Settings className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(p)}
                          aria-label={p.status === 'archived' ? `Restore ${p.name}` : `Archive ${p.name}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#D88A17] hover:bg-[var(--surface-hover)]"
                        >
                          {p.status === 'archived' ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/projects/${p.id}/overview`)}
                      className="text-left text-base font-bold text-[var(--text-primary)] hover:text-[#7EA3FF] transition-colors"
                    >
                      {p.name}
                    </button>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-1">
                      {p.description || 'Structured engineering, task tracking, and collaboration stream.'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-muted)]">
                        {p.done_issues ?? 0} of {p.total_issues ?? 0} issues done
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">{pct}%</span>
                    </div>
                    <ProgressBar value={pct} tone={pct === 100 ? 'success' : 'blue'} />
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={p.lead_name} size="xs" />
                    <span className="text-[11px] text-[var(--text-secondary)] truncate">
                      {p.lead_name?.split(' (')[0] || 'Lead'}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-0.5 shrink-0">
                      <Users className="w-3 h-3" /> {p.member_count || 1}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="xs" onClick={() => navigate(`/app/projects/${p.id}/board`)}>
                      Board
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => navigate(`/app/projects/${p.id}/overview`)}
                      rightIcon={<ArrowRight className="w-3 h-3" />}
                    >
                      Open
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleToggleArchive}
        loading={archiving}
        title={archiveTarget?.status === 'archived' ? 'Restore project?' : 'Archive project?'}
        targetName={archiveTarget ? `${archiveTarget.key} — ${archiveTarget.name}` : undefined}
        description={
          archiveTarget?.status === 'archived'
            ? 'This restores the project back into your active portfolio views.'
            : 'Archived projects stay readable in history and can be restored at any time.'
        }
        confirmLabel={archiveTarget?.status === 'archived' ? 'Restore project' : 'Archive project'}
        variant={archiveTarget?.status === 'archived' ? 'primary' : 'danger'}
      />
    </div>
  );
};
