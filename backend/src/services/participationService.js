import { randomInt } from 'node:crypto';
import mongoose from 'mongoose';
import Giveaway from '../models/Giveaway.js';
import Participation from '../models/Participation.js';
import EntryTransaction from '../models/EntryTransaction.js';
import FraudEvent from '../models/FraudEvent.js';
import AuditLog from '../models/AuditLog.js';
import { hashDeviceId, maskUserId } from './security.js';
import { debitWallet } from './walletService.js';

function apiError(statusCode, codeName, message) {
  return Object.assign(new Error(message), { statusCode, codeName });
}

export async function completeGiveawayActivity({ user, giveawayKey, activityId, requestId }) {
  if (!user.isEligible) throw apiError(403, 'PARTICIPATION_BLOCKED', 'This account is not currently eligible to participate.');
  const giveaway = await Giveaway.findOne({
    $or: [{ eventId: giveawayKey }, { slug: giveawayKey }],
    isDemo: { $ne: true },
  });
  if (!giveaway) throw apiError(404, 'GIVEAWAY_NOT_FOUND', 'This giveaway is no longer available.');
  const activity = giveaway.activities.find((item) => item.activityId === activityId);
  if (!activity) throw apiError(404, 'ACTIVITY_NOT_FOUND', 'This activity is not available for this giveaway.');
  if (activity.type === 'PROFILE_COMPLETION' && (!user.name?.trim() || !user.email?.trim() || !user.emailVerified)) {
    throw apiError(409, 'ACTIVITY_NOT_COMPLETE', 'Verify your email and complete your profile before claiming this activity.');
  }

  const now = new Date();
  if (giveaway.startsAt > now) throw apiError(409, 'GIVEAWAY_NOT_ACTIVE', 'This giveaway has not started yet.');
  if (!['ACTIVE', 'UPCOMING'].includes(giveaway.status) || giveaway.endsAt <= now) {
    throw apiError(409, 'GIVEAWAY_ENDED', 'This giveaway has ended. Check out the winners and get ready for the next reward.');
  }

  const dayKey = now.toISOString().slice(0, 10);
  const activityKey = activity.type === 'DAILY_CHECK_IN' ? `${activityId}:${dayKey}` : activityId;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const session = await mongoose.startSession();
    let response;
    try {
      await session.withTransaction(async () => {
        const transactionTime = new Date();
        const liveGiveaway = await Giveaway.findOne({
          _id: giveaway.id,
          status: { $in: ['ACTIVE', 'UPCOMING'] },
          startsAt: { $lte: transactionTime },
          endsAt: { $gt: transactionTime },
        }).session(session);
        if (!liveGiveaway) throw apiError(409, 'GIVEAWAY_NOT_ACTIVE', 'This giveaway is no longer accepting entries.');

        let participation = await Participation.findOne({ userId: user.id, giveawayId: liveGiveaway.id }).session(session);
        const isNewParticipant = !participation;
        if (!participation) {
          [participation] = await Participation.create([{
            userId: user.id,
            giveawayId: liveGiveaway.id,
            idempotencyKey: `activities:${user.id}:${liveGiveaway.id}`,
            status: 'CONFIRMED',
            entries: 0,
          }], { session });
        }

        const update = await Participation.updateOne({
          _id: participation.id,
          'activities.activityKey': { $ne: activityKey },
        }, {
          $push: { activities: { activityKey, activityId, entries: activity.entries, completedAt: transactionTime } },
          $inc: { entries: activity.entries },
          $set: { status: 'CONFIRMED' },
        }, { session });
        if (!update.modifiedCount) {
          participation = await Participation.findById(participation.id).session(session);
          response = { participation, replayed: true };
          return;
        }

        if (isNewParticipant) {
          await Giveaway.updateOne({ _id: liveGiveaway.id }, { $inc: { participantCount: 1 } }, { session });
        }
        await AuditLog.create([{
          userId: user.id,
          action: 'GIVEAWAY_ACTIVITY_COMPLETED',
          giveawayId: liveGiveaway.id,
          amount: activity.entries,
          result: activityId,
          requestId,
        }], { session });
        participation = await Participation.findById(participation.id).session(session);
        response = { participation, replayed: false };
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
      return response;
    } catch (error) {
      if (error.code === 11000 && attempt === 0) continue;
      throw error;
    } finally {
      await session.endSession();
    }
  }
  throw apiError(409, 'ACTIVITY_RETRY_REQUIRED', 'Please retry this activity.');
}

export async function joinGiveaway({ user, giveawayKey, requestId, idempotencyKey, deviceId }) {
  if (!user.isEligible) throw apiError(403, 'PARTICIPATION_BLOCKED', 'This account is not currently eligible to participate.');
  const giveaway = await Giveaway.findOne({
    $or: [{ eventId: giveawayKey }, { slug: giveawayKey }],
    isDemo: { $ne: true },
  });
  if (!giveaway) throw apiError(404, 'GIVEAWAY_NOT_FOUND', 'This giveaway is no longer available.');
  if (giveaway.activities?.length) throw apiError(409, 'ACTIVITIES_REQUIRED', 'Complete an eligible activity to earn entries for this giveaway.');
  const replay = await Participation.findOne({ userId: user.id, idempotencyKey });
  if (replay) {
    if (String(replay.giveawayId) !== String(giveaway.id)) {
      throw apiError(409, 'IDEMPOTENCY_KEY_REUSED', 'This participation request has already been used.');
    }
    return { participation: replay, replayed: true };
  }

  const now = new Date();
  if (giveaway.startsAt > now) throw apiError(409, 'GIVEAWAY_NOT_ACTIVE', 'This giveaway has not started yet.');
  if (!['ACTIVE', 'UPCOMING'].includes(giveaway.status) || giveaway.endsAt <= now) throw apiError(409, 'GIVEAWAY_ENDED', 'This giveaway has ended. Check out the winners and get ready for the next reward.');

  const alreadyJoined = await Participation.exists({ userId: user.id, giveawayId: giveaway.id });
  if (alreadyJoined) {
    const sameRequest = await Participation.findOne({ userId: user.id, giveawayId: giveaway.id, idempotencyKey });
    if (sameRequest) return { participation: sameRequest, replayed: true };
    throw apiError(409, 'ALREADY_PARTICIPATING', 'You are already participating in this giveaway.');
  }

  const deviceHash = hashDeviceId(deviceId);
  if (deviceHash) {
    const otherAccount = await Participation.exists({ giveawayId: giveaway.id, userId: { $ne: user.id }, deviceHash });
    if (otherAccount) {
      await FraudEvent.create({
        userId: user.id, giveawayId: giveaway.id, deviceHash, riskScore: 35,
        reason: 'A device signal is shared by multiple accounts and requires manual review.',
        signals: ['SHARED_DEVICE_SIGNAL'], action: 'REVIEW_REQUIRED', requestId,
      });
      await AuditLog.create({
        userId: user.id,
        action: 'FRAUD_FLAGGED',
        giveawayId: giveaway.id,
        result: 'ENTRY_BLOCKED_PENDING_REVIEW',
        requestId,
      });
      throw apiError(409, 'SUSPICIOUS_ACTIVITY', 'We could not verify this participation request. Please try again later or contact support if you believe this is an error.');
    }
  }

  const session = await mongoose.startSession();
  let participation;
  try {
    await session.withTransaction(async () => {
      const transactionTime = new Date();
      const liveGiveaway = await Giveaway.findOneAndUpdate({
        _id: giveaway.id,
        status: { $in: ['ACTIVE', 'UPCOMING'] },
        startsAt: { $lte: transactionTime },
        endsAt: { $gt: transactionTime },
      }, { $set: { status: 'ACTIVE' } }, { new: true, session });
      if (!liveGiveaway) throw apiError(409, 'GIVEAWAY_NOT_ACTIVE', 'This giveaway is no longer accepting entries.');
      const fee = liveGiveaway.fee;
      [participation] = await Participation.create([{
        userId: user.id,
        giveawayId: liveGiveaway.id,
        entryCurrency: fee.currency,
        entryAmount: fee.amount,
        deviceHash,
        idempotencyKey,
        status: 'CONFIRMED',
      }], { session });
      const { balanceBefore, balanceAfter } = await debitWallet({
        userId: user.id,
        currency: fee.currency,
        amount: fee.amount,
        referenceId: liveGiveaway.eventId,
        idempotencyKey: `giveaway-entry:${idempotencyKey}`,
        requestId,
        session,
      });
      await EntryTransaction.create([{
        userId: user.id,
        giveawayId: liveGiveaway.id,
        participationId: participation.id,
        currency: fee.currency,
        amount: fee.amount,
        type: 'GIVEAWAY_ENTRY',
        status: 'SUCCESS',
        balanceBefore,
        balanceAfter,
        requestId,
      }], { session });
      await Giveaway.updateOne({ _id: liveGiveaway.id }, { $inc: { participantCount: 1 } }, { session });
      await AuditLog.create([{
        userId: user.id, action: 'JOIN_GIVEAWAY', giveawayId: liveGiveaway.id,
        amount: fee.amount, currency: fee.currency,
        result: 'SUCCESS', requestId,
      }], { session });
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
  } catch (error) {
    if (error.code === 11000) {
      const replay = await Participation.findOne({ userId: user.id, idempotencyKey });
      if (replay && String(replay.giveawayId) === String(giveaway.id)) {
        return { participation: replay, replayed: true };
      }
      throw apiError(409, 'ALREADY_PARTICIPATING', 'You are already participating in this giveaway.');
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return { participation, replayed: false, maskedId: maskUserId(user.id) };
}

export function chooseRandomWinners(participants, winnerCount) {
  const pool = [...participants];
  const selected = [];
  const count = Math.min(winnerCount, pool.length);
  for (let index = 0; index < count; index += 1) {
    const chosenIndex = randomInt(pool.length);
    selected.push(pool[chosenIndex]);
    pool.splice(chosenIndex, 1);
  }
  return selected;
}

export function chooseWeightedWinners(participations, winnerCount) {
  const pool = participations.map((participation) => ({
    userId: participation.userId,
    entries: Math.max(1, Number(participation.entries ?? 0)),
  })).filter((participation) => participation.entries > 0);
  const selected = [];
  while (selected.length < winnerCount && pool.length) {
    const totalEntries = pool.reduce((total, item) => total + item.entries, 0);
    if (!totalEntries) break;
    let ticket = randomInt(totalEntries);
    let selectedIndex = 0;
    for (let index = 0; index < pool.length; index += 1) {
      ticket -= pool[index].entries;
      if (ticket < 0) {
        selectedIndex = index;
        break;
      }
    }
    selected.push(pool[selectedIndex]);
    pool.splice(selectedIndex, 1);
  }
  return selected;
}
