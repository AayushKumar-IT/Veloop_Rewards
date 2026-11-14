import mongoose from 'mongoose';
import Giveaway from '../models/Giveaway.js';
import Participation from '../models/Participation.js';
import Winner from '../models/Winner.js';
import AuditLog from '../models/AuditLog.js';
import { chooseWeightedWinners } from './participationService.js';
import { maskUserId } from './security.js';
import { getGiveawayPrizes } from './giveawayPrizes.js';

export async function finalizeWinners(giveawayKey, requestId, adminId) {
  const giveaway = await Giveaway.findOne({ $or: [{ eventId: giveawayKey }, { slug: giveawayKey }] });
  if (!giveaway) throw Object.assign(new Error('This giveaway is no longer available.'), { statusCode: 404, codeName: 'GIVEAWAY_NOT_FOUND' });
  if (giveaway.endsAt > new Date()) throw Object.assign(new Error('Winners can only be selected after the giveaway ends.'), { statusCode: 409, codeName: 'GIVEAWAY_NOT_ENDED' });
  if (giveaway.winnersFinalizedAt) throw Object.assign(new Error('Winners have already been finalized.'), { statusCode: 409, codeName: 'WINNERS_ALREADY_FINALIZED' });
  const participants = await Participation.find({ giveawayId: giveaway.id, status: 'CONFIRMED' }).select('userId entries');
  if (!participants.length) throw Object.assign(new Error('There are no eligible participants for this draw.'), { statusCode: 409, codeName: 'NO_ELIGIBLE_PARTICIPANTS' });
  const remainingParticipants = [...participants];
  const prizeWinners = getGiveawayPrizes(giveaway).flatMap((prize) => {
    const selected = chooseWeightedWinners(remainingParticipants, prize.winnerCount);
    const selectedIds = new Set(selected.map((participant) => String(participant.userId)));
    for (let index = remainingParticipants.length - 1; index >= 0; index -= 1) {
      if (selectedIds.has(String(remainingParticipants[index].userId))) remainingParticipants.splice(index, 1);
    }
    return selected.map((participant) => ({ participant, prize }));
  });
  if (!prizeWinners.length) throw Object.assign(new Error('There are no eligible participants for this draw.'), { statusCode: 409, codeName: 'NO_ELIGIBLE_PARTICIPANTS' });
  const session = await mongoose.startSession();
  let winners;
  try {
    await session.withTransaction(async () => {
      const updated = await Giveaway.findOneAndUpdate(
        { _id: giveaway.id, winnersFinalizedAt: null, endsAt: { $lte: new Date() } },
        { $set: { status: 'ENDED', winnersFinalizedAt: new Date() } },
        { new: true, session },
      );
      if (!updated) throw Object.assign(new Error('Winners have already been finalized.'), { statusCode: 409, codeName: 'WINNERS_ALREADY_FINALIZED' });
      winners = await Winner.create(prizeWinners.map(({ participant, prize }) => ({
        giveawayId: giveaway.id,
        userId: participant.userId,
        prizeId: prize.prizeId,
        prizeType: prize.prizeType,
        publicUserId: maskUserId(participant.userId),
        prize: prize.name,
        event: giveaway.title,
        date: new Date(),
        selectionMethod: 'AUTHORIZED_DRAW',
      })), { session, ordered: true });
      await AuditLog.create([{
        userId: adminId, action: 'WINNER_SELECTED', giveawayId: giveaway.id,
        result: `FINALIZED_${winners.length}`, requestId,
      }], { session });
    });
  } finally { await session.endSession(); }
  return winners;
}
