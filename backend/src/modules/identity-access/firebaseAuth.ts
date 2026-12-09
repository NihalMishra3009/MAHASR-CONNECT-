import fs from 'node:fs';
import path from 'node:path';
import { App, cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { Auth, DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { env } from '../../config/env';

export interface VerifiedFirebasePhone {
  uid: string;
  phoneNumber: string;
  signInProvider: string;
}

export interface VerifiedFirebaseGoogle {
  uid: string;
  email: string;
  fullName: string;
  signInProvider: string;
}

export class FirebaseVerificationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'FirebaseVerificationError';
    this.status = status;
    this.code = code;
  }
}

interface FirebaseRuntime {
  app: App;
  auth: Auth;
  projectId: string;
  revocationCheckEnabled: boolean;
}

let cachedRuntime: FirebaseRuntime | null = null;

function resolveServiceAccount(): ServiceAccount | null {
  if (env.firebaseServiceAccountJson.trim()) {
    try {
      return JSON.parse(env.firebaseServiceAccountJson) as ServiceAccount;
    } catch {
      throw new FirebaseVerificationError(
        'Invalid FIREBASE_SERVICE_ACCOUNT_JSON configuration on server.',
        500,
        'FIREBASE_ADMIN_CONFIG_ERROR'
      );
    }
  }

  const configuredPath = env.firebaseServiceAccountPath.trim();
  if (configuredPath) {
    const resolvedPath = path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(__dirname, '../../..', configuredPath);
    if (!fs.existsSync(resolvedPath)) {
      throw new FirebaseVerificationError(
        'Configured Firebase service account file was not found on server.',
        500,
        'FIREBASE_ADMIN_CONFIG_ERROR'
      );
    }
    try {
      const raw = fs.readFileSync(resolvedPath, 'utf8');
      return JSON.parse(raw) as ServiceAccount;
    } catch {
      throw new FirebaseVerificationError(
        'Failed to parse configured Firebase service account file on server.',
        500,
        'FIREBASE_ADMIN_CONFIG_ERROR'
      );
    }
  }

  return null;
}

function getFirebaseRuntime(): FirebaseRuntime {
  if (cachedRuntime) {
    return cachedRuntime;
  }

  const projectId = env.firebaseProjectId.trim();
  if (!projectId) {
    throw new FirebaseVerificationError(
      'Firebase project ID is not configured on the server.',
      503,
      'FIREBASE_NOT_CONFIGURED'
    );
  }

  const serviceAccount = resolveServiceAccount();
  const appName = 'mahsr-connect-firebase-auth';
  const existing = getApps().find((a) => a.name === appName);

  const app =
    existing ??
    initializeApp(
      serviceAccount
        ? {
            credential: cert(serviceAccount),
            projectId: serviceAccount.projectId || projectId,
          }
        : {
            projectId,
          },
      appName
    );

  cachedRuntime = {
    app,
    auth: getAuth(app),
    projectId: serviceAccount?.projectId || projectId,
    revocationCheckEnabled: Boolean(serviceAccount),
  };
  return cachedRuntime;
}

/** Reports Firebase phone verification configuration status without failing on unconfigured env. */
export function getFirebaseAuthStatus(): {
  enabled: boolean;
  projectId: string;
  revocationCheckEnabled: boolean;
} {
  try {
    const runtime = getFirebaseRuntime();
    return {
      enabled: true,
      projectId: runtime.projectId,
      revocationCheckEnabled: runtime.revocationCheckEnabled,
    };
  } catch {
    return {
      enabled: Boolean(env.firebaseProjectId.trim()),
      projectId: env.firebaseProjectId.trim(),
      revocationCheckEnabled: false,
    };
  }
}

function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return '';
}

/** Verifies a Firebase Phone Auth ID token via firebase-admin. */
export async function verifyFirebasePhoneIdToken(
  idToken: string
): Promise<VerifiedFirebasePhone> {
  const runtime = getFirebaseRuntime();

  let decoded: DecodedIdToken;
  try {
    decoded = await runtime.auth.verifyIdToken(idToken, runtime.revocationCheckEnabled);
  } catch (err) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'auth/id-token-expired') {
      throw new FirebaseVerificationError(
        'Firebase authentication session expired. Please verify your phone number again.',
        401,
        'FIREBASE_TOKEN_EXPIRED'
      );
    }
    if (code === 'auth/id-token-revoked') {
      throw new FirebaseVerificationError(
        'Firebase authentication token has been revoked. Please sign in again.',
        401,
        'FIREBASE_TOKEN_REVOKED'
      );
    }
    throw new FirebaseVerificationError(
      'Invalid or unverifiable Firebase authentication token.',
      401,
      'FIREBASE_TOKEN_INVALID'
    );
  }

  const signInProvider = decoded.firebase?.sign_in_provider ?? '';
  if (signInProvider !== 'phone') {
    throw new FirebaseVerificationError(
      'Firebase token must originate from Phone Authentication.',
      401,
      'FIREBASE_PHONE_PROVIDER_REQUIRED'
    );
  }

  const phoneNumber = typeof decoded.phone_number === 'string' ? decoded.phone_number.trim() : '';
  if (!phoneNumber) {
    throw new FirebaseVerificationError(
      'Verified Firebase token does not contain a phone number.',
      401,
      'FIREBASE_PHONE_MISSING'
    );
  }

  return {
    uid: decoded.uid,
    phoneNumber,
    signInProvider,
  };
}

/** Verifies a Firebase Google Sign-In ID token via firebase-admin. */
export async function verifyFirebaseGoogleIdToken(
  idToken: string
): Promise<VerifiedFirebaseGoogle> {
  const runtime = getFirebaseRuntime();

  let decoded: DecodedIdToken;
  try {
    decoded = await runtime.auth.verifyIdToken(idToken, runtime.revocationCheckEnabled);
  } catch (err) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'auth/id-token-expired') {
      throw new FirebaseVerificationError(
        'Firebase Google session expired. Please sign in again.',
        401,
        'FIREBASE_TOKEN_EXPIRED'
      );
    }
    if (code === 'auth/id-token-revoked') {
      throw new FirebaseVerificationError(
        'Firebase authentication token has been revoked. Please sign in again.',
        401,
        'FIREBASE_TOKEN_REVOKED'
      );
    }
    throw new FirebaseVerificationError(
      'Invalid or unverifiable Firebase Google authentication token.',
      401,
      'FIREBASE_TOKEN_INVALID'
    );
  }

  const signInProvider = decoded.firebase?.sign_in_provider ?? '';
  if (signInProvider !== 'google.com') {
    throw new FirebaseVerificationError(
      'Firebase token must originate from Google Sign-In.',
      401,
      'FIREBASE_GOOGLE_PROVIDER_REQUIRED'
    );
  }

  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  if (!email || decoded.email_verified !== true) {
    throw new FirebaseVerificationError(
      'Verified Google email is required to sign in.',
      401,
      'FIREBASE_GOOGLE_EMAIL_UNVERIFIED'
    );
  }

  const fullName =
    typeof decoded.name === 'string' && decoded.name.trim().length >= 2
      ? decoded.name.trim()
      : email.split('@')[0] || 'PRAVAHA Passenger';

  return {
    uid: decoded.uid,
    email,
    fullName,
    signInProvider,
  };
}
