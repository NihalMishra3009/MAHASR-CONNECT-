import { NotificationEventType } from '@pravaha/contracts';
import { PoolClient } from 'pg';
import { query, withTransaction } from '../../db/pool';
import { enqueueOutboxEvent } from '../../realtime/outbox';

export type { NotificationEventType };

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

/**
 * Inserts an idempotent passenger notification and records a post-commit transactional outbox
 * event (`NOTIFICATION_CREATED`) so no Socket.IO notification ever leaks on rolled-back writes.
 */
export async function createNotification(
  input: CreateNotificationInput,
  client?: PoolClient
): Promise<{ created: boolean; notification?: Record<string, unknown> }> {
  const execWithClient = async (txClient: PoolClient) => {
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
    const res = await txClient.query(sql, params);
    if (!res.rowCount || res.rowCount === 0) {
      return { created: false };
    }

    const notification = res.rows[0];
    await enqueueOutboxEvent(txClient, {
      aggregateType: 'COMMUNICATION',
      aggregateId: String(notification.id),
      eventType: 'NOTIFICATION_CREATED',
      targetRooms: [`user:${input.userId}`],
      payload: {
        userId: input.userId,
        notification,
      },
    });
    return { created: true, notification };
  };

  if (client) {
    return execWithClient(client);
  }
  return withTransaction(execWithClient);
}

export class NotificationService {
  /** Lists the latest 100 notifications for a passenger alongside the unread count. */
  async listUserNotifications(userId: string) {
    const resDb = await query(
      `SELECT id, user_id, booking_id, train_id, event_type, title, body, metadata, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [userId]
    );
    const unreadCount = resDb.rows.filter((r) => !r.is_read).length;
    return {
      unreadCount,
      notifications: resDb.rows.map((r) => ({
        id: r.id,
        bookingId: r.booking_id,
        trainId: r.train_id,
        eventType: r.event_type,
        title: r.title,
        body: r.body,
        metadata: r.metadata,
        isRead: r.is_read,
        createdAt: r.created_at,
      })),
    };
  }

  /** Marks a single notification owned by the user as read. */
  async markRead(notificationId: string, userId: string): Promise<boolean> {
    const updated = await query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING id`,
      [notificationId, userId]
    );
    return (updated.rowCount ?? 0) > 0;
  }

  /** Marks all unread notifications owned by the user as read. */
  async markAllRead(userId: string): Promise<void> {
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    );
  }
}

export const notificationService = new NotificationService();
