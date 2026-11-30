import { Router } from 'express';
import crypto from 'node:crypto';
import { rawDb, db } from '../db/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { Permissions, CreateMeetingSchema, UpdateMeetingStateSchema } from '@workspace/shared';
import { broadcastTenantEvent, broadcastToMeeting } from '../realtime/gateway.js';
export const meetingsRouter = Router();
function safeJsonArray(value) {
    try {
        const parsed = JSON.parse(value || '[]');
        return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
    }
    catch {
        return [];
    }
}
function getMeetingForNotes(meetingId, tenantId, userId) {
    const meeting = rawDb.prepare(`
    SELECT meetings.*, users.full_name as host_full_name
    FROM meetings JOIN users ON users.id = meetings.host_id
    WHERE (meetings.id = ? OR meetings.meeting_code = ?) AND meetings.tenant_id = ?
  `)
        .get(meetingId, meetingId, tenantId);
    if (!meeting)
        return { error: 'Meeting not found', status: 404 };
    const hasAccess = meeting.host_id === userId || rawDb.prepare('SELECT 1 FROM meeting_participants WHERE meeting_id = ? AND user_id = ?').get(meeting.id, userId);
    if (!hasAccess)
        return { error: 'Only meeting participants can edit these notes.', status: 403 };
    return { meeting };
}
function parseMeetingNotes(body) {
    const notes = body?.notes ?? '';
    const transcript = body?.transcript ?? '';
    const summary = body?.summary ?? '';
    const actionItems = body?.actionItems ?? [];
    if (typeof notes !== 'string' || notes.length > 50000)
        return { error: 'Notes must be 50,000 characters or fewer.' };
    if (typeof transcript !== 'string' || transcript.length > 100000)
        return { error: 'Transcript must be 100,000 characters or fewer.' };
    if (typeof summary !== 'string' || summary.length > 20000)
        return { error: 'Summary must be 20,000 characters or fewer.' };
    if (!Array.isArray(actionItems) || actionItems.length > 100 || actionItems.some((item) => typeof item !== 'string' || item.length > 1000)) {
        return { error: 'Action items must be a list of up to 100 short text entries.' };
    }
    return { value: { notes, transcript, summary, actionItems: actionItems } };
}
function meetingTranscriptHasConsent(meetingId) {
    const counts = rawDb.prepare(`
    SELECT COUNT(*) as total,
      SUM(CASE WHEN transcription_consent = 1 THEN 1 ELSE 0 END) as consented
    FROM meeting_participants WHERE meeting_id = ?
  `).get(meetingId);
    return counts.total > 0 && counts.consented === counts.total;
}
meetingsRouter.use(requireAuth);
/**
 * GET /api/v1/meetings
 * Lists meetings in tenant (active & waiting first, then recent ended).
 */
meetingsRouter.get('/', requirePermission(Permissions.MEETING_READ), (req, res) => {
    const meetings = rawDb.prepare(`
    SELECT m.*,
           u.full_name as host_name, u.avatar_url as host_avatar, u.email as host_email,
           c.name as channel_name,
           (SELECT COUNT(*) FROM meeting_participants mp WHERE mp.meeting_id = m.id AND mp.left_at IS NULL) as participant_count
    FROM meetings m
    JOIN users u ON u.id = m.host_id
    LEFT JOIN channels c ON c.id = m.channel_id
    WHERE m.tenant_id = ?
    ORDER BY 
      CASE m.status 
        WHEN 'active' THEN 1 
        WHEN 'waiting' THEN 2 
        ELSE 3 
      END ASC,
      m.created_at DESC
  `).all(req.tenantId);
    return res.json(meetings.map((m) => ({
        id: m.id,
        tenantId: m.tenant_id,
        title: m.title,
        meetingCode: m.meeting_code,
        passcode: m.passcode,
        hostId: m.host_id,
        hostName: m.host_name,
        hostAvatar: m.host_avatar,
        channelId: m.channel_id,
        channelName: m.channel_name,
        status: m.status,
        isRecorded: Boolean(m.is_recorded),
        notes: m.notes || '',
        transcript: m.transcript || '',
        summary: m.summary || '',
        actionItems: safeJsonArray(m.action_items),
        summaryDocumentId: m.summary_document_id || null,
        startedAt: m.started_at,
        endedAt: m.ended_at,
        createdAt: m.created_at,
        participantCount: m.participant_count,
    })));
});
/**
 * POST /api/v1/meetings
 * Create an instant or scheduled meeting.
 */
