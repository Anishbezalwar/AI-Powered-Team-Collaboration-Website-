import { Router } from 'express';
import crypto from 'node:crypto';
import { rawDb, db } from '../db/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { Permissions, CreateChannelSchema, SendMessageSchema, EditMessageSchema, ConvertMessageToIssueSchema, can } from '@workspace/shared';
import { broadcastToChannel, broadcastTenantEvent, broadcastUserEvent } from '../realtime/gateway.js';
export const channelsRouter = Router();
channelsRouter.use(requireAuth);
/**
 * GET /api/v1/channels/colleagues
 * Accessible to any authenticated workspace member for starting DMs or @mentions.
 */
channelsRouter.get('/colleagues', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const colleagues = rawDb.prepare(`
    SELECT u.id, u.full_name, u.email, u.avatar_url, m.role
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
    ORDER BY u.full_name ASC
  `).all(req.tenantId);
    return res.json(colleagues);
});
/**
 * GET /api/v1/channels
 */
channelsRouter.get('/', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const channels = rawDb.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM messages m WHERE m.channel_id = c.id AND m.parent_id IS NULL) as message_count,
           (SELECT u.full_name FROM users u WHERE u.id = c.dm_user_id) as dm_user_name,
           (
             SELECT COUNT(*) FROM messages m
             WHERE m.channel_id = c.id
               AND m.sender_id != ?
               AND m.created_at > COALESCE(
                 (SELECT cr.last_read_at FROM channel_reads cr WHERE cr.channel_id = c.id AND cr.user_id = ?),
                 '1970-01-01T00:00:00.000Z'
               )
           ) as unread_count
    FROM channels c
    WHERE c.tenant_id = ?
      AND (
        c.is_private = 0
        OR EXISTS (SELECT 1 FROM channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = ?)
        OR ? IN ('Owner', 'Admin')
      )
    ORDER BY c.is_dm ASC, c.created_at ASC
  `).all(req.user.id, req.user.id, req.tenantId, req.user.id, req.role);
    return res.json(channels.map((c) => ({
        ...c,
        isPrivate: Boolean(c.is_private),
        isDm: Boolean(c.is_dm),
        dmUserId: c.dm_user_id,
        dmUserName: c.dm_user_name,
        unreadCount: Number(c.unread_count || 0),
    })));
});
/**
 * POST /api/v1/channels/:id/read
 */
channelsRouter.post('/:id/read', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const channel = rawDb.prepare('SELECT id FROM channels WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!channel)
        return res.status(404).json({ error: 'Channel not found' });
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO channel_reads (id, tenant_id, channel_id, user_id, last_read_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(channel_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at
  `).run(crypto.randomUUID(), req.tenantId, req.params.id, req.user.id, now);
    return res.json({ channelId: req.params.id, lastReadAt: now });
});
/**
 * POST /api/v1/channels
 */
