import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { navigate, useAppRoute } from './router.js';
import { realtimeBus, useRealtime } from './hooks/useRealtime.js';
import { BreadcrumbItem, Skeleton, useToast } from './components/ui/index.js';
import { ConnectionStatusBanner, NotFoundState, WorkspaceDataBanner } from './components/shell/SystemStates.js';
import { Sidebar } from './components/shell/Sidebar.js';
import { Header } from './components/shell/Header.js';
import { LandingPage } from './components/public/LandingPage.js';
import { AuthPage } from './components/auth/AuthPage.js';
import { DashboardPage } from './components/dashboard/DashboardPage.js';
import { AssignTaskModal } from './components/tasks/AssignTaskModal.js';
import { MyTasksPage } from './components/tasks/MyTasksPage.js';
import { AssignedByMePage } from './components/tasks/AssignedByMePage.js';
import { CreateProjectModal, ProjectsDirectoryPage } from './components/projects/ProjectsDirectoryPage.js';
import { ProjectOverviewPage } from './components/projects/ProjectOverviewPage.js';
import { BacklogSprintsPage } from './components/projects/BacklogSprintsPage.js';
import { IssueDetailDrawer } from './components/IssueDetailDrawer.js';
import { CreateIssueModal } from './components/CreateIssueModal.js';
import { ChannelsView } from './components/ChannelsView.js';
import { CreateChannelModal } from './components/CreateChannelModal.js';
import { MeetingsView } from './components/MeetingsView.js';
import { FloatingMeetingWidget } from './components/FloatingMeetingWidget.js';
import { CreateDocumentModal, KnowledgeView } from './components/KnowledgeView.js';
import { NotificationsPage } from './components/NotificationsPage.js';
import { AnalyticsPage } from './components/analytics/AnalyticsPage.js';
import { PersonalSecurityPage } from './components/security/PersonalSecurityPage.js';
import { SecurityAdminView } from './components/SecurityAdminView.js';
import { CommandPalette } from './components/CommandPalette.js';
import { can, Permissions } from '@workspace/shared';

