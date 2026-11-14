import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getOrCreateWallet } from '../services/walletService.js';

export async function requireAuth(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Please log in to continue.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'veloop-rewards' });
    const user = await User.findById(payload.sub).select('name email role balances isEligible emailVerified tokenVersion');
    if (!user) return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Please log in to continue.' });
    if (process.env.NODE_ENV === 'production' && !user.emailVerified) {
      return res.status(403).json({ code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address before continuing.' });
    }
    if ((payload.tokenVersion ?? 0) !== user.tokenVersion) {
      return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Please log in again to continue.' });
    }
    const wallet = await getOrCreateWallet(user, req.requestId);
    user.balances = wallet.balances;
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Please log in again to continue.' });
    }
    return next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') return res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' });
  return next();
}
