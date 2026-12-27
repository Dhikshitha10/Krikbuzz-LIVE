const mongoose = require('mongoose');
const Match = require('../models/Match');
const { Prediction } = require('../models/Prediction');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');

async function getMatchLeaderboard(matchId, currentUserId = null) {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected.', 503);
  }
  if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
    throw new AppError('Invalid match ID format.', 400);
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  const predictions = await Prediction.find({ matchId: match._id }).lean();

  const userMap = new Map();
  for (const pred of predictions) {
    const uid = pred.userId.toString();
    if (!userMap.has(uid)) {
      userMap.set(uid, {
        userId: uid,
        name: pred.userName,
        totalPoints: 0,
        correctPredictions: 0,
        adjacentPredictions: 0,
        totalPredictions: 0,
        scoredPredictions: 0,
      });
    }

    const entry = userMap.get(uid);
    entry.totalPredictions += 1;
    if (pred.status === 'scored') {
      entry.scoredPredictions += 1;
      entry.totalPoints += pred.pointsAwarded || 0;
      if (pred.pointsAwarded === 10) {
        entry.correctPredictions += 1;
      } else if (pred.pointsAwarded === 3) {
        entry.adjacentPredictions += 1;
      }
    }
  }

  // Deterministic sorting:
  // 1. totalPoints descending
  // 2. correctPredictions descending
  // 3. totalPredictions ascending (efficiency tie-breaker)
  // 4. name ascending (case-insensitive)
  // 5. userId ascending
  const sorted = Array.from(userMap.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    if (a.totalPredictions !== b.totalPredictions) {
      return a.totalPredictions - b.totalPredictions;
    }
    const nameCmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return a.userId.localeCompare(b.userId);
  });

  const leaderboard = sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));

  const currentUserEntry = currentUserId
    ? leaderboard.find((e) => e.userId === String(currentUserId)) || null
    : null;

  return {
    matchId: match.id,
    totalParticipants: leaderboard.length,
    leaderboard,
    currentUserEntry,
  };
}

module.exports = {
  getMatchLeaderboard,
};
