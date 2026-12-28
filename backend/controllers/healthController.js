const { getDbStatus } = require('../config/db');

function getHealth(_req, res) {
  const database = getDbStatus();

  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  });
}

module.exports = {
  getHealth,
};
