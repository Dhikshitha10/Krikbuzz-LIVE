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

async function signupUser({ name, email, password }) {
  ensureDatabaseConnected();

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  // Public signup is strictly restricted to the 'fan' role.
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'fan',
  });

  const token = signToken(user);

  return {
    token,
    user: formatUserResponse(user),
  };
}

async function loginUser({ email, password }) {
  ensureDatabaseConnected();

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user);

  return {
    token,
    user: formatUserResponse(user),
  };
}

module.exports = {
  signupUser,
  loginUser,
  formatUserResponse,
};
