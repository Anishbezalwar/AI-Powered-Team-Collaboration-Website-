import { Router } from 'express';
import crypto from 'node:crypto';
import { rawDb, db } from '../db/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { Permissions, CreateIssueSchema, UpdateIssueSchema, LinkIssueSchema, AssignTaskSchema, SaveTaskDraftSchema, BulkUpdateIssuesSchema, can, } from '@workspace/shared';
import { broadcastTenantEvent, broadcastUserEvent } from '../realtime/gateway.js';
export const issuesRouter = Router();
issuesRouter.use(requireAuth);
function computeDefaultProgress(status, explicitProgress) {
    if (typeof explicitProgress === 'number')
        return Math.max(0, Math.min(100, explicitProgress));
    switch (status) {
        case 'done':
            return 100;
        case 'review':
            return 80;
        case 'in_progress':
            return 45;
        case 'todo':
            return 10;
        default:
            return 0;
    }
}
function getAssignmentHistoryForIssue(tenantId, issueId) {
    return rawDb.prepare(`
    SELECT h.id, h.issue_id, h.from_user_id, h.to_user_id, h.changed_by, h.reason, h.created_at,
           u_from.full_name as from_user_name,
           u_to.full_name as to_user_name,
           u_actor.full_name as changed_by_name
    FROM issue_assignment_history h
    LEFT JOIN users u_from ON u_from.id = h.from_user_id
    LEFT JOIN users u_to ON u_to.id = h.to_user_id
    LEFT JOIN users u_actor ON u_actor.id = h.changed_by
    WHERE h.tenant_id = ? AND h.issue_id = ?
    ORDER BY h.created_at DESC, h.rowid DESC
  `).all(tenantId, issueId);
}
function formatIssueRow(row) {
    return {
        ...row,
        labels: typeof row.labels === 'string' ? JSON.parse(row.labels || '[]') : row.labels || [],
    };
}
/**
 * GET /api/v1/issues
 */
issuesRouter.get('/', requirePermission(Permissions.ISSUE_READ), (req, res) => {
    const { projectId, status, priority, sprintId, assigneeId } = req.query;
    let query = `
    SELECT i.*,
           p.key as project_key, p.name as project_name,
           u_rep.full_name as reporter_name, u_rep.email as reporter_email,
           u_ass.full_name as assignee_name, u_ass.avatar_url as assignee_avatar, u_ass.email as assignee_email,
           s.name as sprint_name
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    JOIN users u_rep ON u_rep.id = i.reporter_id
    LEFT JOIN users u_ass ON u_ass.id = i.assignee_id
    LEFT JOIN sprints s ON s.id = i.sprint_id
    WHERE i.tenant_id = ?
  `;
    const params = [req.tenantId];
    if (projectId) {
        query += ' AND i.project_id = ?';
        params.push(projectId);
    }
    if (status) {
        query += ' AND i.status = ?';
        params.push(status);
    }
    if (priority) {
        query += ' AND i.priority = ?';
        params.push(priority);
    }
    if (sprintId) {
        query += ' AND i.sprint_id = ?';
        params.push(sprintId);
    }
    if (assigneeId) {
        query += ' AND i.assignee_id = ?';
        params.push(assigneeId);
    }
    query += ' ORDER BY i.created_at DESC';
    const issues = rawDb.prepare(query).all(...params).map(formatIssueRow);
    return res.json(issues);
});
/**
 * GET /api/v1/issues/assignable-members/:projectId
 * Lists active tenant members who are eligible for task assignment in this project.
 */
