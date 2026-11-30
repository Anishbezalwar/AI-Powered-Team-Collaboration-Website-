import { describe, expect, it } from 'vitest';
import { parseRoute } from '../router.js';
import { can, Permissions } from '@workspace/shared';

describe('ANIX OS SPA Router & Permission Matrix', () => {
  it('parses public, workspace, deep-linked project/issue, chat, docs, and admin routes accurately', () => {
    expect(parseRoute('/')).toEqual({ page: 'landing' });
    expect(parseRoute('/login')).toEqual({ page: 'login' });
    expect(parseRoute('/forgot-password')).toEqual({ page: 'forgot-password' });
    expect(parseRoute('/reset-password', '?token=abc123')).toEqual({ page: 'reset-password', token: 'abc123' });

    expect(parseRoute('/app')).toEqual({ page: 'dashboard' });
    expect(parseRoute('/app/my-tasks')).toEqual({ page: 'my-tasks' });
    expect(parseRoute('/app/assigned-by-me')).toEqual({ page: 'assigned-by-me' });
    expect(parseRoute('/app/projects')).toEqual({ page: 'projects' });
    expect(parseRoute('/app/projects/p111/board')).toEqual({
      page: 'project-detail',
      projectId: 'p111',
      tab: 'board',
    });
    expect(parseRoute('/app/projects/p111/issues/CLOUD-1')).toEqual({
      page: 'project-detail',
      projectId: 'p111',
      tab: 'issues',
      issueKey: 'CLOUD-1',
    });
    expect(parseRoute('/app/chat/ch1')).toEqual({ page: 'chat', channelId: 'ch1' });
    expect(parseRoute('/app/docs/doc1')).toEqual({ page: 'docs', documentId: 'doc1' });
    expect(parseRoute('/app/analytics')).toEqual({ page: 'analytics' });
    expect(parseRoute('/app/notifications')).toEqual({ page: 'notifications' });
    expect(parseRoute('/app/settings/security')).toEqual({ page: 'security' });
    expect(parseRoute('/app/admin/audit')).toEqual({ page: 'admin', tab: 'audit' });
    expect(parseRoute('/unknown/route')).toEqual({ page: 'not-found', path: '/unknown/route' });
  });

  it('enforces RBAC role permissions consistently with backend', () => {
    expect(can('Owner', Permissions.AUDIT_READ)).toBe(true);
    expect(can('Admin', Permissions.SECURITY_MANAGE)).toBe(true);
    expect(can('Member', Permissions.ISSUE_ASSIGN)).toBe(true);
    expect(can('Member', Permissions.AUDIT_READ)).toBe(false);
    expect(can('Guest', Permissions.ISSUE_ASSIGN)).toBe(false);
    expect(can('Guest', Permissions.CHANNEL_READ)).toBe(true);
  });
});
