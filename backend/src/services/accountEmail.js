import { randomBytes, createHash } from 'node:crypto';
import nodemailer from 'nodemailer';

const TOKEN_LIFETIME_MS = 60 * 60 * 1000;
const testOutbox = [];
let testTransport;

export function createAccountToken() {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
  };
}

export function hashAccountToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function readTestOutbox() {
  if (process.env.NODE_ENV !== 'test' && process.env.RUN_INTEGRATION_TESTS !== 'true') {
    throw new Error('The in-memory email outbox is available only in test mode.');
  }
  return [...testOutbox];
}

export function clearTestOutbox() {
  if (process.env.NODE_ENV !== 'test' && process.env.RUN_INTEGRATION_TESTS !== 'true') {
    throw new Error('The in-memory email outbox is available only in test mode.');
  }
  testOutbox.length = 0;
}

export function setAccountEmailTransportForTests(transport) {
  if (process.env.NODE_ENV !== 'test' && process.env.RUN_INTEGRATION_TESTS !== 'true') {
    throw new Error('Test email transport can only be configured in test mode.');
  }
  testTransport = transport;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function makeTransport() {
  if (process.env.EMAIL_DELIVERY === 'memory') {
    if (process.env.NODE_ENV === 'production') throw new Error('In-memory email delivery cannot be used in production.');
    return null;
  }
  const port = Number(process.env.SMTP_PORT);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

function emailDeliveryError(error) {
  return Object.assign(
    new Error('Email delivery is temporarily unavailable. Please try again in a few minutes.'),
    { statusCode: 503, codeName: 'EMAIL_DELIVERY_FAILED', cause: error },
  );
}

export async function sendAccountEmail({ to, name, token, purpose }) {
  const isVerification = purpose === 'verify';
  const action = isVerification ? 'verify-email' : 'reset-password';
  const subject = isVerification ? 'Verify your VELOOP Rewards account' : 'Reset your VELOOP Rewards password';
  const actionText = isVerification ? 'Verify email address' : 'Reset password';
  const clientOrigin = process.env.PUBLIC_APP_URL
    ?? process.env.CLIENT_URL?.split(',').map((origin) => origin.trim()).find(Boolean);
  if (!clientOrigin) throw new Error('CLIENT_URL is required to send account emails.');
  if (!testTransport && process.env.NODE_ENV !== 'test' && process.env.EMAIL_DELIVERY !== 'memory'
    && ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM'].some((key) => !process.env[key])) {
    throw Object.assign(
      new Error('Account email delivery is not configured. Configure SMTP before using account email links.'),
      { statusCode: 503, codeName: 'EMAIL_DELIVERY_NOT_CONFIGURED' },
    );
  }
  const actionUrl = new URL(`/${action}`, `${clientOrigin.replace(/\/+$/, '')}/`);
  actionUrl.searchParams.set('token', token);
  const greetingName = escapeHtml(name);
  const text = `Hello ${name},\n\nUse this secure, one-time link within one hour to ${isVerification ? 'verify your email address' : 'reset your password'}:\n${actionUrl.href}\n\nIf you did not request this, you can ignore this message.`;
  const message = {
    from: process.env.MAIL_FROM,
    to,
    subject,
    text,
    html: `<p>Hello ${greetingName},</p><p>Use this secure, one-time link within one hour to ${isVerification ? 'verify your email address' : 'reset your password'}:</p><p><a href="${actionUrl.href}">${actionText}</a></p><p>If you did not request this, you can ignore this message.</p>`,
  };
  if (testTransport) {
    testOutbox.push(message);
    try {
      await testTransport(message);
    } catch (error) {
      throw emailDeliveryError(error);
    }
    return;
  }
  if (process.env.NODE_ENV === 'test') {
    testOutbox.push(message);
    return;
  }
  const transport = makeTransport();
  try {
    await transport.sendMail(message);
  } catch (error) {
    throw emailDeliveryError(error);
  } finally {
    transport.close();
  }
}
