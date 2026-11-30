import { Router } from 'express';
import { rawDb } from '../db/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { Permissions } from '@workspace/shared';
export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);
/**
 * GET /api/v1/analytics
 * Computes live tenant-scoped metrics for velocity, priority mix, activity trend, and team workload.
 */
analyticsRouter.get('/', requirePermission(Permissions.ANALYTICS_READ), (req, res) => {
    const projectId = String(req.query.projectId || '').trim();
    const assigneeId = String(req.query.assigneeId || '').trim();
    const statusFilter = String(req.query.status || '').trim();
    const range = String(req.query.range || '30d');
    const days = range === '7d' ? 7 : range === '90d' ? 90 : range === 'all' ? 365 : 30;
    const cutoffIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const todayIso = new Date().toISOString().slice(0, 10);
    let issueSql = 'SELECT * FROM issues WHERE tenant_id = ?';
    const params = [req.tenantId];
    if (projectId) {
        issueSql += ' AND project_id = ?';
        params.push(projectId);
    }
    if (assigneeId) {
        issueSql += ' AND assignee_id = ?';
        params.push(assigneeId);
    }
    if (statusFilter) {
        issueSql += ' AND status = ?';
        params.push(statusFilter);
    }
    const allMatchingIssues = rawDb.prepare(issueSql).all(...params);
    const issuesInRange = range === 'all'
        ? allMatchingIssues
        : allMatchingIssues.filter((i) => i.updated_at >= cutoffIso || i.created_at >= cutoffIso);
    const completedTasks = issuesInRange.filter((i) => i.status === 'done').length;
    const openIssuesList = allMatchingIssues.filter((i) => i.status !== 'done');
    const openIssues = openIssuesList.length;
    const urgentOpen = openIssuesList.filter((i) => i.priority === 'urgent').length;
    const overdueCount = openIssuesList.filter((i) => i.due_date && i.due_date.slice(0, 10) < todayIso).length;
    const doneWithDates = allMatchingIssues.filter((i) => i.status === 'done' && i.created_at && i.updated_at);
    const avgCycleTimeDays = doneWithDates.length > 0
        ? Number((doneWithDates.reduce((acc, i) => {
            const ms = Math.max(0, new Date(i.updated_at).getTime() - new Date(i.created_at).getTime());
            return acc + ms / (1000 * 60 * 60 * 24);
        }, 0) / doneWithDates.length).toFixed(1))
        : 0;
    // Priority distribution across open issues
    const priorityDistribution = {
        urgent: openIssuesList.filter((i) => i.priority === 'urgent').length,
        high: openIssuesList.filter((i) => i.priority === 'high').length,
        medium: openIssuesList.filter((i) => i.priority === 'medium').length,
        low: openIssuesList.filter((i) => i.priority === 'low').length,
        totalOpen: openIssues,
    };
    // Sprint velocity across project(s)
    let sprintSql = 'SELECT * FROM sprints WHERE tenant_id = ?';
    const sprintParams = [req.tenantId];
    if (projectId) {
        sprintSql += ' AND project_id = ?';
        sprintParams.push(projectId);
    }
    sprintSql += ' ORDER BY created_at ASC';
    const sprints = rawDb.prepare(sprintSql).all(...sprintParams);
    const sprintVelocity = sprints.map((sp) => {
        const spIssues = allMatchingIssues.filter((i) => i.sprint_id === sp.id);
        const committedPoints = spIssues.reduce((sum, i) => sum + (Number(i.estimate_points) || 1), 0);
        const completedPoints = spIssues
            .filter((i) => i.status === 'done')
            .reduce((sum, i) => sum + (Number(i.estimate_points) || 1), 0);
        return {
            id: sp.id,
            name: sp.name,
            status: sp.status,
            committedPoints,
            completedPoints,
            totalIssues: spIssues.length,
            doneIssues: spIssues.filter((i) => i.status === 'done').length,
        };
    });
    // Activity trend per day from audit_events
    const bucketDays = Math.min(days, 30);
    const trendMap = new Map();
    for (let i = bucketDays - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        trendMap.set(d, 0);
    }
    const auditRows = rawDb.prepare('SELECT substr(created_at, 1, 10) as day, COUNT(*) as cnt FROM audit_events WHERE tenant_id = ? AND created_at >= ? GROUP BY day').all(req.tenantId, cutoffIso);
    for (const row of auditRows) {
        if (trendMap.has(row.day))
            trendMap.set(row.day, Number(row.cnt));
    }
    const activityTrend = Array.from(trendMap.entries()).map(([date, events]) => ({ date, events }));
    // Workload by active member
    const members = rawDb.prepare(`
    SELECT u.id, u.full_name, u.avatar_url, m.role
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
    ORDER BY u.full_name ASC
  `).all(req.tenantId);
    const workloadByMember = members.map((member) => {
        const memberOpen = openIssuesList.filter((i) => i.assignee_id === member.id);
        const memberOverdue = memberOpen.filter((i) => i.due_date && i.due_date.slice(0, 10) < todayIso);
        return {
            userId: member.id,
            fullName: member.full_name,
            role: member.role,
            openCount: memberOpen.length,
            overdueCount: memberOverdue.length,
            points: memberOpen.reduce((s, i) => s + (Number(i.estimate_points) || 0), 0),
        };
    }).sort((a, b) => b.openCount - a.openCount);
    return res.json({
        range,
        summary: {
            completedTasks,
            openIssues,
            urgentOpen,
            overdueCount,
            avgCycleTimeDays,
            totalIssues: allMatchingIssues.length,
        },
        sprintVelocity,
        priorityDistribution,
        activityTrend,
        workloadByMember,
    });
});
