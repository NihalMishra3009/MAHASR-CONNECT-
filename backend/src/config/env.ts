import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const DEFAULT_JWT_SECRET = 'mahsr_dev_jwt_secret_change_in_production';
export const DEFAULT_QR_SIGNING_SECRET = 'mahsr_dev_qr_hmac_secret_change_in_production';

export const env = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databaseUrl:
    process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/mahsr_connect',
  jwtSecret: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
  qrSigningSecret:
    process.env.QR_SIGNING_SECRET || DEFAULT_QR_SIGNING_SECRET,
  simulatorSpeedMultiplier: parseInt(
    process.env.SIMULATOR_SPEED_MULTIPLIER || '120',
    10
  ),
  simulatorTickMs: parseInt(process.env.SIMULATOR_TICK_MS || '2000', 10),
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
  msg91AuthKey: process.env.MSG91_AUTH_KEY || '',
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || '',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || 'mahsr-connect-eb0b5',
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
  firebaseServiceAccountPath:
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    '',
};

/**
 * Prevents production startup when cryptographic signing secrets are missing,
 * left at development defaults, or shorter than 32 characters.
 */
export function assertSecureProductionConfig(config = env): void {
  if (config.nodeEnv !== 'production') return;

  const issues: string[] = [];
  if (!config.jwtSecret || config.jwtSecret === DEFAULT_JWT_SECRET || config.jwtSecret.length < 32) {
    issues.push('JWT_SECRET must be explicitly set to a strong secret (>= 32 characters) in production');
  }
  if (
    !config.qrSigningSecret ||
    config.qrSigningSecret === DEFAULT_QR_SIGNING_SECRET ||
    config.qrSigningSecret.length < 32
  ) {
    issues.push('QR_SIGNING_SECRET must be explicitly set to a strong secret (>= 32 characters) in production');
  }

  if (issues.length > 0) {
    throw new Error(`[Security] Production startup blocked: ${issues.join('; ')}`);
  }
}
