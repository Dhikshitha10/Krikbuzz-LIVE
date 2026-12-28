const User = require('../models/User');
const { getDbStatus } = require('../config/db');
const { getAiStatus } = require('../services/aiProvider');

async function getAdminOverview(req, res, next) {
  try {
    const [totalUsers, fanCount, adminCount] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'fan' }),
      User.countDocuments({ role: 'admin' }),
    ]);

    res.status(200).json({
      admin: req.user,
      system: {
        database: getDbStatus(),
        uptimeSeconds: Math.floor(process.uptime()),
      },
      users: {
        total: totalUsers,
        fans: fanCount,
        admins: adminCount,
      },
      phaseStatus: {
        phase1Foundation: 'active',
        phase2MatchEngine: 'active',
        phase3PredictionsAndLeaderboard: 'active',
        phase4FanChatAndAI: getAiStatus().configured ? 'active' : 'pending',
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAdminOverview,
};