issuesRouter.get('/assignable-members/:projectId', requirePermission(Permissions.ISSUE_READ), (req, res) => {
    const project = rawDb.prepare('SELECT id FROM projects WHERE id = ? AND tenant_id = ?').get(req.params.projectId, req.tenantId);
    if (!project)
        return res.status(404).json({ error: 'Project not found' });
    const projectMembers = rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_active, m.role, m.is_active as membership_active,
           1 as is_project_member
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    JOIN memberships m ON m.user_id = u.id AND m.tenant_id = pm.tenant_id
    WHERE pm.project_id = ? AND pm.tenant_id = ?
      AND u.is_active = 1 AND m.is_active = 1 AND m.role != 'Guest'
    ORDER BY u.full_name ASC
  `).all(project.id, req.tenantId);
    if (projectMembers.length === 0) {
        const tenantMembers = rawDb.prepare(`
      SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_active, m.role, m.is_active as membership_active,
             1 as is_project_member
      FROM memberships m
      JOIN users u ON u.id = m.user_id
      WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1 AND m.role != 'Guest'
      ORDER BY u.full_name ASC
    `).all(req.tenantId);
        return res.json(tenantMembers);
    }
    return res.json(projectMembers);
});
/**
 * GET /api/v1/issues/drafts
 * Lists persisted task drafts for the signed-in user within their tenant.
 */
issuesRouter.get('/drafts', requirePermission(Permissions.ISSUE_ASSIGN), (req, res) => {
    const rows = rawDb.prepare(`
    SELECT id, project_id, payload, created_at, updated_at
    FROM task_drafts
    WHERE tenant_id = ? AND author_id = ?
    ORDER BY updated_at DESC
  `).all(req.tenantId, req.user.id);
    return res.json(rows.map((r) => ({
        id: r.id,
        projectId: r.project_id,
        ...JSON.parse(r.payload || '{}'),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
    })));
});
/**
 * POST /api/v1/issues/drafts
 */
issuesRouter.post('/drafts', requirePermission(Permissions.ISSUE_ASSIGN), (req, res) => {
    const parse = SaveTaskDraftSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const data = parse.data;
    if (data.projectId) {
        const proj = rawDb.prepare('SELECT id FROM projects WHERE id = ? AND tenant_id = ?').get(data.projectId, req.tenantId);
        if (!proj)
            return res.status(404).json({ error: 'Project not found' });
    }
    const now = new Date().toISOString();
    const payloadJson = JSON.stringify({
        projectId: data.projectId || '',
        title: data.title,
        description: data.description,
        type: data.type,
        priority: data.priority,
        status: data.status,
        assigneeId: data.assigneeId,
        startDate: data.startDate,
        dueDate: data.dueDate,
        estimatePoints: data.estimatePoints ?? null,
        labels: data.labels,
    });
    if (data.draftId) {
        const existing = rawDb.prepare('SELECT id FROM task_drafts WHERE id = ? AND tenant_id = ? AND author_id = ?')
            .get(data.draftId, req.tenantId, req.user.id);
        if (existing) {
            rawDb.prepare('UPDATE task_drafts SET project_id = ?, payload = ?, updated_at = ? WHERE id = ?')
                .run(data.projectId || null, payloadJson, now, data.draftId);
            return res.json({ id: data.draftId, updatedAt: now });
        }
    }
    const id = crypto.randomUUID();
    rawDb.prepare(`
    INSERT INTO task_drafts (id, tenant_id, project_id, author_id, payload, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.tenantId, data.projectId || null, req.user.id, payloadJson, now, now);
    return res.status(201).json({ id, createdAt: now, updatedAt: now });
});
/**
 * DELETE /api/v1/issues/drafts/:draftId
 */
issuesRouter.delete('/drafts/:draftId', requirePermission(Permissions.ISSUE_ASSIGN), (req, res) => {
    rawDb.prepare('DELETE FROM task_drafts WHERE id = ? AND tenant_id = ? AND author_id = ?')
        .run(req.params.draftId, req.tenantId, req.user.id);
    return res.json({ deleted: true });
});
/**
 * POST /api/v1/issues/assign
 * Full Section 8 vertical slice: atomically validates, checks project/tenant/active status,
 * creates task, writes assignment history, logs audit event, creates idempotent notification,
 * and pushes authorized realtime events.
 */
