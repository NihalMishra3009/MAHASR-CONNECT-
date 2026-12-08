import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../config/api';

export interface RealtimeEnvelope {
  eventType: string;
  scheduleId?: number;
  userId?: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

type EventListener = (envelope: RealtimeEnvelope) => void;
type ConnectionListener = (connected: boolean) => void;

class RealtimeClient {
  private socket: Socket | null = null;
  private listeners = new Set<EventListener>();
  private connectionListeners = new Set<ConnectionListener>();
  private subscribedSchedules = new Set<number>();
  private currentToken: string | null = null;
  private isConnected = false;

  connect(token: string | null) {
    if (!token) {
      this.disconnect();
      return;
    }

    if (this.socket && this.currentToken === token) {
      return;
    }
    if (this.socket) {
      this.disconnect();
    }

    this.currentToken = token;
    this.socket = io(API_BASE_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
      auth: { token },
    });

    this.socket.on('connect', () => {
      this.isConnected = true;
      this.connectionListeners.forEach((cb) => cb(true));
      this.subscribedSchedules.forEach((sid) => {
        this.socket?.emit('subscribe:schedule', sid);
      });
    });

    this.socket.on('connect_error', () => {
      this.isConnected = false;
      this.connectionListeners.forEach((cb) => cb(false));
    });

    this.socket.on('disconnect', () => {
      this.isConnected = false;
      this.connectionListeners.forEach((cb) => cb(false));
    });

    this.socket.on('mahsr:event', (envelope: RealtimeEnvelope) => {
      this.listeners.forEach((cb) => cb(envelope));
    });
  }

  disconnect() {
    this.currentToken = null;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.isConnected = false;
    this.connectionListeners.forEach((cb) => cb(false));
  }

  subscribeSchedule(scheduleId: number) {
    this.subscribedSchedules.add(scheduleId);
    if (this.socket?.connected) {
      this.socket.emit('subscribe:schedule', scheduleId);
    }
  }

  unsubscribeSchedule(scheduleId: number) {
    this.subscribedSchedules.delete(scheduleId);
    if (this.socket?.connected) {
      this.socket.emit('unsubscribe:schedule', scheduleId);
    }
  }

  addEventListener(cb: EventListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  addConnectionListener(cb: ConnectionListener): () => void {
    this.connectionListeners.add(cb);
    cb(this.isConnected);
    return () => {
      this.connectionListeners.delete(cb);
    };
  }

  getConnected(): boolean {
    return this.isConnected;
  }
}

export const realtimeClient = new RealtimeClient();
