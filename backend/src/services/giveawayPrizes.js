export function getGiveawayPrizes(giveaway) {
  if (giveaway.prizes?.length) {
    return [...giveaway.prizes]
      .sort((left, right) => left.position - right.position)
      .map((prize) => typeof prize.toObject === 'function' ? prize.toObject() : prize);
  }

  return [{
    prizeId: 'default',
    position: 1,
    name: giveaway.title,
    description: giveaway.description,
    visual: giveaway.visual,
    value: giveaway.value,
    prizeType: giveaway.prizeType,
    winnerCount: giveaway.winnerCount,
  }];
}
