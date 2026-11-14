import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnvironment } from '../src/config/env.js';

const validProductionEnvironment = {
  NODE_ENV: 'production',
  DEMO_MODE: 'false',
  PRODUCTION_CONTENT_APPROVED: 'false',
  INTERNAL_WALLET_CREDITS_ENABLED: 'false',
  MONGO_URI: 'mongodb+srv://cluster.example.test/veloop?retryWrites=true&w=majority',
  CLIENT_URL: 'https://rewards.example.test',
  PUBLIC_APP_URL: 'https://rewards.example.test',
  JWT_SECRET: 'a-private-random-production-jwt-secret',
  CLAIM_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  DEVICE_HASH_SECRET: 'a-separate-private-random-device-secret',
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'mailer@example.test',
  SMTP_PASSWORD: 'private-test-smtp-password',
  MAIL_FROM: 'VELOOP Rewards <rewards@example.test>',
};

function withEnvironment(values, callback) {
  const previous = new Map(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    callback();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('production environment accepts explicit demo-off settings and a replica-set URI', () => {
  withEnvironment(validProductionEnvironment, () => assert.doesNotThrow(validateEnvironment));
});

test('production environment rejects demo mode and an omitted demo flag', () => {
  for (const demoMode of ['true', undefined]) {
    const values = { ...validProductionEnvironment, DEMO_MODE: demoMode };
    withEnvironment(values, () => assert.throws(validateEnvironment, /DEMO_MODE must be explicitly set to false/));
  }
});

test('production environment requires an explicit content approval setting', () => {
  withEnvironment(
    { ...validProductionEnvironment, PRODUCTION_CONTENT_APPROVED: undefined },
    () => assert.throws(validateEnvironment, /PRODUCTION_CONTENT_APPROVED must be explicitly set/),
  );
});

test('production environment requires an explicit internal wallet credit policy', () => {
  withEnvironment(
    { ...validProductionEnvironment, INTERNAL_WALLET_CREDITS_ENABLED: undefined },
    () => assert.throws(validateEnvironment, /INTERNAL_WALLET_CREDITS_ENABLED must be explicitly set/),
  );
});

test('production environment requires SMTP configuration for verification and password recovery', () => {
  withEnvironment(
    { ...validProductionEnvironment, SMTP_PASSWORD: undefined },
    () => assert.throws(validateEnvironment, /Missing production email settings: SMTP_PASSWORD/),
  );
});

test('production email link origin must be HTTPS and included in allowed client origins', () => {
  for (const publicAppUrl of ['http://rewards.example.test', 'https://unlisted.example.test']) {
    withEnvironment(
      { ...validProductionEnvironment, PUBLIC_APP_URL: publicAppUrl },
      () => assert.throws(validateEnvironment, /PUBLIC_APP_URL/),
    );
  }
});

test('production environment requires HTTPS client origins', () => {
  withEnvironment(
    { ...validProductionEnvironment, CLIENT_URL: 'http://rewards.example.test' },
    () => assert.throws(validateEnvironment, /HTTPS origin/),
  );
});

test('production environment requires MongoDB replica-set transaction support', () => {
  withEnvironment(
    { ...validProductionEnvironment, MONGO_URI: 'mongodb://localhost:27017/veloop' },
    () => assert.throws(validateEnvironment, /replicaSet/),
  );
});

test('environment validation rejects sample secrets', () => {
  withEnvironment(
    { ...validProductionEnvironment, JWT_SECRET: 'replace-with-a-private-random-production-jwt-secret' },
    () => assert.throws(validateEnvironment, /JWT_SECRET must be replaced/),
  );
});
