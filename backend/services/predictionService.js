const mongoose = require('mongoose');
const Match = require('../models/Match');
const { Ball } = require('../models/Ball');
const { Prediction, PREDICTION_BUCKETS } = require('../models/Prediction');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');
const { getMatchLeaderboard } = require('./leaderboardService');

function ensureDbConnected() {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected.', 503);
  }
}

function validateMatchId(matchId) {
  if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
    throw new AppError('Invalid match ID format.', 400);
  }
}

function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

function calculatePredictionPoints(predictedBucket, actualBucket) {
  const idxPred = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const idxActual = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (idxPred === -1 || idxActual === -1) return 0;

  const diff = Math.abs(idxPred - idxActual);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

async function isOverLocked(match, innings, over) {
  if (match.status === 'completed') {
    return { locked: true, reason: 'Match is already completed.' };
  }
  if (match.currentInnings > innings) {
    return { locked: true, reason: `Innings ${innings} has already finished.` };
  }

  const state = match.inningsState?.find((s) => s.inningsNumber === innings);
  if (!state) {
    return { locked: true, reason: 'Innings state not found.' };
  }
  if (state.isCompleted) {
    return { locked: true, reason: `Innings ${innings} has already finished.` };
  }

  const zeroIndexedOver = over - 1;
  if (match.currentInnings === innings) {
    if (state.overNumber > zeroIndexedOver) {
      return { locked: true, reason: `Over ${over} has already been bowled.` };
    }
    if (state.overNumber === zeroIndexedOver && state.legalBallsInOver > 0) {
      return { locked: true, reason: `Over ${over} has already started.` };
    }
  }

  // Also lock if even an illegal delivery (wide/noball) has been bowled in that over
  const ballExists = await Ball.exists({
    matchId: match._id,
    innings,
    overNumber: zeroIndexedOver,
  });
  if (ballExists) {
    return { locked: true, reason: `Over ${over} has already started.` };
  }

  return { locked: false, reason: null };
}

async function getUpcomingOverContext(matchId) {
  ensureDbConnected();
  validateMatchId(matchId);

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  if (match.status === 'completed') {
    return {
      canPredict: false,
      innings: match.currentInnings,
      over: null,
      reason: 'Match is completed.',
    };
  }

  const state = match.inningsState?.find((s) => s.inningsNumber === match.currentInnings);
  if (!state) {
    return { canPredict: false, innings: match.currentInnings, over: null, reason: 'Innings unavailable.' };
  }

  const currentOver1Based = state.overNumber + 1;
  const currentOverHasStarted =
    state.legalBallsInOver > 0 ||
    Boolean(
      await Ball.exists({
        matchId: match._id,
        innings: match.currentInnings,
        overNumber: state.overNumber,
      })
    );

  if (!currentOverHasStarted && currentOver1Based <= match.maxOvers) {
    return {
      canPredict: true,
      innings: match.currentInnings,
      over: currentOver1Based,
      reason: null,
    };
  }

  const nextOver = currentOver1Based + 1;
  if (nextOver <= match.maxOvers) {
    return {
      canPredict: true,
      innings: match.currentInnings,
      over: nextOver,
      reason: null,
    };
  }

  if (match.currentInnings === 1) {
    return {
      canPredict: true,
      innings: 2,
      over: 1,
      reason: null,
    };
  }

  return {
    canPredict: false,
    innings: 2,
    over: null,
    reason: 'Final over of the match is already in progress.',
  };
}

async function submitPrediction({ matchId, user, innings, over, bucket }) {
  ensureDbConnected();
  validateMatchId(matchId);

  const parsedInnings = Number(innings);
  const parsedOver = Number(over);

  if (![1, 2].includes(parsedInnings)) {
    throw new AppError('Innings must be 1 or 2.', 400);
  }
  if (!Number.isInteger(parsedOver) || parsedOver < 1) {
    throw new AppError('Over must be a positive integer (1-indexed).', 400);
  }
  if (!PREDICTION_BUCKETS.includes(bucket)) {
    throw new AppError(`Invalid prediction bucket. Allowed: ${PREDICTION_BUCKETS.join(', ')}`, 400);
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }
  if (parsedOver > match.maxOvers) {
    throw new AppError(`Over cannot exceed match maxOvers (${match.maxOvers}).`, 400);
  }

  const lockCheck = await isOverLocked(match, parsedInnings, parsedOver);
  if (lockCheck.locked) {
    throw new AppError(lockCheck.reason, 409);
  }

  const existing = await Prediction.findOne({
    matchId: match._id,
    userId: user.id,
    innings: parsedInnings,
    over: parsedOver,
  });
  if (existing) {
    throw new AppError('You have already submitted a prediction for this over.', 409);
  }

  try {
    const prediction = await Prediction.create({
      matchId: match._id,
      userId: user.id,
      userName: user.name,
      innings: parsedInnings,
      over: parsedOver,
      bucket,
      status: 'pending',
    });

    return prediction.toJSON();
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('You have already submitted a prediction for this over.', 409);
    }
    throw err;
  }
}

async function getUserPredictions(matchId, userId) {
  ensureDbConnected();
  validateMatchId(matchId);

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  const [predictions, upcoming] = await Promise.all([
    Prediction.find({ matchId: match._id, userId }).sort({ innings: 1, over: 1 }),
    getUpcomingOverContext(matchId),
  ]);

  return {
    matchId: match.id,
    upcoming,
    predictions: predictions.map((p) => p.toJSON()),
  };
}

async function scoreCompletedOver(matchId, innings, zeroIndexedOverNumber, io = null) {
  ensureDbConnected();
  validateMatchId(matchId);

  const over1Based = zeroIndexedOverNumber + 1;

  // Calculate actual runs strictly from persisted balls (including extras & illegal deliveries)
  const overBalls = await Ball.find({
    matchId,
    innings,
    overNumber: zeroIndexedOverNumber,
  });

  const actualRuns = overBalls.reduce((sum, b) => sum + (b.totalRuns || 0), 0);
  const actualBucket = getBucketForRuns(actualRuns);

  const pendingPredictions = await Prediction.find({
    matchId,
    innings,
    over: over1Based,
    status: 'pending',
  });

  const scoredResults = [];
  for (const pred of pendingPredictions) {
    const pointsAwarded = calculatePredictionPoints(pred.bucket, actualBucket);

    // Atomic guard: only score if still 'pending' to prevent duplicate point awarding
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: 'pending' },
      {
        $set: {
          status: 'scored',
          actualRuns,
          actualBucket,
          pointsAwarded,
          scoredAt: new Date(),
        },
      },
      { new: true }
    );

    if (updated) {
      scoredResults.push(updated.toJSON());
    }
  }

  if (scoredResults.length > 0 && io) {
    const leaderboardData = await getMatchLeaderboard(matchId);
    io.to(`match:${String(matchId)}`).emit('prediction:scored', {
      type: 'prediction:scored',
      matchId: String(matchId),
      innings,
      over: over1Based,
      actualRuns,
      actualBucket,
      scoredCount: scoredResults.length,
    });
    io.to(`match:${String(matchId)}`).emit('leaderboard:updated', {
      type: 'leaderboard:updated',
      ...leaderboardData,
    });
  }

  return {
    innings,
    over: over1Based,
    actualRuns,
    actualBucket,
    scoredCount: scoredResults.length,
    scoredResults,
  };
}

module.exports = {
  getBucketForRuns,
  calculatePredictionPoints,
  isOverLocked,
  getUpcomingOverContext,
  submitPrediction,
  getUserPredictions,
  scoreCompletedOver,
};