issuesRouter.post('/assign', requirePermission(Permissions.ISSUE_ASSIGN), (req, res) => {
    const parse = AssignTaskSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const data = parse.data;
    if (data.startDate && data.dueDate && data.dueDate < data.startDate) {
        return res.status(400).json({ error: 'Due date must be on or after start date' });
    }
    const existing = rawDb.prepare(`
    SELECT resource_id, response FROM idempotency_keys
    WHERE tenant_id = ? AND actor_id = ? AND key = ?
  `).get(req.tenantId, req.user.id, data.idempotencyKey);
    if (existing) {
        const parsedResp = JSON.parse(existing.response);
        return res.status(200).json({
            ...parsedResp,
            idempotentReplay: true,
        });
    }
    const project = rawDb.prepare('SELECT id, key, name FROM projects WHERE id = ? AND tenant_id = ?').get(data.projectId, req.tenantId);
    if (!project)
        return res.status(404).json({ error: 'Project not found' });
    const assignee = rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_active, m.is_active as member_active, m.role
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? AND m.user_id = ?
  `).get(req.tenantId, data.assigneeId);
    if (!assignee || !assignee.is_active || !assignee.member_active || assignee.role === 'Guest') {
        return res.status(400).json({ error: 'Assignee must be an active non-guest member of this workspace.' });
    }
    const projectMemberCount = rawDb.prepare('SELECT COUNT(*) as count FROM project_members WHERE tenant_id = ? AND project_id = ?').get(req.tenantId, project.id).count;
    const projectMembership = rawDb.prepare('SELECT 1 FROM project_members WHERE tenant_id = ? AND project_id = ? AND user_id = ?').get(req.tenantId, project.id, assignee.id);
    if (projectMemberCount > 0 && !projectMembership) {
        return res.status(400).json({ error: 'Choose a teammate who belongs to this project.' });
    }
    const countRow = rawDb.prepare('SELECT COUNT(*) as cnt FROM issues WHERE tenant_id = ? AND project_id = ?').get(req.tenantId, project.id);
    const issueKey = `${project.key}-${countRow.cnt + 1}`;
    const issueId = crypto.randomUUID();
    const historyId = crypto.randomUUID();
    const notificationId = crypto.randomUUID();
    const idempotencyId = crypto.randomUUID();
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const initialProgress = computeDefaultProgress(data.status);
    const actorShortName = req.user.fullName.split(' (')[0];
    const notificationMessage = `${actorShortName} assigned you a task: ${data.title} in ${project.name}.`;
    const notificationLink = `/app/projects/${project.id}/issues/${issueKey}`;
    try {
        rawDb.exec('BEGIN');
        rawDb.prepare(`
      INSERT INTO issues (
        id, tenant_id, project_id, issue_key, title, description, type, task_category, status, priority,
        assignee_id, reporter_id, estimate_points, progress, start_date, due_date, sprint_id, labels, version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'task', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 1, ?, ?)
    `).run(issueId, req.tenantId, project.id, issueKey, data.title, data.description, data.type, data.status, data.priority.toLowerCase(), assignee.id, req.user.id, data.estimatePoints ?? null, initialProgress, data.startDate ?? null, data.dueDate ?? null, JSON.stringify(data.labels), now, now);
        rawDb.prepare(`
      INSERT INTO issue_assignment_history (
        id, tenant_id, issue_id, from_user_id, to_user_id, changed_by, reason, created_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)
    `).run(historyId, req.tenantId, issueId, assignee.id, req.user.id, `Assigned (${data.type})`, now);
        const dedupeKey = `task-assigned:${issueId}`;
        const notifPayload = {
            issueId,
            issueKey,
            title: data.title,
            projectId: project.id,
            projectName: project.name,
            actorName: actorShortName,
            message: notificationMessage,
            link: notificationLink,
        };
        rawDb.prepare(`
      INSERT INTO notifications (
        id, tenant_id, recipient_id, type, actor_id, resource_type, resource_id, payload, dedupe_key, created_at
      ) VALUES (?, ?, ?, 'task_assigned', ?, 'issue', ?, ?, ?, ?)
      ON CONFLICT(tenant_id, recipient_id, dedupe_key) DO NOTHING
    `).run(notificationId, req.tenantId, assignee.id, req.user.id, issueId, JSON.stringify(notifPayload), dedupeKey, now);
        db.logAuditEvent({
            tenantId: req.tenantId,
            actorId: req.user.id,
            actorEmail: req.user.email,
            action: 'task.assigned',
            resourceType: 'issue',
            resourceId: issueId,
            details: {
                issueKey,
                title: data.title,
                taskCategory: data.type,
                priority: data.priority.toLowerCase(),
                assigneeId: assignee.id,
                assigneeName: assignee.full_name,
                projectId: project.id,
                projectName: project.name,
            },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
        });
        if (data.draftId) {
            rawDb.prepare('DELETE FROM task_drafts WHERE id = ? AND tenant_id = ? AND author_id = ?')
                .run(data.draftId, req.tenantId, req.user.id);
        }
        const result = {
            id: issueId,
            issueKey,
            issue_key: issueKey,
            projectId: project.id,
            project_id: project.id,
            project_key: project.key,
            project_name: project.name,
            title: data.title,
            description: data.description,
            type: 'task',
            taskCategory: data.type,
            task_category: data.type,
            status: data.status,
            priority: data.priority.toLowerCase(),
            assigneeId: assignee.id,
            assignee_id: assignee.id,
            assigneeName: assignee.full_name,
            assignee_name: assignee.full_name,
            reporterId: req.user.id,
            reporter_id: req.user.id,
            reporter_name: req.user.fullName,
            progress: initialProgress,
            startDate: data.startDate ?? null,
            start_date: data.startDate ?? null,
            dueDate: data.dueDate ?? null,
            due_date: data.dueDate ?? null,
            estimatePoints: data.estimatePoints ?? null,
            estimate_points: data.estimatePoints ?? null,
            labels: data.labels,
            version: 1,
            createdAt: now,
            updatedAt: now,
        };
        rawDb.prepare(`
      INSERT INTO idempotency_keys (
        id, tenant_id, actor_id, key, resource_id, response, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(idempotencyId, req.tenantId, req.user.id, data.idempotencyKey, issueId, JSON.stringify(result), expiresAt, now);
        rawDb.exec('COMMIT');
        broadcastTenantEvent(req.tenantId, 'issue:created', result);
        broadcastUserEvent(req.tenantId, assignee.id, 'notification:new', {
            id: notificationId,
            type: 'task_assigned',
            actorId: req.user.id,
            actorName: actorShortName,
            resourceType: 'issue',
            resourceId: issueId,
            payload: notifPayload,
            readAt: null,
            createdAt: now,
        });
        return res.status(201).json(result);
    }
    catch (error) {
        try {
            rawDb.exec('ROLLBACK');
        }
        catch { }
        console.error('Assign task transaction failed:', error);
        return res.status(500).json({ error: 'Could not assign task', requestId: crypto.randomUUID() });
    }
});
/**
 * GET /api/v1/issues/mine/tasks
 */
