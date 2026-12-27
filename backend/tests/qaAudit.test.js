const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { io: ioClient } = require(
  path.resolve(__dirname, '../../frontend/node_modules/socket.io-client')
);

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-krikbuzz-qa';
process.env.NODE_ENV = 'test';

const { app } = require('../server');
const { initializeSocket } = require('../sockets');
const Match = require('../models/Match');
const {
  DEFAULT_TEAM_A,
  DEFAULT_TEAM_B,
  createInitialInningsStates,
} = require('../services/cricketEngine');
const { recordBallEvent } = require('../services/matchService');
const { resetSimulatorStateForTests } = require('../services/simulatorService');

let mongod;
let testServer;
let baseUrl;
let ioServer;
let matchAId;
let matchBId;

describe('Phase 4 QA Audit Tests: Multi-client WS, Isolation, Scoring & Security', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    testServer = http.createServer(app);
    ioServer = initializeSocket(testServer);
    app.set('io', ioServer);

    await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${testServer.address().port}`;

    const matchA = await Match.create({
      title: 'Match A — QA 1-Over Chase',
      maxOvers: 1,
      isDemo: false,
      teams: { teamA: DEFAULT_TEAM_A, teamB: DEFAULT_TEAM_B },
      inningsState: createInitialInningsStates(DEFAULT_TEAM_A, DEFAULT_TEAM_B),
    });

    const matchB = await Match.create({
      title: 'Match B — Isolation Check',
      maxOvers: 20,
      isDemo: false,
      teams: { teamA: DEFAULT_TEAM_A, teamB: DEFAULT_TEAM_B },
      inningsState: createInitialInningsStates(DEFAULT_TEAM_A, DEFAULT_TEAM_B),
    });

    matchAId = matchA.id;
    matchBId = matchB.id;
  });

  after(async () => {
    await resetSimulatorStateForTests();
    if (ioServer) ioServer.close();
    if (testServer) await new Promise((resolve) => testServer.close(resolve));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('broadcasts to multiple fans in Match A under 1s while keeping Match B isolated', async () => {
    const fanA1 = ioClient(baseUrl, { path: '/ws', query: { matchId: matchAId }, transports: ['websocket'] });
    const fanA2 = ioClient(baseUrl, { path: '/ws', query: { matchId: matchAId }, transports: ['websocket'] });
    const fanB1 = ioClient(baseUrl, { path: '/ws', query: { matchId: matchBId }, transports: ['websocket'] });

    await Promise.all([
      new Promise((r) => fanA1.on('room:joined', r)),
      new Promise((r) => fanA2.on('room:joined', r)),
      new Promise((r) => fanB1.on('room:joined', r)),
    ]);

    let fanBReceived = false;
    fanB1.on('ball', () => {
      fanBReceived = true;
    });

    const start = Date.now();
    const p1 = new Promise((r) => fanA1.once('ball', r));
    const p2 = new Promise((r) => fanA2.once('ball', r));

    await recordBallEvent(matchAId, { deliveryType: 'triple' }, ioServer);
    const [m1, m2] = await Promise.all([p1, p2]);
    const elapsedMs = Date.now() - start;

    assert.equal(m1.seq, 1);
    assert.equal(m2.seq, 1);
    assert.equal(m1.ball.runsScored, 3);
    assert.ok(elapsedMs < 1000, `Expected <1000ms latency, got ${elapsedMs}ms`);

    // Give fanB1 a brief moment to verify no cross-room leak
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(fanBReceived, false);

    fanA1.disconnect();
    fanA2.disconnect();
    fanB1.disconnect();
  });

  it('handles bye, legbye, and completes 2nd-innings target chase accurately', async () => {
    // Match A already has 1 legal ball (3 runs) in innings 1. Bowl 5 more legal balls:
    // bye(2), legbye(1), dot, dot, dot -> Innings 1 finishes at 6/0 (1.0 ov), target = 7
    await recordBallEvent(matchAId, { deliveryType: 'bye', extraRuns: 2 }, ioServer);
    await recordBallEvent(matchAId, { deliveryType: 'legbye', extraRuns: 1 }, ioServer);
    await recordBallEvent(matchAId, { deliveryType: 'dot' }, ioServer);
    await recordBallEvent(matchAId, { deliveryType: 'dot' }, ioServer);
    const endInn1 = await recordBallEvent(matchAId, { deliveryType: 'dot' }, ioServer);

    assert.equal(endInn1.match.currentInnings, 2);
    assert.equal(endInn1.scoreboard.innings[1].totalRuns, 6);
    assert.equal(endInn1.scoreboard.activeInnings.target, 7);

    // Innings 2: four + four -> 8 runs >= target 7 -> AUS wins by 10 wicket(s)
    await recordBallEvent(matchAId, { deliveryType: 'four' }, ioServer);
    const chaseWin = await recordBallEvent(matchAId, { deliveryType: 'four' }, ioServer);

    assert.equal(chaseWin.match.status, 'completed');
    assert.equal(chaseWin.scoreboard.activeInnings.totalRuns, 8);
    assert.ok(chaseWin.match.resultSummary.includes('won by 10 wicket'));
  });

  it('enforces CORS allowed origins and never exposes passwordHash in auth responses', async () => {
    const badCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://malicious-site.example' },
    });
    assert.equal(badCors.status, 403);

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        name: 'Security Check User',
        email: 'sec@qa.live',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const data = await signupRes.json();
    assert.equal(data.user.passwordHash, undefined);
  });
});
