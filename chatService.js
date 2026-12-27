const mongoose = require('mongoose');
const Match = require('../models/Match');
const ChatMessage = require('../models/ChatMessage');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');
const { moderateChatMessage } = require('./moderationService');

const RATE_LIMIT_MAX_MESSAGES = 5;
const RATE_LIMIT_WINDOW_MS = 10000;

// Sliding window per userId: Map<userId, number[]>
const userMessageTimestamps = new Map();

function checkAndRecordRateLimit(userId, now = Date.now()) {
  const key = String(userId);
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (userMessageTimestamps.get(key) || []).filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_MESSAGES) {
    const retryAfterSec = Math.ceil((recent[0] + RATE_LIMIT_WINDOW_MS - now) / 1000);
    throw new AppError(
      `Rate limit exceeded: maximum ${RATE_LIMIT_MAX_MESSAGES} messages per 10 seconds. Please wait ${Math.max(1, retryAfterSec)}s.`,
      429
    );
  }

  recent.push(now);
  userMessageTimestamps.set(key, recent);
}

function resetRateLimiterForTests() {
  userMessageTimestamps.clear();
}

async function getRecentChatMessages(matchId, limit = 50) {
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

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const messagesDesc = await ChatMessage.find({ matchId: match._id })
    .sort({ timestamp: -1 })
    .limit(safeLimit);

  return {
    matchId: match.id,
    messages: messagesDesc.reverse().map((m) => m.toJSON()),
  };
}

async function sendChatMessage({ matchId, user, text, io = null, aiClient }) {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected.', 503);
  }
  if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
    throw new AppError('Invalid match ID format.', 400);
  }

  if (typeof text !== 'string' || !text.trim()) {
    throw new AppError('Message text is required.', 400);
  }

  const cleanText = text.trim();
  if (cleanText.length > 500) {
    throw new AppError('Message must not exceed 500 characters.', 400);
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  // Backend rate limit check (5 messages / 10 seconds per user)
  checkAndRecordRateLimit(user.id);

  // LLM-based moderation (throws 422 if blocked, 503 if provider unavailable)
  await moderateChatMessage(cleanText, aiClient);

  const saved = await ChatMessage.create({
    matchId: match._id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    text: cleanText,
    moderationStatus: 'approved',
    timestamp: new Date(),
  });

  const messageJson = saved.toJSON();

  if (io) {
    io.to(`match:${match.id}`).emit('chat:message', {
      type: 'chat:message',
      message: messageJson,
    });
  }

  return { message: messageJson };
}

module.exports = {
  RATE_LIMIT_MAX_MESSAGES,
  RATE_LIMIT_WINDOW_MS,
  checkAndRecordRateLimit,
  resetRateLimiterForTests,
  getRecentChatMessages,
  sendChatMessage,
};
