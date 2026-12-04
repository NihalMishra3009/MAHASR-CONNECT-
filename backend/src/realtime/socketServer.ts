import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { RealtimeEventType } from '../types/domain';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket: Socket) => {
    const { userId, scheduleId, role } = socket.handshake.query;

    if (typeof userId === 'string' && userId.length > 0) {
      socket.join(`user:${userId}`);
    }
    if (typeof scheduleId === 'string' && scheduleId.length > 0) {
      socket.join(`schedule:${scheduleId}`);
    }
    if (role === 'OPERATIONS_ADMIN') {
      socket.join('operations');
    }

    socket.on('subscribe:schedule', (id: number | string) => {
      socket.join(`schedule:${id}`);
    });

    socket.on('unsubscribe:schedule', (id: number | string) => {
      socket.leave(`schedule:${id}`);
    });

    socket.on('subscribe:user', (id: string) => {
      if (id) socket.join(`user:${id}`);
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
