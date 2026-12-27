const matchService = require('../services/matchService');
const simulatorService = require('../services/simulatorService');
const AppError = require('../utils/AppError');

async function getMatches(_req, res, next) {
  try {
    const matches = await matchService.listMatches();
    res.status(200).json({ matches });
  } catch (error) {
    next(error);
  }
}

async function getMatch(req, res, next) {
  try {
    const data = await matchService.getMatchById(req.params.id);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

async function getMatchBalls(req, res, next) {
  try {
    const data = await matchService.getMatchBallsSince(req.params.id, req.query.since);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

async function controlSimulator(req, res, next) {
  try {
    const matchId = req.params.id;
    const action = req.body?.action || 'start';
    const intervalMs = Number(req.body?.intervalMs) || 3000;
    const io = req.app.get('io');

    if (intervalMs < 500 || intervalMs > 60000) {
      return next(new AppError('intervalMs must be between 500 and 60000 milliseconds.', 400));
    }

    if (action === 'start') {
      const result = await simulatorService.startSimulator(matchId, io, { intervalMs });
      return res.status(200).json(result);
    }

    if (action === 'stop') {
      const result = await simulatorService.stopSimulator(matchId);
      return res.status(200).json(result);
    }

    if (action === 'reset') {
      await simulatorService.stopSimulator(matchId);
      const result = await matchService.resetDemoMatch(matchId, io);
      return res.status(200).json({
        matchId,
        running: false,
        message: 'Match reset successfully.',
        ...result,
      });
    }

    return next(new AppError('Invalid simulator action. Use "start", "stop", or "reset".', 400));
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMatches,
  getMatch,
  getMatchBalls,
  controlSimulator,
};