export const App: React.FC = () => {
  const route = useAppRoute();
  const { pushToast } = useToast();
  const { status: realtimeStatus, subscribe } = useRealtime();

  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<any | null>(null);
  const [role, setRole] = useState<string>('Member');
  const [tenant, setTenant] = useState<any | null>(null);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const stored = localStorage.getItem('anix_theme');
    return stored === 'light' ? 'light' : 'dark';
  });

  // Core workspace data
  const [projects, setProjects] = useState<any[]>([]);
  const [workspaceFetchFailures, setWorkspaceFetchFailures] = useState<string[]>([]);
  const [workspaceHydrating, setWorkspaceHydrating] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [myOpenTasksCount, setMyOpenTasksCount] = useState(0);
  const [refreshCounter, setRefreshCounter] = useState(0);

  // Shell UI states
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Global modals & drawers
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignDefaultProjectId, setAssignDefaultProjectId] = useState<string | undefined>(undefined);
  const [createIssueOpen, setCreateIssueOpen] = useState(false);
  const [createIssueProjectId, setCreateIssueProjectId] = useState<string | undefined>(undefined);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [createDocOpen, setCreateDocOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [drawerIssue, setDrawerIssue] = useState<any | null>(null);

  // Meeting PiP state
  const [activeMeeting, setActiveMeeting] = useState<any | null>(null);
  const [meetingRequest, setMeetingRequest] = useState<{ title: string; channelId?: string } | null>(null);

  // Backlog global route selected project + data
  const [backlogIssues, setBacklogIssues] = useState<any[]>([]);
  const [backlogSprints, setBacklogSprints] = useState<any[]>([]);

  // Apply theme token attribute cleanly
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('anix_theme', theme);
  }, [theme]);

  const bumpRefresh = useCallback(() => setRefreshCounter((c) => c + 1), []);

  const hydrateWorkspaceShell = useCallback(async (userRole: string) => {
    setWorkspaceHydrating(true);
    try {
      const areas = ['projects', 'notifications', 'channels', 'my tasks'];
      const results = await Promise.allSettled([
        can(userRole, Permissions.PROJECT_READ) ? api.projects.list() : Promise.resolve([]),
        api.notifications.list('all'),
        can(userRole, Permissions.CHANNEL_READ) ? api.channels.list() : Promise.resolve([]),
        can(userRole, Permissions.ISSUE_READ) ? api.issues.listMine() : Promise.resolve([]),
      ]);

      const failures = results.flatMap((result, index) => {
        if (result.status === 'fulfilled') return [];
        console.error(`Failed to load workspace ${areas[index]}:`, result.reason);
        return [areas[index]];
      });
      const valueAt = <T,>(index: number, fallback: T): T =>
        results[index].status === 'fulfilled' ? results[index].value as T : fallback;
      const projRes = valueAt<any[]>(0, []);
      const notifRes = valueAt<any>(1, { items: [], unreadCount: 0 });
      const chanRes = valueAt<any[]>(2, []);
      const myTasksRes = valueAt<any[]>(3, []);

      setProjects(projRes || []);
      setNotifications(notifRes.items || []);
      setUnreadNotifCount(notifRes.unreadCount || 0);
      setUnreadChatCount((chanRes || []).reduce((acc: number, c: any) => acc + (Number(c.unreadCount) || 0), 0));
      setMyOpenTasksCount((myTasksRes || []).filter((t: any) => t.status !== 'done').length);
      setWorkspaceFetchFailures(failures);
    } finally {
      setWorkspaceHydrating(false);
    }
  }, []);

  const hydrateAuth = useCallback(async () => {
    try {
      const me = await api.auth.me();
      setUser(me.user);
      setRole(me.role);
      setTenant(me.tenant);
      setMemberships(me.memberships || []);
      if (me.theme === 'dark' || me.theme === 'light') {
        setTheme(me.theme);
      }
      realtimeBus.connect();
      await hydrateWorkspaceShell(me.role);
    } catch {
      setUser(null);
      setTenant(null);
      setMemberships([]);
    } finally {
      setBootstrapping(false);
    }
  }, [hydrateWorkspaceShell]);

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  // Session expiry listener
  useEffect(() => {
    const onExpired = () => {
      localStorage.removeItem('auth_token');
      realtimeBus.disconnect();
      setUser(null);
      setTenant(null);
      setActiveMeeting(null);
      pushToast({ tone: 'error', title: 'Session expired', message: 'Please sign in again to continue.' });
      navigate('/login', true);
    };
    window.addEventListener('anix:session-expired', onExpired);
    return () => window.removeEventListener('anix:session-expired', onExpired);
  }, [pushToast]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!user) return;
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user]);

  // Realtime notification & task updates
  useEffect(() => {
    if (!user) return;
    const uNotif = subscribe('notification:new', (notif: any) => {
      setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 50));
      setUnreadNotifCount((c) => c + 1);
      pushToast({
        tone: 'info',
        title: notif.actorName ? `From ${notif.actorName}` : 'New notification',
        message: notif.payload?.message || 'Workspace update received',
      });
    });
    const uIssue = subscribe('issue:created', () => bumpRefresh());
    const uIssueUpd = subscribe('issue:updated', () => bumpRefresh());
    const refreshAfterConnect = (event: any) => {
      if (event?.replayPending) return;
      void hydrateWorkspaceShell(role);
      bumpRefresh();
    };
    const uReady = subscribe('connection:ready', refreshAfterConnect);
    const uReplay = subscribe('replay:complete', () => {
      void hydrateWorkspaceShell(role);
      bumpRefresh();
    });
    return () => {
      uNotif();
      uIssue();
      uIssueUpd();
      uReady();
      uReplay();
    };
  }, [user, role, subscribe, pushToast, bumpRefresh, hydrateWorkspaceShell]);

  // Route guard enforcement
  useEffect(() => {
    if (bootstrapping) return;
    const isPublic =
      route.page === 'landing' ||
      route.page === 'login' ||
      route.page === 'forgot-password' ||
      route.page === 'reset-password';

    if (!user && !isPublic) {
      navigate('/login', true);
    } else if (user && route.page === 'login') {
      navigate('/app', true);
    }
  }, [bootstrapping, user, route.page]);

  // Load top-level /app/backlog data when active
  useEffect(() => {
    if (!user || route.page !== 'backlog' || !projects[0]) return;
    const pid = projects[0].id;
    Promise.all([api.issues.list({ projectId: pid }), api.projects.listSprints(pid)])
      .then(([iss, spr]) => {
        setBacklogIssues(iss || []);
        setBacklogSprints(spr || []);
      })
      .catch(() => {});
  }, [user, route.page, projects, refreshCounter]);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      api.auth.updatePreferences(next).catch(() => {});
    }
  };

  const handleSwitchTenant = async (tenantId: string) => {
    try {
      const res = await api.auth.switchTenant(tenantId);
      setTenant(res.tenant);
      setRole(res.role);
      setActiveMeeting(null);
      realtimeBus.disconnect();
      realtimeBus.connect();
      await hydrateWorkspaceShell(res.role);
      bumpRefresh();
      navigate('/app');
      pushToast({ tone: 'success', title: `Switched to ${res.tenant.name}`, message: `Role: ${res.role}` });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Organization switch failed', message: err?.message });
    }
  };

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } catch {}
    localStorage.removeItem('auth_token');
    realtimeBus.disconnect();
    setUser(null);
    setTenant(null);
    setActiveMeeting(null);
    navigate('/');
    pushToast({ tone: 'info', title: 'Signed out' });
  };

  const handleMarkNotificationRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
      setUnreadNotifCount((c) => Math.max(0, c - 1));
    } catch {}
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.notifications.markAllRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
      setUnreadNotifCount(0);
    } catch {}
  };

  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    const root: BreadcrumbItem = { label: tenant?.name || 'Workspace', onClick: () => navigate('/app') };
    switch (route.page) {
      case 'dashboard':
        return [root, { label: 'Home' }];
      case 'my-tasks':
        return [root, { label: 'My Tasks' }];
      case 'assigned-by-me':
        return [root, { label: 'Assigned By Me' }];
      case 'projects':
        return [root, { label: 'Projects' }];
      case 'project-detail': {
        const proj = projects.find((p) => p.id === route.projectId);
        const list: BreadcrumbItem[] = [
          root,
          { label: 'Projects', onClick: () => navigate('/app/projects') },
          { label: proj ? `${proj.key} — ${proj.name}` : 'Project', onClick: () => navigate(`/app/projects/${route.projectId}/overview`) },
        ];
        if (route.issueKey) list.push({ label: route.issueKey });
        else list.push({ label: route.tab.charAt(0).toUpperCase() + route.tab.slice(1) });
        return list;
      }
      case 'backlog':
        return [root, { label: 'Backlog & Sprints' }];
      case 'chat':
        return [root, { label: 'Channels & DMs' }];
      case 'meetings':
        return [root, { label: 'Meetings & Huddles' }];
      case 'docs':
        return [root, { label: 'Knowledge Base' }];
      case 'analytics':
        return [root, { label: 'Analytics' }];
      case 'notifications':
        return [root, { label: 'Notifications' }];
      case 'security':
        return [root, { label: 'Personal Security' }];
      case 'admin':
        return [root, { label: 'Admin Center' }, { label: route.tab.charAt(0).toUpperCase() + route.tab.slice(1) }];
      default:
        return [root];
    }
  }, [route, tenant?.name, projects]);

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-40 mx-auto" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  // Public routes
  if (route.page === 'landing') {
    return <LandingPage isAuthenticated={Boolean(user)} theme={theme} onToggleTheme={handleToggleTheme} />;
  }

  if (route.page === 'login' || route.page === 'forgot-password' || route.page === 'reset-password') {
    return (
      <AuthPage
        mode={route.page}
        resetToken={route.page === 'reset-password' ? route.token : undefined}
        onAuthenticated={async (res) => {
          setUser(res.user);
          setRole(res.user?.role || 'Owner');
          setTenant(res.tenant);
          realtimeBus.connect();
          await hydrateAuth();
          navigate('/app', true);
        }}
      />
    );
  }

  if (!user) {
    return null;
  }

  const activeProjectId = route.page === 'project-detail' ? route.projectId : projects[0]?.id;
  const activeChannelId = route.page === 'chat' ? route.channelId : undefined;

  return (
    <div className="min-h-screen flex bg-[var(--app-bg)] text-[var(--text-primary)] overflow-x-hidden">
      <Sidebar
        route={route}
        role={role}
        tenant={tenant}
        selectedProjectId={activeProjectId}
        selectedChannelId={activeChannelId}
        myOpenTasksCount={myOpenTasksCount}
        unreadChatCount={unreadChatCount}
        unreadNotifCount={unreadNotifCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileMoreOpen={mobileMoreOpen}
        onSetMobileMoreOpen={setMobileMoreOpen}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <ConnectionStatusBanner status={realtimeStatus} />
        <WorkspaceDataBanner
          failedAreas={workspaceFetchFailures}
          loading={workspaceHydrating}
          onRetry={() => void hydrateWorkspaceShell(role)}
        />

        <Header
          breadcrumbs={breadcrumbs}
          currentTenant={tenant}
          currentUser={user}
          currentRole={role}
          allMemberships={memberships}
          realtimeStatus={realtimeStatus}
          theme={theme}
          notifications={notifications}
          unreadCount={unreadNotifCount}
          onToggleTheme={handleToggleTheme}
          onSwitchTenant={handleSwitchTenant}
          onOpenSearch={() => setCommandOpen(true)}
          onOpenMobileMenu={() => setMobileMoreOpen(true)}
          onAssignTask={() => {
            setAssignDefaultProjectId(activeProjectId);
            setAssignModalOpen(true);
          }}
          onCreateIssue={() => {
            setCreateIssueProjectId(activeProjectId);
            setCreateIssueOpen(true);
          }}
          onCreateProject={() => setCreateProjectOpen(true)}
          onCreateChannel={() => setCreateChannelOpen(true)}
          onCreateDocument={() => setCreateDocOpen(true)}
          onStartMeeting={() => navigate('/app/meetings')}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onOpenNotificationTarget={(n) => {
            handleMarkNotificationRead(n.id);
            if (n.payload?.link) navigate(n.payload.link);
            else navigate('/app/notifications');
          }}
          onLogout={handleLogout}
        />

        <main id="main-content" className="flex-1 min-w-0 pb-16 md:pb-0">
          {route.page === 'dashboard' && (
            <DashboardPage
              currentUser={user}
              currentRole={role}
              currentTenant={tenant}
              projects={projects}
              onOpenAssignModal={() => {
                setAssignDefaultProjectId(activeProjectId);
                setAssignModalOpen(true);
              }}
              onOpenCreateIssue={() => {
                setCreateIssueProjectId(activeProjectId);
                setCreateIssueOpen(true);
              }}
              onOpenCreateDocument={() => setCreateDocOpen(true)}
              onOpenIssue={(iss) => setDrawerIssue(iss)}
              refreshTrigger={refreshCounter}
            />
          )}

          {route.page === 'my-tasks' && (
            <MyTasksPage
              currentUser={user}
              currentRole={role}
              projects={projects}
              onOpenAssignModal={() => {
                setAssignDefaultProjectId(activeProjectId);
                setAssignModalOpen(true);
              }}
              onOpenIssue={(iss) => setDrawerIssue(iss)}
              refreshTrigger={refreshCounter}
            />
          )}

          {route.page === 'assigned-by-me' && (
            <AssignedByMePage
              currentRole={role}
              projects={projects}
              onOpenAssignModal={() => {
                setAssignDefaultProjectId(activeProjectId);
                setAssignModalOpen(true);
              }}
              onOpenIssue={(iss) => setDrawerIssue(iss)}
              refreshTrigger={refreshCounter}
            />
          )}

          {route.page === 'projects' && (
            <ProjectsDirectoryPage
              projects={projects}
              currentRole={role}
              onRefreshProjects={() => hydrateWorkspaceShell(role)}
              onOpenCreateProject={() => setCreateProjectOpen(true)}
            />
          )}

          {route.page === 'project-detail' && (
            <ProjectOverviewPage
              projectId={route.projectId}
              tab={route.tab}
              issueKey={route.issueKey}
              currentRole={role}
              onRefreshProjects={() => hydrateWorkspaceShell(role)}
              onOpenAssignModal={(pid) => {
                setAssignDefaultProjectId(pid);
                setAssignModalOpen(true);
              }}
              onOpenCreateIssue={(pid) => {
                setCreateIssueProjectId(pid);
                setCreateIssueOpen(true);
              }}
              onSelectIssue={(iss) => setDrawerIssue(iss)}
              refreshTrigger={refreshCounter}
            />
          )}

          {route.page === 'backlog' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              {projects[0] ? (
                <BacklogSprintsPage
                  project={projects[0]}
                  sprints={backlogSprints}
                  issues={backlogIssues}
                  currentRole={role}
                  onRefresh={bumpRefresh}
                  onSelectIssue={(iss) => setDrawerIssue(iss)}
                  onCreateIssue={() => {
                    setCreateIssueProjectId(projects[0].id);
                    setCreateIssueOpen(true);
                  }}
                />
              ) : (
                <NotFoundState path="/app/backlog" onHome={() => navigate('/app/projects')} />
              )}
            </div>
          )}

          {route.page === 'chat' && (
            <ChannelsView
              currentUser={user}
              currentRole={role}
              projects={projects}
              selectedChannelId={route.channelId}
              onSelectChannel={(cid) => navigate(`/app/chat/${cid}`, true)}
              onOpenCreateChannel={() => setCreateChannelOpen(true)}
              onLaunchMeeting={(title, channelId) => {
                setMeetingRequest({ title, channelId });
                navigate('/app/meetings');
              }}
              onOpenIssue={(issueKey, projId) => {
                if (projId) navigate(`/app/projects/${projId}/issues/${issueKey}`);
                else setDrawerIssue({ id: issueKey, issue_key: issueKey });
              }}
              onUnreadTotalChange={setUnreadChatCount}
            />
          )}

          {route.page === 'meetings' && (
            <MeetingsView
              currentRole={role}
              currentUser={user}
              currentTenant={tenant}
              activeMeeting={activeMeeting}
              meetingRequest={meetingRequest}
              onMeetingRequestHandled={() => setMeetingRequest(null)}
              onJoinMeeting={(mtg) => setActiveMeeting(mtg)}
              onLeaveMeeting={() => setActiveMeeting(null)}
              onOpenKnowledge={() => navigate('/app/docs')}
            />
          )}

          {route.page === 'docs' && (
            <KnowledgeView
              currentRole={role}
              projects={projects}
              initialDocId={route.documentId}
              onSelectDocId={(id) => navigate(id ? `/app/docs/${id}` : '/app/docs', true)}
            />
          )}

          {route.page === 'analytics' && <AnalyticsPage currentRole={role} projects={projects} />}

          {route.page === 'notifications' && (
            <NotificationsPage
              onUnreadCountChange={(cnt) => {
                setUnreadNotifCount(cnt);
                hydrateWorkspaceShell(role);
              }}
            />
          )}

          {route.page === 'security' && (
            <PersonalSecurityPage
              currentUser={user}
              onUserRefresh={hydrateAuth}
              onSignedOutAll={() => {
                localStorage.removeItem('auth_token');
                realtimeBus.disconnect();
                setUser(null);
                navigate('/login', true);
              }}
            />
          )}

          {route.page === 'admin' && (
            <SecurityAdminView
              currentUser={user}
              currentRole={role}
              activeTab={route.tab}
              onTenantUpdated={hydrateAuth}
            />
          )}

          {route.page === 'not-found' && <NotFoundState path={route.path} />}
        </main>
      </div>

      {/* Global PiP Meeting Widget when user browses away from /app/meetings */}
      {activeMeeting && route.page !== 'meetings' && (
        <FloatingMeetingWidget
          meeting={activeMeeting}
          currentUser={user}
          onExpand={() => navigate('/app/meetings')}
          onLeave={async () => {
            try {
              await api.meetings.leave(activeMeeting.id);
            } catch {}
            setActiveMeeting(null);
          }}
        />
      )}

      {/* Global Modals & Drawers */}
      <AssignTaskModal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        projects={projects}
        defaultProjectId={assignDefaultProjectId}
        onAssigned={() => {
          hydrateWorkspaceShell(role);
          bumpRefresh();
        }}
      />

      <CreateIssueModal
        open={createIssueOpen}
        onClose={() => setCreateIssueOpen(false)}
        projects={projects}
        defaultProjectId={createIssueProjectId}
        onCreated={() => {
          hydrateWorkspaceShell(role);
          bumpRefresh();
        }}
      />

      <CreateProjectModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        onCreated={async (p) => {
          await hydrateWorkspaceShell(role);
          navigate(`/app/projects/${p.id}/overview`);
        }}
      />

      <CreateChannelModal
        open={createChannelOpen}
        onClose={() => setCreateChannelOpen(false)}
        onCreated={(ch) => {
          navigate(`/app/chat/${ch.id}`);
        }}
      />

      <CreateDocumentModal
        open={createDocOpen}
        onClose={() => setCreateDocOpen(false)}
        projects={projects}
        onCreated={(doc) => {
          navigate(`/app/docs/${doc.id}`);
        }}
      />

      <IssueDetailDrawer
        issue={drawerIssue}
        onClose={() => setDrawerIssue(null)}
        currentRole={role}
        onUpdated={() => {
          hydrateWorkspaceShell(role);
          bumpRefresh();
        }}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        projects={projects}
        currentRole={role}
        onOpenAssignTask={() => {
          setAssignDefaultProjectId(activeProjectId);
          setAssignModalOpen(true);
        }}
        onOpenCreateIssue={() => {
          setCreateIssueProjectId(activeProjectId);
          setCreateIssueOpen(true);
        }}
        onOpenCreateDocument={() => setCreateDocOpen(true)}
      />
    </div>
  );
};
