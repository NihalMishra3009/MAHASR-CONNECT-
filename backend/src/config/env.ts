import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databaseUrl:
    process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/mahsr_connect',
  jwtSecret: process.env.JWT_SECRET || 'mahsr_dev_jwt_secret_change_in_production',
  qrSigningSecret:
    process.env.QR_SIGNING_SECRET || 'mahsr_dev_qr_hmac_secret_change_in_production',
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
