import { useEffect, useCallback, useState } from 'react';

type EventCallback = (data: any) => void;
export type RealtimeConnectionStatus = 'connected' | 'reconnecting' | 'offline';

class RealtimeBus {
  private socket: WebSocket | null = null;
  private listeners = new Map<string, Set<EventCallback>>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;
  private lastSeq = 0;
  private seenEventIds = new Set<string>();
  private eventBacklog = new Map<string, any[]>();
  private outboundQueue: string[] = [];
  public status: RealtimeConnectionStatus = 'offline';

  connect() {
    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }
    const token = localStorage.getItem('auth_token');
    if (!token) {
      this.setStatus('offline');
      return;
    }
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.setStatus('reconnecting');
    try {
      const socketUrl = this.resolveSocketUrl();
      socketUrl.searchParams.set('token', token);
      socketUrl.searchParams.set('lastSeq', String(this.lastSeq));
      const socket = new WebSocket(socketUrl.toString());
      this.socket = socket;

      socket.onopen = () => {
        if (this.socket !== socket) return;
        this.reconnectAttempts = 0;
        while (this.outboundQueue.length && socket.readyState === WebSocket.OPEN) {
          socket.send(this.outboundQueue.shift()!);
        }
        this.pingInterval = setInterval(() => {
          if (this.socket === socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'pong') return;

          if (payload.type === 'connection:ready') {
            const latestSeq = Number(payload.latestSeq) || 0;
            if (this.lastSeq === 0) this.lastSeq = latestSeq;
            this.emit(payload.type, payload, true);
            if (!payload.replayPending) this.setStatus('connected');
            return;
          }

          if (payload.type === 'replay:complete') {
            const latestSeq = Number(payload.latestSeq) || 0;
            if (latestSeq > this.lastSeq) this.lastSeq = latestSeq;
            this.emit(payload.type, payload, true);
            this.setStatus('connected');
            return;
          }

          if (typeof payload.seq === 'number' && payload.seq > this.lastSeq) {
            this.lastSeq = payload.seq;
          }

          if (payload.eventId) {
            if (this.seenEventIds.has(payload.eventId)) return;
            this.seenEventIds.add(payload.eventId);
            if (this.seenEventIds.size > 500) {
              const first = this.seenEventIds.values().next().value;
              if (first) this.seenEventIds.delete(first);
            }
          }

          const replayable = payload.replayed === true || (typeof payload.seq === 'number' && payload.seq > 0);
          this.emit(payload.type, payload.data ?? payload, replayable);
        } catch (err) {
          console.error('Failed to parse realtime payload:', err);
        }
      };

      socket.onclose = (event) => {
        if (this.socket !== socket) return;
        this.cleanup();
        this.socket = null;
        if (event.code === 4001) {
          localStorage.removeItem('auth_token');
          this.setStatus('offline');
          window.dispatchEvent(new CustomEvent('anix:session-expired'));
          return;
        }

        this.setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        if (localStorage.getItem('auth_token') && navigator.onLine) {
          const exponentialDelay = Math.min(15000, 1200 * Math.pow(1.6, this.reconnectAttempts));
          const jitteredDelay = exponentialDelay * (0.8 + Math.random() * 0.4);
          this.reconnectAttempts += 1;
          this.reconnectTimer = setTimeout(() => this.connect(), jitteredDelay);
        }
      };

      socket.onerror = () => {
        if (this.socket === socket) socket.close();
      };
    } catch (err) {
      console.error('WebSocket connection error:', err);
      this.setStatus('reconnecting');
      this.scheduleReconnect();
    }
  }

