import { WebSocketServer, WebSocket } from 'ws';
import { parse as parseUrl } from 'node:url';
import { db, rawDb } from '../db/index.js';
const clients = new Set();
function buildEnvelope(type, tenantId, data, seq, extra) {
    return JSON.stringify({
        type,
        tenantId,
        seq: seq ?? 0,
        serverTime: new Date().toISOString(),
        data,
        ...extra,
    });
}
export function setupRealtimeGateway(server) {
    const wss = new WebSocketServer({ server, path: '/ws' });
    wss.on('connection', (ws, req) => {
        const authClient = ws;
        authClient.isAlive = true;
        authClient.channels = new Set();
        authClient.meetings = new Set();
        const parsed = parseUrl(req.url || '', true);
        const token = parsed.query?.token || '';
        const lastSeqParam = Number(parsed.query?.lastSeq || 0);
        if (!token) {
            ws.close(4001, 'Unauthorized: No session token');
            return;
        }
        const session = rawDb.prepare(`
      SELECT s.id as session_id, s.tenant_id, s.user_id, s.expires_at,
             u.full_name, u.is_active as user_active,
             m.role, m.is_active as member_active
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN memberships m ON m.tenant_id = s.tenant_id AND m.user_id = u.id
      WHERE s.token = ?
    `).get(token);
        if (!session || !session.user_active || !session.member_active || new Date() > new Date(session.expires_at)) {
            ws.close(4001, 'Unauthorized: Invalid or expired session');
            return;
        }
        authClient.sessionId = session.session_id;
        authClient.userId = session.user_id;
        authClient.tenantId = session.tenant_id;
        authClient.role = session.role;
        clients.add(authClient);
        const latestSeq = db.getLatestRealtimeSeq(session.tenant_id);
        const replayPending = Number.isFinite(lastSeqParam) && lastSeqParam > 0 && lastSeqParam < latestSeq;
        authClient.send(JSON.stringify({
            type: 'connection:ready',
            userId: session.user_id,
            tenantId: session.tenant_id,
            latestSeq,
            replayPending,
            serverTime: new Date().toISOString(),
        }));
        if (replayPending) {
            void replayMissedEvents(authClient, lastSeqParam, latestSeq);
        }
        broadcastTenantEvent(session.tenant_id, 'presence:update', {
            userId: session.user_id,
            status: 'online',
        }, false);
        authClient.on('message', (rawMessage) => {
            try {
                const payload = JSON.parse(rawMessage);
                switch (payload.type) {
                    case 'resume':
                        if (typeof payload.lastSeq === 'number' && payload.lastSeq >= 0) {
                            void replayMissedEvents(authClient, payload.lastSeq, db.getLatestRealtimeSeq(authClient.tenantId));
                        }
                        break;
                    case 'channel:join':
                        if (payload.channelId) {
                            const ch = rawDb.prepare('SELECT id, is_private FROM channels WHERE id = ? AND tenant_id = ?')
                                .get(payload.channelId, authClient.tenantId);
                            if (!ch)
                                break;
                            if (ch.is_private && authClient.role !== 'Owner' && authClient.role !== 'Admin') {
                                const isMember = rawDb.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?')
                                    .get(ch.id, authClient.userId);
                                if (!isMember)
                                    break;
                            }
                            authClient.channels.add(ch.id);
                        }
                        break;
                    case 'channel:leave':
                        if (payload.channelId) {
                            authClient.channels.delete(payload.channelId);
                        }
                        break;
                    case 'typing:start':
                        if (payload.channelId && authClient.channels.has(payload.channelId)) {
                            broadcastToChannel(payload.channelId, 'typing:update', { channelId: payload.channelId, userId: authClient.userId, userName: payload.userName || 'Someone', isTyping: true }, authClient, false);
                        }
                        break;
                    case 'typing:stop':
                        if (payload.channelId && authClient.channels.has(payload.channelId)) {
                            broadcastToChannel(payload.channelId, 'typing:update', { channelId: payload.channelId, userId: authClient.userId, userName: payload.userName || 'Someone', isTyping: false }, authClient, false);
                        }
                        break;
                    case 'meeting:join':
                        if (payload.meetingId) {
                            const participant = rawDb.prepare(`
                SELECT mp.user_id, mp.role, mp.joined_at, mp.transcription_consent, u.full_name, u.avatar_url
                FROM meeting_participants mp
                JOIN meetings m ON m.id = mp.meeting_id
                JOIN users u ON u.id = mp.user_id
                WHERE mp.meeting_id = ? AND mp.user_id = ? AND mp.left_at IS NULL
                  AND m.tenant_id = ? AND m.status != 'ended'
              `).get(payload.meetingId, authClient.userId, authClient.tenantId);
                            if (participant && !authClient.meetings.has(payload.meetingId)) {
                                authClient.meetings.add(payload.meetingId);
                                broadcastToMeeting(payload.meetingId, 'meeting:participant_joined', {
                                    meetingId: payload.meetingId,
                                    userId: participant.user_id,
                                    userName: participant.full_name,
                                    userAvatar: participant.avatar_url,
                                    role: participant.role,
                                    joinedAt: participant.joined_at,
                                    transcriptionConsent: Boolean(participant.transcription_consent),
                                }, authClient);
                            }
                        }
                        break;
                    case 'meeting:leave':
                        if (payload.meetingId) {
                            authClient.meetings.delete(payload.meetingId);
                        }
                        break;
                    case 'meeting:chat':
                        if (payload.meetingId && authClient.meetings.has(payload.meetingId)) {
                            broadcastToMeeting(payload.meetingId, 'meeting:chat_message', {
                                ...payload.data,
                                senderId: authClient.userId,
                                timestamp: new Date().toISOString(),
                            }, authClient);
                        }
                        break;
                    case 'meeting:reaction':
                        if (payload.meetingId && authClient.meetings.has(payload.meetingId)) {
                            broadcastToMeeting(payload.meetingId, 'meeting:floating_reaction', {
                                emoji: payload.emoji,
                                senderId: authClient.userId,
                            }, authClient);
                        }
                        break;
                    case 'meeting:whiteboard':
                        if (payload.meetingId && authClient.meetings.has(payload.meetingId)) {
                            broadcastToMeeting(payload.meetingId, 'meeting:whiteboard_stroke', payload.data, authClient);
                        }
                        break;
                    case 'meeting:signal':
                        if (payload.meetingId && payload.targetUserId && authClient.meetings.has(payload.meetingId)) {
                            const sourceParticipant = rawDb.prepare(`
                SELECT 1 FROM meeting_participants mp
                JOIN meetings m ON m.id = mp.meeting_id
                WHERE mp.meeting_id = ? AND mp.user_id = ? AND mp.left_at IS NULL
                  AND m.tenant_id = ? AND m.status != 'ended'
              `).get(payload.meetingId, authClient.userId, authClient.tenantId);
                            if (!sourceParticipant)
                                break;
                            const targetParticipant = rawDb.prepare(`
                SELECT 1 FROM meeting_participants mp
                JOIN meetings m ON m.id = mp.meeting_id
                WHERE mp.meeting_id = ? AND mp.user_id = ? AND mp.left_at IS NULL
                  AND m.tenant_id = ? AND m.status != 'ended'
              `).get(payload.meetingId, payload.targetUserId, authClient.tenantId);
                            if (!targetParticipant)
                                break;
                            for (const client of clients) {
                                if (client.userId === payload.targetUserId && client.tenantId === authClient.tenantId && client.meetings.has(payload.meetingId)) {
                                    client.send(JSON.stringify({
                                        type: 'meeting:signal',
                                        fromUserId: authClient.userId,
                                        signal: payload.signal,
                                    }));
                                }
                            }
                        }
                        break;
                    case 'ping':
                        authClient.send(JSON.stringify({ type: 'pong', serverTime: new Date().toISOString() }));
                        break;
                }
            }
            catch (err) {
                console.error('Error handling WebSocket message:', err);
            }
        });
        authClient.on('close', () => {
            clients.delete(authClient);
            broadcastTenantEvent(authClient.tenantId, 'presence:update', {
                userId: authClient.userId,
                status: 'offline',
            }, false);
        });
        authClient.on('pong', () => {
            authClient.isAlive = true;
        });
    });
    const interval = setInterval(() => {
        for (const client of clients) {
            if (!client.isAlive) {
                clients.delete(client);
                client.terminate();
                continue;
            }
            client.isAlive = false;
            client.ping();
        }
    }, 30000);
    wss.on('close', () => {
        clearInterval(interval);
    });
    return wss;
}
async function replayMissedEvents(client, lastSeq, throughSeq) {
    try {
        let cursor = lastSeq;
        while (cursor < throughSeq && client.readyState === WebSocket.OPEN) {
            const missed = db.getRealtimeEventsSince(client.tenantId, cursor, 100, throughSeq);
            if (!missed.length)
                break;
            for (const ev of missed) {
                cursor = Math.max(cursor, Number(ev.seq));
                if (ev.scope === 'user' && ev.target_id !== client.userId)
                    continue;
                if (ev.scope === 'channel' && ev.target_id) {
                    const ch = rawDb.prepare('SELECT is_private FROM channels WHERE id = ? AND tenant_id = ?')
                        .get(ev.target_id, client.tenantId);
                    if (!ch)
                        continue;
                    if (ch.is_private && client.role !== 'Owner' && client.role !== 'Admin') {
                        const isMember = rawDb.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?')
                            .get(ev.target_id, client.userId);
                        if (!isMember)
                            continue;
                    }
                }
                if (ev.scope === 'meeting')
                    continue;
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({
                        type: ev.event_type,
                        tenantId: ev.tenant_id,
                        channelId: ev.scope === 'channel' ? ev.target_id : undefined,
                        seq: ev.seq,
                        eventId: ev.id,
                        replayed: true,
                        data: JSON.parse(ev.payload || '{}'),
                    }));
                }
            }
            cursor = Number(missed[missed.length - 1].seq);
            if (missed.length < 100)
                break;
            await new Promise((resolve) => setImmediate(resolve));
        }
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
                type: 'replay:complete',
                tenantId: client.tenantId,
                latestSeq: throughSeq,
                serverTime: new Date().toISOString(),
            }));
        }
    }
    catch (err) {
        console.error('Failed to replay missed realtime events:', err);
    }
}
export function broadcastToChannel(channelId, event, data, excludeClient, persist = true) {
    const ch = rawDb.prepare('SELECT tenant_id FROM channels WHERE id = ?').get(channelId);
    const tenantId = ch?.tenant_id || data?.tenantId || '';
    const seq = persist && tenantId ? db.appendRealtimeEvent(tenantId, 'channel', channelId, event, data) : 0;
    const message = buildEnvelope(event, tenantId, data, seq, { channelId });
    for (const client of clients) {
        if (client !== excludeClient &&
            client.readyState === WebSocket.OPEN &&
            client.channels.has(channelId) &&
            (!tenantId || client.tenantId === tenantId)) {
            client.send(message);
        }
    }
}
export function broadcastToMeeting(meetingId, event, data, excludeClient) {
    const message = JSON.stringify({ type: event, meetingId, data });
    for (const client of clients) {
        if (client !== excludeClient && client.readyState === WebSocket.OPEN && client.meetings.has(meetingId)) {
            client.send(message);
        }
    }
}
export function broadcastTenantEvent(tenantId, event, data, persist = true) {
    const seq = persist ? db.appendRealtimeEvent(tenantId, 'tenant', null, event, data) : 0;
    const message = buildEnvelope(event, tenantId, data, seq);
    for (const client of clients) {
        if (client.readyState === WebSocket.OPEN && client.tenantId === tenantId) {
            client.send(message);
        }
    }
}
export function broadcastUserEvent(tenantId, userId, event, data, persist = true) {
    const seq = persist ? db.appendRealtimeEvent(tenantId, 'user', userId, event, data) : 0;
    const message = buildEnvelope(event, tenantId, data, seq, { targetUserId: userId });
    for (const client of clients) {
        if (client.readyState === WebSocket.OPEN && client.tenantId === tenantId && client.userId === userId) {
            client.send(message);
        }
    }
}
export function revokeSessionSockets(sessionId) {
    for (const client of clients) {
        if (client.sessionId === sessionId) {
            client.close(4002, 'Session Revoked');
            clients.delete(client);
        }
    }
}
export function revokeUserSockets(userId, tenantId) {
    for (const client of clients) {
        if (client.userId === userId && (!tenantId || client.tenantId === tenantId)) {
            client.close(4002, 'Session Revoked');
            clients.delete(client);
        }
    }
}
