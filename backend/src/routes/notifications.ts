import { Router } from 'express';
import { query } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { requireUuidParam } from '../middleware/validateParams';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const resDb = await query(
      `SELECT id, user_id, booking_id, train_id, event_type, title, body, metadata, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user!.userId]
    );
    const unreadCount = resDb.rows.filter((r) => !r.is_read).length;
    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const updated = await query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING id`,
      [String(req.params.id), req.user!.userId]
    );
    if (updated.rowCount === 0) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
      [req.user!.userId]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
