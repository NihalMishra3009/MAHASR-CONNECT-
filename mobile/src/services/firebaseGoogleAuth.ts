import {
  getAuth,
  getIdToken,
  GoogleAuthProvider,
  signInWithCredential,
} from '@react-native-firebase/auth';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import googleServices from '../../google-services.json';

export type FirebaseGoogleErrorKey =
  | 'googleNotConfigured'
  | 'googlePlayServicesUnavailable'
  | 'googleTokenMissing'
  | 'googleDeveloperError'
  | 'firebaseProviderDisabled'
  | 'firebaseNetworkFailed'
  | 'googleTimeout'
  | 'genericAuthFailed';

export class FirebaseGoogleCancelledError extends Error {
  constructor() {
    super('Google sign-in was cancelled.');
    this.name = 'FirebaseGoogleCancelledError';
  }
}

export class FirebaseGoogleAuthError extends Error {
  code: string;
  translationKey: FirebaseGoogleErrorKey;

  constructor(
    message: string,
    code: string,
    translationKey: FirebaseGoogleErrorKey
  ) {
    super(message);
    this.name = 'FirebaseGoogleAuthError';
    this.code = code;
    this.translationKey = translationKey;
  }
}

interface GoogleServicesShape {
  client?: Array<{
    client_info?: {
      android_client_info?: {
        package_name?: string;
      };
    };
    oauth_client?: Array<{
      client_id?: string;
      client_type?: number;
    }>;
  }>;
}

function getWebClientIdFromGoogleServices(): string | null {
  const parsed = googleServices as GoogleServicesShape;
  const clients = Array.isArray(parsed.client) ? parsed.client : [];
  for (const client of clients) {
    const oauthList = Array.isArray(client.oauth_client) ? client.oauth_client : [];
    const webClient = oauthList.find(
      (entry) => entry.client_type === 3 && typeof entry.client_id === 'string' && entry.client_id.trim().length > 0
    );
    if (webClient?.client_id) {
      return webClient.client_id.trim();
    }
  }
  return null;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, code: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(
            new FirebaseGoogleAuthError(
              'Google sign-in timed out. Please try again.',
              code,
              'googleTimeout'
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let configuredWebClientId: string | null = null;

function ensureGoogleSignInConfigured(): string {
  const webClientId = getWebClientIdFromGoogleServices();
  if (!webClientId) {
    throw new FirebaseGoogleAuthError(
      'Google Sign-In is not configured yet in Firebase Console / google-services.json (missing Web Client ID).',
      'auth/google-not-configured',
      'googleNotConfigured'
    );
  }
  if (configuredWebClientId !== webClientId) {
    GoogleSignin.configure({
      webClientId,
      offlineAccess: false,
    });
    configuredWebClientId = webClientId;
  }
  return webClientId;
}

export async function signInWithFirebaseGoogle(): Promise<string> {
  ensureGoogleSignInConfigured();

  try {
    await withTimeout(
      GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true }),
      10_000,
      'auth/play-services-timeout'
    );

    const response = await withTimeout(
      GoogleSignin.signIn(),
      60_000,
      'auth/google-signin-timeout'
    );

    if (!isSuccessResponse(response)) {
      throw new FirebaseGoogleCancelledError();
    }

    const googleIdToken = response.data.idToken;
    if (!googleIdToken) {
      throw new FirebaseGoogleAuthError(
        'Google Sign-In did not return an ID token.',
        'auth/missing-google-id-token',
        'googleTokenMissing'
      );
    }

    const credential = GoogleAuthProvider.credential(googleIdToken);
    const auth = getAuth();
    const userCredential = await withTimeout(
      signInWithCredential(auth, credential),
      15_000,
      'auth/firebase-credential-timeout'
    );

    return await withTimeout(
      getIdToken(userCredential.user, true),
      10_000,
      'auth/firebase-token-timeout'
    );
  } catch (err) {
    if (err instanceof FirebaseGoogleCancelledError || err instanceof FirebaseGoogleAuthError) {
      throw err;
    }

    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        throw new FirebaseGoogleCancelledError();
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new FirebaseGoogleAuthError(
          'Google Play Services is unavailable or outdated on this device.',
          err.code,
          'googlePlayServicesUnavailable'
        );
      }
      if (err.code === 'DEVELOPER_ERROR' || String(err.message).includes('DEVELOPER_ERROR')) {
        throw new FirebaseGoogleAuthError(
          'Android SHA-1 fingerprint or OAuth client in Firebase Console does not match this APK.',
          'DEVELOPER_ERROR',
          'googleDeveloperError'
        );
      }
    }

    if (typeof err === 'object' && err !== null) {
      const code = 'code' in err ? String((err as { code: unknown }).code) : 'auth/unknown';
      const message =
        'message' in err ? String((err as { message: unknown }).message) : 'Google sign-in failed.';
      if (code === 'auth/operation-not-allowed') {
        throw new FirebaseGoogleAuthError(message, code, 'firebaseProviderDisabled');
      }
      if (code === 'auth/network-request-failed' || code === 'NETWORK_ERROR') {
        throw new FirebaseGoogleAuthError(message, code, 'firebaseNetworkFailed');
      }
      throw new FirebaseGoogleAuthError(message, code, 'genericAuthFailed');
    }

    throw new FirebaseGoogleAuthError(
      'Google sign-in failed. Please try again.',
      'auth/unknown',
      'genericAuthFailed'
    );
  }
}

export async function signOutGoogleSilently(): Promise<void> {
  try {
    if (getWebClientIdFromGoogleServices()) {
      await GoogleSignin.signOut();
    }
  } catch {
    // Ignore cleanup failures if Google Sign-In was not active
  }
}
