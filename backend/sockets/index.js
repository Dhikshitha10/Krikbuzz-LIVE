const { Server } = require('socket.io');
const mongoose = require('mongoose');
const { config } = require('../config/env');
const { verifyToken } = require('../utils/jwt');
const { getDbStatus } = require('../config/db');
const { getMatchBallsSince } = require('../services/matchService');

async function joinAndReplayMatch(socket, matchId, sinceParam) {
  if (typeof matchId !== 'string' || !mongoose.Types.ObjectId.isValid(matchId.trim())) {
    socket.emit('socket:error', { message: 'Valid matchId is required to join a room.' });
    return;
  }

  const cleanMatchId = matchId.trim();
  const roomName = `match:${cleanMatchId}`;
  await socket.join(roomName);
  socket.emit('room:joined', { room: roomName, matchId: cleanMatchId });

  if (sinceParam !== undefined && sinceParam !== '' && getDbStatus().connected) {
    try {
      const { balls, since } = await getMatchBallsSince(cleanMatchId, sinceParam);
      for (const ball of balls) {
        socket.emit('ball', {
          type: 'ball',
          seq: ball.seq,
          ball,
          replayed: true,
        });
      }
      socket.emit('replay:complete', {
        matchId: cleanMatchId,
        since,
        replayedCount: balls.length,
      });
    } catch (err) {
      socket.emit('socket:error', { message: err.message || 'Failed to replay missed balls.' });
    }
  }
}

function initializeSocket(httpServer) {
  const io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: config.allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Optional authentication middleware for sockets:
  // Allows guest fans to watch public match rooms while validating JWTs when supplied.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      socket.user = null;
      return next();
    }

    try {
      const decoded = verifyToken(token);
      socket.user = {
        id: decoded.sub,
        email: decoded.email,
        role: decoded.role,
      };
      return next();
    } catch (_error) {
      return next(new Error('Unauthorized socket connection'));
    }
  });

  io.on('connection', (socket) => {
    const queryMatchId = socket.handshake.query?.matchId;
    const querySince = socket.handshake.query?.since;

    if (typeof queryMatchId === 'string' && queryMatchId.trim()) {
      joinAndReplayMatch(socket, queryMatchId, querySince);
    }

    socket.on('join:match', (payload) => {
      if (typeof payload === 'string') {
        joinAndReplayMatch(socket, payload, undefined);
      } else if (payload && typeof payload === 'object') {
        joinAndReplayMatch(socket, payload.matchId, payload.since);
      } else {
        socket.emit('socket:error', { message: 'Invalid join:match payload.' });
      }
    });

    socket.on('leave:match', (matchId) => {
      if (typeof matchId !== 'string' || !matchId.trim()) {
        return;
      }
      const roomName = `match:${matchId.trim()}`;
      socket.leave(roomName);
      socket.emit('room:left', { room: roomName, matchId: matchId.trim() });
    });

    socket.on('error', (err) => {
      console.error(`[SOCKET ERROR] ${socket.id}:`, err.message);
    });
  });

  return io;
}

module.exports = {
  initializeSocket,
};
