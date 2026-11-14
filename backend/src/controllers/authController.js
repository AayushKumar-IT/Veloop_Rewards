import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { accountTokenSchema, emailSchema, loginSchema, passwordResetSchema, signupSchema } from '../validators/schemas.js';
import { createWallet, getOrCreateWallet } from '../services/walletService.js';
import { createAccountToken, hashAccountToken, sendAccountEmail } from '../services/accountEmail.js';

function safeUser(user, balances = {}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified === true,
    balances,
    demo: process.env.DEMO_MODE === 'true',
  };
}

function issueToken(user) {
  return jwt.sign({ sub: user.id, tokenVersion: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h', issuer: 'veloop-rewards' });
}

export async function signup(req, res, next) {
  let session;
  try {
    session = await User.startSession();
    const input = signupSchema.parse(req.body);
    const email = input.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ code: 'ACCOUNT_EXISTS', message: 'An account with this email already exists. Please log in.' });
    const passwordHash = await bcrypt.hash(input.password, 12);
    const demoBalances = process.env.NODE_ENV !== 'production' && process.env.DEMO_MODE === 'true'
      ? { VES: 850, SVES: 1200, TOKENS: 4600 }
      : {};
    const verification = process.env.NODE_ENV === 'production' ? createAccountToken() : null;
    let user;
    let wallet;
    await session.withTransaction(async () => {
      [user] = await User.create([{
        name: input.name,
        email,
        passwordHash,
        emailVerified: !verification,
        ...(verification ? {
          emailVerificationTokenHash: verification.tokenHash,
          emailVerificationExpiresAt: verification.expiresAt,
        } : {}),
      }], { session });
      wallet = await createWallet({
        userId: user.id,
        balances: demoBalances,
        requestId: req.requestId,
        session,
      });
      await AuditLog.create([{
        userId: user.id, action: 'ACCOUNT_CREATED', result: 'SUCCESS', requestId: req.requestId,
      }], { session });
    });
    if (verification) {
      await sendAccountEmail({ to: user.email, name: user.name, token: verification.token, purpose: 'verify' });
      return res.status(201).json({
        requiresEmailVerification: true,
        message: 'Your account was created. Check your email for a verification link.',
      });
    }
    return res.status(201).json({ token: issueToken(user), user: safeUser(user, wallet.balances) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ code: 'ACCOUNT_EXISTS', message: 'An account with this email already exists. Please log in.' });
    return next(error);
  } finally {
    await session?.endSession();
  }
}

export async function login(req, res, next) {
  try {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      await AuditLog.create({ action: 'LOGIN_REJECTED', result: 'INVALID_CREDENTIALS', requestId: req.requestId });
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'The email or password does not match our records.' });
    }
    if (process.env.NODE_ENV === 'production' && !user.emailVerified) {
      return res.status(403).json({ code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address before logging in.' });
    }
    await AuditLog.create({ userId: user.id, action: 'LOGIN', result: 'SUCCESS', requestId: req.requestId });
    const wallet = await getOrCreateWallet(user, req.requestId);
    return res.json({ token: issueToken(user), user: safeUser(user, wallet.balances) });
  } catch (error) {
    return next(error);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const { token } = accountTokenSchema.parse(req.body);
    const user = await User.findOneAndUpdate({
      emailVerificationTokenHash: hashAccountToken(token),
      emailVerificationExpiresAt: { $gt: new Date() },
      emailVerified: { $ne: true },
    }, {
      $set: { emailVerified: true },
      $unset: { emailVerificationTokenHash: 1, emailVerificationExpiresAt: 1 },
    }, { new: true }).select('email name');
    if (!user) return res.status(400).json({ code: 'INVALID_OR_EXPIRED_TOKEN', message: 'This verification link is invalid or has expired. Request a new one and try again.' });
    await AuditLog.create({ userId: user.id, action: 'EMAIL_VERIFIED', result: 'SUCCESS', requestId: req.requestId });
    return res.json({ success: true, message: 'Your email is verified. You can now log in.' });
  } catch (error) {
    return next(error);
  }
}

export async function resendVerificationEmail(req, res, next) {
  try {
    const { email } = emailSchema.parse(req.body);
    if (process.env.NODE_ENV !== 'production') {
      return res.status(202).json({ message: 'If the account needs verification, a link will be sent to its email address.' });
    }
    const user = await User.findOne({ email: email.toLowerCase() }).select('name email emailVerified');
    if (user && !user.emailVerified) {
      const verification = createAccountToken();
      const updatedUser = await User.findOneAndUpdate({ _id: user.id, emailVerified: { $ne: true } }, {
        $set: {
          emailVerificationTokenHash: verification.tokenHash,
          emailVerificationExpiresAt: verification.expiresAt,
        },
      }, { new: true }).select('name email');
      if (updatedUser) {
        await sendAccountEmail({ to: updatedUser.email, name: updatedUser.name, token: verification.token, purpose: 'verify' });
      }
    }
    return res.status(202).json({ message: 'If the account needs verification, a link will be sent to its email address.' });
  } catch (error) {
    return next(error);
  }
}

export async function requestPasswordReset(req, res, next) {
  try {
    const { email } = emailSchema.parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() }).select('name email');
    if (user) {
      const reset = createAccountToken();
      await User.updateOne({ _id: user.id }, {
        $set: {
          passwordResetTokenHash: reset.tokenHash,
          passwordResetExpiresAt: reset.expiresAt,
        },
      });
      await sendAccountEmail({ to: user.email, name: user.name, token: reset.token, purpose: 'reset' });
      await AuditLog.create({ userId: user.id, action: 'PASSWORD_RESET_REQUESTED', result: 'EMAIL_SENT', requestId: req.requestId });
    }
    return res.status(202).json({ message: 'If an account exists for that email, password reset instructions will be sent.' });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = passwordResetSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.findOneAndUpdate({
      passwordResetTokenHash: hashAccountToken(token),
      passwordResetExpiresAt: { $gt: new Date() },
    }, {
      $set: { passwordHash },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      $inc: { tokenVersion: 1 },
    }, { new: true }).select('email');
    if (!user) return res.status(400).json({ code: 'INVALID_OR_EXPIRED_TOKEN', message: 'This password reset link is invalid or has expired. Request a new one and try again.' });
    await AuditLog.create({ userId: user.id, action: 'PASSWORD_RESET_COMPLETED', result: 'SUCCESS', requestId: req.requestId });
    return res.json({ success: true, message: 'Your password has been updated. Please log in.' });
  } catch (error) {
    return next(error);
  }
}

export async function currentUser(req, res) {
  return res.json({ user: safeUser(req.user, req.user.balances) });
}