issuesRouter.get('/mine/tasks', requirePermission(Permissions.ISSUE_READ), (req, res) => {
    const tasks = rawDb.prepare(`
    SELECT i.*, p.key as project_key, p.name as project_name,
           u_rep.full_name as reporter_name, u_rep.avatar_url as reporter_avatar,
           u_ass.full_name as assignee_name, u_ass.avatar_url as assignee_avatar
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    JOIN users u_rep ON u_rep.id = i.reporter_id
    LEFT JOIN users u_ass ON u_ass.id = i.assignee_id
    WHERE i.tenant_id = ? AND i.assignee_id = ?
    ORDER BY CASE WHEN i.due_date IS NULL THEN 1 ELSE 0 END, i.due_date ASC, i.created_at DESC
  `).all(req.tenantId, req.user.id);
    return res.json(tasks.map(formatIssueRow));
});
/**
 * GET /api/v1/issues/assigned-by-me
 */
issuesRouter.get('/assigned-by-me', requirePermission(Permissions.ISSUE_ASSIGN), (req, res) => {
    const tasks = rawDb.prepare(`
    SELECT i.*, p.key as project_key, p.name as project_name,
           u.full_name as assignee_name, u.email as assignee_email, u.avatar_url as assignee_avatar,
           u_rep.full_name as reporter_name
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    JOIN users u_rep ON u_rep.id = i.reporter_id
    LEFT JOIN users u ON u.id = i.assignee_id
    WHERE i.tenant_id = ? AND i.reporter_id = ? AND i.assignee_id IS NOT NULL
    ORDER BY i.updated_at DESC
  `).all(req.tenantId, req.user.id);
    const enriched = tasks.map((task) => ({
        ...formatIssueRow(task),
        history: getAssignmentHistoryForIssue(req.tenantId, task.id),
    }));
    return res.json(enriched);
});
/**
 * POST /api/v1/issues/bulk
 * Bulk updates status, priority, sprint, or assignee across selected issues.
 */
issuesRouter.post('/bulk', requirePermission(Permissions.ISSUE_UPDATE), (req, res) => {
    const parse = BulkUpdateIssuesSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { issueIds, status, priority, sprintId, assigneeId } = parse.data;
    if (assigneeId !== undefined && assigneeId !== null) {
        if (!can(req.role, Permissions.ISSUE_ASSIGN)) {
            return res.status(403).json({ error: 'Forbidden', message: 'You lack issue:assign permission.' });
        }
        const validUser = rawDb.prepare(`
      SELECT u.id FROM memberships m
      JOIN users u ON u.id = m.user_id
      WHERE m.tenant_id = ? AND m.user_id = ? AND u.is_active = 1 AND m.is_active = 1 AND m.role != 'Guest'
    `).get(req.tenantId, assigneeId);
        if (!validUser) {
            return res.status(400).json({ error: 'Assignee must be an active non-guest member of this tenant.' });
        }
    }
    const now = new Date().toISOString();
    let updatedCount = 0;
    rawDb.exec('BEGIN');
    try {
        for (const id of issueIds) {
            const existing = rawDb.prepare('SELECT * FROM issues WHERE id = ? AND tenant_id = ?').get(id, req.tenantId);
            if (!existing)
                continue;
            const nextStatus = status ?? existing.status;
            const nextPriority = priority ?? existing.priority;
            const nextSprint = sprintId !== undefined ? sprintId : existing.sprint_id;
            const nextAssignee = assigneeId !== undefined ? assigneeId : existing.assignee_id;
            const nextProgress = status ? computeDefaultProgress(status) : existing.progress;
            rawDb.prepare(`
        UPDATE issues
        SET status = ?, priority = ?, sprint_id = ?, assignee_id = ?, progress = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND tenant_id = ?
      `).run(nextStatus, nextPriority, nextSprint, nextAssignee, nextProgress, now, id, req.tenantId);
            updatedCount++;
        }
        rawDb.exec('COMMIT');
    }
    catch (err) {
        rawDb.exec('ROLLBACK');
        throw err;
    }
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'issue:bulk_updated',
        resourceType: 'issue',
        resourceId: issueIds[0],
        details: { count: updatedCount, status, priority, sprintId, assigneeId },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    broadcastTenantEvent(req.tenantId, 'issues:bulk_updated', { issueIds, status, priority, sprintId, assigneeId });
    return res.json({ updatedCount });
});
/**
 * GET /api/v1/issues/:id
 * Accepts either issue UUID or issue_key (e.g. CLOUD-1).
 */
