export interface Env {
  DB: D1Database;
  PROPERTY_IMAGES: R2Bucket;
  APP_ORIGIN: string;
  SESSION_SECRET: string;
  AUDIT_SIGNING_KEY: string;
  MFA_ENCRYPTION_KEY: string;
  TURNSTILE_SECRET: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  // MarzPay payment provider. Set as Worker secrets, never in frontend code.
  MARZPAY_API_KEY?: string;
  MARZPAY_API_SECRET?: string;
  MARZPAY_WEBHOOK_SECRET?: string;
  MARZPAY_BASE_URL?: string;
  MARZPAY_CALLBACK_URL?: string;
  MARZPAY_COUNTRY?: string;
  MARZPAY_CURRENCY?: string;
  // Enables non-production MarzPay test simulation where the provider is not
  // configured. Never enable in production.
  MARZPAY_TEST_MODE?: string;
}
