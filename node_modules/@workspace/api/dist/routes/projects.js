import { Router } from 'express';
import crypto from 'node:crypto';
import { rawDb, db } from '../db/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { Permissions, CreateProjectSchema, UpdateProjectSchema, AddProjectMemberSchema, CreateSprintSchema, UpdateSprintSchema, } from '@workspace/shared';
export const projectsRouter = Router();
projectsRouter.use(requireAuth);
/**
 * GET /api/v1/projects
 */
projectsRouter.get('/', requirePermission(Permissions.PROJECT_READ), (req, res) => {
    const projects = rawDb.prepare(`
    SELECT p.id, p.tenant_id, p.key, p.name, p.description, p.lead_id, p.status, p.created_at, p.updated_at,
           u.full_name as lead_name, u.email as lead_email, u.avatar_url as lead_avatar,
           (SELECT COUNT(*) FROM issues i WHERE i.project_id = p.id AND i.tenant_id = p.tenant_id) as total_issues,
           (SELECT COUNT(*) FROM issues i WHERE i.project_id = p.id AND i.tenant_id = p.tenant_id AND i.status = 'done') as done_issues,
           (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id AND pm.tenant_id = p.tenant_id) as member_count,
           (SELECT MAX(i.updated_at) FROM issues i WHERE i.project_id = p.id AND i.tenant_id = p.tenant_id) as last_activity_at
    FROM projects p
    JOIN users u ON u.id = p.lead_id
    WHERE p.tenant_id = ?
    ORDER BY p.status ASC, p.created_at DESC
  `).all(req.tenantId);
    return res.json(projects.map((p) => {
        const total = Number(p.total_issues || 0);
        const done = Number(p.done_issues || 0);
        return {
            ...p,
            status: p.status || 'active',
            progressPct: total > 0 ? Math.round((done / total) * 100) : 0,
        };
    }));
});
/**
 * GET /api/v1/projects/:id
 */
projectsRouter.get('/:id', requirePermission(Permissions.PROJECT_READ), (req, res) => {
    const project = rawDb.prepare(`
    SELECT p.*, u.full_name as lead_name, u.email as lead_email
    FROM projects p
    JOIN users u ON u.id = p.lead_id
    WHERE p.id = ? AND p.tenant_id = ?
  `).get(req.params.id, req.tenantId);
    if (!project) {
        return res.status(404).json({ error: 'Project not found' });
    }
    const members = rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, m.role
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    JOIN memberships m ON m.user_id = u.id AND m.tenant_id = pm.tenant_id
    WHERE pm.project_id = ? AND pm.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
    ORDER BY u.full_name ASC
  `).all(project.id, req.tenantId);
    const fallbackMembers = members.length > 0 ? members : rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, m.role
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
    ORDER BY u.full_name ASC
  `).all(req.tenantId);
    const activity = rawDb.prepare(`
    SELECT id, actor_email, action, resource_type, resource_id, details, created_at
    FROM audit_events
    WHERE tenant_id = ? AND (resource_id = ? OR details LIKE ?)
    ORDER BY created_at DESC, rowid DESC
    LIMIT 30
  `).all(req.tenantId, project.id, `%${project.id}%`).map((ev) => ({
        ...ev,
        details: JSON.parse(ev.details || '{}'),
    }));
    return res.json({
        ...project,
        status: project.status || 'active',
        members: fallbackMembers,
        explicitMemberCount: members.length,
        activity,
    });
});
/**
 * POST /api/v1/projects
 */
