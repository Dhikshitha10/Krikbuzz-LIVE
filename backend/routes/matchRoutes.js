const express = require('express');
const {
  getMatches,
  getMatch,
  getMatchBalls,
  controlSimulator,
} = require('../controllers/matchController');
const {
  createPrediction,
  getMyPredictions,
  getLeaderboard,
  getChatHistory,
  postChatMessage,
  askMatch,
  getAiProviderStatus,
} = require('../controllers/engagementController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/ai/status', getAiProviderStatus);
router.get('/', getMatches);
router.get('/:id', getMatch);
router.get('/:id/balls', getMatchBalls);
router.post('/:id/simulate', authenticate, authorizeRoles('admin'), controlSimulator);

router.get('/:id/predictions', authenticate, getMyPredictions);
router.post('/:id/predictions', authenticate, createPrediction);
router.get('/:id/leaderboard', getLeaderboard);
router.get('/:id/chat', getChatHistory);
router.post('/:id/chat', authenticate, postChatMessage);
router.post('/:id/ask', authenticate, askMatch);

module.exports = router;
