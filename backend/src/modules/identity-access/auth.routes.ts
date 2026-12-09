import {
  firebaseGoogleSchema,
  firebasePhoneSchema,
  guestSchema,
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  preferencesSchema,
  registerSchema,
} from '@pravaha/contracts/schemas';
import { NextFunction, Response, Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthServiceError, authService } from './auth.service';
import {
  FirebaseVerificationError,
  getFirebaseAuthStatus,
  VerifiedFirebaseGoogle,
  VerifiedFirebasePhone,
  verifyFirebaseGoogleIdToken,
  verifyFirebasePhoneIdToken,
} from './firebaseAuth';
import {
  getConfiguredSmsProvider,
  isSmsProviderConfigured,
  sendOtpSms,
} from './smsProvider';

export interface OtpDeps {
  isConfigured: () => boolean;
  getProviderName: () => string;
  sendSms: (phoneE164: string, otpCode: string) => Promise<void>;
  verifyFirebaseIdToken?: (idToken: string) => Promise<VerifiedFirebasePhone>;
  verifyFirebaseGoogleIdToken?: (idToken: string) => Promise<VerifiedFirebaseGoogle>;
  getFirebaseStatus?: () => {
    enabled: boolean;
    projectId: string;
    revocationCheckEnabled: boolean;
  };
}

function handleAuthError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof AuthServiceError) {
    res.status(err.status).json(err.payload);
    return;
  }
  if (err instanceof FirebaseVerificationError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  next(err);
}

/** Builds the identity & authentication router with injectable SMS/Firebase adapters for tests. */
export function createAuthRouter(
  otpDeps: OtpDeps = {
    isConfigured: isSmsProviderConfigured,
    getProviderName: getConfiguredSmsProvider,
    sendSms: sendOtpSms,
    verifyFirebaseIdToken: verifyFirebasePhoneIdToken,
    verifyFirebaseGoogleIdToken: verifyFirebaseGoogleIdToken,
    getFirebaseStatus: getFirebaseAuthStatus,
  }
): Router {
  const verifyFirebase = otpDeps.verifyFirebaseIdToken ?? verifyFirebasePhoneIdToken;
  const verifyFirebaseGoogle = otpDeps.verifyFirebaseGoogleIdToken ?? verifyFirebaseGoogleIdToken;
  const firebaseStatusFn = otpDeps.getFirebaseStatus ?? getFirebaseAuthStatus;
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const body = registerSchema.parse(req.body);
      const result = await authService.registerPassenger(body);
      res.status(201).json(result);
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      const result = await authService.login(body.email, body.password);
      res.json(result);
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.post('/guest', async (req, res, next) => {
    try {
      const body = guestSchema.parse(req.body ?? {});
      const result = await authService.createGuestSession(body);
      res.status(201).json(result);
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getCurrentUser(req.user!.userId);
      res.json({ user });
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.patch('/preferences', requireAuth, async (req, res, next) => {
    try {
      const body = preferencesSchema.parse(req.body);
      const user = await authService.updatePreferences(req.user!.userId, body);
      res.json({ user });
    } catch (err) {
      handleAuthError(err, res, next);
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
      const result = await authService.requestOtp(body.phone, otpDeps.isConfigured, otpDeps.sendSms);
      res.status(200).json(result);
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.post('/otp/verify', async (req, res, next) => {
    try {
      const body = otpVerifySchema.parse(req.body);
      const result = await authService.verifyOtp(body);
      res.status(200).json(result);
    } catch (err) {
      handleAuthError(err, res, next);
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

      const result = await authService.findOrCreatePhoneUserSession({
        phone: cleanedPhone,
        fullName: body.fullName,
        preferredLanguage: body.preferredLanguage,
      });

      res.status(200).json({
        ...result,
        authProvider: 'firebase',
      });
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  router.post('/firebase-google', async (req, res, next) => {
    try {
      const body = firebaseGoogleSchema.parse(req.body);
      const verified = await verifyFirebaseGoogle(body.idToken);
      const result = await authService.findOrCreateGoogleUserSession({
        email: verified.email,
        fullName: verified.fullName,
        preferredLanguage: body.preferredLanguage,
      });

      res.status(200).json({
        ...result,
        authProvider: 'firebase-google',
      });
    } catch (err) {
      handleAuthError(err, res, next);
    }
  });

  return router;
}

export default createAuthRouter();