projectsRouter.post('/', requirePermission(Permissions.PROJECT_CREATE), (req, res) => {
    const parse = CreateProjectSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { key, name, description } = parse.data;
    const existing = rawDb.prepare('SELECT id FROM projects WHERE tenant_id = ? AND key = ?').get(req.tenantId, key);
    if (existing) {
        return res.status(400).json({ error: `Project key '${key}' already exists in this workspace.` });
    }
    const projectId = crypto.randomUUID();
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO projects (id, tenant_id, key, name, description, lead_id, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(projectId, req.tenantId, key, name, description || '', req.user.id, now, now);
    rawDb.prepare(`
    INSERT INTO project_members (id, tenant_id, project_id, user_id, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), req.tenantId, projectId, req.user.id, now);
    const channelName = `${key.toLowerCase()}-team`;
    rawDb.prepare(`
    INSERT OR IGNORE INTO channels (id, tenant_id, project_id, name, topic, is_private, created_by_id, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?)
  `).run(crypto.randomUUID(), req.tenantId, projectId, channelName, `Discussions for project ${name}`, req.user.id, now);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'project:created',
        resourceType: 'project',
        resourceId: projectId,
        details: { key, name },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    return res.status(201).json({
        id: projectId,
        tenantId: req.tenantId,
        key,
        name,
        description,
        leadId: req.user.id,
        lead_name: req.user.fullName,
        status: 'active',
        progressPct: 0,
        total_issues: 0,
        done_issues: 0,
        createdAt: now,
        updatedAt: now,
    });
});
/**
 * PATCH /api/v1/projects/:id
 */
projectsRouter.patch('/:id', requirePermission(Permissions.PROJECT_UPDATE), (req, res) => {
    const parse = UpdateProjectSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const project = rawDb.prepare('SELECT * FROM projects WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!project)
        return res.status(404).json({ error: 'Project not found' });
    const name = parse.data.name ?? project.name;
    const description = parse.data.description ?? project.description;
    const status = parse.data.status ?? project.status ?? 'active';
    const leadId = parse.data.leadId ?? project.lead_id;
    const now = new Date().toISOString();
    if (parse.data.leadId) {
        const validLead = rawDb.prepare('SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ? AND m.user_id = ? AND u.is_active = 1 AND m.is_active = 1').get(req.tenantId, parse.data.leadId);
        if (!validLead)
            return res.status(400).json({ error: 'Project lead must be an active member of this tenant.' });
    }
    rawDb.prepare(`
    UPDATE projects SET name = ?, description = ?, status = ?, lead_id = ?, updated_at = ?
    WHERE id = ? AND tenant_id = ?
  `).run(name, description, status, leadId, now, req.params.id, req.tenantId);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: status !== project.status ? `project:${status}` : 'project:updated',
        resourceType: 'project',
        resourceId: req.params.id,
        details: { name, status },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    return res.json({ ...project, name, description, status, lead_id: leadId, updated_at: now });
});
/**
 * POST /api/v1/projects/:id/members
 */
projectsRouter.post('/:id/members', requirePermission(Permissions.PROJECT_UPDATE), (req, res) => {
    const parse = AddProjectMemberSchema.safeParse(req.body);
    if (!parse.success)
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    const project = rawDb.prepare('SELECT id FROM projects WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!project)
        return res.status(404).json({ error: 'Project not found' });
    const validMember = rawDb.prepare('SELECT u.id, u.full_name, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ? AND m.user_id = ? AND u.is_active = 1 AND m.is_active = 1').get(req.tenantId, parse.data.userId);
    if (!validMember)
        return res.status(404).json({ error: 'Active workspace member not found' });
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT OR IGNORE INTO project_members (id, tenant_id, project_id, user_id, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), req.tenantId, req.params.id, parse.data.userId, now);
    return res.status(201).json(validMember);
});
/**
 * DELETE /api/v1/projects/:id/members/:userId
 */
projectsRouter.delete('/:id/members/:userId', requirePermission(Permissions.PROJECT_UPDATE), (req, res) => {
    rawDb.prepare('DELETE FROM project_members WHERE tenant_id = ? AND project_id = ? AND user_id = ?')
        .run(req.tenantId, req.params.id, req.params.userId);
    return res.json({ removed: true });
});
/**
 * GET /api/v1/projects/:id/sprints
 */
projectsRouter.get('/:id/sprints', requirePermission(Permissions.PROJECT_READ), (req, res) => {
    const sprints = rawDb.prepare(`
    SELECT * FROM sprints WHERE tenant_id = ? AND project_id = ? ORDER BY created_at ASC
  `).all(req.tenantId, req.params.id);
    return res.json(sprints);
});
/**
 * POST /api/v1/projects/:id/sprints
 */
projectsRouter.post('/:id/sprints', requirePermission(Permissions.SPRINT_MANAGE), (req, res) => {
    const parse = CreateSprintSchema.safeParse({ ...req.body, projectId: req.params.id });
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { projectId, name, goal, startDate, endDate } = parse.data;
    const project = rawDb.prepare('SELECT id FROM projects WHERE id = ? AND tenant_id = ?').get(projectId, req.tenantId);
    if (!project)
        return res.status(404).json({ error: 'Project not found' });
    const sprintId = crypto.randomUUID();
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO sprints (id, tenant_id, project_id, name, goal, status, start_date, end_date, created_at)
    VALUES (?, ?, ?, ?, ?, 'planned', ?, ?, ?)
  `).run(sprintId, req.tenantId, projectId, name, goal || null, startDate || null, endDate || null, now);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'sprint:created',
        resourceType: 'sprint',
        resourceId: sprintId,
        details: { projectId, name },
    });
    return res.status(201).json({
        id: sprintId,
        tenantId: req.tenantId,
        projectId,
        name,
        goal,
        status: 'planned',
        startDate,
        endDate,
        createdAt: now,
    });
});
/**
 * PATCH /api/v1/projects/sprints/:id
 */
