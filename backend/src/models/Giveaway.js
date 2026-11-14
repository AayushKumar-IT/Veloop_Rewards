import mongoose from 'mongoose';

const feeSchema = new mongoose.Schema({
  currency: { type: String, enum: ['VES', 'SVES', 'TOKENS'], required: true },
  amount: { type: Number, min: 1, required: true },
}, { _id: false });

const prizeSchema = new mongoose.Schema({
  prizeId: { type: String, required: true, trim: true, maxlength: 80 },
  position: { type: Number, required: true, min: 1, max: 100 },
  name: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  visual: { type: String, enum: ['phone', 'watch', 'audio', 'voucher'], required: true },
  value: { type: String, required: true, trim: true, maxlength: 80 },
  prizeType: { type: String, enum: ['PHYSICAL', 'GIFT_CARD', 'DIGITAL'], required: true },
  winnerCount: { type: Number, required: true, min: 1, max: 1000 },
}, { _id: false });

const activitySchema = new mongoose.Schema({
  activityId: { type: String, required: true, trim: true, maxlength: 80 },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 300 },
  entries: { type: Number, required: true, min: 1, max: 100 },
  type: { type: String, enum: ['PROFILE_COMPLETION', 'DAILY_CHECK_IN'], required: true },
}, { _id: false });

const giveawaySchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true, index: true },
  slug: { type: String, required: true, unique: true, lowercase: true, index: true },
  title: { type: String, required: true, trim: true },
  label: { type: String, required: true },
  description: { type: String, required: true },
  descriptionLong: { type: String, required: true },
  visual: { type: String, enum: ['phone', 'watch', 'audio', 'voucher'], required: true },
  value: { type: String, required: true },
  prizeType: { type: String, enum: ['PHYSICAL', 'GIFT_CARD', 'DIGITAL'], required: true },
  status: { type: String, enum: ['UPCOMING', 'ACTIVE', 'ENDED', 'ARCHIVED'], required: true, index: true },
  isDemo: { type: Boolean, default: false, index: true },
  fee: { type: feeSchema, required: false },
  winnerCount: { type: Number, min: 1, required: true },
  prizes: { type: [prizeSchema], default: [] },
  activities: { type: [activitySchema], default: [] },
  participantCount: { type: Number, min: 0, default: 0 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  drawAt: { type: Date, required: true },
  eligibility: { type: String, required: true },
  rules: { type: [String], default: [] },
  claimDeadlineDays: { type: Number, min: 1, default: 7 },
  participationSettings: { onePerUser: { type: Boolean, default: true }, allowReentry: { type: Boolean, default: false } },
  winnersFinalizedAt: { type: Date, default: null },
}, { timestamps: true });

giveawaySchema.path('prizes').validate((prizes) => {
  const ids = prizes.map((prize) => prize.prizeId);
  return new Set(ids).size === ids.length;
}, 'Prize IDs must be unique within a giveaway.');

giveawaySchema.path('activities').validate((activities) => {
  const ids = activities.map((activity) => activity.activityId);
  return new Set(ids).size === ids.length;
}, 'Activity IDs must be unique within a giveaway.');

export default mongoose.model('Giveaway', giveawaySchema);
