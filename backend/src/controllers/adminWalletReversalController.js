import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import EntryTransaction from '../models/EntryTransaction.js';
import Giveaway from '../models/Giveaway.js';
import Participation from '../models/Participation.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { sandboxWalletReversalSchema } from '../validators/schemas.js';

function conflict(codeName, message) {
  return Object.assign(new Error(message), { statusCode: 409, codeName });
}

export async function reverseSandboxEntry(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.transactionId)) {
    return res.status(404).json({ code: 'TRANSACTION_NOT_FOUND', message: 'This wallet transaction could not be found.' });
  }

  const session = await mongoose.startSession();
  try {
    const { reason } = sandboxWalletReversalSchema.parse(req.body);
    const original = await WalletTransaction.findById(req.params.transactionId).session(session);
    if (!original || original.type !== 'GIVEAWAY_DEBIT') {
      return res.status(404).json({ code: 'REVERSAL_NOT_AVAILABLE', message: 'This demo giveaway entry cannot be reversed.' });
    }

    let result;
    await session.withTransaction(async () => {
      const reversalKey = `admin-reversal:${original.id}`;
      const existing = await WalletTransaction.findOne({ walletId: original.walletId, idempotencyKey: reversalKey }).session(session);
      if (existing) {
        if (existing.memo !== reason) throw conflict('REVERSAL_ALREADY_PROCESSED', 'This entry has already been reversed.');
        result = { transaction: existing, replayed: true };
        return;
      }

      const entry = await EntryTransaction.findOne({
        userId: original.userId,
        requestId: original.requestId,
        status: 'SUCCESS',
        type: 'GIVEAWAY_ENTRY',
      }).session(session);
      if (!entry || entry.amount !== original.amount || entry.currency !== original.currency) {
        throw conflict('REVERSAL_NOT_AVAILABLE', 'A matching successful giveaway entry could not be found.');
      }
      const giveaway = await Giveaway.findById(entry.giveawayId).session(session);
      if (!giveaway || giveaway.winnersFinalizedAt) {
        throw conflict('REVERSAL_NOT_AVAILABLE', 'Entries cannot be reversed after winner selection.');
      }
      const participation = await Participation.findById(entry.participationId).session(session);
      if (!participation || participation.status !== 'CONFIRMED') {
        throw conflict('REVERSAL_NOT_AVAILABLE', 'This participation is no longer eligible for reversal.');
      }
      const wallet = await Wallet.findOne({ _id: original.walletId, status: 'ACTIVE' }).session(session);
      if (!wallet) throw conflict('WALLET_UNAVAILABLE', 'This project wallet is unavailable.');
      const balanceBefore = wallet.balances[original.currency] ?? 0;
      const balanceAfter = balanceBefore + original.amount;
      if (!Number.isSafeInteger(balanceAfter)) throw new Error('The resulting wallet balance is outside the supported range.');

      const updatedWallet = await Wallet.findOneAndUpdate(
        { _id: wallet.id, status: 'ACTIVE' },
        { $inc: { [`balances.${original.currency}`]: original.amount } },
        { new: true, session },
      );
      if (!updatedWallet) throw conflict('WALLET_UNAVAILABLE', 'This project wallet is unavailable.');

      const [reversal] = await WalletTransaction.create([{
        walletId: original.walletId,
        userId: original.userId,
        currency: original.currency,
        amount: original.amount,
        type: 'REVERSAL',
        balanceBefore,
        balanceAfter: updatedWallet.balances[original.currency],
        referenceId: original.id,
        memo: reason,
        idempotencyKey: reversalKey,
        requestId: req.requestId,
      }], { session });
      const entryUpdate = await EntryTransaction.updateOne(
        { _id: entry.id, status: 'SUCCESS' },
        { $set: { status: 'REVERSED' } },
        { session },
      );
      if (entryUpdate.modifiedCount !== 1) throw conflict('REVERSAL_ALREADY_PROCESSED', 'This entry has already been reversed.');
      await Participation.updateOne({ _id: participation.id, status: 'CONFIRMED' }, { $set: { status: 'BLOCKED' } }, { session });
      const giveawayUpdate = await Giveaway.updateOne(
        { _id: giveaway.id, winnersFinalizedAt: null, participantCount: { $gt: 0 } },
        { $inc: { participantCount: -1 } },
        { session },
      );
      if (giveawayUpdate.modifiedCount !== 1) throw conflict('REVERSAL_NOT_AVAILABLE', 'This giveaway can no longer be adjusted.');
      await AuditLog.create([{
        userId: req.user.id,
        action: 'GIVEAWAY_ENTRY_REVERSED',
        giveawayId: giveaway.id,
        amount: original.amount,
        currency: original.currency,
        result: original.id,
        requestId: req.requestId,
      }], { session });
      result = { transaction: reversal, replayed: false, wallet: updatedWallet };
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });

    return res.status(result.replayed ? 200 : 201).json({
      success: true,
      replayed: result.replayed,
      transaction: {
        id: result.transaction.id,
        type: result.transaction.type,
        amount: result.transaction.amount,
        currency: result.transaction.currency,
        referenceId: result.transaction.referenceId,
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