projectsRouter.patch('/sprints/:id', requirePermission(Permissions.SPRINT_MANAGE), (req, res) => {
    const parse = UpdateSprintSchema.safeParse(req.body);
    if (!parse.success)
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    const sprint = rawDb.prepare('SELECT * FROM sprints WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!sprint)
        return res.status(404).json({ error: 'Sprint not found' });
    const name = parse.data.name ?? sprint.name;
    const goal = parse.data.goal !== undefined ? parse.data.goal : sprint.goal;
    const startDate = parse.data.startDate !== undefined ? parse.data.startDate : sprint.start_date;
    const endDate = parse.data.endDate !== undefined ? parse.data.endDate : sprint.end_date;
    rawDb.prepare('UPDATE sprints SET name = ?, goal = ?, start_date = ?, end_date = ? WHERE id = ? AND tenant_id = ?')
        .run(name, goal, startDate, endDate, req.params.id, req.tenantId);
    return res.json({ ...sprint, name, goal, start_date: startDate, end_date: endDate });
});
/**
 * POST /api/v1/projects/sprints/:id/start
 */
projectsRouter.post('/sprints/:id/start', requirePermission(Permissions.SPRINT_MANAGE), (req, res) => {
    const sprint = rawDb.prepare('SELECT * FROM sprints WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!sprint) {
        return res.status(404).json({ error: 'Sprint not found' });
    }
    rawDb.prepare("UPDATE sprints SET status = 'active', start_date = COALESCE(start_date, ?) WHERE id = ? AND tenant_id = ?").run(new Date().toISOString().slice(0, 10), req.params.id, req.tenantId);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'sprint:started',
        resourceType: 'sprint',
        resourceId: req.params.id,
        details: { name: sprint.name },
    });
    return res.json({ message: 'Sprint started successfully', status: 'active' });
});
/**
 * POST /api/v1/projects/sprints/:id/complete
 */
projectsRouter.post('/sprints/:id/complete', requirePermission(Permissions.SPRINT_MANAGE), (req, res) => {
    const sprint = rawDb.prepare('SELECT * FROM sprints WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!sprint) {
        return res.status(404).json({ error: 'Sprint not found' });
    }
    const { targetSprintId } = req.body;
    if (targetSprintId) {
        const target = rawDb.prepare('SELECT id FROM sprints WHERE id = ? AND tenant_id = ? AND project_id = ?')
            .get(targetSprintId, req.tenantId, sprint.project_id);
        if (!target)
            return res.status(404).json({ error: 'Target carry-over sprint not found' });
    }
    rawDb.prepare("UPDATE sprints SET status = 'completed', end_date = ? WHERE id = ? AND tenant_id = ?").run(new Date().toISOString().slice(0, 10), req.params.id, req.tenantId);
    const carryOverResult = rawDb.prepare(`
    UPDATE issues
    SET sprint_id = ?, updated_at = ?
    WHERE tenant_id = ? AND sprint_id = ? AND status != 'done'
  `).run(targetSprintId || null, new Date().toISOString(), req.tenantId, req.params.id);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'sprint:completed',
        resourceType: 'sprint',
        resourceId: req.params.id,
        details: {
            name: sprint.name,
            carriedOverCount: carryOverResult.changes,
            targetSprintId: targetSprintId || 'backlog',
        },
    });
    return res.json({
        message: 'Sprint completed successfully',
        status: 'completed',
        carriedOverIssues: carryOverResult.changes,
    });
});
