import { useEffect, useState } from 'react';

export type AppRoute =
  | { page: 'landing' }
  | { page: 'login' }
  | { page: 'forgot-password' }
  | { page: 'reset-password'; token: string }
  | { page: 'dashboard' }
  | { page: 'my-tasks' }
  | { page: 'assigned-by-me' }
  | { page: 'projects' }
  | { page: 'project-detail'; projectId: string; tab: 'overview' | 'board' | 'backlog' | 'list' | 'issues' | 'activity' | 'settings'; issueKey?: string }
  | { page: 'backlog'; projectId?: string }
  | { page: 'chat'; channelId?: string }
  | { page: 'meetings' }
  | { page: 'docs'; documentId?: string }
  | { page: 'analytics' }
  | { page: 'notifications' }
  | { page: 'security' }
  | { page: 'admin'; tab: 'members' | 'audit' | 'security' | 'settings' }
  | { page: 'not-found'; path: string };

export function parseRoute(pathname: string, search = ''): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(search);

  if (clean === '/') return { page: 'landing' };
  if (clean === '/login') return { page: 'login' };
  if (clean === '/forgot-password') return { page: 'forgot-password' };
  if (clean === '/reset-password') return { page: 'reset-password', token: query.get('token') || '' };

  if (clean === '/app') return { page: 'dashboard' };
  if (clean === '/app/my-tasks') return { page: 'my-tasks' };
  if (clean === '/app/assigned-by-me') return { page: 'assigned-by-me' };
  if (clean === '/app/projects') return { page: 'projects' };
  if (clean === '/app/backlog') return { page: 'backlog' };

  const issueMatch = clean.match(/^\/app\/projects\/([^/]+)\/issues\/([^/]+)$/);
  if (issueMatch) {
    return {
      page: 'project-detail',
      projectId: decodeURIComponent(issueMatch[1]),
      tab: 'issues',
      issueKey: decodeURIComponent(issueMatch[2]),
    };
  }

  const projectSubMatch = clean.match(/^\/app\/projects\/([^/]+)\/(overview|board|backlog|list|issues|activity|settings)$/);
  if (projectSubMatch) {
    return {
      page: 'project-detail',
      projectId: decodeURIComponent(projectSubMatch[1]),
      tab: projectSubMatch[2] as any,
    };
  }

  const projectMatch = clean.match(/^\/app\/projects\/([^/]+)$/);
  if (projectMatch) {
    return { page: 'project-detail', projectId: decodeURIComponent(projectMatch[1]), tab: 'overview' };
  }

  if (clean === '/app/chat') return { page: 'chat' };
  const chatMatch = clean.match(/^\/app\/chat\/([^/]+)$/);
  if (chatMatch) return { page: 'chat', channelId: decodeURIComponent(chatMatch[1]) };

  if (clean === '/app/meetings') return { page: 'meetings' };

  if (clean === '/app/docs') return { page: 'docs' };
  const docMatch = clean.match(/^\/app\/docs\/([^/]+)$/);
  if (docMatch) return { page: 'docs', documentId: decodeURIComponent(docMatch[1]) };

  if (clean === '/app/analytics') return { page: 'analytics' };
  if (clean === '/app/notifications') return { page: 'notifications' };
  if (clean === '/app/settings/security' || clean === '/app/settings') return { page: 'security' };

  if (clean === '/app/admin') return { page: 'admin', tab: 'audit' };
  const adminMatch = clean.match(/^\/app\/admin\/(members|audit|security|settings)$/);
  if (adminMatch) return { page: 'admin', tab: adminMatch[1] as any };

  return { page: 'not-found', path: clean };
}

export function navigate(to: string, replace = false) {
  const current = window.location.pathname + window.location.search;
  if (current === to) return;
  if (replace) {
    window.history.replaceState({}, '', to);
  } else {
    window.history.pushState({}, '', to);
  }
  window.dispatchEvent(new CustomEvent('anix:navigate'));
}

export function useAppRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname, window.location.search)
  );

  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.pathname, window.location.search));
    window.addEventListener('popstate', sync);
    window.addEventListener('anix:navigate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('anix:navigate', sync);
    };
  }, []);

  return route;
}
