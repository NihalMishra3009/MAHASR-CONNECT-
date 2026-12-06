import {
  getAuth,
  getIdToken,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
} from '@react-native-firebase/auth';

export type PhoneConfirmationHandle = Awaited<ReturnType<typeof signInWithPhoneNumber>>;

export type FirebasePhoneErrorKey =
  | 'firebaseInvalidPhone'
  | 'firebaseInvalidCode'
  | 'firebaseCodeExpired'
  | 'firebaseTooManyRequests'
  | 'firebaseNetworkFailed'
  | 'firebaseProviderDisabled'
  | 'firebaseAppCheckFailed'
  | 'genericAuthFailed';

export class FirebasePhoneAuthError extends Error {
  firebaseCode: string;
  translationKey: FirebasePhoneErrorKey;

  constructor(
    message: string,
    firebaseCode: string,
    translationKey: FirebasePhoneErrorKey
  ) {
    super(message);
    this.name = 'FirebasePhoneAuthError';
    this.firebaseCode = firebaseCode;
    this.translationKey = translationKey;
  }
}

function mapFirebaseAuthCode(code: string): FirebasePhoneErrorKey {
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'firebaseInvalidPhone';
    case 'auth/invalid-verification-code':
      return 'firebaseInvalidCode';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'firebaseCodeExpired';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'firebaseTooManyRequests';
    case 'auth/network-request-failed':
      return 'firebaseNetworkFailed';
    case 'auth/operation-not-allowed':
      return 'firebaseProviderDisabled';
    case 'auth/missing-client-identifier':
    case 'auth/app-not-authorized':
    case 'auth/captcha-check-failed':
      return 'firebaseAppCheckFailed';
    default:
      return 'genericAuthFailed';
  }
}

function extractFirebaseError(err: unknown): { code: string; message: string } {
  if (typeof err === 'object' && err !== null) {
    const code = 'code' in err ? String((err as { code: unknown }).code) : 'auth/unknown';
    const message =
      'message' in err ? String((err as { message: unknown }).message) : 'Firebase Auth error';
    return { code, message };
  }
  return { code: 'auth/unknown', message: 'Firebase Auth error' };
}

export async function sendFirebasePhoneOtp(
  phoneE164: string
): Promise<PhoneConfirmationHandle> {
  try {
    const auth = getAuth();
    return await signInWithPhoneNumber(auth, phoneE164);
  } catch (err) {
    const { code, message } = extractFirebaseError(err);
    throw new FirebasePhoneAuthError(message, code, mapFirebaseAuthCode(code));
  }
}

export async function verifyFirebasePhoneOtp(
  confirmation: PhoneConfirmationHandle,
  code: string
): Promise<string> {
  try {
    const credential = await confirmation.confirm(code);
    if (!credential?.user) {
      throw new FirebasePhoneAuthError(
        'Firebase user session was not returned after verification.',
        'auth/null-user',
        'genericAuthFailed'
      );
    }
    return await getIdToken(credential.user, true);
  } catch (err) {
    if (err instanceof FirebasePhoneAuthError) {
      throw err;
    }
    const { code: fbCode, message } = extractFirebaseError(err);
    throw new FirebasePhoneAuthError(message, fbCode, mapFirebaseAuthCode(fbCode));
  }
}

export async function signOutFirebaseSilently(): Promise<void> {
  try {
    const auth = getAuth();
    await firebaseSignOut(auth);
  } catch {
    // Ignore cleanup errors when signing out without an active Firebase session
  }
}
