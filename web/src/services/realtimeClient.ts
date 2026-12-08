import { io, Socket } from 'socket.io-client';
import { ENV } from '../config/env';

export interface RealtimeEventEnvelope {
  eventType: string;
  scheduleId?: number;
  userId?: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

type EventHandler = (envelope: RealtimeEventEnvelope) => void;
type StatusHandler = (connected: boolean) => void;

class OperationsRealtimeClient {
  private socket: Socket | null = null;
  private eventHandlers = new Set<EventHandler>();
  private statusHandlers = new Set<StatusHandler>();
  private recentEventKeys = new Set<string>();
  private connected = false;
  private activeToken: string | null = null;

  connect(token: string) {
    if (!token) return;
    if (this.socket && this.activeToken === token) return;
    if (this.socket) {
      this.disconnect();
    }
    this.activeToken = token;

    this.socket = io(ENV.wsUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 6000,
      auth: {
        token,
      },
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.statusHandlers.forEach((h) => h(true));
    });

    this.socket.on('connect_error', () => {
      this.connected = false;
      this.statusHandlers.forEach((h) => h(false));
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
      this.statusHandlers.forEach((h) => h(false));
    });

    this.socket.on('mahsr:event', (envelope: RealtimeEventEnvelope) => {
      if (!envelope || !envelope.eventType) return;
      // Duplicate event guard within short window
      const dedupeId = `${envelope.eventType}:${envelope.scheduleId ?? ''}:${envelope.timestamp}`;
      if (this.recentEventKeys.has(dedupeId)) return;
      this.recentEventKeys.add(dedupeId);
      if (this.recentEventKeys.size > 200) {
        const first = this.recentEventKeys.values().next().value;
        if (first) this.recentEventKeys.delete(first);
      }

      this.eventHandlers.forEach((h) => h(envelope));
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
    this.statusHandlers.forEach((h) => h(false));
  }

  onEvent(handler: EventHandler): () => void {
    this.eventHandlers.add(handler);
    return () => {
      this.eventHandlers.delete(handler);
    };
  }

  onStatusChange(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.connected);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  isConnected() {
    return this.connected;
  }
}

export const opsRealtime = new OperationsRealtimeClient();
