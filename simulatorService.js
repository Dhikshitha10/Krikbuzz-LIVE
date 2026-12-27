const Match = require('../models/Match');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');
const { generateRealisticDelivery } = require('./cricketEngine');
const { recordBallEvent, resetDemoMatch } = require('./matchService');

const activeSimulators = new Map();
const startingLocks = new Set();

function isSimulatorRunning(matchId) {
  return activeSimulators.has(String(matchId));
}

async function startSimulator(matchId, io, { intervalMs = 3000 } = {}) {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected. Cannot start simulator.', 503);
  }

  const key = String(matchId);
  if (activeSimulators.has(key) || startingLocks.has(key)) {
    throw new AppError('Simulator is already running for this match.', 409);
  }

  startingLocks.add(key);
  try {
    const match = await Match.findById(key);
    if (!match) {
      throw new AppError('Match not found.', 404);
    }

    if (match.status === 'completed') {
      if (match.isDemo) {
        await resetDemoMatch(key, io);
      } else {
        throw new AppError('Cannot start simulator on a completed match.', 400);
      }
    }

    await Match.findByIdAndUpdate(key, {
      simulatorRunning: true,
      status: 'live',
    });

    let tickInFlight = false;
    const tick = async () => {
      if (tickInFlight || !activeSimulators.has(key)) return;
      tickInFlight = true;
      try {
        const currentMatch = await Match.findById(key);
        if (!currentMatch) {
          await stopSimulator(key);
          return;
        }
        if (currentMatch.status === 'completed') {
          if (currentMatch.isDemo) {
            await resetDemoMatch(key, io);
          } else {
            await stopSimulator(key);
            return;
          }
        }
        const delivery = generateRealisticDelivery();
        await recordBallEvent(key, delivery, io);
      } catch (err) {
        console.error(`[SIMULATOR ERROR] Match ${key}:`, err.message);
      } finally {
        tickInFlight = false;
      }
    };

    const timer = setInterval(tick, intervalMs);
    activeSimulators.set(key, timer);

    // Emit the first ball promptly so fans/admins see immediate action
    setImmediate(tick);

    return {
      matchId: key,
      running: true,
      intervalMs,
      message: 'Demo match simulator started.',
    };
  } finally {
    startingLocks.delete(key);
  }
}

async function stopSimulator(matchId) {
  const key = String(matchId);
  const timer = activeSimulators.get(key);
  if (timer) {
    clearInterval(timer);
    activeSimulators.delete(key);
  }

  if (getDbStatus().connected) {
    await Match.findByIdAndUpdate(key, { simulatorRunning: false }).catch(() => {});
  }

  return {
    matchId: key,
    running: false,
    message: timer ? 'Demo match simulator stopped.' : 'Simulator was not running.',
  };
}

async function stopAllSimulators() {
  const keys = Array.from(activeSimulators.keys());
  for (const key of keys) {
    await stopSimulator(key);
  }
  startingLocks.clear();
}

async function resetSimulatorStateForTests() {
  for (const [key, timer] of activeSimulators.entries()) {
    clearInterval(timer);
    activeSimulators.delete(key);
  }
  startingLocks.clear();
}

module.exports = {
  isSimulatorRunning,
  startSimulator,
  stopSimulator,
  stopAllSimulators,
  resetSimulatorStateForTests,
};
