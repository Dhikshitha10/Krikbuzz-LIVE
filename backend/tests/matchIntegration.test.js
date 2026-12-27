const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const bcrypt = require('bcryptjs');

// Load socket.io-client from frontend node_modules if not in backend node_modules
const { io: ioClient } = require(
  path.resolve(__dirname, '../../frontend/node_modules/socket.io-client')
);

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-krikbuzz-phase2';
process.env.NODE_ENV = 'test';

const { app } = require('../server');
const { initializeSocket } = require('../sockets');
const User = require('../models/User');
const { Ball } = require('../models/Ball');
const { ensureDemoMatchExists, recordBallEvent } = require('../services/matchService');
const { resetSimulatorStateForTests } = require('../services/simulatorService');

let mongod;
let testServer;
let baseUrl;
let ioServer;
let fanToken;
let adminToken;
let matchId;

async function apiFetch(route, options = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe('KRIKBUZZ LIVE Integration Tests (API, MongoDB, Auth & Socket.IO)', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    // Create dedicated HTTP + Socket.IO server on an ephemeral port
    testServer = http.createServer(app);
    ioServer = initializeSocket(testServer);
    app.set('io', ioServer);

    await new Promise((resolve) => {
      testServer.listen(0, '127.0.0.1', resolve);
    });
    const addr = testServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Seed an admin user directly in test DB
    const passwordHash = await bcrypt.hash('AdminPass123!', 10);
    await User.create({
      name: 'Test Admin',
      email: 'admin@test.live',
      passwordHash,
      role: 'admin',
    });

    const demoMatch = await ensureDemoMatchExists();
    matchId = demoMatch.id;
  });

  after(async () => {
    await resetSimulatorStateForTests();
    if (ioServer) ioServer.close();
    if (testServer) await new Promise((resolve) => testServer.close(resolve));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('GET /api/health reports ok and connected test database', async () => {
    const { status, body } = await apiFetch('/api/health');
    assert.equal(status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.database.connected, true);
  });

  it('supports fan signup, duplicate prevention, login, and /api/auth/me', async () => {
    const signupRes = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Fan',
        email: 'fan@test.live',
        password: 'FanPassword123!',
      }),
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.body.user.role, 'fan');
    assert.ok(signupRes.body.token);
    fanToken = signupRes.body.token;

    const dupRes = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Fan 2',
        email: 'fan@test.live',
        password: 'FanPassword123!',
      }),
    });
    assert.equal(dupRes.status, 409);

    const badLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'fan@test.live', password: 'WrongPassword' }),
    });
    assert.equal(badLogin.status, 401);

    const adminLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@test.live', password: 'AdminPass123!' }),
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.user.role, 'admin');
    adminToken = adminLogin.body.token;

    const meRes = await apiFetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'fan@test.live');
  });

  it('persists sequential balls, rejects duplicate seq, and filters GET /balls?since=', async () => {
    const r1 = await recordBallEvent(matchId, { deliveryType: 'four' }, ioServer);
    const r2 = await recordBallEvent(matchId, { deliveryType: 'single' }, ioServer);
    const r3 = await recordBallEvent(matchId, { deliveryType: 'wide', extraRuns: 1 }, ioServer);

    assert.equal(r1.ball.seq, 1);
    assert.equal(r2.ball.seq, 2);
    assert.equal(r3.ball.seq, 3);
    assert.equal(r3.scoreboard.activeInnings.totalRuns, 6);
    assert.equal(r3.scoreboard.activeInnings.legalBalls, 2);

    // Unique index { matchId, seq } prevents duplicate sequence numbers
    await assert.rejects(
      () =>
        Ball.create({
          matchId,
          innings: 1,
          overNumber: 0,
          ballNumber: 1,
          seq: 1,
          totalRuns: 0,
          isLegalDelivery: true,
          deliveryType: 'dot',
          batter: 'A',
          nonStriker: 'B',
          bowler: 'C',
        }),
      (err) => err.code === 11000
    );

    const sinceRes = await apiFetch(`/api/matches/${matchId}/balls?since=1`);
    assert.equal(sinceRes.status, 200);
    assert.equal(sinceRes.body.balls.length, 2);
    assert.deepEqual(
      sinceRes.body.balls.map((b) => b.seq),
      [2, 3]
    );

    const invalidIdRes = await apiFetch('/api/matches/not-a-valid-id/balls?since=0');
    assert.equal(invalidIdRes.status, 400);

    const invalidSinceRes = await apiFetch(`/api/matches/${matchId}/balls?since=-5`);
    assert.equal(invalidSinceRes.status, 400);
  });

  it('broadcasts live balls over /ws and replays missed balls on reconnect', async () => {
    // 1. Connect with since=1 to test reconnect replay of seq 2 and 3
    const replayed = [];
    const liveReceived = [];

    const client = ioClient(baseUrl, {
      path: '/ws',
      query: { matchId, since: '1' },
      transports: ['websocket'],
    });

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket replay timeout')), 5000);
      client.on('ball', (msg) => {
        if (msg.replayed) {
          replayed.push(msg);
        } else {
          liveReceived.push(msg);
        }
      });
      client.on('replay:complete', () => {
        clearTimeout(timeout);
        resolve();
      });
      client.on('connect_error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    assert.deepEqual(
      replayed.map((m) => m.seq),
      [2, 3]
    );

    // 2. Record a new ball and verify real-time broadcast arrives with type:'ball' and seq:4
    const livePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Live ball broadcast timeout')), 5000);
      client.on('ball', (msg) => {
        if (!msg.replayed && msg.seq === 4) {
          clearTimeout(timeout);
          resolve(msg);
        }
      });
    });

    await recordBallEvent(matchId, { deliveryType: 'six' }, ioServer);
    const liveMsg = await livePromise;

    assert.equal(liveMsg.type, 'ball');
    assert.equal(liveMsg.seq, 4);
    assert.equal(liveMsg.ball.runsScored, 6);

    client.disconnect();
  });

  it('enforces admin-only simulator control and prevents duplicate simulator instances', async () => {
    const unauth = await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ action: 'start' }),
    });
    assert.equal(unauth.status, 401);

    const fanRes = await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ action: 'start' }),
    });
    assert.equal(fanRes.status, 403);

    const adminStart = await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'start', intervalMs: 3000 }),
    });
    assert.equal(adminStart.status, 200);
    assert.equal(adminStart.body.running, true);

    const duplicateStart = await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'start', intervalMs: 3000 }),
    });
    assert.equal(duplicateStart.status, 409);

    const adminStop = await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'stop' }),
    });
    assert.equal(adminStop.status, 200);
    assert.equal(adminStop.body.running, false);
  });
});
