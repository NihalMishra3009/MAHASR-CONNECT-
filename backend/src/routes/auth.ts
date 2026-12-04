import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, signAuthToken } from '../middleware/auth';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(20).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'gu', 'mr']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const guestSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'gu', 'mr']).optional(),
});

const preferencesSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'gu', 'mr']).optional(),
  notificationPrefs: z
    .object({
      departureReminder: z.boolean(),
      boardingAlerts: z.boolean(),
      platformChanges: z.boolean(),
      delayAlerts: z.boolean(),
      arrivalAlerts: z.boolean(),
    })
    .partial()
    .optional(),
  accessibilityPrefs: z
    .object({
      wheelchairAssistance: z.boolean(),
      stepFreeRouteOnly: z.boolean(),
      visualHighContrast: z.boolean(),
      audioGuidance: z.boolean(),
    })
    .partial()
    .optional(),
});

function serializeUser(row: Record<string, unknown>) {
  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    fullName: row.full_name,
    isGuest: row.is_guest,
    role: row.role,
    preferredLanguage: row.preferred_language,
    notificationPrefs: row.notification_prefs,
    accessibilityPrefs: row.accessibility_prefs,
    createdAt: row.created_at,
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const hash = await bcrypt.hash(body.password, 10);
    const created = await query(
      `INSERT INTO users (email, phone, password_hash, full_name, is_guest, role, preferred_language)
       VALUES ($1, $2, $3, $4, FALSE, 'PASSENGER', $5)
       RETURNING id, email, phone, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [email, body.phone ?? null, hash, body.fullName.trim(), body.preferredLanguage ?? 'en']
    );

    const user = serializeUser(created.rows[0]);
    const token = signAuthToken({
      userId: user.id as string,
      role: 'PASSENGER',
      isGuest: false,
    });
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const found = await query(
      `SELECT id, email, phone, password_hash, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at
       FROM users WHERE email = $1`,
      [email]
    );

    if (found.rowCount === 0) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const row = found.rows[0];
    const ok = await bcrypt.compare(body.password, String(row.password_hash || ''));
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user = serializeUser(row);
    const token = signAuthToken({
      userId: user.id as string,
      role: row.role as 'PASSENGER' | 'OPERATIONS_ADMIN',
      isGuest: Boolean(row.is_guest),
    });
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/guest', async (req, res, next) => {
  try {
    const body = guestSchema.parse(req.body ?? {});
    const created = await query(
      `INSERT INTO users (full_name, is_guest, role, preferred_language)
       VALUES ($1, TRUE, 'PASSENGER', $2)
       RETURNING id, email, phone, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [body.fullName?.trim() || 'Guest Passenger', body.preferredLanguage ?? 'en']
    );
    const user = serializeUser(created.rows[0]);
    const token = signAuthToken({
      userId: user.id as string,
      role: 'PASSENGER',
      isGuest: true,
    });
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const found = await query(
      `SELECT id, email, phone, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at
       FROM users WHERE id = $1`,
      [req.user!.userId]
    );
    if (found.rowCount === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: serializeUser(found.rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const body = preferencesSchema.parse(req.body);
    const current = await query(
      `SELECT full_name, phone, preferred_language, notification_prefs, accessibility_prefs
       FROM users WHERE id = $1`,
      [req.user!.userId]
    );
    if (current.rowCount === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const row = current.rows[0];
    const nextNotif = { ...(row.notification_prefs as object), ...(body.notificationPrefs ?? {}) };
    const nextAccess = { ...(row.accessibility_prefs as object), ...(body.accessibilityPrefs ?? {}) };

    const updated = await query(
      `UPDATE users
       SET full_name = $2,
           phone = $3,
           preferred_language = $4,
           notification_prefs = $5,
           accessibility_prefs = $6,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, phone, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [
        req.user!.userId,
        body.fullName?.trim() ?? row.full_name,
        body.phone !== undefined ? body.phone : row.phone,
        body.preferredLanguage ?? row.preferred_language,
        JSON.stringify(nextNotif),
        JSON.stringify(nextAccess),
      ]
    );
    res.json({ user: serializeUser(updated.rows[0]) });
  } catch (err) {
    next(err);
  }
});

export default router;
