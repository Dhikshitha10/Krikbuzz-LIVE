const predictionService = require('../services/predictionService');
const leaderboardService = require('../services/leaderboardService');
const chatService = require('../services/chatService');
const askMatchService = require('../services/askMatchService');
const { getAiStatus } = require('../services/aiProvider');
const { verifyToken } = require('../utils/jwt');

async function createPrediction(req, res, next) {
  try {
    const { innings, over, bucket } = req.body || {};
    const prediction = await predictionService.submitPrediction({
      matchId: req.params.id,
      user: req.user,
      innings,
      over,
      bucket,
    });
    res.status(201).json({ prediction });
  } catch (error) {
    next(error);
  }
}

async function getMyPredictions(req, res, next) {
  try {
    const data = await predictionService.getUserPredictions(req.params.id, req.user.id);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

async function getLeaderboard(req, res, next) {
  try {
    let currentUserId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.slice(7).trim());
        currentUserId = decoded.sub;
      } catch {
        // Ignore invalid optional token on public leaderboard
      }
    }

    const data = await leaderboardService.getMatchLeaderboard(req.params.id, currentUserId);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

async function getChatHistory(req, res, next) {
  try {
    const data = await chatService.getRecentChatMessages(req.params.id, req.query.limit);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

async function postChatMessage(req, res, next) {
  try {
    const io = req.app.get('io');
    const data = await chatService.sendChatMessage({
      matchId: req.params.id,
      user: req.user,
      text: req.body?.text,
      io,
    });
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
}

async function askMatch(req, res, next) {
  try {
    const data = await askMatchService.askMatchQuestion({
      matchId: req.params.id,
      question: req.body?.question,
    });
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

function getAiProviderStatus(_req, res) {
  res.status(200).json(getAiStatus());
}

module.exports = {
  createPrediction,
  getMyPredictions,
  getLeaderboard,
  getChatHistory,
  postChatMessage,
  askMatch,
  getAiProviderStatus,
};
