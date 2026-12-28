const User = require('../models/User');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/jwt');
const { getDbStatus } = require('../config/db');

async function authenticate(req, _res, next) {
  try {
    if (!getDbStatus().connected) {
      return next(new AppError('Database is not connected.', 503));
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required. Provide a Bearer token.', 401));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication token is missing.', 401));
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      return next(new AppError('Invalid or expired authentication token.', 401));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401));
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to access this resource.', 403));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles,
};

