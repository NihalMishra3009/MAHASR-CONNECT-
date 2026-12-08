import type { OperationsEventType } from './enums.js';

export type SocketInboundEventType = OperationsEventType | 'NOTIFICATION_CREATED' | 'BOOKING_UPDATED';

export interface RealtimeEventEnvelope<T extends string = SocketInboundEventType | string> {
  eventType: T;
  scheduleId?: number;
  userId?: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

export const REALTIME_EVENT_CHANNEL = 'mahsr:event' as const;

export const OPERATIONS_REALTIME_EVENTS: readonly OperationsEventType[] = [
  'TRAIN_POSITION_UPDATED',
  'TRAIN_DELAYED',
  'PLATFORM_CHANGED',
  'BOARDING_STARTED',
  'PASSENGER_BOARDED',
  'DESTINATION_APPROACHING',
  'JOURNEY_COMPLETED',
  'OPERATIONAL_ANNOUNCEMENT',
] as const;

export interface ServerToClientEvents {
  'mahsr:event': (envelope: RealtimeEventEnvelope) => void;
  TRAIN_POSITION_UPDATED: (envelope: RealtimeEventEnvelope<'TRAIN_POSITION_UPDATED'>) => void;
  TRAIN_DELAYED: (envelope: RealtimeEventEnvelope<'TRAIN_DELAYED'>) => void;
  PLATFORM_CHANGED: (envelope: RealtimeEventEnvelope<'PLATFORM_CHANGED'>) => void;
  BOARDING_STARTED: (envelope: RealtimeEventEnvelope<'BOARDING_STARTED'>) => void;
  PASSENGER_BOARDED: (envelope: RealtimeEventEnvelope<'PASSENGER_BOARDED'>) => void;
  DESTINATION_APPROACHING: (envelope: RealtimeEventEnvelope<'DESTINATION_APPROACHING'>) => void;
  JOURNEY_COMPLETED: (envelope: RealtimeEventEnvelope<'JOURNEY_COMPLETED'>) => void;
  NOTIFICATION_CREATED: (envelope: RealtimeEventEnvelope<'NOTIFICATION_CREATED'>) => void;
  BOOKING_UPDATED: (envelope: RealtimeEventEnvelope<'BOOKING_UPDATED'>) => void;
}

export interface ClientToServerEvents {
  'subscribe:schedule': (scheduleId: number | string) => void;
  'unsubscribe:schedule': (scheduleId: number | string) => void;
}
