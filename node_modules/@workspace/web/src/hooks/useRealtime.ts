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
  private outboundQueue: string[] = [];
  public status: RealtimeConnectionStatus = navigator.onLine ? 'reconnecting' : 'offline';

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

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}&lastSeq=${this.lastSeq}`;

      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        while (this.outboundQueue.length && this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send(this.outboundQueue.shift()!);
        }

        this.pingInterval = setInterval(() => {
          if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      this.socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'pong') return;

          if (typeof payload.seq === 'number' && payload.seq > this.lastSeq) {
            this.lastSeq = payload.seq;
          } else if (typeof payload.latestSeq === 'number' && payload.latestSeq > this.lastSeq && this.lastSeq === 0) {
            this.lastSeq = payload.latestSeq;
          }

          if (payload.eventId) {
            if (this.seenEventIds.has(payload.eventId)) return;
            this.seenEventIds.add(payload.eventId);
            if (this.seenEventIds.size > 500) {
              const first = this.seenEventIds.values().next().value;
              if (first) this.seenEventIds.delete(first);
            }
          }

          this.emit(payload.type, payload.data ?? payload);
        } catch (err) {
          console.error('Failed to parse realtime payload:', err);
        }
      };

      this.socket.onclose = () => {
        this.cleanup();
        this.setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        if (localStorage.getItem('auth_token') && navigator.onLine) {
          const delay = Math.min(15000, 1200 * Math.pow(1.6, this.reconnectAttempts));
          this.reconnectAttempts += 1;
          this.reconnectTimer = setTimeout(() => this.connect(), delay);
        }
      };

      this.socket.onerror = () => {
        this.socket?.close();
      };
    } catch (err) {
      console.error('WebSocket connection error:', err);
    }
  }

  private setStatus(next: RealtimeConnectionStatus) {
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
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  emit(event: string, data: any) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (err) {
          console.error(`Error in event listener for ${event}:`, err);
        }
      });
    }
  }

  cleanup() {
    if (this.pingInterval) clearInterval(this.pingInterval);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.pingInterval = null;
    this.reconnectTimer = null;
  }

  disconnect() {
    this.cleanup();
    this.lastSeq = 0;
    this.seenEventIds.clear();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.setStatus('offline');
  }
}

export const realtimeBus = new RealtimeBus();

export function useRealtime() {
  const [status, setStatus] = useState<RealtimeConnectionStatus>(realtimeBus.status);

  useEffect(() => {
    realtimeBus.connect();
    const unsub = realtimeBus.on('connection:status', (payload) => {
      if (payload?.status) setStatus(payload.status);
    });
    const onOnline = () => realtimeBus.connect();
    const onOffline = () => realtimeBus.disconnect();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      unsub();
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
