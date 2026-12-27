const mongoose = require('mongoose');
const Match = require('../models/Match');
const { Ball } = require('../models/Ball');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');
const {
  DEFAULT_TEAM_A,
  DEFAULT_TEAM_B,
  createInitialInningsStates,
  calculateScoreboard,
  applyDeliveryToMatchState,
} = require('./cricketEngine');
const { scoreCompletedOver } = require('./predictionService');
const { scheduleBallCommentary } = require('./commentaryService');

function ensureDbConnected() {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected. Cannot access match data.', 503);
  }
}

function validateMatchId(matchId) {
  if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
    throw new AppError('Invalid match ID format.', 400);
  }
}

async function ensureDemoMatchExists() {
  ensureDbConnected();

  let demoMatch = await Match.findOne({ isDemo: true }).sort({ createdAt: -1 });
  if (!demoMatch) {
    demoMatch = await Match.create({
      title: 'India vs Australia — T20 Showcase',
      venue: 'KRIKBUZZ National Stadium',
      format: 'T20',
      maxOvers: 20,
      status: 'scheduled',
      isDemo: true,
      simulatorRunning: false,
      currentInnings: 1,
      lastSeq: 0,
      teams: {
        teamA: DEFAULT_TEAM_A,
        teamB: DEFAULT_TEAM_B,
      },
      inningsState: createInitialInningsStates(DEFAULT_TEAM_A, DEFAULT_TEAM_B),
    });
  }
  return demoMatch;
}

async function listMatches() {
  ensureDbConnected();
  await ensureDemoMatchExists();

  const matches = await Match.find().sort({ isDemo: -1, createdAt: -1 });
  const enriched = await Promise.all(
    matches.map(async (match) => {
      const balls = await Ball.find({ matchId: match._id }).sort({ seq: 1 });
      const scoreboard = calculateScoreboard(match, balls);
      return {
        ...match.toJSON(),
        scoreboard,
      };
    })
  );

  return enriched;
}

async function getMatchById(matchId) {
  ensureDbConnected();
  validateMatchId(matchId);

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  const balls = await Ball.find({ matchId: match._id }).sort({ seq: 1 });
  const scoreboard = calculateScoreboard(match, balls);

  return {
    match: match.toJSON(),
    scoreboard,
  };
}

async function getMatchBallsSince(matchId, sinceParam) {
  ensureDbConnected();
  validateMatchId(matchId);

  let since = 0;
  if (sinceParam !== undefined && sinceParam !== '') {
    const parsed = Number(sinceParam);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new AppError('Query parameter "since" must be a non-negative integer.', 400);
    }
    since = parsed;
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  const balls = await Ball.find({
    matchId: match._id,
    seq: { $gt: since },
  }).sort({ seq: 1 });

  return {
    matchId: match.id,
    since,
    balls: balls.map((b) => b.toJSON()),
  };
}

async function recordBallEvent(matchId, deliveryInput, io = null) {
  ensureDbConnected();
  validateMatchId(matchId);

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  const existingBalls = await Ball.find({ matchId: match._id }).sort({ seq: 1 });
  const currentScoreboard = calculateScoreboard(match, existingBalls);

  const prevInningsNumber = match.currentInnings;
  const prevState = match.inningsState.find((s) => s.inningsNumber === prevInningsNumber);
  const prevOverNumber = prevState ? prevState.overNumber : 0;
  const prevCompleted = prevState ? prevState.isCompleted : false;

  const ballDraft = applyDeliveryToMatchState(
    match,
    deliveryInput,
    currentScoreboard.activeInnings
  );

  // Atomically allocate the next strictly increasing sequence number
  const seqUpdatedMatch = await Match.findOneAndUpdate(
    { _id: match._id },
    { $inc: { lastSeq: 1 } },
    { new: true }
  );

  if (!seqUpdatedMatch) {
    throw new AppError('Failed to allocate ball sequence number.', 500);
  }

  const assignedSeq = seqUpdatedMatch.lastSeq;

  let persistedBall;
  try {
    persistedBall = await Ball.create({
      ...ballDraft,
      matchId: match._id,
      seq: assignedSeq,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(`Duplicate sequence number detected (${assignedSeq}).`, 409);
    }
    throw err;
  }

  // Persist updated match state after ball is safely stored
  match.lastSeq = assignedSeq;
  await match.save();

  const updatedBalls = [...existingBalls, persistedBall];
  const updatedScoreboard = calculateScoreboard(match, updatedBalls);
  const ballJson = persistedBall.toJSON();

  // Only broadcast after MongoDB persistence succeeds
  if (io) {
    io.to(`match:${match.id}`).emit('ball', {
      type: 'ball',
      seq: ballJson.seq,
      ball: ballJson,
      scoreboard: updatedScoreboard,
      match: match.toJSON(),
    });
  }

  // Score predictions if the over or innings just completed
  const stateAfter = match.inningsState.find((s) => s.inningsNumber === prevInningsNumber);
  const overCompleted = stateAfter && stateAfter.overNumber > prevOverNumber;
  const inningsJustCompleted = stateAfter && !prevCompleted && stateAfter.isCompleted;
  if (overCompleted || inningsJustCompleted) {
    await scoreCompletedOver(match._id, prevInningsNumber, prevOverNumber, io).catch((err) => {
      console.error('[PREDICTION SCORING ERROR]', err.message);
    });
  }

  // Trigger AI commentary asynchronously without blocking live ball delivery
  scheduleBallCommentary({
    matchId: match._id,
    ball: ballJson,
    scoreboard: updatedScoreboard,
    io,
  });

  return {
    ball: ballJson,
    scoreboard: updatedScoreboard,
    match: match.toJSON(),
  };
}

async function resetDemoMatch(matchId, io = null) {
  ensureDbConnected();
  validateMatchId(matchId);

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  await Ball.deleteMany({ matchId: match._id });
  match.status = 'live';
  match.resultSummary = '';
  match.currentInnings = 1;
  match.lastSeq = 0;
  match.inningsState = createInitialInningsStates(match.teams.teamA, match.teams.teamB);
  await match.save();

  const scoreboard = calculateScoreboard(match, []);
  if (io) {
    io.to(`match:${match.id}`).emit('match:reset', {
      type: 'match:reset',
      match: match.toJSON(),
      scoreboard,
    });
  }

  return { match: match.toJSON(), scoreboard };
}

module.exports = {
  ensureDemoMatchExists,
  listMatches,
  getMatchById,
  getMatchBallsSince,
  recordBallEvent,
  resetDemoMatch,
};
