const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/jwt');
const { getDbStatus } = require('../config/db');

const BCRYPT_SALT_ROUNDS = 12;

function formatUserResponse(user) {
  return {
    id: user.id || user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function ensureDatabaseConnected() {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected. Please try again later.', 503);
  }
}
