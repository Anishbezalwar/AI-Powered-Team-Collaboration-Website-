import { Router, Response } from 'express';
import crypto from 'node:crypto';
import { rawDb } from '../db/index.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { NotificationPreferencesSchema } from '@workspace/shared';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

function formatNotification(row: any) {
  let payload: Record<string, any> = {};
  try {
    payload = JSON.parse(row.payload || '{}');
  } catch {}
  return {
    id: row.id,
    tenantId: row.tenant_id,
    recipientId: row.recipient_id,
    type: row.type,
    actorId: row.actor_id,
    actorName: row.actor_name || payload.actorName || 'System',
    actorAvatar: row.actor_avatar || null,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    payload,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

/**
 * GET /api/v1/notifications
 */
notificationsRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  const category = String(req.query.category || 'all');
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

  let query = `
    SELECT n.*, u.full_name as actor_name, u.avatar_url as actor_avatar
    FROM notifications n
    LEFT JOIN users u ON u.id = n.actor_id
    WHERE n.tenant_id = ? AND n.recipient_id = ?
  `;
  const params: any[] = [req.tenantId!, req.user!.id];

  if (category === 'unread') {
    query += ' AND n.read_at IS NULL';
  } else if (category === 'tasks') {
    query += " AND n.type IN ('task_assigned', 'issue_assigned')";
  } else if (category === 'mentions') {
    query += " AND n.type IN ('mention', 'issue_comment', 'thread_reply')";
  } else if (category === 'security') {
    query += " AND n.type LIKE 'security%'";
  }

  query += ' ORDER BY n.created_at DESC, n.rowid DESC LIMIT ?';
  params.push(limit);

  const items = rawDb.prepare(query).all(...params).map(formatNotification);
  const unreadRow = rawDb.prepare(
    'SELECT COUNT(*) as cnt FROM notifications WHERE tenant_id = ? AND recipient_id = ? AND read_at IS NULL'
  ).get(req.tenantId!, req.user!.id) as { cnt: number };

  return res.json({
    items,
    unreadCount: unreadRow?.cnt || 0,
  });
});

/**
 * POST /api/v1/notifications/:id/read
 */
notificationsRouter.post('/:id/read', (req: AuthenticatedRequest, res: Response) => {
  const existing = rawDb.prepare(
    'SELECT id, read_at FROM notifications WHERE id = ? AND tenant_id = ? AND recipient_id = ?'
  ).get(req.params.id, req.tenantId!, req.user!.id) as { id: string; read_at?: string } | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'Notification not found' });
  }

  const readAt = existing.read_at || new Date().toISOString();
  rawDb.prepare('UPDATE notifications SET read_at = ? WHERE id = ?').run(readAt, existing.id);

  return res.json({ id: existing.id, readAt });
});

/**
 * POST /api/v1/notifications/read-all
 */
notificationsRouter.post('/read-all', (req: AuthenticatedRequest, res: Response) => {
  const now = new Date().toISOString();
  const result = rawDb.prepare(
    'UPDATE notifications SET read_at = ? WHERE tenant_id = ? AND recipient_id = ? AND read_at IS NULL'
  ).run(now, req.tenantId!, req.user!.id);

  return res.json({ updatedCount: result.changes, readAt: now });
});

/**
 * DELETE /api/v1/notifications/clear
 */
notificationsRouter.delete('/clear', (req: AuthenticatedRequest, res: Response) => {
  const result = rawDb.prepare(
    'DELETE FROM notifications WHERE tenant_id = ? AND recipient_id = ? AND read_at IS NOT NULL'
  ).run(req.tenantId!, req.user!.id);

  return res.json({ deletedCount: result.changes });
});

/**
 * GET /api/v1/notifications/preferences
 */
notificationsRouter.get('/preferences', (req: AuthenticatedRequest, res: Response) => {
  const row = rawDb.prepare(
    'SELECT task_assigned, issue_updated, mentions, security_alerts, digest_mode FROM notification_preferences WHERE tenant_id = ? AND user_id = ?'
  ).get(req.tenantId!, req.user!.id) as any;

  return res.json({
    taskAssigned: row ? Boolean(row.task_assigned) : true,
    issueUpdated: row ? Boolean(row.issue_updated) : true,
    mentions: row ? Boolean(row.mentions) : true,
    securityAlerts: row ? Boolean(row.security_alerts) : true,
    digestMode: row?.digest_mode || 'instant',
  });
});

/**
 * PATCH /api/v1/notifications/preferences
 */
notificationsRouter.patch('/preferences', (req: AuthenticatedRequest, res: Response) => {
  const parse = NotificationPreferencesSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
  }

  const current = rawDb.prepare(
    'SELECT * FROM notification_preferences WHERE tenant_id = ? AND user_id = ?'
  ).get(req.tenantId!, req.user!.id) as any;

  const next = {
    taskAssigned: parse.data.taskAssigned ?? (current ? Boolean(current.task_assigned) : true),
    issueUpdated: parse.data.issueUpdated ?? (current ? Boolean(current.issue_updated) : true),
    mentions: parse.data.mentions ?? (current ? Boolean(current.mentions) : true),
    securityAlerts: parse.data.securityAlerts ?? (current ? Boolean(current.security_alerts) : true),
    digestMode: parse.data.digestMode ?? (current?.digest_mode || 'instant'),
  };

  const now = new Date().toISOString();
  rawDb.prepare(`
    INSERT INTO notification_preferences (
      id, tenant_id, user_id, task_assigned, issue_updated, mentions, security_alerts, digest_mode, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tenant_id, user_id) DO UPDATE SET
      task_assigned = excluded.task_assigned,
      issue_updated = excluded.issue_updated,
      mentions = excluded.mentions,
      security_alerts = excluded.security_alerts,
      digest_mode = excluded.digest_mode,
      updated_at = excluded.updated_at
  `).run(
    crypto.randomUUID(),
    req.tenantId!,
    req.user!.id,
    next.taskAssigned ? 1 : 0,
    next.issueUpdated ? 1 : 0,
    next.mentions ? 1 : 0,
    next.securityAlerts ? 1 : 0,
    next.digestMode,
    now
  );

  return res.json(next);
});
