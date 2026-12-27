const http = require('http');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const { config, validateEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { initializeSocket } = require('./sockets');
const { stopAllSimulators } = require('./services/simulatorService');

validateEnv();

const app = express();
const httpServer = http.createServer(app);

if (config.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

// Security & request middleware
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no Origin header (curl, server-to-server, health checks)
      if (!origin || config.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsError = new Error('Origin not allowed by CORS');
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// API routes (registered before SPA static fallback)
app.use('/api', apiRoutes);

// Serve production-built React frontend if available
const frontendDistPath = path.resolve(__dirname, '../frontend/dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');

if (fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistPath));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      return next();
    }
    return res.sendFile(frontendIndexPath);
  });
}

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Socket.IO foundation
const io = initializeSocket(httpServer);
app.set('io', io);

async function gracefulShutdown(signal) {
  console.log(`[SERVER] Received ${signal}. Shutting down gracefully...`);
  try {
    await stopAllSimulators();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    console.log('[SERVER] Shutdown complete.');
    process.exit(0);
  } catch (err) {
    console.error('[SERVER] Error during shutdown:', err.message);
    process.exit(1);
  }
}

async function startServer() {
  const dbConnected = await connectDB();
  if (dbConnected) {
    const Match = require('./models/Match');
    await Match.updateMany(
      { simulatorRunning: true },
      { $set: { simulatorRunning: false } }
    ).catch(() => {});
  }

  httpServer.listen(config.port, () => {
    console.log(
      `[SERVER] KRIKBUZZ LIVE API running on port ${config.port} (${config.nodeEnv})`
    );
  });

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

if (require.main === module) {
  startServer();
}

module.exports = { app, httpServer, io, startServer };
