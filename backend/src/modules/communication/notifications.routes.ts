import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireUuidParam } from '../../middleware/validateParams';
import { notificationService } from './notification.service';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await notificationService.listUserNotifications(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const found = await notificationService.markRead(String(req.params.id), req.user!.userId);
    if (!found) {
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
    await notificationService.markAllRead(req.user!.userId);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
