import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import User from '../models/User.js';
import { walletCreditSchema } from '../validators/schemas.js';
import { creditWallet } from '../services/walletService.js';

export async function creditWalletForUser(req, res, next) {
  const idempotencyKey = req.get('idempotency-key')?.trim();
  if (!idempotencyKey || idempotencyKey.length > 120) {
    return res.status(400).json({ code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'Please retry this action.' });
  }

  const session = await mongoose.startSession();
  try {
    const { email, currency, amount, reason } = walletCreditSchema.parse(req.body);
    const target = await User.findOne({ email: email.toLowerCase() }).select('_id').session(session);
    if (!target) return res.status(404).json({ code: 'ACCOUNT_NOT_FOUND', message: 'This account could not be found.' });

    let result;
    await session.withTransaction(async () => {
      result = await creditWallet({
        userId: target.id,
        currency,
        amount,
        memo: reason,
        idempotencyKey: `admin-credit:${req.user.id}:${idempotencyKey}`,
        requestId: req.requestId,
        session,
      });
      if (!result.replayed) {
        await AuditLog.create([{
          userId: req.user.id,
          action: 'ADMIN_WALLET_CREDIT',
          amount,
          currency,
          result: String(target.id),
          requestId: req.requestId,
        }], { session });
      }
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });

    return res.status(result.replayed ? 200 : 201).json({
      success: true,
      replayed: result.replayed,
      wallet: { balances: result.wallet.balances, transferable: false, cashValue: false },
      transaction: {
        id: result.transaction.id,
        currency: result.transaction.currency,
        amount: result.transaction.amount,
        type: result.transaction.type,
        memo: result.transaction.memo,
        balanceBefore: result.transaction.balanceBefore,
        balanceAfter: result.transaction.balanceAfter,
      },
    });
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
}
