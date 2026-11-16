import test from 'node:test';
import assert from 'node:assert/strict';
import { clearTestOutbox, sendAccountEmail, setAccountEmailTransportForTests } from '../src/services/accountEmail.js';

test('email provider failures return a bounded, actionable service error', async () => {
  const previousEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    CLIENT_URL: process.env.CLIENT_URL,
  };
  process.env.NODE_ENV = 'test';
  process.env.CLIENT_URL = 'https://rewards.example.test';
  setAccountEmailTransportForTests(async () => {
    throw new Error('SMTP connection rejected');
  });
  clearTestOutbox();

  try {
    await assert.rejects(
      sendAccountEmail({
        to: 'user@example.test',
        name: 'Test User',
        token: 'test-token',
        purpose: 'verify',
      }),
      (error) => error.statusCode === 503
        && error.codeName === 'EMAIL_DELIVERY_FAILED'
        && error.message.includes('try again'),
    );
  } finally {
    setAccountEmailTransportForTests(null);
    clearTestOutbox();
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
