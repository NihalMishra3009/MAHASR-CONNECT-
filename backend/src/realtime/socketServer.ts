import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { AuthPayload, verifyAuthToken } from '../middleware/auth';
import { RealtimeEventType } from '@pravaha/contracts';

let io: SocketIOServer | null = null;

function extractHandshakeToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.trim().replace(/^Bearer\s+/i, '');
  }
  const header = socket.handshake.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function parsePositiveIntId(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    },
    transports: ['websocket', 'polling'],
  });

  // Enforce authenticated JWT on all Socket.IO connections
  io.use((socket, next) => {
    const token = extractHandshakeToken(socket);
    if (!token) {
      next(new Error('UNAUTHORIZED: Authentication token required'));
      return;
    }
    try {
      const user = verifyAuthToken(token);
      socket.data.user = user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED: Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as AuthPayload;
    // Join user & operations rooms strictly from verified JWT claims (never handshake query)
    socket.join(`user:${user.userId}`);
    if (user.role === 'OPERATIONS_ADMIN') {
      socket.join('operations');
    }

    const initialScheduleId = parsePositiveIntId(socket.handshake.query?.scheduleId);
    if (initialScheduleId !== null) {
      socket.join(`schedule:${initialScheduleId}`);
    }

    socket.on('subscribe:schedule', (id: number | string) => {
      const scheduleId = parsePositiveIntId(id);
      if (scheduleId !== null) {
        socket.join(`schedule:${scheduleId}`);
      }
    });

    socket.on('unsubscribe:schedule', (id: number | string) => {
      const scheduleId = parsePositiveIntId(id);
      if (scheduleId !== null) {
        socket.leave(`schedule:${scheduleId}`);
      }
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitScheduleEvent(
  scheduleId: number,
  eventType: RealtimeEventType,
  payload: Record<string, unknown>
): void {
  if (!io) return;
  const envelope = {
    eventType,
    scheduleId,
    timestamp: new Date().toISOString(),
    payload,
  };
  io.to(`schedule:${scheduleId}`).emit(eventType, envelope);
  io.to(`schedule:${scheduleId}`).emit('mahsr:event', envelope);
  io.to('operations').emit('mahsr:event', envelope);
}

/** Emits privileged booking/gate payloads strictly to verified OPERATIONS_ADMIN sockets. */
export function emitOperationsEvent(
  eventType: RealtimeEventType | 'OPERATIONAL_ANNOUNCEMENT',
  payload: Record<string, unknown>,
  scheduleId?: number
): void {
  if (!io) return;
  io.to('operations').emit('mahsr:event', {
    eventType,
    ...(scheduleId !== undefined ? { scheduleId } : {}),
    timestamp: new Date().toISOString(),
    payload,
  });
}

export function emitUserEvent(
  userId: string,
  eventType: RealtimeEventType | 'NOTIFICATION_CREATED' | 'BOOKING_UPDATED',
  payload: Record<string, unknown>
): void {
  if (!io) return;
  const envelope = {
    eventType,
    userId,
    timestamp: new Date().toISOString(),
    payload,
  };
  io.to(`user:${userId}`).emit(eventType, envelope);
  io.to(`user:${userId}`).emit('mahsr:event', envelope);
}