issuesRouter.get('/:id', requirePermission(Permissions.ISSUE_READ), (req, res) => {
    const issue = rawDb.prepare(`
    SELECT i.*,
           p.key as project_key, p.name as project_name,
           u_rep.full_name as reporter_name, u_rep.email as reporter_email,
           u_ass.full_name as assignee_name, u_ass.avatar_url as assignee_avatar, u_ass.email as assignee_email,
           s.name as sprint_name
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    JOIN users u_rep ON u_rep.id = i.reporter_id
    LEFT JOIN users u_ass ON u_ass.id = i.assignee_id
    LEFT JOIN sprints s ON s.id = i.sprint_id
    WHERE (i.id = ? OR UPPER(i.issue_key) = UPPER(?)) AND i.tenant_id = ?
  `).get(req.params.id, req.params.id, req.tenantId);
    if (!issue) {
        return res.status(404).json({ error: 'Issue not found' });
    }
    const links = rawDb.prepare(`
    SELECT dl.id, dl.type, dl.created_at,
           target.id as target_issue_id, target.issue_key as target_issue_key, target.title as target_title, target.status as target_status
    FROM dependency_links dl
    JOIN issues target ON target.id = dl.target_issue_id
    WHERE dl.source_issue_id = ? AND dl.tenant_id = ?
  `).all(issue.id, req.tenantId);
    const comments = rawDb.prepare(`
    SELECT c.*, u.full_name as author_name, u.avatar_url as author_avatar
    FROM comments c
    JOIN users u ON u.id = c.author_id
    WHERE c.issue_id = ? AND c.tenant_id = ?
    ORDER BY c.created_at ASC
  `).all(issue.id, req.tenantId);
    const history = getAssignmentHistoryForIssue(req.tenantId, issue.id);
    const activity = rawDb.prepare(`
    SELECT id, actor_email, action, details, created_at
    FROM audit_events
    WHERE tenant_id = ? AND resource_id = ?
    ORDER BY created_at DESC, rowid DESC
    LIMIT 30
  `).all(req.tenantId, issue.id).map((e) => ({ ...e, details: JSON.parse(e.details || '{}') }));
    return res.json({
        ...formatIssueRow(issue),
        links,
        comments,
        history,
        activity,
    });
});
/**
 * POST /api/v1/issues
 */
