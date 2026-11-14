import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { requireInternalWalletCredits } from '../src/middleware/productionGates.js';

async function withProductionServer(callback) {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}

test('production participation endpoints require account authentication', async () => {
  const previousApproval = process.env.PRODUCTION_CONTENT_APPROVED;
  process.env.PRODUCTION_CONTENT_APPROVED = 'true';
  try {
    await withProductionServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/giveaways/GW-TEST/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(response.status, 401);
      assert.equal((await response.json()).code, 'LOGIN_REQUIRED');
      const activityResponse = await fetch(`${baseUrl}/api/giveaways/GW-TEST/activities/daily-check-in/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(activityResponse.status, 401);
      assert.equal((await activityResponse.json()).code, 'LOGIN_REQUIRED');
    });
  } finally {
    if (previousApproval === undefined) delete process.env.PRODUCTION_CONTENT_APPROVED;
    else process.env.PRODUCTION_CONTENT_APPROVED = previousApproval;
  }
});

test('production hides giveaway and winner content until the production catalog is approved', async () => {
  const previousApproval = process.env.PRODUCTION_CONTENT_APPROVED;
  delete process.env.PRODUCTION_CONTENT_APPROVED;
  try {
    await withProductionServer(async (baseUrl) => {
      for (const path of [
        '/api/giveaways',
        '/api/giveaways/previous/winners',
        '/api/giveaways/GW-TEST',
        '/api/giveaways/GW-TEST/winners',
      ]) {
        const response = await fetch(`${baseUrl}${path}`);
        assert.equal(response.status, 503);
        assert.equal((await response.json()).code, 'PRODUCTION_CONTENT_NOT_APPROVED');
      }
      const joinResponse = await fetch(`${baseUrl}/api/giveaways/GW-TEST/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(joinResponse.status, 503);
      assert.equal((await joinResponse.json()).code, 'PRODUCTION_CONTENT_NOT_APPROVED');
      const activityResponse = await fetch(`${baseUrl}/api/giveaways/GW-TEST/activities/daily-check-in/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(activityResponse.status, 503);
      assert.equal((await activityResponse.json()).code, 'PRODUCTION_CONTENT_NOT_APPROVED');
    });
  } finally {
    if (previousApproval === undefined) delete process.env.PRODUCTION_CONTENT_APPROVED;
    else process.env.PRODUCTION_CONTENT_APPROVED = previousApproval;
  }
});

test('production wallet crediting requires an explicit deployment opt-in', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousWalletCredits = process.env.INTERNAL_WALLET_CREDITS_ENABLED;
  const restore = () => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousWalletCredits === undefined) delete process.env.INTERNAL_WALLET_CREDITS_ENABLED;
    else process.env.INTERNAL_WALLET_CREDITS_ENABLED = previousWalletCredits;
  };
  const invoke = () => {
    let response;
    let nextCalled = false;
    requireInternalWalletCredits({}, {
      status(statusCode) { this.statusCode = statusCode; return this; },
      json(body) { response = { status: this.statusCode, body }; },
    }, () => { nextCalled = true; });
    return response ?? { status: nextCalled ? 200 : 500 };
  };
  try {
    process.env.NODE_ENV = 'production';
    process.env.INTERNAL_WALLET_CREDITS_ENABLED = 'false';
    assert.deepEqual(invoke(), {
      status: 404,
      body: { code: 'WALLET_CREDITING_UNAVAILABLE', message: 'Administrative wallet crediting is disabled.' },
    });
    process.env.INTERNAL_WALLET_CREDITS_ENABLED = 'true';
    assert.deepEqual(invoke(), { status: 200 });
  } finally {
    restore();
  }
});

test('production never exposes sandbox wallet mutations', async () => {
  await withProductionServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/admin/sandbox-wallets/credits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.test', currency: 'VES', amount: 100, reason: 'test only' }),
    });
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, 'SANDBOX_WALLET_UNAVAILABLE');
    const reversalResponse = await fetch(`${baseUrl}/api/admin/sandbox-wallet-transactions/507f1f77bcf86cd799439011/reversal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'test only' }),
    });
    assert.equal(reversalResponse.status, 404);
    assert.equal((await reversalResponse.json()).code, 'SANDBOX_WALLET_UNAVAILABLE');
  });
});
