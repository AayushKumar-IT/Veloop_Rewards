import 'dotenv/config';

const required = ['MONGO_URI', 'JWT_SECRET', 'CLAIM_ENCRYPTION_KEY', 'DEVICE_HASH_SECRET'];

export function validateEnvironment() {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and configure it.`);
  }
  if (!['development', 'test', 'production'].includes(process.env.NODE_ENV ?? 'development')) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters.');
  if (/replace-with|change-me|example/i.test(process.env.JWT_SECRET)) {
    throw new Error('JWT_SECRET must be replaced with a private random secret.');
  }
  if (!/^[a-f0-9]{64}$/i.test(process.env.CLAIM_ENCRYPTION_KEY)) {
    throw new Error('CLAIM_ENCRYPTION_KEY must be a 32-byte hexadecimal key.');
  }
  if (process.env.DEVICE_HASH_SECRET.length < 32) throw new Error('DEVICE_HASH_SECRET must contain at least 32 characters.');
  if (/replace-with|change-me|example/i.test(process.env.DEVICE_HASH_SECRET)) {
    throw new Error('DEVICE_HASH_SECRET must be replaced with a private random secret.');
  }
  if (process.env.NODE_ENV === 'production') {
    const emailSettings = ['PUBLIC_APP_URL', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM'];
    const missingEmailSettings = emailSettings.filter((name) => !process.env[name]);
    if (missingEmailSettings.length) {
      throw new Error(`Missing production email settings: ${missingEmailSettings.join(', ')}.`);
    }
    if (!Number.isInteger(Number(process.env.SMTP_PORT)) || Number(process.env.SMTP_PORT) < 1 || Number(process.env.SMTP_PORT) > 65535) {
      throw new Error('SMTP_PORT must be a valid TCP port.');
    }
    if (process.env.SMTP_SECURE !== undefined && !['true', 'false'].includes(process.env.SMTP_SECURE)) {
      throw new Error('SMTP_SECURE must be true or false when provided.');
    }
    if (process.env.EMAIL_DELIVERY === 'memory') {
      throw new Error('In-memory email delivery cannot be used in production.');
    }
    if (process.env.DEMO_MODE !== 'false') {
      throw new Error('DEMO_MODE must be explicitly set to false in production.');
    }
    if (!['true', 'false'].includes(process.env.PRODUCTION_CONTENT_APPROVED)) {
      throw new Error('PRODUCTION_CONTENT_APPROVED must be explicitly set to true or false in production.');
    }
    if (!['true', 'false'].includes(process.env.INTERNAL_WALLET_CREDITS_ENABLED)) {
      throw new Error('INTERNAL_WALLET_CREDITS_ENABLED must be explicitly set to true or false in production.');
    }
    if (process.env.ADMIN_BOOTSTRAP_ENABLED !== undefined && !['true', 'false'].includes(process.env.ADMIN_BOOTSTRAP_ENABLED)) {
      throw new Error('ADMIN_BOOTSTRAP_ENABLED must be true or false when provided.');
    }

    const origins = process.env.CLIENT_URL?.split(',').map((origin) => origin.trim()).filter(Boolean) ?? [];
    if (!origins.length) throw new Error('CLIENT_URL must contain at least one production HTTPS origin.');
    for (const origin of origins) {
      let parsed;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error('Every production CLIENT_URL must be a valid HTTPS origin.');
      }
      if (parsed.protocol !== 'https:' || parsed.origin !== origin.replace(/\/$/, '') || parsed.pathname !== '/' || parsed.search || parsed.hash) {
        throw new Error('Every production CLIENT_URL must be an HTTPS origin without a path, query, or fragment.');
      }
    }
    let publicAppUrl;
    try {
      publicAppUrl = new URL(process.env.PUBLIC_APP_URL);
    } catch {
      throw new Error('PUBLIC_APP_URL must be a valid HTTPS origin.');
    }
    if (publicAppUrl.protocol !== 'https:' || publicAppUrl.origin !== process.env.PUBLIC_APP_URL || publicAppUrl.pathname !== '/' || publicAppUrl.search || publicAppUrl.hash) {
      throw new Error('PUBLIC_APP_URL must be an HTTPS origin without a path, query, or fragment.');
    }
    if (!origins.includes(publicAppUrl.origin)) {
      throw new Error('PUBLIC_APP_URL must also be listed in CLIENT_URL.');
    }

    const hasReplicaSet = /^mongodb\+srv:\/\//i.test(process.env.MONGO_URI)
      || /[?&]replicaSet=[^&]+/i.test(process.env.MONGO_URI);
    if (!hasReplicaSet) {
      throw new Error('Production MONGO_URI must use mongodb+srv or specify a replicaSet for transaction support.');
    }
  }
}
