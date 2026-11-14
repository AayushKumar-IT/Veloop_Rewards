import Giveaway from '../models/Giveaway.js';
import Participation from '../models/Participation.js';
import { giveawaySeeds } from '../data/giveawayData.js';

export async function publishSeedGiveaways() {
  for (const { eventId } of giveawaySeeds) {
    const giveaway = await Giveaway.findOne({ eventId }).select('_id');
    if (!giveaway) continue;
    const participantCount = await Participation.countDocuments({ giveawayId: giveaway.id });
    await Giveaway.updateOne(
      { _id: giveaway.id },
      { $set: { isDemo: false, participantCount } },
    );
  }
}