issuesRouter.post('/', requirePermission(Permissions.ISSUE_CREATE), (req, res) => {
    const parse = CreateIssueSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { projectId, title, description, type, taskCategory, status, priority, assigneeId, estimatePoints, progress, startDate, dueDate, sprintId, labels } = parse.data;
    if (startDate && dueDate && dueDate < startDate) {
        return res.status(400).json({ error: 'Due date must be on or after start date' });
    }
    const project = rawDb.prepare('SELECT id, key, name FROM projects WHERE id = ? AND tenant_id = ?').get(projectId, req.tenantId);
    if (!project) {
        return res.status(404).json({ error: 'Project not found' });
    }
    let assigneeName;
    if (assigneeId) {
        if (!can(req.role, Permissions.ISSUE_ASSIGN)) {
            return res.status(403).json({ error: 'Forbidden', message: 'You lack issue:assign permission.' });
        }
        const assignee = rawDb.prepare(`
      SELECT u.id, u.full_name
      FROM memberships m
      JOIN users u ON u.id = m.user_id
      WHERE m.tenant_id = ? AND m.user_id = ? AND u.is_active = 1 AND m.is_active = 1 AND m.role != 'Guest'
    `).get(req.tenantId, assigneeId);
        if (!assignee)
            return res.status(404).json({ error: 'Assignee not found or inactive' });
        assigneeName = assignee.full_name;
        const projectMemberCount = rawDb.prepare('SELECT COUNT(*) as count FROM project_members WHERE tenant_id = ? AND project_id = ?').get(req.tenantId, project.id).count;
        const projectMembership = rawDb.prepare('SELECT 1 FROM project_members WHERE tenant_id = ? AND project_id = ? AND user_id = ?').get(req.tenantId, project.id, assignee.id);
        if (projectMemberCount > 0 && !projectMembership) {
            return res.status(400).json({ error: 'Choose a teammate who belongs to this project.' });
        }
    }
    const countRow = rawDb.prepare('SELECT COUNT(*) as cnt FROM issues WHERE project_id = ?').get(projectId);
    const issueKey = `${project.key}-${countRow.cnt + 1}`;
    const issueId = crypto.randomUUID();
    const now = new Date().toISOString();
    const finalProgress = computeDefaultProgress(status || 'backlog', progress);
    rawDb.prepare(`
    INSERT INTO issues (
      id, tenant_id, project_id, issue_key, title, description, type, task_category, status,
      priority, assignee_id, reporter_id, estimate_points, progress, start_date, due_date, sprint_id, labels, version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(issueId, req.tenantId, projectId, issueKey, title, description || '', type, taskCategory || 'Development', status || 'backlog', priority || 'medium', assigneeId || null, req.user.id, estimatePoints ?? null, finalProgress, startDate || null, dueDate || null, sprintId || null, JSON.stringify(labels || []), now, now);
    if (assigneeId) {
        const assignmentId = crypto.randomUUID();
        const notificationId = crypto.randomUUID();
        const actorShortName = req.user.fullName.split(' (')[0];
        rawDb.prepare(`
      INSERT INTO issue_assignment_history (
        id, tenant_id, issue_id, from_user_id, to_user_id, changed_by, reason, created_at
      ) VALUES (?, ?, ?, NULL, ?, ?, 'Assigned during creation', ?)
    `).run(assignmentId, req.tenantId, issueId, assigneeId, req.user.id, now);
        const notifPayload = {
            issueId,
            issueKey,
            title,
            projectId: project.id,
            projectName: project.name,
            actorName: actorShortName,
            message: `${actorShortName} assigned you a task: ${title} in ${project.name}.`,
            link: `/app/projects/${project.id}/issues/${issueKey}`,
        };
        rawDb.prepare(`
      INSERT INTO notifications (
        id, tenant_id, recipient_id, type, actor_id, resource_type, resource_id, payload, dedupe_key, created_at
      ) VALUES (?, ?, ?, ?, ?, 'issue', ?, ?, ?, ?)
      ON CONFLICT(tenant_id, recipient_id, dedupe_key) DO NOTHING
    `).run(notificationId, req.tenantId, assigneeId, type === 'task' ? 'task_assigned' : 'issue_assigned', req.user.id, issueId, JSON.stringify(notifPayload), `issue-assigned:${issueId}`, now);
        broadcastUserEvent(req.tenantId, assigneeId, 'notification:new', {
            id: notificationId,
            type: type === 'task' ? 'task_assigned' : 'issue_assigned',
            actorId: req.user.id,
            actorName: actorShortName,
            resourceType: 'issue',
            resourceId: issueId,
            payload: notifPayload,
            readAt: null,
            createdAt: now,
        });
    }
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'issue:created',
        resourceType: 'issue',
        resourceId: issueId,
        details: { issueKey, title, type, priority, status, assigneeId: assigneeId || null },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    const created = {
        id: issueId,
        tenantId: req.tenantId,
        projectId,
        project_key: project.key,
        project_name: project.name,
        issueKey,
        issue_key: issueKey,
        title,
        description,
        type,
        taskCategory: taskCategory || 'Development',
        status,
        priority,
        assigneeId,
        assigneeName,
        reporterId: req.user.id,
        estimatePoints,
        progress: finalProgress,
        startDate,
        dueDate,
        sprintId,
        labels: labels || [],
        version: 1,
        createdAt: now,
        updatedAt: now,
    };
    broadcastTenantEvent(req.tenantId, 'issue:created', created);
    return res.status(201).json(created);
});
/**
 * PATCH /api/v1/issues/:id
 */
issuesRouter.patch('/:id', requirePermission(Permissions.ISSUE_UPDATE), (req, res) => {
    const parse = UpdateIssueSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const issue = rawDb.prepare('SELECT * FROM issues WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!issue) {
        return res.status(404).json({ error: 'Issue not found' });
    }
    if (parse.data.version !== undefined && parse.data.version !== issue.version) {
        return res.status(409).json({
            error: 'Conflict',
            code: 'OPTIMISTIC_LOCK_CONFLICT',
            message: 'This issue was modified by another session. Refreshing latest state.',
            currentVersion: issue.version,
        });
    }
    const updates = parse.data;
    const nextStartDate = updates.startDate !== undefined ? updates.startDate : issue.start_date;
    const nextDueDate = updates.dueDate !== undefined ? updates.dueDate : issue.due_date;
    if (nextStartDate && nextDueDate && nextDueDate < nextStartDate) {
        return res.status(400).json({ error: 'Due date must be on or after start date' });
    }
    let nextAssigneeName = null;
    if (updates.assigneeId !== undefined && updates.assigneeId !== issue.assignee_id) {
        if (!can(req.role, Permissions.ISSUE_ASSIGN)) {
            return res.status(403).json({ error: 'Forbidden', message: 'You lack permission to reassign tasks.' });
        }
        if (updates.assigneeId !== null) {
            const targetUser = rawDb.prepare(`
        SELECT u.id, u.full_name
        FROM memberships m
        JOIN users u ON u.id = m.user_id
        WHERE m.tenant_id = ? AND m.user_id = ? AND u.is_active = 1 AND m.is_active = 1 AND m.role != 'Guest'
      `).get(req.tenantId, updates.assigneeId);
            if (!targetUser) {
                return res.status(400).json({ error: 'Assignee must be an active non-guest member of this workspace.' });
            }
            nextAssigneeName = targetUser.full_name;
        }
    }
    const newVersion = issue.version + 1;
    const now = new Date().toISOString();
    const title = updates.title !== undefined ? updates.title : issue.title;
    const description = updates.description !== undefined ? updates.description : issue.description;
    const type = updates.type !== undefined ? updates.type : issue.type;
    const taskCategory = updates.taskCategory !== undefined ? updates.taskCategory : issue.task_category;
    const status = updates.status !== undefined ? updates.status : issue.status;
    const priority = updates.priority !== undefined ? updates.priority : issue.priority;
    const assigneeId = updates.assigneeId !== undefined ? updates.assigneeId : issue.assignee_id;
    const estimatePoints = updates.estimatePoints !== undefined ? updates.estimatePoints : issue.estimate_points;
    const progress = updates.progress !== undefined
        ? updates.progress
        : (updates.status !== undefined ? computeDefaultProgress(updates.status) : issue.progress);
    const sprintId = updates.sprintId !== undefined ? updates.sprintId : issue.sprint_id;
    const labels = updates.labels !== undefined ? JSON.stringify(updates.labels) : issue.labels;
    rawDb.prepare(`
    UPDATE issues
    SET title = ?, description = ?, type = ?, task_category = ?, status = ?, priority = ?,
        assignee_id = ?, estimate_points = ?, progress = ?, start_date = ?, due_date = ?, sprint_id = ?,
        labels = ?, version = ?, updated_at = ?
    WHERE id = ? AND tenant_id = ?
  `).run(title, description, type, taskCategory || 'Development', status, priority, assigneeId, estimatePoints, progress, nextStartDate, nextDueDate, sprintId, labels, newVersion, now, req.params.id, req.tenantId);
    const project = rawDb.prepare('SELECT name FROM projects WHERE id = ?').get(issue.project_id);
    const actorShortName = req.user.fullName.split(' (')[0];
    if (updates.assigneeId !== undefined && updates.assigneeId !== issue.assignee_id) {
        rawDb.prepare(`
      INSERT INTO issue_assignment_history (
        id, tenant_id, issue_id, from_user_id, to_user_id, changed_by, reason, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), req.tenantId, issue.id, issue.assignee_id || null, updates.assigneeId, req.user.id, updates.reason || (updates.assigneeId ? `Reassigned to ${nextAssigneeName}` : 'Unassigned'), now);
        if (updates.assigneeId) {
            const notifId = crypto.randomUUID();
            const notifPayload = {
                issueId: issue.id,
                issueKey: issue.issue_key,
                title,
                projectId: issue.project_id,
                projectName: project?.name || 'Workspace',
                actorName: actorShortName,
                message: `${actorShortName} assigned you a task: ${title} in ${project?.name || 'Workspace'}.`,
                link: `/app/projects/${issue.project_id}/issues/${issue.issue_key}`,
            };
            rawDb.prepare(`
        INSERT INTO notifications (
          id, tenant_id, recipient_id, type, actor_id, resource_type, resource_id, payload, dedupe_key, created_at
        ) VALUES (?, ?, ?, 'task_assigned', ?, 'issue', ?, ?, ?, ?)
        ON CONFLICT(tenant_id, recipient_id, dedupe_key) DO NOTHING
      `).run(notifId, req.tenantId, updates.assigneeId, req.user.id, issue.id, JSON.stringify(notifPayload), `task-reassigned:${issue.id}:v${newVersion}`, now);
            broadcastUserEvent(req.tenantId, updates.assigneeId, 'notification:new', {
                id: notifId,
                type: 'task_assigned',
                actorId: req.user.id,
                actorName: actorShortName,
                resourceType: 'issue',
                resourceId: issue.id,
                payload: notifPayload,
                readAt: null,
                createdAt: now,
            });
        }
        db.logAuditEvent({
            tenantId: req.tenantId,
            actorId: req.user.id,
            actorEmail: req.user.email,
            action: 'task.reassigned',
            resourceType: 'issue',
            resourceId: issue.id,
            details: { issueKey: issue.issue_key, fromUserId: issue.assignee_id, toUserId: updates.assigneeId },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
        });
    }
    if (updates.priority !== undefined && updates.priority !== issue.priority) {
        rawDb.prepare(`
      INSERT INTO issue_assignment_history (
        id, tenant_id, issue_id, from_user_id, to_user_id, changed_by, reason, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), req.tenantId, issue.id, assigneeId, assigneeId, req.user.id, `Priority changed from ${issue.priority} to ${updates.priority}`, now);
        db.logAuditEvent({
            tenantId: req.tenantId,
            actorId: req.user.id,
            actorEmail: req.user.email,
            action: 'issue:priority_changed',
            resourceType: 'issue',
            resourceId: issue.id,
            details: { issueKey: issue.issue_key, from: issue.priority, to: updates.priority },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
        });
    }
    if (updates.dueDate !== undefined && updates.dueDate !== issue.due_date) {
        rawDb.prepare(`
      INSERT INTO issue_assignment_history (
        id, tenant_id, issue_id, from_user_id, to_user_id, changed_by, reason, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), req.tenantId, issue.id, assigneeId, assigneeId, req.user.id, `Due date moved to ${updates.dueDate || 'none'}`, now);
    }
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'issue:updated',
        resourceType: 'issue',
        resourceId: req.params.id,
        details: {
            issueKey: issue.issue_key,
            statusChanged: status !== issue.status ? { from: issue.status, to: status } : undefined,
            dueDateChanged: updates.dueDate !== undefined && updates.dueDate !== issue.due_date ? { from: issue.due_date, to: updates.dueDate } : undefined,
        },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    const updatedPayload = {
        id: req.params.id,
        issueKey: issue.issue_key,
        title,
        description,
        type,
        taskCategory,
        status,
        priority,
        assigneeId,
        estimatePoints,
        progress,
        startDate: nextStartDate,
        dueDate: nextDueDate,
        sprintId,
        labels: JSON.parse(labels),
        version: newVersion,
        updatedAt: now,
    };
    broadcastTenantEvent(req.tenantId, 'issue:updated', updatedPayload);
    return res.json(updatedPayload);
});
/**
 * DELETE /api/v1/issues/:id
 */
