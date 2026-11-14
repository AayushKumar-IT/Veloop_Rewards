import test from 'node:test';
import assert from 'node:assert/strict';
import { adminGiveawaySchema, parseClaimDetails } from '../src/validators/schemas.js';
import Giveaway from '../src/models/Giveaway.js';
import Participation from '../src/models/Participation.js';
import WalletTransaction from '../src/models/WalletTransaction.js';
import { decryptClaimDetails, encryptClaimDetails, maskUserId } from '../src/services/security.js';
import { chooseRandomWinners, chooseWeightedWinners } from '../src/services/participationService.js';
import { getGiveawayPrizes } from '../src/services/giveawayPrizes.js';

process.env.CLAIM_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.DEVICE_HASH_SECRET = 'sample-device-secret-value-that-is-long-enough';

test('claim details are encrypted and can be decrypted without changing fields', () => {
  const details = { fullName: 'Demo Winner', phone: '+91 90000 00000', address: '1 Sample Street', city: 'Pune', state: 'Maharashtra', pinCode: '411001' };
  const encrypted = encryptClaimDetails(details);
  assert.notEqual(encrypted.ciphertext, JSON.stringify(details));
  assert.deepEqual(decryptClaimDetails(encrypted), details);
});

test('gift card claims collect only a valid email address', () => {
  assert.deepEqual(parseClaimDetails('GIFT_CARD', { email: 'winner@example.com' }), { email: 'winner@example.com' });
  assert.throws(() => parseClaimDetails('GIFT_CARD', { email: 'not-an-email', address: 'private data' }));
});

test('physical claims reject missing delivery details and unexpected fields', () => {
  assert.throws(() => parseClaimDetails('PHYSICAL', { email: 'winner@example.com' }));
  assert.throws(() => parseClaimDetails('PHYSICAL', {
    fullName: 'Demo Winner', phone: '+91 90000 00000', address: '1 Sample Street',
    city: 'Pune', state: 'Maharashtra', pinCode: '411001', accountNumber: 'not allowed',
  }));
});

