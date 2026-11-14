import mongoose from 'mongoose';

const balancesSchema = new mongoose.Schema({
  VES: { type: Number, default: 0, min: 0 },
  SVES: { type: Number, default: 0, min: 0 },
  TOKENS: { type: Number, default: 0, min: 0 },
}, { _id: false });

const walletSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  balances: { type: balancesSchema, default: () => ({}) },
  status: { type: String, enum: ['ACTIVE', 'FROZEN'], default: 'ACTIVE' },
}, { timestamps: true });

export default mongoose.model('Wallet', walletSchema);
