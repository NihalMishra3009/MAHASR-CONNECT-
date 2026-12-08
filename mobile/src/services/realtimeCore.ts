import { REALTIME_EVENT_CHANNEL, type RealtimeEventEnvelope } from '@pravaha/contracts';
import { io, Socket } from 'socket.io-client';

export type RealtimeEnvelope = RealtimeEventEnvelope;
export type RealtimeEventListener = (envelope: RealtimeEnvelope) => void;
export type RealtimeConnectionListener = (connected: boolean) => void;

export class RealtimeClientCore {
  private socket: Socket | null = null;
  private listeners = new Set<RealtimeEventListener>();
  private connectionListeners = new Set<RealtimeConnectionListener>();
  private subscribedSchedules = new Set<number>();
  private subscribedRuns = new Set<number>();
  private currentToken: string | null = null;
  private isConnected = false;
  private lastEventSeq = 0;

  constructor(private readonly getBaseUrl: () => string) {}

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
    this.socket = io(this.getBaseUrl(), {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
      auth: { token },
    });

    this.socket.on('connect', () => {
      this.isConnected = true;
      if (__DEV__) {
        console.log(
          `[MobileDiag:Socket] connected base=${this.getBaseUrl()} schedules=${Array.from(this.subscribedSchedules).join(',')} runs=${Array.from(this.subscribedRuns).join(',')}`
        );
      }
      this.connectionListeners.forEach((cb) => cb(true));
      this.subscribedSchedules.forEach((sid) => {
        this.socket?.emit('subscribe:schedule', sid);
      });
      this.subscribedRuns.forEach((rid) => {
        this.socket?.emit('subscribe:run', rid);
      });
    });

    this.socket.on('connect_error', (err) => {
      this.isConnected = false;
      if (__DEV__) {
        console.log(`[MobileDiag:Socket] connect_error msg=${err?.message ?? 'unknown'}`);
      }
      this.connectionListeners.forEach((cb) => cb(false));
    });

    this.socket.on('disconnect', (reason) => {
      this.isConnected = false;
      if (__DEV__) {
        console.log(`[MobileDiag:Socket] disconnected reason=${reason}`);
      }
      this.connectionListeners.forEach((cb) => cb(false));
    });

    this.socket.on(REALTIME_EVENT_CHANNEL, (envelope: RealtimeEnvelope) => {
      if (typeof envelope.eventSeq === 'number' && envelope.eventSeq > this.lastEventSeq) {
        this.lastEventSeq = envelope.eventSeq;
      }
      if (__DEV__ && (envelope.eventType === 'SIMULATION_CLOCK_UPDATED' || envelope.eventType === 'TRAIN_POSITION_UPDATED')) {
        const clk = envelope.payload?.clock as { environment?: string; version?: number; simMinutesSinceMidnight?: number; speedMultiplier?: number; isRunning?: boolean } | undefined;
        const sim = envelope.payload?.simulation as { trainRunId?: number; runDate?: string; elapsedSimMinutes?: number; speedMultiplier?: number; isRunning?: boolean } | undefined;
        console.log(
          `[MobileDiag:SocketEvt] type=${envelope.eventType} sched=${envelope.scheduleId ?? '-'} run=${sim?.trainRunId ?? envelope.trainRunId ?? '-'} date=${sim?.runDate ?? envelope.runDate ?? '-'} clkVer=${clk?.version ?? '-'} clkMin=${clk?.simMinutesSinceMidnight ?? '-'} simElapsed=${sim?.elapsedSimMinutes ?? '-'} speed=${clk?.speedMultiplier ?? sim?.speedMultiplier ?? '-'}x`
        );
      }
      this.listeners.forEach((cb) => cb(envelope));
    });
  }

  disconnect() {
    this.currentToken = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.isConnected = false;
    this.connectionListeners.forEach((cb) => cb(false));
  }

  subscribeSchedule(scheduleId: number) {
    const already = this.subscribedSchedules.has(scheduleId);
    this.subscribedSchedules.add(scheduleId);
    if (!already && this.socket?.connected) {
      this.socket.emit('subscribe:schedule', scheduleId);
    }
  }

  subscribeRun(trainRunId: number) {
    const already = this.subscribedRuns.has(trainRunId);
    this.subscribedRuns.add(trainRunId);
    if (!already && this.socket?.connected) {
      this.socket.emit('subscribe:run', trainRunId);
    }
  }

  unsubscribeSchedule(scheduleId: number) {
    this.subscribedSchedules.delete(scheduleId);
    if (this.socket?.connected) {
      this.socket.emit('unsubscribe:schedule', scheduleId);
    }
  }

  unsubscribeRun(trainRunId: number) {
    this.subscribedRuns.delete(trainRunId);
    if (this.socket?.connected) {
      this.socket.emit('unsubscribe:run', trainRunId);
    }
  }

  addEventListener(cb: RealtimeEventListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  addConnectionListener(cb: RealtimeConnectionListener): () => void {
    this.connectionListeners.add(cb);
    cb(this.isConnected);
    return () => {
      this.connectionListeners.delete(cb);
    };
  }

  getLastEventSeq(): number {
    return this.lastEventSeq;
  }

  advanceEventSeq(seq: number) {
    if (seq > this.lastEventSeq) {
      this.lastEventSeq = seq;
    }
  }

  getConnected(): boolean {
    return this.isConnected;
  }
}