test('giveaway configuration validates fee currency and configured dates', () => {
  const valid = {
    eventId: 'GW-TEST', slug: 'test-reward', title: 'Test Reward', label: 'DEMO',
    description: 'Description', descriptionLong: 'Long description', visual: 'phone',
    value: 'Sample', prizeType: 'PHYSICAL', status: 'UPCOMING',
    fee: { currency: 'SVES', amount: 500 }, winnerCount: 1,
    startsAt: '2026-11-01T00:00:00.000Z', endsAt: '2026-11-03T00:00:00.000Z',
    drawAt: '2026-11-03T00:00:00.000Z', eligibility: 'Eligible accounts',
    rules: ['One entry per user'],
  };
  assert.equal(adminGiveawaySchema.parse(valid).fee.currency, 'SVES');
  const multiPrize = adminGiveawaySchema.parse({
    ...valid,
    prizes: [
      { prizeId: 'grand-prize', position: 1, name: 'Phone', description: 'First prize', visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', winnerCount: 1 },
      { prizeId: 'gift-cards', position: 2, name: 'Gift card', description: 'Second prize', visual: 'voucher', value: 'Sample', prizeType: 'GIFT_CARD', winnerCount: 5 },
    ],
  });
  assert.equal(multiPrize.prizes[1].winnerCount, 5);
  assert.throws(() => adminGiveawaySchema.parse({
    ...valid,
    prizes: [
      { prizeId: 'same', position: 1, name: 'Phone', description: 'First prize', visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', winnerCount: 1 },
      { prizeId: 'same', position: 2, name: 'Gift card', description: 'Second prize', visual: 'voucher', value: 'Sample', prizeType: 'GIFT_CARD', winnerCount: 1 },
    ],
  }));
  assert.throws(() => adminGiveawaySchema.parse({ ...valid, fee: { currency: 'USD', amount: 500 } }));
  assert.throws(() => adminGiveawaySchema.parse({ ...valid, endsAt: '2026-10-30T00:00:00.000Z' }));
});

test('winner selection is unique and never exceeds the configured winner count', () => {
  const participants = Array.from({ length: 8 }, (_, index) => ({ id: String(index) }));
  const selected = chooseRandomWinners(participants, 4);
  assert.equal(selected.length, 4);
  assert.equal(new Set(selected.map((participant) => participant.id)).size, 4);
  assert.equal(chooseRandomWinners(participants.slice(0, 2), 10).length, 2);
  assert.equal(chooseRandomWinners([], 1).length, 0);
});

test('activity giveaway configuration validates awarded entries and activity types', () => {
  const valid = {
    eventId: 'GW-ACTIVITIES', slug: 'activity-reward', title: 'Activity Reward', label: 'TEST',
    description: 'Complete activities for entries.', descriptionLong: 'Complete activities for entries.',
    visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', status: 'UPCOMING',
    winnerCount: 1, prizes: [
      { prizeId: 'phone', position: 1, name: 'Phone', description: 'Grand prize.', visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', winnerCount: 1 },
    ],
    activities: [
      { activityId: 'profile', title: 'Complete your profile', description: 'Verify your account.', entries: 2, type: 'PROFILE_COMPLETION' },
      { activityId: 'check-in', title: 'Daily check-in', description: 'Check in each day.', entries: 1, type: 'DAILY_CHECK_IN' },
    ],
    startsAt: '2026-11-01T00:00:00.000Z', endsAt: '2026-11-03T00:00:00.000Z',
    drawAt: '2026-11-03T00:00:00.000Z', eligibility: 'Eligible accounts', rules: [],
  };
  assert.equal(adminGiveawaySchema.parse(valid).activities.length, 2);
  assert.throws(() => adminGiveawaySchema.parse({
    ...valid,
    activities: [valid.activities[0], { ...valid.activities[1], activityId: 'profile' }],
  }));
  assert.throws(() => adminGiveawaySchema.parse({
    ...valid,
    activities: [{ ...valid.activities[0], entries: 0 }],
  }));
});

test('weighted winner selection returns unique participants and respects requested count', () => {
  const participants = [
    { userId: 'user-1', entries: 5 },
    { userId: 'user-2', entries: 2 },
    { userId: 'user-3', entries: 1 },
  ];
  const selected = chooseWeightedWinners(participants, 2);
  assert.equal(selected.length, 2);
  assert.equal(new Set(selected.map((participant) => participant.userId)).size, 2);
  assert.ok(selected.every((participant) => participant.entries > 0));
  assert.equal(chooseWeightedWinners(participants.slice(0, 1), 5).length, 1);
});

test('legacy giveaways receive a compatible default prize and configured tiers retain their order', () => {
  const legacy = getGiveawayPrizes({
    title: 'Legacy reward',
    description: 'Existing configuration.',
    visual: 'phone',
    value: 'Sample',
    prizeType: 'PHYSICAL',
    winnerCount: 1,
  });
  assert.equal(legacy[0].prizeId, 'default');
  assert.equal(legacy[0].name, 'Legacy reward');
  const configured = getGiveawayPrizes({
    prizes: [
      { prizeId: 'second', position: 2, name: 'Second', winnerCount: 3 },
      { prizeId: 'first', position: 1, name: 'First', winnerCount: 1 },
    ],
  });
  assert.deepEqual(configured.map((prize) => prize.prizeId), ['first', 'second']);
});

test('public winner identifiers are masked and database enforces one join per user/event', () => {
  assert.equal(maskUserId('VE10025'), 'VE****25');
  const compoundIndexes = Participation.schema.indexes().map(([keys]) => keys);
  assert.ok(compoundIndexes.some((keys) => keys.userId === 1 && keys.giveawayId === 1));
  assert.ok(Giveaway.schema.path('fee').schema.path('currency').enumValues.includes('TOKENS'));
});

test('project wallet ledger has unique per-wallet idempotency and no transfer or cashout transaction types', () => {
  const compoundIndexes = WalletTransaction.schema.indexes().map(([keys]) => keys);
  assert.ok(compoundIndexes.some((keys) => keys.walletId === 1 && keys.idempotencyKey === 1));
  assert.deepEqual(WalletTransaction.schema.path('type').enumValues, ['DEMO_CREDIT', 'ADMIN_CREDIT', 'LEGACY_MIGRATION', 'GIVEAWAY_DEBIT', 'REVERSAL']);
});
