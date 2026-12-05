import { PoolClient } from 'pg';
import { query } from '../db/pool';
import { emitUserEvent } from '../realtime/socketServer';

export type NotificationEventType =
  | 'DEPARTURE_REMINDER'
  | 'BOARDING_STARTED'
  | 'PASSENGER_BOARDED'
  | 'PLATFORM_CHANGED'
  | 'TRAIN_DELAYED'
  | 'DESTINATION_APPROACHING'
  | 'JOURNEY_COMPLETED'
  | 'BOOKING_CONFIRMED';

export interface CreateNotificationInput {
  userId: string;
  bookingId?: string | null;
  trainId?: number | null;
  eventType: NotificationEventType;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  dedupeKey: string;
}

export async function createNotification(
  input: CreateNotificationInput,
  client?: PoolClient
): Promise<{ created: boolean; notification?: Record<string, unknown> }> {
  const sql = `INSERT INTO notifications (
      user_id, booking_id, train_id, event_type, title, body, metadata, dedupe_key
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (user_id, dedupe_key) DO NOTHING
    RETURNING id, user_id, booking_id, train_id, event_type, title, body, metadata, is_read, dedupe_key, created_at`;
  const params = [
    input.userId,
    input.bookingId ?? null,
    input.trainId ?? null,
    input.eventType,
    input.title,
    input.body,
    JSON.stringify(input.metadata ?? {}),
    input.dedupeKey,
  ];
  const res = client ? await client.query(sql, params) : await query(sql, params);

  if (!res.rowCount || res.rowCount === 0) {
    return { created: false };
  }

  const notification = res.rows[0];
  emitUserEvent(input.userId, 'NOTIFICATION_CREATED', { notification });
  return { created: true, notification };
}
