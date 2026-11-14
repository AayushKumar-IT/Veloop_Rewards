import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import Giveaway from '../src/models/Giveaway.js';
import Participation from '../src/models/Participation.js';
import EntryTransaction from '../src/models/EntryTransaction.js';
import Wallet from '../src/models/Wallet.js';
import WalletTransaction from '../src/models/WalletTransaction.js';
import Winner from '../src/models/Winner.js';
import PrizeClaim from '../src/models/PrizeClaim.js';
import AuditLog from '../src/models/AuditLog.js';
import FraudEvent from '../src/models/FraudEvent.js';
import { joinGiveaway } from '../src/services/participationService.js';
import { clearTestOutbox, readTestOutbox, setAccountEmailTransportForTests } from '../src/services/accountEmail.js';

test('MongoDB account, entry, draw, and claim lifecycle', {
  timeout: 60000,
  skip: process.env.RUN_INTEGRATION_TESTS !== 'true',
}, async () => {
  assert.ok(process.env.JWT_SECRET, 'Set JWT_SECRET in backend/.env to run integration tests.');
  assert.ok(process.env.CLAIM_ENCRYPTION_KEY, 'Set CLAIM_ENCRYPTION_KEY in backend/.env to run integration tests.');
  assert.ok(process.env.MONGO_URI, 'Set MONGO_URI in backend/.env to run integration tests.');

  await mongoose.connect(process.env.MONGO_URI);
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const marker = `integration-${crypto.randomUUID()}`;
  const password = `Integration-${crypto.randomUUID()}!`;
  const email = `${marker}@example.test`;
  const adminEmail = `admin-${marker}@example.test`;
  const eventId = `GW-${marker}`;
  const slug = marker;
  let participant;
  let admin;
  let giveaway;
  let activityGiveaway;
  let standaloneGiveaway;
  let standaloneUser;
  let standaloneToken;
  let demoGiveaway;
  let lowBalanceGiveaway;
  let reversibleGiveaway;
  let adminCreatedGiveawayId;
  let secondaryParticipant;
  let stage = 'signup';

  async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
    return fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }

  try {
    const readinessResponse = await request('/api/health/ready');
    assert.equal(readinessResponse.status, 200);
    assert.deepEqual(await readinessResponse.json(), { status: 'ready' });

    const signupResponse = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Integration Participant', email, password },
    });
    assert.equal(signupResponse.status, 201);
    const signup = await signupResponse.json();
    assert.equal(signup.user.balances.VES, 850);
    const participantWallet = await Wallet.findOne({ userId: signup.user.id });
    assert.ok(participantWallet);
    assert.equal(await WalletTransaction.countDocuments({ walletId: participantWallet.id }), 3);

    stage = 'standalone production account and wallet';
    const standaloneSettings = ['NODE_ENV', 'DEMO_MODE'];
    const previousStandaloneSettings = new Map(standaloneSettings.map((key) => [key, process.env[key]]));
    process.env.NODE_ENV = 'production';
    process.env.DEMO_MODE = 'false';
    setAccountEmailTransportForTests(async () => {});
    try {
      clearTestOutbox();
      const standaloneSignupResponse = await request('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Standalone Production User', email: `standalone-${marker}@example.test`, password },
      });
      assert.equal(standaloneSignupResponse.status, 201);
      const standaloneSignup = await standaloneSignupResponse.json();
      assert.equal(standaloneSignup.requiresEmailVerification, true);
      assert.equal(standaloneSignup.user, undefined);
      standaloneUser = await User.findOne({ email: `standalone-${marker}@example.test` }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
      assert.ok(standaloneUser);
      assert.equal(standaloneUser.emailVerified, false);
      const standaloneWallet = await Wallet.findOne({ userId: standaloneUser.id });
      assert.ok(standaloneWallet);
      assert.deepEqual(standaloneWallet.balances.toObject(), { VES: 0, SVES: 0, TOKENS: 0 });
      assert.equal(await WalletTransaction.countDocuments({ walletId: standaloneWallet.id }), 0);
      const verificationEmail = readTestOutbox().find((message) => message.subject.includes('Verify'));
      assert.ok(verificationEmail);
      const verificationToken = new URL(verificationEmail.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
      const unverifiedLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: standaloneUser.email, password },
      });
      assert.equal(unverifiedLogin.status, 403);
      assert.equal((await unverifiedLogin.json()).code, 'EMAIL_VERIFICATION_REQUIRED');
      const verifiedEmail = await request('/api/auth/verify-email', { method: 'POST', body: { token: verificationToken } });
      assert.equal(verifiedEmail.status, 200);
      assert.equal((await verifiedEmail.json()).success, true);
      const reusedVerification = await request('/api/auth/verify-email', { method: 'POST', body: { token: verificationToken } });
      assert.equal(reusedVerification.status, 400);
      const standaloneLoginResponse = await request('/api/auth/login', {
        method: 'POST',
        body: { email: standaloneUser.email, password },
      });
      assert.equal(standaloneLoginResponse.status, 200);
      standaloneToken = (await standaloneLoginResponse.json()).token;
      const resetRequest = await request('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: standaloneUser.email },
      });
      assert.equal(resetRequest.status, 202);
      const resetEmail = readTestOutbox().find((message) => message.subject.includes('Reset'));
      assert.ok(resetEmail);
      const resetToken = new URL(resetEmail.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
      const resetPassword = `Updated-${crypto.randomUUID()}!`;
      const resetResponse = await request('/api/auth/reset-password', {
        method: 'POST',
        body: { token: resetToken, password: resetPassword },
      });
      assert.equal(resetResponse.status, 200);
      const staleSessionResponse = await request('/api/wallet', { token: standaloneToken });
      assert.equal(staleSessionResponse.status, 401);
      const reusedReset = await request('/api/auth/reset-password', {
        method: 'POST',
        body: { token: resetToken, password: resetPassword },
      });
      assert.equal(reusedReset.status, 400);
      const resetLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: standaloneUser.email, password: resetPassword },
      });
      assert.equal(resetLogin.status, 200);
      standaloneToken = (await resetLogin.json()).token;
      const standaloneWalletResponse = await request('/api/wallet', { token: standaloneToken });
      assert.equal(standaloneWalletResponse.status, 200);
      assert.deepEqual((await standaloneWalletResponse.json()).wallet.balances, { VES: 0, SVES: 0, TOKENS: 0 });
    } finally {
      for (const [key, value] of previousStandaloneSettings) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      setAccountEmailTransportForTests(null);
    }

    const loginResponse = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(loginResponse.status, 200);
    const login = await loginResponse.json();

    const now = new Date();
    const startsAt = new Date(now.getTime() - 60_000);
    const endsAt = new Date(now.getTime() + 60 * 60_000);
    participant = await User.findOne({ email });
    admin = await User.create({
      name: 'Integration Admin',
      email: adminEmail,
      passwordHash: await bcrypt.hash(password, 4),
      role: 'ADMIN',
      emailVerified: true,
    });
    giveaway = await Giveaway.create({
      eventId,
      slug,
      title: 'Integration Test Reward',
      label: 'TEST',
      description: 'Temporary integration test giveaway.',
      descriptionLong: 'Temporary integration test giveaway.',
      visual: 'voucher',
      value: 'Test',
      prizeType: 'DIGITAL',
      status: 'ACTIVE',
      fee: { currency: 'VES', amount: 25 },
      winnerCount: 2,
      prizes: [
        { prizeId: 'primary-prize', position: 1, name: 'Integration Test Reward', description: 'Primary test reward.', visual: 'voucher', value: 'Test', prizeType: 'DIGITAL', winnerCount: 1 },
        { prizeId: 'additional-prize', position: 2, name: 'Additional Integration Reward', description: 'Additional test reward.', visual: 'voucher', value: 'Test', prizeType: 'DIGITAL', winnerCount: 1 },
      ],
      participantCount: 0,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Integration test account.',
      rules: [],
    });
    activityGiveaway = await Giveaway.create({
      eventId: `${eventId}-ACTIVITY`,
      slug: `${slug}-activity`,
      title: 'Activity Entry Integration Reward',
      label: 'TEST',
      description: 'Verifies activity-based entries.',
      descriptionLong: 'Verifies activity-based entries.',
      visual: 'phone',
      value: 'Sample',
      prizeType: 'PHYSICAL',
      status: 'ACTIVE',
      winnerCount: 1,
      prizes: [
        { prizeId: 'phone', position: 1, name: 'Phone', description: 'Grand prize.', visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', winnerCount: 1 },
      ],
      activities: [
        { activityId: 'complete-profile', title: 'Complete your profile', description: 'Verify your account.', entries: 2, type: 'PROFILE_COMPLETION' },
        { activityId: 'daily-check-in', title: 'Daily check-in', description: 'Check in once each day.', entries: 1, type: 'DAILY_CHECK_IN' },
      ],
      participantCount: 0,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Integration test account.',
      rules: [],
    });
    standaloneGiveaway = await Giveaway.create({
      eventId: `${eventId}-STANDALONE`,
      slug: `${slug}-standalone`,
      title: 'Standalone Production Wallet Reward',
      label: 'TEST',
      description: 'Verifies standalone production wallet participation.',
      descriptionLong: 'Verifies standalone production wallet participation.',
      visual: 'voucher',
      value: 'Test',
      prizeType: 'DIGITAL',
      status: 'ACTIVE',
      fee: { currency: 'VES', amount: 25 },
      winnerCount: 1,
      participantCount: 0,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Integration test account.',
      rules: [],
    });
    lowBalanceGiveaway = await Giveaway.create({
      eventId: `${eventId}-LOW`,
      slug: `${slug}-low`,
      title: 'Insufficient Balance Integration Reward',
      label: 'TEST',
      description: 'Verifies failed wallet debits roll back.',
      descriptionLong: 'Verifies failed wallet debits roll back.',
      visual: 'voucher',
      value: 'Test',
      prizeType: 'DIGITAL',
      status: 'ACTIVE',
      fee: { currency: 'VES', amount: 1000 },
      winnerCount: 1,
      participantCount: 0,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Integration test account.',
      rules: [],
    });
    demoGiveaway = await Giveaway.create({
      eventId: `${eventId}-DEMO`,
      slug: `${slug}-demo`,
      title: 'Hidden Sample Reward',
      label: 'DEMO',
      description: 'A sample campaign hidden from public listings.',
      descriptionLong: 'A sample campaign hidden from public listings.',
      visual: 'voucher',
      value: 'Sample',
      prizeType: 'DIGITAL',
      status: 'ACTIVE',
      isDemo: true,
      fee: { currency: 'VES', amount: 25 },
      winnerCount: 1,
      participantCount: 125,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Development only.',
      rules: [],
    });
    await Winner.create({
      giveawayId: demoGiveaway.id,
      publicUserId: 'DEMO-WINNER',
      prize: 'Hidden Sample Reward',
      event: 'Hidden Sample Reward',
      date: now,
      selectionMethod: 'DEMO_HISTORY',
    });

    const adminLoginResponse = await request('/api/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password },
    });
    assert.equal(adminLoginResponse.status, 200);
    const adminLogin = await adminLoginResponse.json();
    assert.equal(adminLogin.user.role, 'ADMIN');

    stage = 'hiding sample campaigns from public surfaces';
    const adminGiveawaysResponse = await request('/api/admin/giveaways', { token: adminLogin.token });
    assert.equal(adminGiveawaysResponse.status, 200);
    assert.equal((await adminGiveawaysResponse.json()).giveaways.some((entry) => entry.id === demoGiveaway.eventId), true);
    const publicGiveawaysResponse = await request('/api/giveaways');
    assert.equal(publicGiveawaysResponse.status, 200);
    const publicGiveaways = await publicGiveawaysResponse.json();
    assert.equal(publicGiveaways.giveaways.some((entry) => entry.id === demoGiveaway.eventId), false);
    assert.equal(publicGiveaways.giveaways.some((entry) => entry.id === eventId), true);
    assert.equal(
      publicGiveaways.stats.participants,
      publicGiveaways.giveaways.reduce((total, entry) => total + entry.participants, 0),
    );
    assert.equal(Object.hasOwn(publicGiveaways, 'demo'), false);
    const hiddenSampleRoutes = [
      `/api/giveaways/${demoGiveaway.eventId}`,
      `/api/giveaways/${demoGiveaway.slug}/winners`,
      `/api/giveaways/${demoGiveaway.eventId}/my-status`,
      `/api/giveaways/${demoGiveaway.eventId}/my-claim`,
    ];
    for (const path of hiddenSampleRoutes) {
      const response = await request(path, { token: login.token });
      assert.equal(response.status, 404, `${path} should hide sample campaign data`);
    }
    await assert.rejects(
      joinGiveaway({
        user: participant,
        giveawayKey: demoGiveaway.eventId,
        requestId: crypto.randomUUID(),
        idempotencyKey: crypto.randomUUID(),
        deviceId: `hidden-${crypto.randomUUID()}`,
      }),
      (error) => error.statusCode === 404 && error.codeName === 'GIVEAWAY_NOT_FOUND',
    );
    const sampleClaimResponse = await request(`/api/giveaways/${demoGiveaway.eventId}/claim`, {
      method: 'POST',
      body: { email },
      token: login.token,
    });
    assert.equal(sampleClaimResponse.status, 404);
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.VES, 850);
    const publicHistoryResponse = await request('/api/giveaways/previous/winners');
    assert.equal(publicHistoryResponse.status, 200);
    assert.equal((await publicHistoryResponse.json()).winners.some((winner) => winner.prize === 'Hidden Sample Reward'), false);

    stage = 'server-verified giveaway activity entries';
    const activityCompletionPath = `/api/giveaways/${activityGiveaway.eventId}/activities`;
    const profileEntryResponse = await request(`${activityCompletionPath}/complete-profile/complete`, {
      method: 'POST',
      body: {},
      token: login.token,
    });
    assert.equal(profileEntryResponse.status, 201);
    assert.equal((await profileEntryResponse.json()).participation.entries, 2);
    const dailyCheckIns = await Promise.all([
      request(`${activityCompletionPath}/daily-check-in/complete`, { method: 'POST', body: {}, token: login.token }),
      request(`${activityCompletionPath}/daily-check-in/complete`, { method: 'POST', body: {}, token: login.token }),
    ]);
    assert.deepEqual(dailyCheckIns.map((response) => response.status).sort(), [200, 201]);
    const activityStatusResponse = await request(`/api/giveaways/${activityGiveaway.eventId}/my-status`, { token: login.token });
    const activityStatus = await activityStatusResponse.json();
    assert.equal(activityStatus.entries, 3);
    assert.equal(activityStatus.participating, true);
    assert.equal(activityStatus.activities.find((activity) => activity.activityId === 'daily-check-in').completed, true);
    assert.equal(await Participation.countDocuments({ userId: participant.id, giveawayId: activityGiveaway.id }), 1);
    assert.equal((await Giveaway.findById(activityGiveaway.id)).participantCount, 1);
    await assert.rejects(
      joinGiveaway({
        user: participant,
        giveawayKey: activityGiveaway.eventId,
        requestId: crypto.randomUUID(),
        idempotencyKey: crypto.randomUUID(),
      }),
      (error) => error.statusCode === 409 && error.codeName === 'ACTIVITIES_REQUIRED',
    );
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.VES, 850);

    stage = 'standalone production wallet credit and entry';
    const productionSettings = ['NODE_ENV', 'DEMO_MODE', 'INTERNAL_WALLET_CREDITS_ENABLED', 'PRODUCTION_CONTENT_APPROVED'];
    const previousSettings = new Map(productionSettings.map((key) => [key, process.env[key]]));
    process.env.NODE_ENV = 'production';
    process.env.DEMO_MODE = 'false';
    process.env.INTERNAL_WALLET_CREDITS_ENABLED = 'true';
    process.env.PRODUCTION_CONTENT_APPROVED = 'true';
    try {
      const standaloneCreditResponse = await request('/api/admin/wallets/credits', {
        method: 'POST',
        body: { email: `standalone-${marker}@example.test`, currency: 'VES', amount: 100, reason: 'Production integration test credit' },
        token: adminLogin.token,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      });
      assert.equal(standaloneCreditResponse.status, 201);
      assert.equal((await standaloneCreditResponse.json()).transaction.type, 'ADMIN_CREDIT');
      const standaloneJoin = await joinGiveaway({
        user: standaloneUser,
        giveawayKey: standaloneGiveaway.eventId,
        requestId: crypto.randomUUID(),
        idempotencyKey: crypto.randomUUID(),
        deviceId: `standalone-${crypto.randomUUID()}`,
      });
      assert.equal(standaloneJoin.replayed, false);
      const standaloneWalletAfterJoin = await request('/api/wallet', { token: standaloneToken });
      assert.equal((await standaloneWalletAfterJoin.json()).wallet.balances.VES, 75);
      assert.equal(await Participation.countDocuments({ giveawayId: standaloneGiveaway.id }), 1);
    } finally {
      for (const [key, value] of previousSettings) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }

    stage = 'administrative wallet credit';
    const creditHeaders = { 'Idempotency-Key': crypto.randomUUID() };
    const creditResponse = await request('/api/admin/wallets/credits', {
      method: 'POST',
      body: { email, currency: 'SVES', amount: 250, reason: 'Integration test credit' },
      token: adminLogin.token,
      headers: creditHeaders,
    });
    assert.equal(creditResponse.status, 201);
    const credited = await creditResponse.json();
    assert.equal(credited.wallet.balances.SVES, 1450);
    assert.equal(credited.wallet.transferable, false);
    assert.equal(credited.transaction.memo, 'Integration test credit');
    assert.equal(credited.transaction.type, 'ADMIN_CREDIT');
    const replayCreditResponse = await request('/api/admin/wallets/credits', {
      method: 'POST',
      body: { email, currency: 'SVES', amount: 250, reason: 'Integration test credit' },
      token: adminLogin.token,
      headers: creditHeaders,
    });
    assert.equal(replayCreditResponse.status, 200);
    assert.equal((await replayCreditResponse.json()).replayed, true);
    const conflictingCreditResponse = await request('/api/admin/wallets/credits', {
      method: 'POST',
      body: { email, currency: 'SVES', amount: 251, reason: 'Different amount' },
      token: adminLogin.token,
      headers: creditHeaders,
    });
    assert.equal(conflictingCreditResponse.status, 409);
    assert.equal((await conflictingCreditResponse.json()).code, 'IDEMPOTENCY_KEY_REUSED');
    assert.equal(await WalletTransaction.countDocuments({ walletId: participantWallet.id }), 4);
    assert.equal(await AuditLog.countDocuments({ userId: admin.id, action: 'ADMIN_WALLET_CREDIT' }), 2);
    const concurrentCreditHeaders = { 'Idempotency-Key': crypto.randomUUID() };
    const concurrentCreditRequests = await Promise.all([
      request('/api/admin/wallets/credits', {
        method: 'POST',
        body: { email, currency: 'SVES', amount: 100, reason: 'Concurrent retry test' },
        token: adminLogin.token,
        headers: concurrentCreditHeaders,
      }),
      request('/api/admin/wallets/credits', {
        method: 'POST',
        body: { email, currency: 'SVES', amount: 100, reason: 'Concurrent retry test' },
        token: adminLogin.token,
        headers: concurrentCreditHeaders,
      }),
    ]);
    assert.deepEqual(concurrentCreditRequests.map((response) => response.status).sort(), [200, 201]);
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.SVES, 1550);
    assert.equal(await WalletTransaction.countDocuments({ walletId: participantWallet.id }), 5);
    assert.equal(await AuditLog.countDocuments({ userId: admin.id, action: 'ADMIN_WALLET_CREDIT' }), 3);

    stage = 'admin giveaway creation';
    const adminGiveawayResponse = await request('/api/admin/giveaways', {
      method: 'POST',
      token: adminLogin.token,
      body: {
        eventId: `${eventId}-ADMIN`,
        slug: `${slug}-admin`,
        title: 'Admin Created Integration Reward',
        label: 'TEST',
        description: 'Created through the admin endpoint.',
        descriptionLong: 'Created through the admin endpoint.',
        visual: 'voucher',
        value: 'Test',
        prizeType: 'DIGITAL',
        status: 'UPCOMING',
        fee: { currency: 'VES', amount: 5 },
        winnerCount: 1,
        prizes: [
          { prizeId: 'phone', position: 1, name: 'Phone', description: 'Top prize.', visual: 'phone', value: 'Sample', prizeType: 'PHYSICAL', winnerCount: 1 },
          { prizeId: 'gift-cards', position: 2, name: 'Gift cards', description: 'Additional prizes.', visual: 'voucher', value: 'Sample', prizeType: 'GIFT_CARD', winnerCount: 3 },
        ],
        startsAt: new Date(now.getTime() + 60 * 60_000).toISOString(),
        endsAt: new Date(now.getTime() + 2 * 60 * 60_000).toISOString(),
        drawAt: new Date(now.getTime() + 2 * 60 * 60_000).toISOString(),
        eligibility: 'Integration test account.',
        rules: ['One entry per account.'],
      },
    });
    assert.equal(adminGiveawayResponse.status, 201);
    const createdAdminGiveaway = await adminGiveawayResponse.json();
    adminCreatedGiveawayId = createdAdminGiveaway.giveaway.id;

    const adminListResponse = await request('/api/admin/giveaways', { token: adminLogin.token });
    assert.equal(adminListResponse.status, 200);
    const adminList = await adminListResponse.json();
    assert.equal(adminList.giveaways.some((entry) => entry.id === adminCreatedGiveawayId), true);
    assert.equal(adminList.giveaways.some((entry) => entry.id === demoGiveaway.eventId), true);
    const configuredGiveaway = adminList.giveaways.find((entry) => entry.id === adminCreatedGiveawayId);
    assert.equal(configuredGiveaway.prizes.length, 2);
    assert.equal(configuredGiveaway.prizes[1].winnerCount, 3);

    stage = 'request tampering';
    const tamperedJoin = await request(`/api/giveaways/${eventId}/join`, {
      method: 'POST',
      body: { amount: 1, currency: 'TOKENS', userId: 'tampered-user' },
      token: login.token,
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Device-ID': `tampered-${crypto.randomUUID()}` },
    });
    assert.equal(tamperedJoin.status, 400);
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.VES, 850);

    const joinHeaders = {
      'Idempotency-Key': crypto.randomUUID(),
      'X-Device-ID': `device-${crypto.randomUUID()}`,
    };
    stage = 'first entry';
    const concurrentJoinResponses = await Promise.all([
      request(`/api/giveaways/${eventId}/join`, { method: 'POST', body: {}, token: login.token, headers: joinHeaders }),
      request(`/api/giveaways/${eventId}/join`, { method: 'POST', body: {}, token: login.token, headers: joinHeaders }),
    ]);
    assert.deepEqual(concurrentJoinResponses.map((response) => response.status).sort(), [200, 201]);
    const concurrentJoinResults = await Promise.all(concurrentJoinResponses.map((response) => response.json()));
    assert.equal(concurrentJoinResults.find((result) => result.replayed)?.replayed, true);

    stage = 'shared-device suspicious participation';
    const secondaryEmail = `secondary-${marker}@example.test`;
    const secondarySignupResponse = await request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Integration Secondary', email: secondaryEmail, password },
    });
    assert.equal(secondarySignupResponse.status, 201);
    const secondarySignup = await secondarySignupResponse.json();
    secondaryParticipant = await User.findById(secondarySignup.user.id);
    const blockedSharedDeviceResponse = await request(`/api/giveaways/${eventId}/join`, {
      method: 'POST',
      body: {},
      token: secondarySignup.token,
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Device-ID': joinHeaders['X-Device-ID'] },
    });
    assert.equal(blockedSharedDeviceResponse.status, 409);
    assert.equal((await blockedSharedDeviceResponse.json()).code, 'SUSPICIOUS_ACTIVITY');
    assert.equal(await Participation.countDocuments({ userId: secondaryParticipant.id, giveawayId: giveaway.id }), 0);
    assert.equal((await Wallet.findOne({ userId: secondaryParticipant.id })).balances.VES, 850);
    assert.equal(await FraudEvent.countDocuments({ userId: secondaryParticipant.id, giveawayId: giveaway.id, action: 'REVIEW_REQUIRED' }), 1);
    const fraudEvent = await FraudEvent.findOne({ userId: secondaryParticipant.id, giveawayId: giveaway.id });
    const fraudQueueResponse = await request('/api/admin/fraud-events', { token: adminLogin.token });
    assert.equal(fraudQueueResponse.status, 200);
    const fraudQueue = await fraudQueueResponse.json();
    assert.equal(fraudQueue.events.some((event) => event.id === fraudEvent.id), true);
    assert.equal(JSON.stringify(fraudQueue).includes(secondaryEmail), false);
    const fraudReviewResponse = await request(`/api/admin/fraud-events/${fraudEvent.id}/review`, {
      method: 'PATCH',
      body: { status: 'REVIEWED' },
      token: adminLogin.token,
    });
    assert.equal(fraudReviewResponse.status, 200);
    assert.equal((await FraudEvent.findById(fraudEvent.id)).reviewStatus, 'REVIEWED');
    const reviewedAccountRetry = await request(`/api/giveaways/${eventId}/join`, {
      method: 'POST',
      body: {},
      token: secondarySignup.token,
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Device-ID': `different-device-${crypto.randomUUID()}` },
    });
    assert.equal(reviewedAccountRetry.status, 201);
    assert.equal((await Wallet.findOne({ userId: secondaryParticipant.id })).balances.VES, 825);

    stage = 'auditable demo wallet reversal';
    reversibleGiveaway = await Giveaway.create({
      eventId: `${eventId}-REVERSAL`,
      slug: `${slug}-reversal`,
      title: 'Reversal Integration Reward',
      label: 'TEST',
      description: 'Verifies compensating wallet transactions.',
      descriptionLong: 'Verifies compensating wallet transactions.',
      visual: 'voucher',
      value: 'Test',
      prizeType: 'DIGITAL',
      status: 'ACTIVE',
      fee: { currency: 'VES', amount: 70 },
      winnerCount: 1,
      participantCount: 0,
      startsAt,
      endsAt,
      drawAt: endsAt,
      eligibility: 'Integration test account.',
      rules: [],
    });
    const reversibleJoinResponse = await request(`/api/giveaways/${reversibleGiveaway.eventId}/join`, {
      method: 'POST',
      body: {},
      token: secondarySignup.token,
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Device-ID': `reversal-${crypto.randomUUID()}` },
    });
    assert.equal(reversibleJoinResponse.status, 201);
    const originalDebit = await WalletTransaction.findOne({
      userId: secondaryParticipant.id,
      type: 'GIVEAWAY_DEBIT',
      referenceId: reversibleGiveaway.eventId,
    });
    assert.ok(originalDebit);
    assert.equal((await Wallet.findOne({ userId: secondaryParticipant.id })).balances.VES, 755);
    const reversalPath = `/api/admin/sandbox-wallet-transactions/${originalDebit.id}/reversal`;
    const reversalBody = { reason: 'Integration test reversal' };
    const reversalResponse = await request(reversalPath, { method: 'POST', body: reversalBody, token: adminLogin.token });
    assert.equal(reversalResponse.status, 201);
    const reversalResult = await reversalResponse.json();
    assert.equal(reversalResult.transaction.type, 'REVERSAL');
    assert.equal((await Wallet.findOne({ userId: secondaryParticipant.id })).balances.VES, 825);
    assert.equal((await Participation.findOne({ userId: secondaryParticipant.id, giveawayId: reversibleGiveaway.id })).status, 'BLOCKED');
    assert.equal((await EntryTransaction.findOne({ userId: secondaryParticipant.id, giveawayId: reversibleGiveaway.id })).status, 'REVERSED');
    assert.equal((await Giveaway.findById(reversibleGiveaway.id)).participantCount, 0);
    const reversalReplay = await request(reversalPath, { method: 'POST', body: reversalBody, token: adminLogin.token });
    assert.equal(reversalReplay.status, 200);
    assert.equal((await reversalReplay.json()).replayed, true);
    assert.equal((await Wallet.findOne({ userId: secondaryParticipant.id })).balances.VES, 825);
    const reversalMismatch = await request(reversalPath, {
      method: 'POST',
      body: { reason: 'Different reversal reason' },
      token: adminLogin.token,
    });
    assert.equal(reversalMismatch.status, 409);

    stage = 'balance and participation verification';
    const profileResponse = await request('/api/auth/me', { token: login.token });
    const profile = await profileResponse.json();
    assert.equal(profile.user.balances.VES, 825);
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.VES, 825);
    const walletLedger = await WalletTransaction.find({ walletId: participantWallet.id }).sort({ createdAt: 1 });
    assert.equal(walletLedger.length, 6);
    const entryDebit = walletLedger.find((transaction) => transaction.type === 'GIVEAWAY_DEBIT');
    assert.ok(entryDebit);
    assert.equal(entryDebit.balanceBefore, 850);
    assert.equal(entryDebit.balanceAfter, 825);
    const walletResponse = await request('/api/wallet', { token: login.token });
    assert.equal(walletResponse.status, 200);
    const walletSnapshot = await walletResponse.json();
    assert.equal(walletSnapshot.wallet.balances.VES, 825);
    assert.equal(walletSnapshot.wallet.balances.SVES, 1550);
    assert.equal(walletSnapshot.wallet.transactions.some((transaction) => transaction.memo === 'Integration test credit'), true);
    assert.equal(walletSnapshot.wallet.transferable, false);
    assert.equal(walletSnapshot.wallet.cashValue, false);

    stage = 'insufficient wallet balance rollback';
    const insufficientEntry = await request(`/api/giveaways/${lowBalanceGiveaway.eventId}/join`, {
      method: 'POST',
      body: {},
      token: login.token,
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Device-ID': crypto.randomUUID() },
    });
    assert.equal(insufficientEntry.status, 409);
    assert.equal((await insufficientEntry.json()).code, 'INSUFFICIENT_VE_BALANCE');
    assert.equal((await Wallet.findOne({ userId: participant.id })).balances.VES, 825);
    assert.equal(await Participation.countDocuments({ userId: participant.id, giveawayId: lowBalanceGiveaway.id }), 0);
    assert.equal(await WalletTransaction.countDocuments({ walletId: participantWallet.id }), 6);
    assert.equal(await Participation.countDocuments({ userId: participant.id, giveawayId: giveaway.id }), 1);
    assert.equal(await EntryTransaction.countDocuments({ userId: participant.id, giveawayId: giveaway.id }), 1);
    const participationStatusResponse = await request(`/api/giveaways/${eventId}/my-status`, { token: login.token });
    assert.equal(participationStatusResponse.status, 200);
    assert.equal((await participationStatusResponse.json()).participating, true);

    await Giveaway.updateOne({ _id: giveaway.id }, { $set: { endsAt: new Date(Date.now() - 1000), drawAt: new Date(Date.now() - 1000) } });
    stage = 'winner selection';
    const drawResponse = await request(`/api/admin/giveaways/${slug}/select-winners`, {
      method: 'POST',
      body: {},
      token: adminLogin.token,
    });
    assert.equal(drawResponse.status, 201);
    assert.equal((await drawResponse.json()).winners.length, 2);

    const publicWinnersResponse = await request(`/api/giveaways/${slug}/winners`);
    const publicWinners = await publicWinnersResponse.json();
    assert.equal(publicWinners.status, 'FINALIZED');
    assert.equal(publicWinners.winners.length, 2);
    assert.deepEqual(new Set(publicWinners.winners.map((winner) => winner.prizeId)), new Set(['primary-prize', 'additional-prize']));
    assert.equal(JSON.stringify(publicWinners).includes(email), false);
    const archivedResponse = await request(`/api/admin/giveaways/${slug}/status`, {
      method: 'PATCH',
      body: { status: 'ARCHIVED' },
      token: adminLogin.token,
    });
    assert.equal(archivedResponse.status, 200);
    await assert.rejects(
      joinGiveaway({
        user: participant,
        giveawayKey: eventId,
        requestId: crypto.randomUUID(),
        idempotencyKey: crypto.randomUUID(),
        deviceId: `archived-${crypto.randomUUID()}`,
      }),
      (error) => error.statusCode === 409 && error.codeName === 'GIVEAWAY_ENDED',
    );

    const claimResponse = await request(`/api/giveaways/${slug}/claim`, {
      method: 'POST',
      body: { email },
      token: login.token,
    });
    stage = 'claim submission';
    assert.equal(claimResponse.status, 201);
    const claim = await PrizeClaim.findOne({ giveawayId: giveaway.id }).select('+encryptedDetails');
    assert.ok(claim);
    assert.equal(claim.encryptedDetails.ciphertext.includes(email), false);

    const adminClaimListResponse = await request('/api/admin/claims', { token: adminLogin.token });
    assert.equal(adminClaimListResponse.status, 200);
    const adminClaimList = await adminClaimListResponse.json();
    assert.equal(adminClaimList.claims.some((entry) => entry.id === claim.id), true);
    assert.equal(JSON.stringify(adminClaimList).includes(email), false);

    const decryptedClaimResponse = await request(`/api/admin/claims/${claim.id}`, { token: adminLogin.token });
    stage = 'admin claim review';
    assert.equal(decryptedClaimResponse.status, 200);
    assert.equal((await decryptedClaimResponse.json()).claim.details.email, email);
    assert.equal(await AuditLog.countDocuments({
      userId: admin.id,
      action: 'CLAIM_DETAILS_ACCESSED',
      giveawayId: giveaway.id,
    }), 1);

    const processingResponse = await request(`/api/admin/claims/${claim.id}/status`, {
      method: 'PATCH',
      body: { status: 'PROCESSING' },
      token: adminLogin.token,
    });
    stage = 'claim processing';
    assert.equal(processingResponse.status, 200);

    const completedResponse = await request(`/api/admin/claims/${claim.id}/status`, {
      method: 'PATCH',
      body: { status: 'COMPLETED' },
      token: adminLogin.token,
    });
    stage = 'claim completion';
    assert.equal(completedResponse.status, 200);
    assert.equal((await Winner.findById(claim.winnerId)).status, 'CLAIMED');

    const privateClaimResponse = await request(`/api/giveaways/${slug}/my-claim`, { token: login.token });
    assert.equal(privateClaimResponse.status, 200);
    assert.equal((await privateClaimResponse.json()).claim.status, 'COMPLETED');

    const forbiddenResponse = await request('/api/admin/giveaways', { token: login.token });
    stage = 'non-admin authorization';
    assert.equal(forbiddenResponse.status, 403);

    stage = 'authentication rate limit';
    let rateLimitResponse;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      rateLimitResponse = await request('/api/auth/login', {
        method: 'POST',
        body: { email: `rate-limit-${marker}@example.test`, password },
      });
      if (rateLimitResponse.status === 429) break;
      assert.equal(rateLimitResponse.status, 401);
    }
    assert.equal(rateLimitResponse.status, 429);
    assert.equal((await rateLimitResponse.json()).code, 'RATE_LIMITED');
  } catch (error) {
    console.error(`Integration failure during ${stage}: ${error.message}`);
    throw error;
  } finally {
    server.closeAllConnections();
    server.close();
    if (giveaway) {
      await Promise.all([
        Participation.deleteMany({ giveawayId: giveaway.id }),
        EntryTransaction.deleteMany({ giveawayId: giveaway.id }),
        WalletTransaction.deleteMany({ userId: participant?.id }),
        Winner.deleteMany({ giveawayId: giveaway.id }),
        PrizeClaim.deleteMany({ giveawayId: giveaway.id }),
        AuditLog.deleteMany({ giveawayId: giveaway.id }),
        Giveaway.deleteOne({ _id: giveaway.id }),
      ]);
    }
    if (standaloneGiveaway) {
      await Promise.all([
        Participation.deleteMany({ giveawayId: standaloneGiveaway.id }),
        EntryTransaction.deleteMany({ giveawayId: standaloneGiveaway.id }),
        AuditLog.deleteMany({ giveawayId: standaloneGiveaway.id }),
        Giveaway.deleteOne({ _id: standaloneGiveaway.id }),
      ]);
    }
    if (lowBalanceGiveaway) {
      await Promise.all([
        Participation.deleteMany({ giveawayId: lowBalanceGiveaway.id }),
        AuditLog.deleteMany({ giveawayId: lowBalanceGiveaway.id }),
        Giveaway.deleteOne({ _id: lowBalanceGiveaway.id }),
      ]);
    }
    if (demoGiveaway) {
      await Promise.all([
        Winner.deleteMany({ giveawayId: demoGiveaway.id }),
        Giveaway.deleteOne({ _id: demoGiveaway.id }),
      ]);
    }
    if (reversibleGiveaway) {
      await Promise.all([
        Participation.deleteMany({ giveawayId: reversibleGiveaway.id }),
        EntryTransaction.deleteMany({ giveawayId: reversibleGiveaway.id }),
        AuditLog.deleteMany({ giveawayId: reversibleGiveaway.id }),
        Giveaway.deleteOne({ _id: reversibleGiveaway.id }),
      ]);
    }
    if (activityGiveaway) {
      await Promise.all([
        Participation.deleteMany({ giveawayId: activityGiveaway.id }),
        AuditLog.deleteMany({ giveawayId: activityGiveaway.id }),
        Giveaway.deleteOne({ _id: activityGiveaway.id }),
      ]);
    }
    if (adminCreatedGiveawayId) {
      const createdGiveaway = await Giveaway.findOne({ eventId: adminCreatedGiveawayId }).select('_id');
      if (createdGiveaway) {
        await Promise.all([
          AuditLog.deleteMany({ giveawayId: createdGiveaway.id }),
          Giveaway.deleteOne({ _id: createdGiveaway.id }),
        ]);
      }
    }
    if (participant || admin || standaloneUser) {
      const userIds = [participant?.id, secondaryParticipant?.id, admin?.id, standaloneUser?.id].filter(Boolean);
      await Promise.all([
        AuditLog.deleteMany({ userId: { $in: userIds } }),
        FraudEvent.deleteMany({ userId: { $in: userIds } }),
        WalletTransaction.deleteMany({ userId: { $in: userIds } }),
        Wallet.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    }
    await mongoose.disconnect();
  }
});
