const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const AppError = require('./AppError');

function ensureJwtSecret() {
  if (!config.jwtSecret) {
    throw new AppError('Authentication service is not configured (missing JWT_SECRET).', 500);
  }
}

function signToken(user) {
  ensureJwtSecret();
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      email: user.email,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function verifyToken(token) {
  ensureJwtSecret();
  return jwt.verify(token, config.jwtSecret);
}

module.exports = {
  signToken,
  verifyToken,
};
