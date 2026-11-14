import { z } from 'zod';

const cleanText = (max) => z.string().trim().min(1).max(max);

export const signupSchema = z.object({
  name: cleanText(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export const emailSchema = z.object({
  email: z.string().trim().email().max(254),
}).strict();

export const accountTokenSchema = z.object({
  token: z.string().min(32).max(128),
}).strict();

export const passwordResetSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(8).max(128),
}).strict();

export const joinSchema = z.object({}).strict();
export const completeActivitySchema = z.object({}).strict();

const physicalClaim = z.object({
  fullName: cleanText(100),
  phone: z.string().trim().regex(/^[+()\d -]{7,20}$/),
  address: cleanText(250),
  city: cleanText(100),
  state: cleanText(100),
  pinCode: z.string().trim().regex(/^[A-Za-z0-9 -]{4,10}$/),
}).strict();

const giftCardClaim = z.object({
  email: z.string().trim().email().max(254),
}).strict();

export function parseClaimDetails(prizeType, input) {
  return (prizeType === 'GIFT_CARD' || prizeType === 'DIGITAL' ? giftCardClaim : physicalClaim).parse(input);
}

export const adminGiveawaySchema = z.object({
  eventId: cleanText(80),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  title: cleanText(140),
  label: cleanText(80),
  description: cleanText(500),
  descriptionLong: cleanText(1200),
  visual: z.enum(['phone', 'watch', 'audio', 'voucher']),
  value: cleanText(80),
  prizeType: z.enum(['PHYSICAL', 'GIFT_CARD', 'DIGITAL']),
  status: z.enum(['UPCOMING', 'ACTIVE']),
  fee: z.object({
    currency: z.enum(['VES', 'SVES', 'TOKENS']),
    amount: z.number().int().min(1).max(100000000),
  }).strict().optional(),
  winnerCount: z.number().int().min(1).max(1000),
  prizes: z.array(z.object({
    prizeId: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
    position: z.number().int().min(1).max(100),
    name: cleanText(140),
    description: cleanText(500),
    visual: z.enum(['phone', 'watch', 'audio', 'voucher']),
    value: cleanText(80),
    prizeType: z.enum(['PHYSICAL', 'GIFT_CARD', 'DIGITAL']),
    winnerCount: z.number().int().min(1).max(1000),
  }).strict()).min(1).max(20).optional(),
  activities: z.array(z.object({
    activityId: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
    title: cleanText(120),
    description: cleanText(300),
    entries: z.number().int().min(1).max(100),
    type: z.enum(['PROFILE_COMPLETION', 'DAILY_CHECK_IN']),
  }).strict()).max(20).optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  drawAt: z.coerce.date(),
  eligibility: cleanText(1200),
  rules: z.array(cleanText(500)).max(40),
  claimDeadlineDays: z.number().int().min(1).max(90).default(7),
}).strict()
  .refine((giveaway) => giveaway.endsAt > giveaway.startsAt, { message: 'The end date must follow the start date.' })
  .refine((giveaway) => giveaway.drawAt >= giveaway.endsAt, { message: 'The draw date cannot precede the giveaway end date.' })
  .refine((giveaway) => !giveaway.prizes || new Set(giveaway.prizes.map((prize) => prize.prizeId)).size === giveaway.prizes.length, {
    message: 'Prize IDs must be unique within a giveaway.',
    path: ['prizes'],
  })
  .refine((giveaway) => !giveaway.activities || new Set(giveaway.activities.map((activity) => activity.activityId)).size === giveaway.activities.length, {
    message: 'Activity IDs must be unique within a giveaway.',
    path: ['activities'],
  });

export const adminStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'ENDED', 'ARCHIVED']),
}).strict();

export const adminClaimStatusSchema = z.object({
  status: z.enum(['PROCESSING', 'COMPLETED']),
}).strict();

export const walletCreditSchema = z.object({
  email: z.string().trim().email().max(254),
  currency: z.enum(['VES', 'SVES', 'TOKENS']),
  amount: z.number().int().min(1).max(100000000),
  reason: cleanText(160),
}).strict();

export const sandboxWalletReversalSchema = z.object({
  reason: cleanText(160),
}).strict();

export const fraudReviewSchema = z.object({
  status: z.enum(['REVIEWED', 'ESCALATED']),
}).strict();
