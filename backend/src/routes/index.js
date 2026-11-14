import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  currentUser,
  login,
  requestPasswordReset,
  resendVerificationEmail,
  resetPassword,
  signup,
  verifyEmail,
} from '../controllers/authController.js';
import { getGiveaway, getMyStatus, getPreviousWinners, getWinners, listGiveaways } from '../controllers/giveawayController.js';
import { completeActivity, join } from '../controllers/participationController.js';
import { getMyClaim, listAdminClaims, selectWinners, submitClaim } from '../controllers/winnerController.js';
import { getAdminClaim, updateAdminClaimStatus } from '../controllers/winnerController.js';
import { createGiveaway, listAdminGiveaways, updateGiveawayStatus } from '../controllers/adminGiveawayController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { getWallet } from '../controllers/walletController.js';
import { creditWalletForUser } from '../controllers/adminWalletController.js';
import { reverseSandboxEntry } from '../controllers/adminWalletReversalController.js';
import { listAdminFraudEvents, reviewAdminFraudEvent } from '../controllers/fraudController.js';
import {
  requireInternalWalletCredits,
  requireApprovedProductionContent,
  requireSandboxWallet,
} from '../middleware/productionGates.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait and try again.' } });
const accountEmailLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'RATE_LIMITED', message: 'Please wait before requesting another account email.' } });
const joinLimiter = rateLimit({ windowMs: 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'RATE_LIMITED', message: 'Please wait a moment before trying again.' } });
const activityLimiter = rateLimit({ windowMs: 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'RATE_LIMITED', message: 'Please wait a moment before completing another activity.' } });
const claimLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { code: 'RATE_LIMITED', message: 'Please wait a moment before trying again.' } });

router.post('/auth/signup', authLimiter, signup);
router.post('/auth/login', authLimiter, login);
router.post('/auth/verify-email', accountEmailLimiter, verifyEmail);
router.post('/auth/resend-verification', accountEmailLimiter, resendVerificationEmail);
router.post('/auth/forgot-password', accountEmailLimiter, requestPasswordReset);
router.post('/auth/reset-password', accountEmailLimiter, resetPassword);
router.get('/auth/me', requireAuth, currentUser);
router.get('/wallet', requireAuth, getWallet);
router.get('/giveaways', requireApprovedProductionContent, listGiveaways);
router.get('/giveaways/previous/winners', requireApprovedProductionContent, getPreviousWinners);
router.get('/giveaways/:id/my-status', requireAuth, getMyStatus);
router.get('/giveaways/:id/winners', requireApprovedProductionContent, getWinners);
router.get('/giveaways/:id/my-claim', requireAuth, getMyClaim);
router.get('/admin/giveaways', requireAuth, requireAdmin, listAdminGiveaways);
router.get('/admin/claims', requireAuth, requireAdmin, listAdminClaims);
router.get('/admin/fraud-events', requireAuth, requireAdmin, listAdminFraudEvents);
router.patch('/admin/fraud-events/:eventId/review', requireAuth, requireAdmin, reviewAdminFraudEvent);
router.post('/admin/wallets/credits', requireAuth, requireAdmin, requireInternalWalletCredits, creditWalletForUser);
router.post('/admin/sandbox-wallets/credits', requireSandboxWallet, requireAuth, requireAdmin, creditWalletForUser);
router.post('/admin/sandbox-wallet-transactions/:transactionId/reversal', requireSandboxWallet, requireAuth, requireAdmin, reverseSandboxEntry);
router.get('/giveaways/:id', requireApprovedProductionContent, getGiveaway);
router.get('/giveaways/slug/:id', requireApprovedProductionContent, getGiveaway);
router.post('/giveaways/:id/join', requireApprovedProductionContent, requireAuth, joinLimiter, join);
router.post('/giveaways/:id/activities/:activityId/complete', requireApprovedProductionContent, requireAuth, activityLimiter, completeActivity);
router.post('/giveaways/:id/claim', requireAuth, claimLimiter, submitClaim);
router.get('/admin/claims/:claimId', requireAuth, requireAdmin, getAdminClaim);
router.patch('/admin/claims/:claimId/status', requireAuth, requireAdmin, updateAdminClaimStatus);
router.post('/admin/giveaways', requireAuth, requireAdmin, createGiveaway);
router.patch('/admin/giveaways/:id/status', requireAuth, requireAdmin, updateGiveawayStatus);
router.post('/admin/giveaways/:id/select-winners', requireAuth, requireAdmin, selectWinners);

export default router;
