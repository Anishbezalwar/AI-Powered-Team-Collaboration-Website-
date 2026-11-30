import { Router, Response } from 'express';
import { rawDb } from '../db/index.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const searchRouter = Router();

searchRouter.use(requireAuth);

/**
 * GET /api/v1/search?q=term
 * Permission-aware global search across Projects, Issues, Channels, Messages, Documents, and People.
 */
searchRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  const queryTerm = (req.query.q as string || '').trim();
  if (!queryTerm || queryTerm.length < 2) {
    return res.json({ issues: [], messages: [], documents: [], projects: [], channels: [], people: [] });
  }

  const likePattern = `%${queryTerm}%`;

  const projects = rawDb.prepare(`
    SELECT id, key, name, description, status
    FROM projects
    WHERE tenant_id = ? AND (name LIKE ? OR key LIKE ? OR description LIKE ?)
    LIMIT 6
  `).all(req.tenantId!, likePattern, likePattern, likePattern);

  const issues = rawDb.prepare(`
    SELECT i.id, i.project_id, i.issue_key, i.title, i.type, i.priority, i.status, p.key as project_key, p.name as project_name
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    WHERE i.tenant_id = ?
      AND (i.title LIKE ? OR i.description LIKE ? OR i.issue_key LIKE ?)
    LIMIT 10
  `).all(req.tenantId!, likePattern, likePattern, likePattern);

  const channels = rawDb.prepare(`
    SELECT id, name, topic, is_private, is_dm
    FROM channels
    WHERE tenant_id = ?
      AND (name LIKE ? OR topic LIKE ?)
      AND (
        is_private = 0
        OR EXISTS (SELECT 1 FROM channel_members cm WHERE cm.channel_id = channels.id AND cm.user_id = ?)
        OR ? IN ('Owner', 'Admin')
      )
    LIMIT 6
  `).all(req.tenantId!, likePattern, likePattern, req.user!.id, req.role!);

  const messages = rawDb.prepare(`
    SELECT m.id, m.content, m.channel_id, m.created_at, c.name as channel_name, u.full_name as sender_name
    FROM messages m
    JOIN channels c ON c.id = m.channel_id
    JOIN users u ON u.id = m.sender_id
    WHERE m.tenant_id = ?
      AND m.content LIKE ?
      AND (
        c.is_private = 0
        OR EXISTS (SELECT 1 FROM channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = ?)
        OR ? IN ('Owner', 'Admin')
      )
    LIMIT 10
  `).all(req.tenantId!, likePattern, req.user!.id, req.role!);

  const documents = rawDb.prepare(`
    SELECT d.id, d.title, d.icon, d.status, s.name as space_name
    FROM documents d
    JOIN spaces s ON s.id = d.space_id
    WHERE d.tenant_id = ?
      AND (d.title LIKE ? OR d.blocks LIKE ?)
      AND (
        d.is_private = 0
        OR d.created_by_id = ?
        OR ? IN ('Owner', 'Admin')
      )
    LIMIT 10
  `).all(req.tenantId!, likePattern, likePattern, req.user!.id, req.role!);

  const people = rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, m.role
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
      AND (u.full_name LIKE ? OR u.email LIKE ?)
    LIMIT 6
  `).all(req.tenantId!, likePattern, likePattern);

  return res.json({
    projects,
    issues,
    channels,
    messages,
    documents,
    people,
  });
});
