import mongoose from 'mongoose';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';

const currencies = ['VES', 'SVES', 'TOKENS'];

function normalizedBalances(balances = {}) {
  return Object.fromEntries(currencies.map((currency) => {
    const amount = Number(balances[currency] ?? 0);
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new Error(`Invalid initial wallet balance for ${currency}.`);
    }
    return [currency, amount];
  }));
}

export async function createWallet({ userId, balances = {}, type = 'DEMO_CREDIT', requestId, session }) {
  const initialBalances = normalizedBalances(balances);
  const [wallet] = await Wallet.create([{ userId, balances: initialBalances }], { session });
  const transactions = currencies
    .filter((currency) => initialBalances[currency] > 0)
    .map((currency) => ({
      walletId: wallet.id,
      userId,
      currency,
      amount: initialBalances[currency],
      type,
      balanceBefore: 0,
      balanceAfter: initialBalances[currency],
      idempotencyKey: `wallet-init:${userId}:${currency}`,
      requestId,
    }));
  if (transactions.length) await WalletTransaction.create(transactions, { session, ordered: true });
  return wallet;
}

export async function getOrCreateWallet(user, requestId = 'wallet-read') {
  let wallet = await Wallet.findOne({ userId: user.id });
  if (wallet) return wallet;

  const migrateLegacyBalances = process.env.NODE_ENV !== 'production'
    && process.env.DEMO_MODE === 'true';
  const balances = migrateLegacyBalances ? normalizedBalances(user.balances?.toObject?.() ?? user.balances) : {};
  const type = migrateLegacyBalances ? 'LEGACY_MIGRATION' : 'DEMO_CREDIT';
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      wallet = await Wallet.findOne({ userId: user.id }).session(session);
      if (!wallet) {
        wallet = await createWallet({ userId: user.id, balances, type, requestId, session });
      }
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    wallet = await Wallet.findOne({ userId: user.id });
    if (!wallet) throw error;
  } finally {
    await session.endSession();
  }
  return wallet;
}

export async function debitWallet({ userId, currency, amount, referenceId, idempotencyKey, requestId, session }) {
  if (!currencies.includes(currency) || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Invalid internal wallet debit.');
  }
  const wallet = await Wallet.findOne({ userId }).session(session);
  if (!wallet || wallet.status !== 'ACTIVE') {
    throw Object.assign(new Error('This project wallet is unavailable.'), { statusCode: 409, codeName: 'WALLET_UNAVAILABLE' });
  }

  const balanceBefore = wallet.balances[currency] ?? 0;
  const balanceField = `balances.${currency}`;
  const updatedWallet = await Wallet.findOneAndUpdate(
    { _id: wallet.id, status: 'ACTIVE', [balanceField]: { $gte: amount } },
    { $inc: { [balanceField]: -amount } },
    { new: true, session },
  );
  if (!updatedWallet) {
    const code = currency === 'VES' ? 'INSUFFICIENT_VE_BALANCE'
      : currency === 'SVES' ? 'INSUFFICIENT_SVE_BALANCE' : 'INSUFFICIENT_TOKEN_BALANCE';
    const missing = amount - balanceBefore;
    throw Object.assign(
      new Error(`Not enough ${currency}. You need ${Math.max(0, missing)} more to join this giveaway.`),
      { statusCode: 409, codeName: code },
    );
  }

  await WalletTransaction.create([{
    walletId: wallet.id,
    userId,
    currency,
    amount,
    type: 'GIVEAWAY_DEBIT',
    balanceBefore,
    balanceAfter: updatedWallet.balances[currency],
    referenceId,
    idempotencyKey,
    requestId,
  }], { session });
  return { balanceBefore, balanceAfter: updatedWallet.balances[currency] };
}

export async function creditWallet({ userId, currency, amount, memo, idempotencyKey, requestId, session }) {
  if (!currencies.includes(currency) || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Invalid internal wallet credit.');
  }
  let wallet = await Wallet.findOne({ userId }).session(session);
  if (!wallet) {
    wallet = await createWallet({ userId, requestId, session });
  }
  if (wallet.status !== 'ACTIVE') {
    throw Object.assign(new Error('This project wallet is unavailable.'), { statusCode: 409, codeName: 'WALLET_UNAVAILABLE' });
  }

  const existing = await WalletTransaction.findOne({ walletId: wallet.id, idempotencyKey }).session(session);
  if (existing) {
    if (existing.type !== 'ADMIN_CREDIT' || existing.currency !== currency || existing.amount !== amount || existing.memo !== memo) {
      throw Object.assign(
        new Error('This idempotency key was already used for a different wallet credit.'),
        { statusCode: 409, codeName: 'IDEMPOTENCY_KEY_REUSED' },
      );
    }
    return { wallet, transaction: existing, replayed: true };
  }

  const balanceBefore = wallet.balances[currency] ?? 0;
  const balanceAfter = balanceBefore + amount;
  if (!Number.isSafeInteger(balanceAfter)) throw new Error('The resulting wallet balance is outside the supported range.');
  const updatedWallet = await Wallet.findOneAndUpdate(
    { _id: wallet.id, status: 'ACTIVE' },
    { $inc: { [`balances.${currency}`]: amount } },
    { new: true, session },
  );
  if (!updatedWallet) {
    throw Object.assign(new Error('This project wallet is unavailable.'), { statusCode: 409, codeName: 'WALLET_UNAVAILABLE' });
  }
  const [transaction] = await WalletTransaction.create([{
    walletId: wallet.id,
    userId,
    currency,
    amount,
    type: 'ADMIN_CREDIT',
    balanceBefore,
    balanceAfter: updatedWallet.balances[currency],
    memo,
    idempotencyKey,
    requestId,
  }], { session });
  return { wallet: updatedWallet, transaction, replayed: false };
}

export async function getWalletSnapshot(user, requestId) {
  const wallet = await getOrCreateWallet(user, requestId);
  const transactions = await WalletTransaction.find({ walletId: wallet.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .select('currency amount type balanceBefore balanceAfter referenceId memo createdAt');
  return {
    wallet: {
      balances: wallet.balances,
      transactions: transactions.map((transaction) => ({
        id: transaction.id,
        currency: transaction.currency,
        amount: transaction.amount,
        type: transaction.type,
        balanceBefore: transaction.balanceBefore,
        balanceAfter: transaction.balanceAfter,
        referenceId: transaction.referenceId,
        memo: transaction.memo,
        createdAt: transaction.createdAt,
      })),
      demo: process.env.DEMO_MODE === 'true',
      transferable: false,
      cashValue: false,
    },
  };
}