channelsRouter.post('/', requirePermission(Permissions.CHANNEL_CREATE), (req, res) => {
    const parse = CreateChannelSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { name, topic, isPrivate, projectId } = parse.data;
    const existing = rawDb.prepare('SELECT id FROM channels WHERE tenant_id = ? AND name = ?').get(req.tenantId, name.toLowerCase());
    if (existing) {
        return res.status(400).json({ error: `Channel '#${name}' already exists in this workspace.` });
    }
    const channelId = crypto.randomUUID();
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO channels (id, tenant_id, project_id, name, topic, is_private, is_dm, created_by_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(channelId, req.tenantId, projectId || null, name.toLowerCase(), topic || '', isPrivate ? 1 : 0, req.user.id, now);
    if (isPrivate) {
        rawDb.prepare(`
      INSERT INTO channel_members (id, tenant_id, channel_id, user_id, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), req.tenantId, channelId, req.user.id, now);
    }
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'channel:created',
        resourceType: 'channel',
        resourceId: channelId,
        details: { name, isPrivate },
    });
    const createdChannel = {
        id: channelId,
        tenantId: req.tenantId,
        projectId: projectId || null,
        name: name.toLowerCase(),
        topic,
        isPrivate,
        isDm: false,
        unreadCount: 0,
        createdById: req.user.id,
        createdAt: now,
    };
    broadcastTenantEvent(req.tenantId, 'channel:created', createdChannel);
    return res.status(201).json(createdChannel);
});
/**
 * POST /api/v1/channels/dm
 */
channelsRouter.post('/dm', requirePermission(Permissions.MESSAGE_SEND), (req, res) => {
    const { targetUserId } = req.body;
    if (!targetUserId) {
        return res.status(400).json({ error: 'targetUserId is required' });
    }
    const targetUser = rawDb.prepare(`
    SELECT u.id, u.full_name, u.avatar_url, u.email
    FROM users u
    JOIN memberships m ON m.user_id = u.id
    WHERE u.id = ? AND m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
  `).get(targetUserId, req.tenantId);
    if (!targetUser) {
        return res.status(404).json({ error: 'Target user not found in this organization' });
    }
    const existingDm = rawDb.prepare(`
    SELECT c.*
    FROM channels c
    WHERE c.tenant_id = ? AND c.is_dm = 1
      AND EXISTS (SELECT 1 FROM channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = ?)
      AND EXISTS (SELECT 1 FROM channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = ?)
    LIMIT 1
  `).get(req.tenantId, req.user.id, targetUserId);
    if (existingDm) {
        return res.json({
            ...existingDm,
            isPrivate: true,
            isDm: true,
            dmUserId: targetUserId,
            dmUserName: targetUser.full_name,
        });
    }
    const channelId = crypto.randomUUID();
    const now = new Date().toISOString();
    const dmName = `dm-${req.user.id.slice(0, 5)}-${targetUserId.slice(0, 5)}-${crypto.randomBytes(2).toString('hex')}`;
    rawDb.prepare(`
    INSERT INTO channels (id, tenant_id, name, topic, is_private, is_dm, dm_user_id, created_by_id, created_at)
    VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?)
  `).run(channelId, req.tenantId, dmName, `Direct Message with ${targetUser.full_name}`, targetUserId, req.user.id, now);
    rawDb.prepare('INSERT INTO channel_members (id, tenant_id, channel_id, user_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), req.tenantId, channelId, req.user.id, now);
    rawDb.prepare('INSERT INTO channel_members (id, tenant_id, channel_id, user_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), req.tenantId, channelId, targetUserId, now);
    const newChannel = {
        id: channelId,
        tenantId: req.tenantId,
        name: dmName,
        topic: `Direct Message with ${targetUser.full_name}`,
        isPrivate: true,
        isDm: true,
        dmUserId: targetUserId,
        dmUserName: targetUser.full_name,
        createdById: req.user.id,
        createdAt: now,
    };
    broadcastTenantEvent(req.tenantId, 'channel:created', newChannel);
    return res.status(201).json(newChannel);
});
/**
 * GET /api/v1/channels/:id/messages
 */
channelsRouter.get('/:id/messages', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const channel = rawDb.prepare('SELECT * FROM channels WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!channel) {
        return res.status(404).json({ error: 'Channel not found' });
    }
    if (channel.is_private) {
        const isMember = rawDb.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?').get(channel.id, req.user.id);
        if (!isMember && req.role !== 'Owner' && req.role !== 'Admin') {
            return res.status(403).json({ error: 'Access Denied', message: 'You are not a member of this private channel.' });
        }
    }
    const q = String(req.query.q || '').trim();
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    let sql = `
    SELECT m.*,
           u.full_name as sender_name, u.avatar_url as sender_avatar, u.email as sender_email,
           i.issue_key as linked_issue_key, i.title as linked_issue_title, i.priority as linked_issue_priority, i.status as linked_issue_status, i.project_id as linked_issue_project_id
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN issues i ON i.id = m.converted_to_issue_id
    WHERE m.channel_id = ? AND m.tenant_id = ? AND m.parent_id IS NULL
  `;
    const params = [req.params.id, req.tenantId];
    if (q) {
        sql += ' AND m.content LIKE ?';
        params.push(`%${q}%`);
    }
    sql += ' ORDER BY m.created_at ASC LIMIT ?';
    params.push(limit);
    const messages = rawDb.prepare(sql).all(...params);
    return res.json(messages.map((m) => ({
        id: m.id,
        tenantId: m.tenant_id,
        channelId: m.channel_id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        sender_name: m.sender_name,
        senderAvatar: m.sender_avatar,
        sender_avatar: m.sender_avatar,
        senderEmail: m.sender_email,
        content: m.content,
        parentId: m.parent_id,
        replyCount: m.reply_count,
        reply_count: m.reply_count,
        reactions: JSON.parse(m.reactions || '[]'),
        attachments: JSON.parse(m.attachments || '[]'),
        isPinned: Boolean(m.is_pinned),
        isEdited: Boolean(m.is_edited),
        convertedToIssueId: m.converted_to_issue_id,
        linkedIssueKey: m.linked_issue_key,
        linkedIssueTitle: m.linked_issue_title,
        linkedIssuePriority: m.linked_issue_priority,
        linkedIssueStatus: m.linked_issue_status,
        linkedIssueProjectId: m.linked_issue_project_id,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
    })));
});
/**
 * GET /api/v1/channels/:id/messages/:messageId/replies
 */
channelsRouter.get('/:id/messages/:messageId/replies', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const channel = rawDb.prepare('SELECT * FROM channels WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!channel)
        return res.status(404).json({ error: 'Channel not found' });
    if (channel.is_private) {
        const isMember = rawDb.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?').get(channel.id, req.user.id);
        if (!isMember && req.role !== 'Owner' && req.role !== 'Admin') {
            return res.status(403).json({ error: 'Forbidden' });
        }
    }
    const replies = rawDb.prepare(`
    SELECT m.*,
           u.full_name as sender_name, u.avatar_url as sender_avatar, u.email as sender_email
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.parent_id = ? AND m.channel_id = ? AND m.tenant_id = ?
    ORDER BY m.created_at ASC
  `).all(req.params.messageId, req.params.id, req.tenantId);
    return res.json(replies.map((m) => ({
        id: m.id,
        tenantId: m.tenant_id,
        channelId: m.channel_id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        sender_name: m.sender_name,
        senderAvatar: m.sender_avatar,
        sender_avatar: m.sender_avatar,
        senderEmail: m.sender_email,
        content: m.content,
        parentId: m.parent_id,
        reactions: JSON.parse(m.reactions || '[]'),
        attachments: JSON.parse(m.attachments || '[]'),
        isPinned: Boolean(m.is_pinned),
        isEdited: Boolean(m.is_edited),
        createdAt: m.created_at,
        updatedAt: m.updated_at,
    })));
});
/**
 * POST /api/v1/channels/:id/messages
 */
channelsRouter.post('/:id/messages', requirePermission(Permissions.MESSAGE_SEND), (req, res) => {
    const parse = SendMessageSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const channel = rawDb.prepare('SELECT * FROM channels WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!channel) {
        return res.status(404).json({ error: 'Channel not found' });
    }
    if (channel.is_private) {
        const isMember = rawDb.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?').get(channel.id, req.user.id);
        if (!isMember && req.role !== 'Owner' && req.role !== 'Admin') {
            return res.status(403).json({ error: 'Forbidden', message: 'You cannot send messages to this private channel.' });
        }
    }
    const { content, parentId, attachments, clientMessageId } = parse.data;
    const invalidVoice = (attachments || []).find((attachment) => {
        if (attachment.type !== 'voice')
            return false;
        const size = Number(attachment.size || 0);
        return !attachment.url?.startsWith('data:audio/') || !attachment.mimeType?.startsWith('audio/') || !Number.isFinite(size) || size < 1 || size > 800_000;
    });
    if (invalidVoice) {
        return res.status(400).json({ error: 'Voice memos must contain a valid audio file under 800 KB.' });
    }
    const messageId = crypto.randomUUID();
    const now = new Date().toISOString();
    const attachmentsJson = JSON.stringify(attachments || []);
    rawDb.prepare(`
    INSERT INTO messages (
      id, tenant_id, channel_id, sender_id, content, parent_id, reply_count,
      reactions, is_pinned, attachments, is_edited, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, '[]', 0, ?, 0, ?, ?)
  `).run(messageId, req.tenantId, req.params.id, req.user.id, content, parentId || null, attachmentsJson, now, now);
    if (parentId) {
        rawDb.prepare('UPDATE messages SET reply_count = reply_count + 1 WHERE id = ? AND tenant_id = ?').run(parentId, req.tenantId);
    }
    // Create @mention notifications for active tenant teammates
    const mentionMatches = Array.from(content.matchAll(/@([a-zA-Z0-9._-]+)/g)).map((m) => m[1].toLowerCase());
    if (mentionMatches.length > 0) {
        const members = rawDb.prepare(`
      SELECT u.id, u.full_name, u.email
      FROM memberships m
      JOIN users u ON u.id = m.user_id
      WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1 AND u.id != ?
    `).all(req.tenantId, req.user.id);
        const actorShortName = req.user.fullName.split(' (')[0];
        for (const member of members) {
            const first = member.full_name.split(' ')[0].toLowerCase();
            const emailPrefix = member.email.split('@')[0].toLowerCase();
            if (mentionMatches.includes(first) || mentionMatches.includes(emailPrefix)) {
                const notifId = crypto.randomUUID();
                const notifPayload = {
                    channelId: channel.id,
                    channelName: channel.name,
                    messageId,
                    actorName: actorShortName,
                    message: `${actorShortName} mentioned you in #${channel.name}: "${content.slice(0, 80)}"`,
                    link: `/app/chat/${channel.id}`,
                };
                rawDb.prepare(`
          INSERT INTO notifications (
            id, tenant_id, recipient_id, type, actor_id, resource_type, resource_id, payload, dedupe_key, created_at
          ) VALUES (?, ?, ?, 'mention', ?, 'message', ?, ?, ?, ?)
          ON CONFLICT(tenant_id, recipient_id, dedupe_key) DO NOTHING
        `).run(notifId, req.tenantId, member.id, req.user.id, messageId, JSON.stringify(notifPayload), `mention:${messageId}:${member.id}`, now);
                broadcastUserEvent(req.tenantId, member.id, 'notification:new', {
                    id: notifId,
                    type: 'mention',
                    actorId: req.user.id,
                    actorName: actorShortName,
                    resourceType: 'message',
                    resourceId: messageId,
                    payload: notifPayload,
                    readAt: null,
                    createdAt: now,
                });
            }
        }
    }
    const messagePayload = {
        id: messageId,
        clientMessageId,
        tenantId: req.tenantId,
        channelId: req.params.id,
        senderId: req.user.id,
        senderName: req.user.fullName,
        senderAvatar: req.user.avatarUrl,
        senderEmail: req.user.email,
        content,
        parentId: parentId || null,
        replyCount: 0,
        reactions: [],
        attachments: attachments || [],
        isPinned: false,
        isEdited: false,
        createdAt: now,
        updatedAt: now,
    };
    broadcastToChannel(req.params.id, 'message:new', messagePayload);
    return res.status(201).json(messagePayload);
});
/**
 * PATCH /api/v1/channels/messages/:id
 */