  private resolveSocketUrl() {
    const explicitUrl = import.meta.env.VITE_WS_URL?.trim();
    if (explicitUrl) {
      const normalized = explicitUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      return new URL(normalized, window.location.href);
    }

    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
    if (/^https?:\/\//i.test(apiBase)) {
      const url = new URL(apiBase);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.pathname = '/ws';
      url.search = '';
      url.hash = '';
      return url;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return new URL(`${protocol}//${window.location.host}/ws`);
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || !navigator.onLine || !localStorage.getItem('auth_token')) return;
    const delay = Math.min(15000, 1200 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private setStatus(next: RealtimeConnectionStatus) {
    if (this.status === next) return;
    this.status = next;
    this.emit('connection:status', { status: next, connected: next === 'connected' });
  }

  send(type: string, data: any = {}) {
    const serialized = JSON.stringify({ type, ...data });
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(serialized);
    } else if (this.socket?.readyState === WebSocket.CONNECTING && this.outboundQueue.length < 200) {
      this.outboundQueue.push(serialized);
    }
  }

  on(event: string, callback: EventCallback) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(callback);

    const pending = this.eventBacklog.get(event);
    if (pending?.length) {
      this.eventBacklog.delete(event);
      for (const payload of pending) {
        try { callback(payload); } catch (err) { console.error(`Error in event listener for ${event}:`, err); }
      }
    }

    return () => this.listeners.get(event)?.delete(callback);
  }

  private emit(event: string, data: any, retainIfUnobserved = false) {
    const callbacks = this.listeners.get(event);
    if (!callbacks?.size) {
      if (retainIfUnobserved) {
        const pending = this.eventBacklog.get(event) || [];
        pending.push(data);
        if (pending.length > 200) pending.shift();
        this.eventBacklog.set(event, pending);
      }
      return;
    }
    callbacks.forEach((callback) => {
      try { callback(data); } catch (err) { console.error(`Error in event listener for ${event}:`, err); }
    });
  }

  private cleanup() {
    if (this.pingInterval) clearInterval(this.pingInterval);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.pingInterval = null;
    this.reconnectTimer = null;
  }

  disconnect() {
    this.cleanup();
    this.lastSeq = 0;
    this.seenEventIds.clear();
    this.eventBacklog.clear();
    this.outboundQueue = [];
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      socket.close(1000, 'Client disconnected');
    }
    this.setStatus('offline');
  }
}

export const realtimeBus = new RealtimeBus();

export function useRealtime() {
  const [status, setStatus] = useState<RealtimeConnectionStatus>(realtimeBus.status);

  useEffect(() => {
    const unsubscribe = realtimeBus.on('connection:status', (payload) => {
      if (payload?.status) setStatus(payload.status);
    });
    setStatus(realtimeBus.status);

    const onOnline = () => realtimeBus.connect();
    const onOffline = () => realtimeBus.disconnect();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    realtimeBus.connect();

    return () => {
      unsubscribe();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const subscribe = useCallback((event: string, callback: EventCallback) => realtimeBus.on(event, callback), []);
  const joinChannel = useCallback((channelId: string) => realtimeBus.send('channel:join', { channelId }), []);
  const leaveChannel = useCallback((channelId: string) => realtimeBus.send('channel:leave', { channelId }), []);
  const startTyping = useCallback((channelId: string, userName: string) => realtimeBus.send('typing:start', { channelId, userName }), []);
  const stopTyping = useCallback((channelId: string, userName: string) => realtimeBus.send('typing:stop', { channelId, userName }), []);
  const joinMeetingRoom = useCallback((meetingId: string) => realtimeBus.send('meeting:join', { meetingId }), []);
  const leaveMeetingRoom = useCallback((meetingId: string) => realtimeBus.send('meeting:leave', { meetingId }), []);
  const sendMeetingChat = useCallback((meetingId: string, message: any) => realtimeBus.send('meeting:chat', { meetingId, data: message }), []);
  const sendMeetingReaction = useCallback((meetingId: string, emoji: string) => realtimeBus.send('meeting:reaction', { meetingId, emoji }), []);
  const sendWhiteboardStroke = useCallback((meetingId: string, stroke: any) => realtimeBus.send('meeting:whiteboard', { meetingId, data: stroke }), []);
  const sendMeetingSignal = useCallback((meetingId: string, targetUserId: string, signal: any) => realtimeBus.send('meeting:signal', { meetingId, targetUserId, signal }), []);

  return {
    status,
    subscribe,
    joinChannel,
    leaveChannel,
    startTyping,
    stopTyping,
    joinMeetingRoom,
    leaveMeetingRoom,
    sendMeetingChat,
    sendMeetingReaction,
    sendWhiteboardStroke,
    sendMeetingSignal,
  };
}