issuesRouter.delete('/:id', requirePermission(Permissions.ISSUE_DELETE), (req, res) => {
    const issue = rawDb.prepare('SELECT issue_key FROM issues WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!issue) {
        return res.status(404).json({ error: 'Issue not found' });
    }
    rawDb.prepare('DELETE FROM issues WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenantId);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'issue:deleted',
        resourceType: 'issue',
        resourceId: req.params.id,
        details: { issueKey: issue.issue_key },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    broadcastTenantEvent(req.tenantId, 'issue:deleted', { id: req.params.id, issueKey: issue.issue_key });
    return res.json({ message: 'Issue deleted successfully' });
});
/**
 * POST /api/v1/issues/:id/links
 */
issuesRouter.post('/:id/links', requirePermission(Permissions.ISSUE_LINK), (req, res) => {
    const parse = LinkIssueSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const sourceIssueId = req.params.id;
    const { targetIssueId, type } = parse.data;
    if (sourceIssueId === targetIssueId) {
        return res.status(400).json({ error: 'An issue cannot be linked to itself.' });
    }
    const source = rawDb.prepare('SELECT id FROM issues WHERE id = ? AND tenant_id = ?').get(sourceIssueId, req.tenantId);
    if (!source)
        return res.status(404).json({ error: 'Source issue not found' });
    const target = rawDb.prepare('SELECT id, issue_key FROM issues WHERE id = ? AND tenant_id = ?').get(targetIssueId, req.tenantId);
    if (!target) {
        return res.status(404).json({ error: 'Target issue not found in this workspace' });
    }
    if (type === 'blocks') {
        const createsCycle = db.detectDependencyCycle(req.tenantId, sourceIssueId, targetIssueId);
        if (createsCycle) {
            return res.status(400).json({
                error: 'Circular Dependency Detected',
                code: 'CYCLE_DETECTED',
                message: 'Cannot link issues: adding this dependency creates an impossible circular blocking chain.',
            });
        }
    }
    else if (type === 'is_blocked_by') {
        const createsCycle = db.detectDependencyCycle(req.tenantId, targetIssueId, sourceIssueId);
        if (createsCycle) {
            return res.status(400).json({
                error: 'Circular Dependency Detected',
                code: 'CYCLE_DETECTED',
                message: 'Cannot link issues: adding this dependency creates an impossible circular blocking chain.',
            });
        }
    }
    const linkId = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
        rawDb.prepare(`
      INSERT INTO dependency_links (id, tenant_id, source_issue_id, target_issue_id, type, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(linkId, req.tenantId, sourceIssueId, targetIssueId, type, now);
    }
    catch (err) {
        if (err.message?.includes('UNIQUE')) {
            return res.status(400).json({ error: 'This dependency link already exists.' });
        }
        throw err;
    }
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'issue:linked',
        resourceType: 'dependency_link',
        resourceId: linkId,
        details: { sourceIssueId, targetIssueId, type },
    });
    return res.status(201).json({
        id: linkId,
        sourceIssueId,
        targetIssueId,
        type,
        createdAt: now,
    });
});
/**
 * POST /api/v1/issues/:id/comments
 */
issuesRouter.post('/:id/comments', (req, res) => {
    const { content } = req.body;
    if (!content || !String(content).trim()) {
        return res.status(400).json({ error: 'Comment content cannot be empty' });
    }
    const issue = rawDb.prepare('SELECT id, issue_key, title, project_id, assignee_id FROM issues WHERE id = ? AND tenant_id = ?')
        .get(req.params.id, req.tenantId);
    if (!issue) {
        return res.status(404).json({ error: 'Issue not found' });
    }
    const commentId = crypto.randomUUID();
    const now = new Date().toISOString();
    const trimmed = String(content).trim();
    rawDb.prepare(`
    INSERT INTO comments (id, tenant_id, issue_id, author_id, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(commentId, req.tenantId, req.params.id, req.user.id, trimmed, now);
    if (issue.assignee_id && issue.assignee_id !== req.user.id) {
        const actorShortName = req.user.fullName.split(' (')[0];
        const notifId = crypto.randomUUID();
        const payload = {
            issueId: issue.id,
            issueKey: issue.issue_key,
            title: issue.title,
            projectId: issue.project_id,
            actorName: actorShortName,
            message: `${actorShortName} commented on ${issue.issue_key}: "${trimmed.slice(0, 80)}"`,
            link: `/app/projects/${issue.project_id}/issues/${issue.issue_key}`,
        };
        rawDb.prepare(`
      INSERT INTO notifications (
        id, tenant_id, recipient_id, type, actor_id, resource_type, resource_id, payload, dedupe_key, created_at
      ) VALUES (?, ?, ?, 'issue_comment', ?, 'issue', ?, ?, ?, ?)
      ON CONFLICT(tenant_id, recipient_id, dedupe_key) DO NOTHING
    `).run(notifId, req.tenantId, issue.assignee_id, req.user.id, issue.id, JSON.stringify(payload), `comment:${commentId}`, now);
        broadcastUserEvent(req.tenantId, issue.assignee_id, 'notification:new', {
            id: notifId,
            type: 'issue_comment',
            actorId: req.user.id,
            actorName: actorShortName,
            resourceType: 'issue',
            resourceId: issue.id,
            payload,
            readAt: null,
            createdAt: now,
        });
    }
    return res.status(201).json({
        id: commentId,
        issueId: req.params.id,
        authorId: req.user.id,
        authorName: req.user.fullName,
        authorAvatar: req.user.avatarUrl,
        content: trimmed,
        createdAt: now,
    });
});
