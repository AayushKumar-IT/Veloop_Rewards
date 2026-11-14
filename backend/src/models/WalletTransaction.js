import mongoose from 'mongoose';

const walletTransactionSchema = new mongoose.Schema({
  walletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true, immutable: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  currency: { type: String, enum: ['VES', 'SVES', 'TOKENS'], required: true, immutable: true },
  amount: {
    type: Number,
    required: true,
    min: 1,
    validate: { validator: Number.isSafeInteger, message: 'Wallet amounts must be whole safe integers.' },
    immutable: true,
  },
  type: { type: String, enum: ['DEMO_CREDIT', 'ADMIN_CREDIT', 'LEGACY_MIGRATION', 'GIVEAWAY_DEBIT', 'REVERSAL'], required: true, immutable: true },
  balanceBefore: { type: Number, required: true, min: 0, immutable: true },
  balanceAfter: { type: Number, required: true, min: 0, immutable: true },
  referenceId: { type: String, default: null, immutable: true },
  memo: { type: String, default: null, maxlength: 160, immutable: true },
  idempotencyKey: { type: String, required: true, immutable: true },
  requestId: { type: String, required: true, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

walletTransactionSchema.index({ walletId: 1, createdAt: -1 });
walletTransactionSchema.index({ walletId: 1, idempotencyKey: 1 }, { unique: true });

export default mongoose.model('WalletTransaction', walletTransactionSchema);
