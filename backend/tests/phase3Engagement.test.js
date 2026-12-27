const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { io: ioClient } = require(
  path.resolve(__dirname, '../../frontend/node_modules/socket.io-client')
);

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-krikbuzz-phase3';
process.env.NODE_ENV = 'test';

const { app } = require('../server');
const { initializeSocket } = require('../sockets');
const { Ball } = require('../models/Ball');
const { Prediction } = require('../models/Prediction');
const ChatMessage = require('../models/ChatMessage');
const { ensureDemoMatchExists, recordBallEvent } = require('../services/matchService');
const {
  getBucketForRuns,
  calculatePredictionPoints,
  scoreCompletedOver,
} = require('../services/predictionService');
const { getMatchLeaderboard } = require('../services/leaderboardService');
const { sendChatMessage, resetRateLimiterForTests } = require('../services/chatService');
const { generateBallCommentary } = require('../services/commentaryService');
const { askMatchQuestion } = require('../services/askMatchService');
const { resetSimulatorStateForTests } = require('../services/simulatorService');

let mongod;
let testServer;
let baseUrl;
let ioServer;
let matchId;
let fan1Token;
let fan2Token;
let fan1User;
let fan2User;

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

describe('Phase 3 Tests: Predictions, Leaderboard, Chat, Moderation, Commentary & Ask', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    testServer = http.createServer(app);
    ioServer = initializeSocket(testServer);
    app.set('io', ioServer);

    await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${testServer.address().port}`;

    const match = await ensureDemoMatchExists();
    matchId = match.id;

    const r1 = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice Fan', email: 'alice@p3.live', password: 'Password123!' }),
    });
    fan1Token = r1.body.token;
    fan1User = r1.body.user;

    const r2 = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bob Fan', email: 'bob@p3.live', password: 'Password123!' }),
    });
    fan2Token = r2.body.token;
    fan2User = r2.body.user;
  });

  after(async () => {
    resetRateLimiterForTests();
    await resetSimulatorStateForTests();
    if (ioServer) ioServer.close();
    if (testServer) await new Promise((resolve) => testServer.close(resolve));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('requires authentication for predictions, chat, and ask endpoints', async () => {
    const p = await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(p.status, 401);

    const c = await apiFetch(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(c.status, 401);

    const a = await apiFetch(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: 'Score?' }),
    });
    assert.equal(a.status, 401);
  });

  it('calculates buckets and points accurately (10 exact, 3 adjacent, 0 non-adjacent)', () => {
    assert.equal(getBucketForRuns(0), '0-5');
    assert.equal(getBucketForRuns(5), '0-5');
    assert.equal(getBucketForRuns(6), '6-10');
    assert.equal(getBucketForRuns(10), '6-10');
    assert.equal(getBucketForRuns(11), '11+');

    assert.equal(calculatePredictionPoints('6-10', '6-10'), 10);
    assert.equal(calculatePredictionPoints('0-5', '6-10'), 3);
    assert.equal(calculatePredictionPoints('11+', '6-10'), 3);
    assert.equal(calculatePredictionPoints('0-5', '11+'), 0);
    assert.equal(calculatePredictionPoints('11+', '0-5'), 0);
  });

  it('enforces one prediction per user per over, locks at over start, scores once, and ranks leaderboard', async () => {
    // Fan 1 predicts 6-10 for Innings 1, Over 1
    const p1 = await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(p1.status, 201);

    // Duplicate prediction for same fan & over is rejected
    const dup = await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(dup.status, 409);

    // Fan 2 predicts 0-5 for Over 1
    const p2 = await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(p2.status, 201);

    // Also both submit for Over 2 (Fan 1: 11+, Fan 2: 0-5)
    await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan1Token}` },
      body: JSON.stringify({ innings: 1, over: 2, bucket: '11+' }),
    });

    // Bowl 1st delivery (a wide -> illegal delivery, 1 extra) of Over 1 -> Over 1 must LOCK immediately
    await recordBallEvent(matchId, { deliveryType: 'wide', extraRuns: 1 }, ioServer);

    const lateFan3 = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Charlie Fan', email: 'charlie@p3.live', password: 'Password123!' }),
    });
    const latePred = await apiFetch(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lateFan3.body.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(latePred.status, 409);

    // Bowl 6 legal balls in Over 1 totaling 1 + 4 + 2 + 0 + 1 + 0 + 0 = 8 runs (bucket 6-10)
    await recordBallEvent(matchId, { deliveryType: 'four' }, ioServer);
    await recordBallEvent(matchId, { deliveryType: 'double' }, ioServer);
    await recordBallEvent(matchId, { deliveryType: 'dot' }, ioServer);
    await recordBallEvent(matchId, { deliveryType: 'single' }, ioServer);
    await recordBallEvent(matchId, { deliveryType: 'dot' }, ioServer);
    await recordBallEvent(matchId, { deliveryType: 'dot' }, ioServer);

    // Verify predictions were scored automatically on over completion
    const fan1Preds = await Prediction.find({ matchId, userId: fan1User.id, over: 1 });
    assert.equal(fan1Preds[0].status, 'scored');
    assert.equal(fan1Preds[0].actualRuns, 8);
    assert.equal(fan1Preds[0].actualBucket, '6-10');
    assert.equal(fan1Preds[0].pointsAwarded, 10);

    const fan2Preds = await Prediction.find({ matchId, userId: fan2User.id, over: 1 });
    assert.equal(fan2Preds[0].pointsAwarded, 3); // 0-5 adjacent to 6-10

    // Re-running scoreCompletedOver must NOT duplicate points
    const repeatScore = await scoreCompletedOver(matchId, 1, 0, ioServer);
    assert.equal(repeatScore.scoredCount, 0);

    // Check leaderboard ranking & deterministic sorting
    const lbRes = await apiFetch(`/api/matches/${matchId}/leaderboard`, {
      headers: { Authorization: `Bearer ${fan1Token}` },
    });
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.totalParticipants, 2);
    assert.equal(lbRes.body.leaderboard[0].name, 'Alice Fan');
    assert.equal(lbRes.body.leaderboard[0].totalPoints, 10);
    assert.equal(lbRes.body.leaderboard[1].name, 'Bob Fan');
    assert.equal(lbRes.body.leaderboard[1].totalPoints, 3);
    assert.equal(lbRes.body.currentUserEntry.rank, 1);

    // Tie-breaker check via direct leaderboard calculation
    const lbDirect = await getMatchLeaderboard(matchId, fan2User.id);
    assert.equal(lbDirect.currentUserEntry.rank, 2);
  });

  it('enforces chat rate limiting (5 msgs / 10s), AI moderation 422 rejection, persistence, and broadcast', async () => {
    resetRateLimiterForTests();

    const mockAiAllow = {
      isConfigured: () => true,
      generateText: async () => JSON.stringify({ allowed: true, reason: '' }),
    };
    const mockAiBlock = {
      isConfigured: () => true,
      generateText: async () =>
        JSON.stringify({ allowed: false, reason: 'Abusive language is not allowed.' }),
    };

    // Connect Socket.IO client to verify chat:message broadcast
    const client = ioClient(baseUrl, {
      path: '/ws',
      query: { matchId },
      transports: ['websocket'],
    });
    await new Promise((resolve) => client.on('connect', resolve));

    const broadcastPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Chat broadcast timeout')), 3000);
      client.on('chat:message', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });

    // 1. Blocked message returns 422 and is NOT persisted
    await assert.rejects(
      () =>
        sendChatMessage({
          matchId,
          user: fan1User,
          text: 'offensive abuse',
          io: ioServer,
          aiClient: mockAiBlock,
        }),
      (err) => err.statusCode === 422
    );
    const countAfterBlock = await ChatMessage.countDocuments({ matchId });
    assert.equal(countAfterBlock, 0);

    // 2. Approved message persists & broadcasts
    const sent = await sendChatMessage({
      matchId,
      user: fan1User,
      text: 'What a cracking boundary!',
      io: ioServer,
      aiClient: mockAiAllow,
    });
    assert.equal(sent.message.text, 'What a cracking boundary!');
    const broadcasted = await broadcastPromise;
    assert.equal(broadcasted.message.text, 'What a cracking boundary!');
    client.disconnect();

    // 3. Rate limit: 1 blocked + 1 approved + 3 more = 5 attempts allowed; 6th fails with 429
    for (let i = 0; i < 3; i++) {
      await sendChatMessage({
        matchId,
        user: fan1User,
        text: `Cheer ${i}`,
        io: ioServer,
        aiClient: mockAiAllow,
      });
    }
    await assert.rejects(
      () =>
        sendChatMessage({
          matchId,
          user: fan1User,
          text: '6th message too fast',
          io: ioServer,
          aiClient: mockAiAllow,
        }),
      (err) => err.statusCode === 429
    );
  });

  it('generates AI commentary asynchronously and records failed status safely on AI error', async () => {
    const ball = await Ball.findOne({ matchId, seq: 1 }).lean();

    const mockAiSuccess = {
      isConfigured: () => true,
      generateText: async () => 'Driven crisply through the covers for four!',
    };
    const resOk = await generateBallCommentary({
      matchId,
      ball,
      scoreboard: { activeInnings: { battingTeam: 'IND', totalRuns: 8, wickets: 0, overs: '1.0' } },
      io: ioServer,
      aiClient: mockAiSuccess,
    });
    assert.equal(resOk.status, 'ready');

    const updatedBall = await Ball.findOne({ matchId, seq: 1 }).lean();
    assert.equal(updatedBall.commentaryStatus, 'ready');
    assert.equal(updatedBall.commentaryText, 'Driven crisply through the covers for four!');

    // Failure case
    const mockAiFail = {
      isConfigured: () => true,
      generateText: async () => {
        throw new Error('Provider timeout');
      },
    };
    const resFail = await generateBallCommentary({
      matchId,
      ball,
      scoreboard: {},
      io: ioServer,
      aiClient: mockAiFail,
    });
    assert.equal(resFail.status, 'failed');

    const failedBall = await Ball.findOne({ matchId, seq: 1 }).lean();
    assert.equal(failedBall.commentaryStatus, 'failed');
  });

  it('grounds Ask the Match answers in stored match data and refuses unanswerable questions', async () => {
    let capturedPrompt = '';
    const mockAiAsk = {
      isConfigured: () => true,
      generateText: async ({ userPrompt }) => {
        capturedPrompt = userPrompt;
        if (userPrompt.includes('Who won the 1983 World Cup')) {
          return 'That information is unavailable in the current match data.';
        }
        return 'IND are currently 8/0 after 1.0 overs.';
      },
    };

    const ans = await askMatchQuestion({
      matchId,
      question: 'What is the current score?',
      aiClient: mockAiAsk,
    });
    assert.ok(ans.answer.includes('8/0'));
    assert.ok(capturedPrompt.includes('"currentScore": "IND 8/0 (1.0 overs)"'));

    const refused = await askMatchQuestion({
      matchId,
      question: 'Who won the 1983 World Cup?',
      aiClient: mockAiAsk,
    });
    assert.ok(refused.answer.toLowerCase().includes('unavailable'));
  });
});
