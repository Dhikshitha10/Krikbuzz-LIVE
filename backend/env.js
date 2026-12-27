const path = require('path');
const dotenv = require('dotenv');

// Always load backend/.env regardless of current working directory
const ENV_PATH = path.resolve(__dirname, '../.env');
dotenv.config({ path: ENV_PATH });

const rawClientUrl = process.env.CLIENT_URL || 'http://localhost:8080,http://localhost:5173';
const allowedOrigins = rawClientUrl
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const config = {
  port: parseInt(process.env.PORT || '8080', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: allowedOrigins[0] || 'http://localhost:8080',
  allowedOrigins,
  envPath: ENV_PATH,
};

function validateEnv() {
  const missing = [];
  if (!config.jwtSecret) {
    missing.push('JWT_SECRET');
  }
  if (!config.mongoUri) {
    missing.push('MONGODB_URI');
  }

  if (missing.length > 0) {
    console.warn(
      `[ENV WARNING] Missing environment variable(s): ${missing.join(', ')}. ` +
        'Database or authentication features will fail until configured in backend/.env.'
    );
  }
}

module.exports = {
  config,
  validateEnv,
};