meetingsRouter.post('/', requirePermission(Permissions.MEETING_CREATE), (req, res) => {
    const parse = CreateMeetingSchema.safeParse(req.body);
    if (!parse.success) {
        return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
    }
    const { title, channelId, passcode } = parse.data;
    const meetingId = crypto.randomUUID();
    const randomSuffix = crypto.randomBytes(3).toString('hex');
    const meetingCode = `mtg-${title.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 10)}-${randomSuffix}`;
    const now = new Date().toISOString();
    rawDb.prepare(`
    INSERT INTO meetings (
      id, tenant_id, title, meeting_code, passcode, host_id, channel_id,
      status, is_recorded, notes, started_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0, '', ?, ?)
  `).run(meetingId, req.tenantId, title, meetingCode, passcode || null, req.user.id, channelId || null, now, now);
    // Automatically add host to meeting_participants
    rawDb.prepare(`
    INSERT INTO meeting_participants (
      id, meeting_id, user_id, role, joined_at, is_muted, is_camera_off, is_hand_raised, is_screen_sharing
    ) VALUES (?, ?, ?, 'host', ?, 0, 0, 0, 0)
  `).run(crypto.randomUUID(), meetingId, req.user.id, now);
    db.logAuditEvent({
        tenantId: req.tenantId,
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'meeting:created',
        resourceType: 'meeting',
        resourceId: meetingId,
        details: { title, meetingCode },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    const createdMeeting = {
        id: meetingId,
        tenantId: req.tenantId,
        title,
        meetingCode,
        passcode: passcode || null,
        hostId: req.user.id,
        hostName: req.user.fullName,
        hostAvatar: req.user.avatarUrl,
        channelId: channelId || null,
        status: 'active',
        isRecorded: false,
        notes: '',
        transcript: '',
        summary: '',
        actionItems: [],
        startedAt: now,
        createdAt: now,
        participantCount: 1,
    };
    broadcastTenantEvent(req.tenantId, 'meeting:created', createdMeeting);
    return res.status(201).json(createdMeeting);
});
/**
 * GET /api/v1/meetings/:id
 * Get meeting details & active participants.
 */
meetingsRouter.get('/:id', requirePermission(Permissions.MEETING_READ), (req, res) => {
    const meeting = rawDb.prepare(`
    SELECT m.*, u.full_name as host_name, u.avatar_url as host_avatar, c.name as channel_name
    FROM meetings m
    JOIN users u ON u.id = m.host_id
    LEFT JOIN channels c ON c.id = m.channel_id
    WHERE (m.id = ? OR m.meeting_code = ?) AND m.tenant_id = ?
  `).get(req.params.id, req.params.id, req.tenantId);
    if (!meeting) {
        return res.status(404).json({ error: 'Meeting not found or access denied.' });
    }
    const participants = rawDb.prepare(`
    SELECT mp.*, u.full_name as user_name, u.avatar_url as user_avatar, u.email as user_email
    FROM meeting_participants mp
    JOIN users u ON u.id = mp.user_id
    WHERE mp.meeting_id = ? AND mp.left_at IS NULL
    ORDER BY mp.role = 'host' DESC, mp.joined_at ASC
  `).all(meeting.id);
    return res.json({
        id: meeting.id,
        tenantId: meeting.tenant_id,
        title: meeting.title,
        meetingCode: meeting.meeting_code,
        passcode: meeting.passcode,
        hostId: meeting.host_id,
        hostName: meeting.host_name,
        hostAvatar: meeting.host_avatar,
        channelId: meeting.channel_id,
        channelName: meeting.channel_name,
        status: meeting.status,
        isRecorded: Boolean(meeting.is_recorded),
        notes: meeting.notes || '',
        transcript: meeting.transcript || '',
        summary: meeting.summary || '',
        actionItems: safeJsonArray(meeting.action_items),
        summaryDocumentId: meeting.summary_document_id || null,
        startedAt: meeting.started_at,
        endedAt: meeting.ended_at,
        createdAt: meeting.created_at,
        participants: participants.map((p) => ({
            id: p.id,
            meetingId: p.meeting_id,
            userId: p.user_id,
            userName: p.user_name,
            userAvatar: p.user_avatar,
            role: p.role,
            joinedAt: p.joined_at,
            isMuted: Boolean(p.is_muted),
            isCameraOff: Boolean(p.is_camera_off),
            isHandRaised: Boolean(p.is_hand_raised),
            isScreenSharing: Boolean(p.is_screen_sharing),
            transcriptionConsent: Boolean(p.transcription_consent),
        })),
    });
});
/** Short-lived ICE credentials for active meeting participants. */
meetingsRouter.get('/:id/ice-config', requirePermission(Permissions.MEETING_JOIN), (req, res) => {
    const meeting = rawDb.prepare('SELECT id, status FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?').get(req.params.id, req.params.id, req.tenantId);
    if (!meeting)
        return res.status(404).json({ error: 'Meeting not found' });
    const member = rawDb.prepare('SELECT 1 FROM meeting_participants WHERE meeting_id = ? AND user_id = ? AND left_at IS NULL').get(meeting.id, req.user.id);
    if (!member)
        return res.status(403).json({ error: 'Join the meeting before requesting media credentials.' });
    const iceServers = [{ urls: ['stun:stun.l.google.com:19302'] }];
    const turnUrls = (process.env.TURN_URLS || process.env.TURN_URL || '').split(',').map((url) => url.trim()).filter(Boolean);
    const turnSecret = process.env.TURN_SHARED_SECRET;
    if (turnUrls.length && turnSecret) {
        const expiresAt = Math.floor(Date.now() / 1000) + 3600;
        const username = `${expiresAt}:${req.user.id}`;
        const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');
        iceServers.push({ urls: turnUrls, username, credential });
    }
    return res.json({ iceServers, turnConfigured: iceServers.length > 1 });
});
/**
 * POST /api/v1/meetings/:id/join
 * Join meeting as participant.
 */
meetingsRouter.post('/:id/join', requirePermission(Permissions.MEETING_JOIN), (req, res) => {
    const meeting = rawDb.prepare('SELECT * FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?')
        .get(req.params.id, req.params.id, req.tenantId);
    if (!meeting) {
        return res.status(404).json({ error: 'Meeting not found' });
    }
    if (meeting.status === 'ended') {
        return res.status(400).json({ error: 'This meeting has ended.' });
    }
    const now = new Date().toISOString();
    const existing = rawDb.prepare('SELECT * FROM meeting_participants WHERE meeting_id = ? AND user_id = ?')
        .get(meeting.id, req.user.id);
    if (existing) {
        rawDb.prepare(`
      UPDATE meeting_participants 
      SET left_at = NULL, joined_at = ?, is_muted = 0, is_camera_off = 0, is_hand_raised = 0, is_screen_sharing = 0,
          transcription_consent = 0
      WHERE id = ?
    `).run(now, existing.id);
    }
    else {
        rawDb.prepare(`
      INSERT INTO meeting_participants (
        id, meeting_id, user_id, role, joined_at, is_muted, is_camera_off, is_hand_raised, is_screen_sharing
      ) VALUES (?, ?, ?, 'participant', ?, 0, 0, 0, 0)
    `).run(crypto.randomUUID(), meeting.id, req.user.id, now);
    }
    const participantPayload = {
        meetingId: meeting.id,
        userId: req.user.id,
        userName: req.user.fullName,
        userAvatar: req.user.avatarUrl,
        role: meeting.host_id === req.user.id ? 'host' : 'participant',
        joinedAt: now,
        isMuted: false,
        isCameraOff: false,
        isHandRaised: false,
        isScreenSharing: false,
        transcriptionConsent: false,
    };
    const resetTranscript = rawDb.prepare(`
    UPDATE meetings SET transcript = '', summary = '', action_items = '[]'
    WHERE id = ? AND (transcript != '' OR summary != '' OR action_items != '[]')
  `).run(meeting.id);
    if (Number(resetTranscript.changes) > 0) {
        broadcastToMeeting(meeting.id, 'meeting:transcription_reset', { meetingId: meeting.id, reason: 'A new attendee joined and has not opted in.' });
    }
    broadcastToMeeting(meeting.id, 'meeting:participant_joined', participantPayload);
    broadcastTenantEvent(req.tenantId, 'meeting:updated', { meetingId: meeting.id, status: meeting.status });
    return res.json({ message: 'Joined meeting successfully', meetingId: meeting.id, participant: participantPayload });
});
/**
 * POST /api/v1/meetings/:id/leave
 * Leave meeting.
 */
meetingsRouter.post('/:id/leave', (req, res) => {
    const meeting = rawDb.prepare('SELECT * FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?')
        .get(req.params.id, req.params.id, req.tenantId);
    if (!meeting)
        return res.status(404).json({ error: 'Meeting not found' });
    const now = new Date().toISOString();
    rawDb.prepare('UPDATE meeting_participants SET left_at = ? WHERE meeting_id = ? AND user_id = ?')
        .run(now, meeting.id, req.user.id);
    broadcastToMeeting(meeting.id, 'meeting:participant_left', {
        meetingId: meeting.id,
        userId: req.user.id,
        userName: req.user.fullName,
    });
    return res.json({ message: 'Left meeting' });
});
/**
 * PATCH /api/v1/meetings/:id/state
 * Update participant state (mic, camera, hand raise, screen share).
 */
meetingsRouter.patch('/:id/state', (req, res) => {
    const parse = UpdateMeetingStateSchema.safeParse(req.body);
    if (!parse.success)
        return res.status(400).json({ error: 'Invalid state' });
    const meeting = rawDb.prepare('SELECT id FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?')
        .get(req.params.id, req.params.id, req.tenantId);
    if (!meeting)
        return res.status(404).json({ error: 'Meeting not found' });
    const participant = rawDb.prepare('SELECT * FROM meeting_participants WHERE meeting_id = ? AND user_id = ?')
        .get(meeting.id, req.user.id);
    if (!participant)
        return res.status(404).json({ error: 'Not a participant in this meeting' });
    const isMuted = parse.data.isMuted !== undefined ? (parse.data.isMuted ? 1 : 0) : participant.is_muted;
    const isCameraOff = parse.data.isCameraOff !== undefined ? (parse.data.isCameraOff ? 1 : 0) : participant.is_camera_off;
    const isHandRaised = parse.data.isHandRaised !== undefined ? (parse.data.isHandRaised ? 1 : 0) : participant.is_hand_raised;
    const isScreenSharing = parse.data.isScreenSharing !== undefined ? (parse.data.isScreenSharing ? 1 : 0) : participant.is_screen_sharing;
    rawDb.prepare(`
    UPDATE meeting_participants
    SET is_muted = ?, is_camera_off = ?, is_hand_raised = ?, is_screen_sharing = ?
    WHERE id = ?
  `).run(isMuted, isCameraOff, isHandRaised, isScreenSharing, participant.id);
    const statePayload = {
        meetingId: meeting.id,
        userId: req.user.id,
        isMuted: Boolean(isMuted),
        isCameraOff: Boolean(isCameraOff),
        isHandRaised: Boolean(isHandRaised),
        isScreenSharing: Boolean(isScreenSharing),
    };
    broadcastToMeeting(meeting.id, 'meeting:participant_state', statePayload);
    return res.json(statePayload);
});
/** Each attendee records their own opt-in before local microphone transcription can begin. */
meetingsRouter.patch('/:id/transcription-consent', (req, res) => {
    if (typeof req.body?.consented !== 'boolean')
        return res.status(400).json({ error: 'A consent choice is required.' });
    const meeting = rawDb.prepare('SELECT id FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?')
        .get(req.params.id, req.params.id, req.tenantId);
    if (!meeting)
        return res.status(404).json({ error: 'Meeting not found' });
    const participant = rawDb.prepare('SELECT id FROM meeting_participants WHERE meeting_id = ? AND user_id = ? AND left_at IS NULL').get(meeting.id, req.user.id);
    if (!participant)
        return res.status(403).json({ error: 'Only active participants can update transcription consent.' });
    rawDb.prepare('UPDATE meeting_participants SET transcription_consent = ? WHERE id = ?')
        .run(req.body.consented ? 1 : 0, participant.id);
    let transcriptCleared = false;
    if (!req.body.consented) {
        const reset = rawDb.prepare(`
      UPDATE meetings SET transcript = '', summary = '', action_items = '[]'
      WHERE id = ? AND (transcript != '' OR summary != '' OR action_items != '[]')
    `).run(meeting.id);
        transcriptCleared = Number(reset.changes) > 0;
        if (transcriptCleared)
            broadcastToMeeting(meeting.id, 'meeting:transcription_reset', { meetingId: meeting.id, reason: 'A participant withdrew transcription consent.' });
    }
    const payload = { meetingId: meeting.id, userId: req.user.id, consented: req.body.consented };
    broadcastToMeeting(meeting.id, 'meeting:transcription_consent', payload);
    return res.json({ ...payload, transcriptCleared });
});
/**
 * POST /api/v1/meetings/:id/end
 * End meeting for all participants (Host or Admin only).
 */
meetingsRouter.post('/:id/end', (req, res) => {
    const meeting = rawDb.prepare('SELECT * FROM meetings WHERE (id = ? OR meeting_code = ?) AND tenant_id = ?')
        .get(req.params.id, req.params.id, req.tenantId);
    if (!meeting)
        return res.status(404).json({ error: 'Meeting not found' });
    if (meeting.host_id !== req.user.id && req.role !== 'Owner' && req.role !== 'Admin') {
        return res.status(403).json({ error: 'Only the host or admin can end this meeting for everyone.' });
    }
    const now = new Date().toISOString();
    rawDb.prepare("UPDATE meetings SET status = 'ended', ended_at = ? WHERE id = ?").run(now, meeting.id);
    rawDb.prepare('UPDATE meeting_participants SET left_at = ? WHERE meeting_id = ? AND left_at IS NULL').run(now, meeting.id);
    broadcastToMeeting(meeting.id, 'meeting:ended', { meetingId: meeting.id });
    broadcastTenantEvent(req.tenantId, 'meeting:updated', { meetingId: meeting.id, status: 'ended' });
    return res.json({ message: 'Meeting ended successfully' });
});
/** Persist live notes and a generated draft recap without publishing a document. */
meetingsRouter.patch('/:id/notes', (req, res) => {
    const access = getMeetingForNotes(req.params.id, req.tenantId, req.user.id);
    if (!('meeting' in access))
        return res.status(access.status).json({ error: access.error });
    const parsed = parseMeetingNotes(req.body);
    if ('error' in parsed)
        return res.status(400).json({ error: parsed.error });
    if (parsed.value.transcript.trim() && !meetingTranscriptHasConsent(access.meeting.id)) {
        return res.status(403).json({ error: 'All meeting participants must opt in before a transcript can be saved.' });
    }
    rawDb.prepare(`
    UPDATE meetings SET notes = ?, transcript = ?, summary = ?, action_items = ? WHERE id = ?
  `).run(parsed.value.notes, parsed.value.transcript, parsed.value.summary, JSON.stringify(parsed.value.actionItems), access.meeting.id);
    return res.json({ message: 'Meeting notes saved.', savedAt: new Date().toISOString() });
});
/** Publish the latest recap to the meeting's Knowledge Base space. */
meetingsRouter.post('/:id/save-notes', (req, res) => {
    const access = getMeetingForNotes(req.params.id, req.tenantId, req.user.id);
    if (!('meeting' in access))
        return res.status(access.status).json({ error: access.error });
    const parsed = parseMeetingNotes(req.body);
    if ('error' in parsed)
        return res.status(400).json({ error: parsed.error });
    const { meeting } = access;
    const { notes, transcript, summary, actionItems } = parsed.value;
    if (transcript.trim() && !meetingTranscriptHasConsent(meeting.id)) {
        return res.status(403).json({ error: 'All meeting participants must opt in before a transcript can be published.' });
    }
    const space = req.body?.spaceId
        ? rawDb.prepare('SELECT id FROM spaces WHERE id = ? AND tenant_id = ?').get(req.body.spaceId, req.tenantId)
        : rawDb.prepare('SELECT id FROM spaces WHERE tenant_id = ? ORDER BY created_at ASC LIMIT 1').get(req.tenantId);
    if (!space)
        return res.status(400).json({ error: 'No Knowledge Base space is available for this workspace.' });
    const now = new Date().toISOString();
    const blocks = [
        { id: 'meeting-summary', type: 'h1', content: `Meeting Summary — ${meeting.title}` },
        { id: 'meeting-details', type: 'callout', content: `Session held on ${meeting.started_at ? new Date(meeting.started_at).toLocaleString() : new Date(meeting.created_at).toLocaleString()}. Meeting code ${meeting.meeting_code}. Hosted by ${meeting.host_full_name}.` },
        { id: 'summary-heading', type: 'h2', content: 'Summary' },
        { id: 'summary-content', type: 'paragraph', content: summary || 'No recap has been generated yet.' },
        { id: 'discussion-heading', type: 'h2', content: 'Discussion & Notes' },
        { id: 'discussion-content', type: 'paragraph', content: notes || 'No written discussion notes captured.' },
        ...(transcript ? [
            { id: 'transcript-heading', type: 'h2', content: 'Transcript' },
            { id: 'transcript-content', type: 'paragraph', content: transcript },
        ] : []),
        { id: 'actions-heading', type: 'h2', content: 'Action Items' },
        ...(actionItems.length
            ? actionItems.map((content, index) => ({ id: `action-${index + 1}`, type: 'checklist', content, checked: false }))
            : [{ id: 'action-empty', type: 'paragraph', content: 'No action items captured.' }]),
    ];
    let documentId = meeting.summary_document_id;
    const existingDoc = documentId
        ? rawDb.prepare('SELECT id FROM documents WHERE id = ? AND tenant_id = ?').get(documentId, req.tenantId)
        : undefined;
    if (existingDoc) {
        rawDb.prepare(`
      UPDATE documents SET space_id = ?, title = ?, blocks = ?, version_number = version_number + 1, updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `).run(space.id, `Meeting Summary - ${meeting.title}`, JSON.stringify(blocks), now, documentId, req.tenantId);
    }
    else {
        documentId = crypto.randomUUID();
        rawDb.prepare(`
      INSERT INTO documents (
        id, tenant_id, space_id, title, icon, status, blocks, version_number,
        is_private, created_by_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, '📝', 'draft', ?, 1, 0, ?, ?, ?)
    `).run(documentId, req.tenantId, space.id, `Meeting Summary - ${meeting.title}`, JSON.stringify(blocks), req.user.id, now, now);
    }
    rawDb.prepare(`
    UPDATE meetings SET notes = ?, transcript = ?, summary = ?, action_items = ?, summary_document_id = ? WHERE id = ?
  `).run(notes, transcript, summary, JSON.stringify(actionItems), documentId, meeting.id);
    return res.json({ message: 'Meeting recap published to Knowledge Base.', documentId });
});
