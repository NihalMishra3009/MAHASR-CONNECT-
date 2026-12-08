import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { query } from '../db/pool';
import { requireAuth, signAuthToken } from '../middleware/auth';
import {
  FirebaseVerificationError,
  getFirebaseAuthStatus,
  VerifiedFirebasePhone,
  verifyFirebasePhoneIdToken,
} from '../services/firebaseAuth';
import {
  getConfiguredSmsProvider,
  isSmsProviderConfigured,
  sendOtpSms,
} from '../services/smsProvider';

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
    phoneVerified: Boolean(row.phone_verified),
    fullName: row.full_name,
    isGuest: row.is_guest,
    role: row.role,
    preferredLanguage: row.preferred_language,
    notificationPrefs: row.notification_prefs,
    accessibilityPrefs: row.accessibility_prefs,
    createdAt: row.created_at,
  };
}

const OTP_EXPIRY_SECONDS = 300;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_RATE_LIMIT_WINDOW_MINUTES = 15;
const OTP_RATE_LIMIT_MAX_REQUESTS = 5;
const OTP_MAX_ATTEMPTS = 5;

function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  if (!/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    return null;
  }
  if (cleaned.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function hashOtpCode(phoneE164: string, otp: string): string {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${phoneE164}:${otp}`)
    .digest('hex');
}

const otpRequestSchema = z.object({
  phone: z.string().min(8).max(24),
});

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(24),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  fullName: z.string().min(2).max(120).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'gu', 'mr']).optional(),
});

const firebasePhoneSchema = z.object({
  idToken: z.string().min(20),
  fullName: z.string().min(2).max(120).optional(),
  preferredLanguage: z.enum(['en', 'hi', 'gu', 'mr']).optional(),
});

async function findOrCreatePhoneUserSession(params: {
  phone: string;
  fullName?: string;
  preferredLanguage?: 'en' | 'hi' | 'gu' | 'mr';
}) {
  const { phone, fullName, preferredLanguage } = params;
  const existing = await query(
    `SELECT id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at
     FROM users
     WHERE is_guest = FALSE AND REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', '') = $1
     LIMIT 1`,
    [phone]
  );

  let userRow: Record<string, unknown>;
  if (existing.rowCount && existing.rowCount > 0) {
    const updated = await query(
      `UPDATE users
       SET phone = $2, phone_verified = TRUE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [existing.rows[0].id, phone]
    );
    userRow = updated.rows[0];
  } else {
    const created = await query(
      `INSERT INTO users (phone, phone_verified, full_name, is_guest, role, preferred_language)
       VALUES ($1, TRUE, $2, FALSE, 'PASSENGER', $3)
       RETURNING id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [phone, fullName?.trim() || 'MAHSR Passenger', preferredLanguage ?? 'en']
    );
    userRow = created.rows[0];
  }

  const user = serializeUser(userRow);
  const token = signAuthToken({
    userId: user.id as string,
    role: (user.role as 'PASSENGER' | 'OPERATIONS_ADMIN') || 'PASSENGER',
    isGuest: false,
  });

  return { token, user };
}

export interface OtpDeps {
  isConfigured: () => boolean;
  getProviderName: () => string;
  sendSms: (phoneE164: string, otpCode: string) => Promise<void>;
  verifyFirebaseIdToken?: (idToken: string) => Promise<VerifiedFirebasePhone>;
  getFirebaseStatus?: () => {
    enabled: boolean;
    projectId: string;
    revocationCheckEnabled: boolean;
  };
}

export function createAuthRouter(
  otpDeps: OtpDeps = {
    isConfigured: isSmsProviderConfigured,
    getProviderName: getConfiguredSmsProvider,
    sendSms: sendOtpSms,
    verifyFirebaseIdToken: verifyFirebasePhoneIdToken,
    getFirebaseStatus: getFirebaseAuthStatus,
  }
): Router {
  const verifyFirebase = otpDeps.verifyFirebaseIdToken ?? verifyFirebasePhoneIdToken;
  const firebaseStatusFn = otpDeps.getFirebaseStatus ?? getFirebaseAuthStatus;
  const router = Router();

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
       RETURNING id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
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
      `SELECT id, email, phone, phone_verified, password_hash, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at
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
       RETURNING id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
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
      `SELECT id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at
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
    const current = await query<{
      full_name: string;
      phone: string | null;
      phone_verified: boolean;
      preferred_language: string;
      notification_prefs: Record<string, unknown>;
      accessibility_prefs: Record<string, unknown>;
    }>(
      `SELECT full_name, phone, phone_verified, preferred_language, notification_prefs, accessibility_prefs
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

    const nextPhone =
      body.phone !== undefined ? (body.phone.trim().length > 0 ? body.phone.trim() : null) : row.phone;
    const prevComparable = row.phone ? normalizePhoneE164(row.phone) ?? row.phone.trim() : null;
    const nextComparable = nextPhone ? normalizePhoneE164(nextPhone) ?? nextPhone : null;
    const phoneChanged = body.phone !== undefined && nextComparable !== prevComparable;
    const nextPhoneVerified = phoneChanged ? false : Boolean(row.phone_verified);

    const updated = await query(
      `UPDATE users
       SET full_name = $2,
           phone = $3,
           phone_verified = $4,
           preferred_language = $5,
           notification_prefs = $6,
           accessibility_prefs = $7,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, phone, phone_verified, full_name, is_guest, role, preferred_language, notification_prefs, accessibility_prefs, created_at`,
      [
        req.user!.userId,
        body.fullName?.trim() ?? row.full_name,
        nextPhone,
        nextPhoneVerified,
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

router.get('/otp/status', (_req, res) => {
  res.json({
    smsConfigured: otpDeps.isConfigured(),
    provider: otpDeps.getProviderName(),
  });
});

router.post('/otp/request', async (req, res, next) => {
  try {
    const body = otpRequestSchema.parse(req.body);
    const phone = normalizePhoneE164(body.phone);
    if (!phone) {
      res.status(400).json({
        error: 'Enter a valid mobile number with country code (e.g. +919876543210).',
        code: 'INVALID_PHONE_NUMBER',
      });
      return;
    }

    if (!otpDeps.isConfigured()) {
      res.status(503).json({
        error:
          'SMS OTP service is not configured on the server. Configure TWILIO_* or MSG91_* credentials to enable mobile verification.',
        code: 'SMS_PROVIDER_NOT_CONFIGURED',
      });
      return;
    }

    const latestRes = await query<{ created_at: Date }>(
      `SELECT created_at
       FROM otp_challenges
       WHERE phone = $1 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [phone]
    );
    if (latestRes.rowCount && latestRes.rowCount > 0) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(latestRes.rows[0].created_at).getTime()) / 1000
      );
      if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
        res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting a new OTP.`,
          code: 'OTP_RESEND_COOLDOWN',
          retryAfterSeconds,
        });
        return;
      }
    }

    const windowRes = await query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM otp_challenges
       WHERE phone = $1 AND created_at > NOW() - INTERVAL '${OTP_RATE_LIMIT_WINDOW_MINUTES} minutes'`,
      [phone]
    );
    if (parseInt(windowRes.rows[0].count, 10) >= OTP_RATE_LIMIT_MAX_REQUESTS) {
      res.status(429).json({
        error: 'Too many OTP requests for this number. Please try again in 15 minutes.',
        code: 'OTP_RATE_LIMITED',
      });
      return;
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtpCode(phone, otpCode);

    await query(
      `UPDATE otp_challenges
       SET consumed_at = NOW()
       WHERE phone = $1 AND consumed_at IS NULL`,
      [phone]
    );

    const inserted = await query<{ id: string }>(
      `INSERT INTO otp_challenges (phone, otp_hash, expires_at, max_attempts)
       VALUES ($1, $2, NOW() + INTERVAL '${OTP_EXPIRY_SECONDS} seconds', $3)
       RETURNING id`,
      [phone, otpHash, OTP_MAX_ATTEMPTS]
    );

    try {
      await otpDeps.sendSms(phone, otpCode);
    } catch (smsErr) {
      await query('DELETE FROM otp_challenges WHERE id = $1', [inserted.rows[0].id]);
      res.status(502).json({
        error: (smsErr as Error).message || 'Failed to dispatch verification SMS.',
        code: 'SMS_DELIVERY_FAILED',
      });
      return;
    }

    res.status(200).json({
      sent: true,
      expiresInSeconds: OTP_EXPIRY_SECONDS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/otp/verify', async (req, res, next) => {
  try {
    const body = otpVerifySchema.parse(req.body);
    const phone = normalizePhoneE164(body.phone);
    if (!phone) {
      res.status(400).json({
        error: 'Enter a valid mobile number with country code.',
        code: 'INVALID_PHONE_NUMBER',
      });
      return;
    }

    const challengeRes = await query<{
      id: string;
      otp_hash: string;
      expires_at: Date;
      attempts: number;
      max_attempts: number;
    }>(
      `SELECT id, otp_hash, expires_at, attempts, max_attempts
       FROM otp_challenges
       WHERE phone = $1 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [phone]
    );

    if (!challengeRes.rowCount || challengeRes.rowCount === 0) {
      res.status(400).json({
        error: 'No active OTP challenge found. Request a new code.',
        code: 'OTP_NOT_FOUND',
      });
      return;
    }

    const challenge = challengeRes.rows[0];
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      res.status(400).json({
        error: 'Verification code has expired. Please request a new code.',
        code: 'OTP_EXPIRED',
      });
      return;
    }

    if (challenge.attempts >= challenge.max_attempts) {
      res.status(429).json({
        error: 'Too many incorrect attempts. Please request a new code.',
        code: 'OTP_MAX_ATTEMPTS',
      });
      return;
    }

    const expectedBuf = Buffer.from(challenge.otp_hash, 'hex');
    const providedBuf = Buffer.from(hashOtpCode(phone, body.otp), 'hex');
    const matched =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!matched) {
      const nextAttempts = challenge.attempts + 1;
      await query('UPDATE otp_challenges SET attempts = $2 WHERE id = $1', [
        challenge.id,
        nextAttempts,
      ]);
      const remainingAttempts = Math.max(0, challenge.max_attempts - nextAttempts);
      if (remainingAttempts === 0) {
        res.status(429).json({
          error: 'Too many incorrect attempts. Please request a new code.',
          code: 'OTP_MAX_ATTEMPTS',
        });
        return;
      }
      res.status(401).json({
        error: 'Invalid verification code.',
        code: 'OTP_INVALID',
        remainingAttempts,
      });
      return;
    }

    await query('UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1', [
      challenge.id,
    ]);

    const { token, user } = await findOrCreatePhoneUserSession({
      phone,
      fullName: body.fullName,
      preferredLanguage: body.preferredLanguage,
    });
    res.status(200).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.get('/firebase/status', (_req, res) => {
  res.json(firebaseStatusFn());
});

router.post('/firebase-phone', async (req, res, next) => {
  try {
    const body = firebasePhoneSchema.parse(req.body);
    const verified = await verifyFirebase(body.idToken);
    const cleanedPhone = verified.phoneNumber.replace(/[\s()-]/g, '').trim();

    if (!/^\+[1-9]\d{6,14}$/.test(cleanedPhone)) {
      res.status(400).json({
        error: 'Verified Firebase phone number is not in valid E.164 format.',
        code: 'INVALID_PHONE_NUMBER',
      });
      return;
    }

    const { token, user } = await findOrCreatePhoneUserSession({
      phone: cleanedPhone,
      fullName: body.fullName,
      preferredLanguage: body.preferredLanguage,
    });

    res.status(200).json({
      token,
      user,
      authProvider: 'firebase',
    });
  } catch (err) {
    if (err instanceof FirebaseVerificationError) {
      res.status(err.status).json({
        error: err.message,
        code: err.code,
      });
      return;
    }
    next(err);
  }
});

  return router;
}

export default createAuthRouter();
