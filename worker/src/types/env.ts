export interface Env {
  DB: D1Database;
  PROPERTY_IMAGES: R2Bucket;
  APP_ORIGIN: string;
  SESSION_SECRET: string;
  AUDIT_SIGNING_KEY: string;
  MFA_ENCRYPTION_KEY: string;
  TURNSTILE_SECRET: string;
}
