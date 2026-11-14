const startsAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
const endsAt = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000);
const drawAt = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000);

export const giveawaySeeds = [
  {
    eventId: 'GW-PHONE-2026',
    slug: 'reward-edit',
    title: 'The VELOOP Reward Edit',
    label: 'EXCLUSIVE GIVEAWAY',
    description: 'Complete simple activities, collect entries and get a chance to win.',
    visual: 'phone',
    value: '₹1,34,900',
    prizeType: 'PHYSICAL',
    winners: 19,
    prizes: [
      { prizeId: 'iphone-15-pro', position: 1, name: 'iPhone 15 Pro', description: 'A little more room for the things you love.', visual: 'phone', value: '₹1,34,900', prizeType: 'PHYSICAL', winnerCount: 1 },
      { prizeId: 'apple-watch-series-9', position: 2, name: 'Apple Watch Series 9', description: 'A thoughtful companion for every kind of day.', visual: 'watch', value: '₹41,900', prizeType: 'PHYSICAL', winnerCount: 3 },
      { prizeId: 'airpods-pro', position: 3, name: 'AirPods Pro', description: 'Make space for your next favourite soundtrack.', visual: 'audio', value: '₹24,900', prizeType: 'PHYSICAL', winnerCount: 5 },
      { prizeId: 'amazon-gift-card', position: 4, name: 'Amazon Gift Card', description: 'A useful little treat for something on your list.', visual: 'voucher', value: '₹2,000', prizeType: 'GIFT_CARD', winnerCount: 10 },
    ],
    activities: [
      { activityId: 'complete-profile', title: 'Complete your profile', description: 'Verify your email and make sure your account details are complete.', entries: 2, type: 'PROFILE_COMPLETION' },
      { activityId: 'daily-check-in', title: 'Daily check-in', description: 'Check in once each day while the giveaway is live.', entries: 1, type: 'DAILY_CHECK_IN' },
    ],
  },
].map((item) => ({
  ...item,
  isDemo: false,
  descriptionLong: item.description,
  status: 'ACTIVE',
  startsAt,
  endsAt,
  drawAt,
  eligibility: 'Eligible, signed-in VELOOP Rewards accounts; official event rules apply.',
  rules: ['Complete eligible activities to earn giveaway entries.', 'One profile completion and one daily check-in per UTC day are eligible.', 'Entries are assigned to your account and used in the authorized prize draw.', 'Winners are published after an authorized draw is finalized.', 'Winners must submit a claim within 7 days of announcement.'],
  prizes: item.prizes ?? [{
    prizeId: item.slug,
    position: 1,
    name: item.title,
    description: item.description,
    visual: item.visual,
    value: item.value,
    prizeType: item.prizeType,
    winnerCount: item.winners,
  }],
  claimDeadlineDays: 7,
  participationSettings: { onePerUser: true, allowReentry: true },
}));

export const demoHistoryEventId = 'GW-HISTORY-DEMO';
export const previousWinnerSeeds = [
  { publicUserId: 'VE****82', prize: 'iPhone 15 Pro', event: 'August Reward Edit', date: new Date('2026-08-05T12:00:00.000Z'), visual: 'phone' },
  { publicUserId: 'VE****42', prize: 'Apple Watch Series 9', event: 'Summer Rewards', date: new Date('2026-08-06T12:00:00.000Z'), visual: 'watch' },
  { publicUserId: 'VE****27', prize: 'AirPods Pro', event: 'Summer Rewards', date: new Date('2026-08-06T12:00:00.000Z'), visual: 'audio' },
];