channelsRouter.patch('/messages/:id', requirePermission(Permissions.MESSAGE_EDIT), (req, res) => {
    const parse = EditMessageSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const message = rawDb.prepare('SELECT * FROM messages WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!message)
        return res.status(404).json({ error: 'Message not found' });
    if (message.sender_id !== req.user.id && req.role !== 'Owner' && req.role !== 'Admin') {
        return res.status(403).json({ error: 'Forbidden', message: 'You can only edit your own messages.' });
    }
    const now = new Date().toISOString();
    rawDb.prepare('UPDATE messages SET content = ?, is_edited = 1, updated_at = ? WHERE id = ? AND tenant_id = ?')
        .run(parse.data.content, now, req.params.id, req.tenantId);
    const updated = {
        id: message.id,
        channelId: message.channel_id,
        content: parse.data.content,
        isEdited: true,
        updatedAt: now,
    };
    broadcastToChannel(message.channel_id, 'message:updated', updated);
    return res.json(updated);
});
/**
 * DELETE /api/v1/channels/messages/:id
 */
channelsRouter.delete('/messages/:id', (req, res) => {
    const message = rawDb.prepare('SELECT * FROM messages WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!message)
        return res.status(404).json({ error: 'Message not found' });
    const isOwnerOrAdmin = can(req.role, Permissions.MESSAGE_DELETE);
    if (message.sender_id !== req.user.id && !isOwnerOrAdmin) {
        return res.status(403).json({ error: 'Forbidden', message: 'You lack permission to delete this message.' });
    }
    rawDb.prepare('DELETE FROM messages WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenantId);
    if (message.parent_id) {
        rawDb.prepare('UPDATE messages SET reply_count = MAX(0, reply_count - 1) WHERE id = ? AND tenant_id = ?')
            .run(message.parent_id, req.tenantId);
    }
    broadcastToChannel(message.channel_id, 'message:deleted', {
        id: message.id,
        channelId: message.channel_id,
        parentId: message.parent_id,
    });
    return res.json({ deleted: true, id: message.id });
});
/**
 * POST /api/v1/channels/messages/:id/pin
 */
channelsRouter.post('/messages/:id/pin', requirePermission(Permissions.MESSAGE_PIN), (req, res) => {
    const message = rawDb.prepare('SELECT * FROM messages WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!message)
        return res.status(404).json({ error: 'Message not found' });
    const newPinState = message.is_pinned ? 0 : 1;
    rawDb.prepare('UPDATE messages SET is_pinned = ? WHERE id = ?').run(newPinState, req.params.id);
    broadcastToChannel(message.channel_id, 'message:pinned', {
        messageId: req.params.id,
        isPinned: Boolean(newPinState),
    });
    return res.json({ isPinned: Boolean(newPinState) });
});
/**
 * POST /api/v1/channels/messages/:id/reactions
 */
channelsRouter.post('/messages/:id/reactions', (req, res) => {
    const { emoji } = req.body;
    if (!emoji)
        return res.status(400).json({ error: 'Emoji is required' });
    const message = rawDb.prepare('SELECT * FROM messages WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!message)
        return res.status(404).json({ error: 'Message not found' });
    const reactions = JSON.parse(message.reactions || '[]');
    const existingIndex = reactions.findIndex((r) => r.emoji === emoji);
    if (existingIndex > -1) {
        const rx = reactions[existingIndex];
        const userIndex = rx.userIds.indexOf(req.user.id);
        if (userIndex > -1) {
            rx.userIds.splice(userIndex, 1);
            rx.count -= 1;
            if (rx.count <= 0)
                reactions.splice(existingIndex, 1);
        }
        else {
            rx.userIds.push(req.user.id);
            rx.count += 1;
        }
    }
    else {
        reactions.push({ emoji, count: 1, userIds: [req.user.id] });
    }
    const updatedJson = JSON.stringify(reactions);
    rawDb.prepare('UPDATE messages SET reactions = ? WHERE id = ?').run(updatedJson, req.params.id);
    broadcastToChannel(message.channel_id, 'message:reaction', {
        messageId: req.params.id,
        reactions,
    });
    return res.json({ reactions });
});
/**
 * GET /api/v1/channels/:id/members
 */
channelsRouter.get('/:id/members', requirePermission(Permissions.CHANNEL_READ), (req, res) => {
    const channel = rawDb.prepare('SELECT id, is_private FROM channels WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenantId);
    if (!channel)
        return res.status(404).json({ error: 'Channel not found' });
    const members = channel.is_private
        ? rawDb.prepare(`
        SELECT u.id, u.full_name as fullName, u.email, u.avatar_url as avatarUrl, m.role
        FROM channel_members cm
        JOIN users u ON u.id = cm.user_id
        JOIN memberships m ON m.user_id = u.id AND m.tenant_id = cm.tenant_id
        WHERE cm.channel_id = ? AND cm.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
      `).all(req.params.id, req.tenantId)
        : rawDb.prepare(`
        SELECT u.id, u.full_name as fullName, u.email, u.avatar_url as avatarUrl, m.role
        FROM memberships m
        JOIN users u ON u.id = m.user_id
        WHERE m.tenant_id = ? AND u.is_active = 1 AND m.is_active = 1
      `).all(req.tenantId);
    return res.json(members);
});
/**
 * POST /api/v1/channels/messages/:id/convert-to-issue
 */
channelsRouter.post('/messages/:id/convert-to-issue', requirePermission(Permissions.MESSAGE_CONVERT), (req, res) => {
    const parse = ConvertMessageToIssueSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const message = rawDb.prepare(`
    SELECT m.*, u.full_name as sender_name
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.id = ? AND m.tenant_id = ?
  `).get(req.params.id, req.tenantId);
    if (!message) {
        return res.status(404).json({ error: 'Message not found' });
    }
    const { projectId, title, description, type, priority, assigneeId, dueDate } = parse.data;
    const project = rawDb.prepare('SELECT id, key, name FROM projects WHERE id = ? AND tenant_id = ?').get(projectId, req.tenantId);
    if (!project) {
        return res.status(404).json({ error: 'Target project not found' });
    }
    const countRow = rawDb.prepare('SELECT COUNT(*) as cnt FROM issues WHERE project_id = ?').get(projectId);
    const issueKey = `${project.key}-${countRow.cnt + 1}`;
    const issueId = crypto.randomUUID();
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO issues (
      id, tenant_id, project_id, issue_key, title, description, type, task_category, status,
      priority, assignee_id, reporter_id, due_date, labels, version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Development', 'todo', ?, ?, ?, ?, '["converted-from-chat"]', 1, ?, ?)
  `).run(issueId, req.tenantId, projectId, issueKey, title, `${description}\n\n---\n*Originating Channel Discussion*: [Message #${req.params.id}] by ${message.sender_name}`, type, priority, assigneeId || null, req.user.id, dueDate || null, now, now);
    rawDb.prepare('UPDATE messages SET converted_to_issue_id = ? WHERE id = ?').run(issueId, req.params.id);
    const botMessageId = crypto.randomUUID();
    const botContent = `Created issue [${issueKey}] ${title} (Priority: ${priority}, Type: ${type})`;
    rawDb.prepare(`
    INSERT INTO messages (
      id, tenant_id, channel_id, sender_id, content, parent_id, reply_count,
      reactions, is_pinned, attachments, is_edited, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, '[]', 0, '[]', 0, ?, ?)
  `).run(botMessageId, req.tenantId, message.channel_id, req.user.id, botContent, message.id, now, now);
    rawDb.prepare('UPDATE messages SET reply_count = reply_count + 1 WHERE id = ?').run(message.id);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'message:converted_to_issue',
        resourceType: 'issue',
        resourceId: issueId,
        details: { sourceMessageId: req.params.id, issueKey, title },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    broadcastToChannel(message.channel_id, 'message:converted', {
        sourceMessageId: req.params.id,
        issueId,
        issueKey,
        title,
        priority,
    });
    return res.status(201).json({
        message: 'Message successfully converted into trackable issue',
        issue: {
            id: issueId,
            issueKey,
            title,
            type,
            priority,
            status: 'todo',
            projectId,
        },
    });
});
