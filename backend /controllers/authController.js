const AppError = require('../utils/AppError');
const { validateSignupInput, validateLoginInput } = require('../utils/validators');
const { signupUser, loginUser } = require('../services/authService');

async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body || {};
    const validation = validateSignupInput({ name, email, password });

    if (!validation.isValid) {
      return next(new AppError('Invalid signup data.', 400, validation.errors));
    }

    const result = await signupUser({ name, email, password });
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const validation = validateLoginInput({ email, password });

    if (!validation.isValid) {
      return next(new AppError('Invalid login credentials.', 400, validation.errors));
    }

    const result = await loginUser({ email, password });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

function getMe(req, res) {
  res.status(200).json({ user: req.user });
}

module.exports = {
  signup,
  login,
  getMe,
};
