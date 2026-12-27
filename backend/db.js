const mongoose = require('mongoose');
const { config } = require('./env');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function getSafeMongoInfo(uri) {
  if (!uri || typeof uri !== 'string') {
    return { valid: false, reason: 'Empty URI' };
  }
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') {
      return { valid: false, reason: `Unsupported protocol "${parsed.protocol}"` };
    }
    return {
      valid: true,
      protocol: parsed.protocol.replace(':', ''),
      host: parsed.hostname,
      dbName: parsed.pathname.replace(/^\//, '') || '(default)',
      hasCredentials: Boolean(parsed.username),
    };
  } catch (err) {
    return { valid: false, reason: `Malformed URI (${err.message})` };
  }
}

function sanitizeMongoMessage(message) {
  return String(message || '').replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_URI]');
}

function classifyMongoError(error) {
  const msg = String(error?.message || '');
  const code = error?.code;
  const name = error?.name || '';

  if (
    msg.includes('querySrv') ||
    msg.includes('getaddrinfo') ||
    code === 'ENOTFOUND' ||
    code === 'EREFUSED'
  ) {
    return {
      category: 'DNS_ERROR',
      hint: 'Check the Atlas cluster hostname in MONGODB_URI and your local DNS resolver.',
    };
  }

  if (
    code === 18 ||
    code === 8000 ||
    /auth(entication)? failed/i.test(msg) ||
    /bad auth/i.test(msg)
  ) {
    return {
      category: 'AUTH_ERROR',
      hint: 'Verify the MongoDB Atlas database username/password and URL-encoding of special characters.',
    };
  }

  if (
    /timed out/i.test(msg) ||
    code === 'ETIMEDOUT' ||
    code === 'ESOCKETTIMEDOUT'
  ) {
    return {
      category: 'TIMEOUT_ERROR',
      hint: 'Connection timed out. Check outbound port 27017/TLS firewall rules and Atlas Network Access.',
    };
  }

  if (
    name === 'MongooseServerSelectionError' ||
    /whitelist/i.test(msg) ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    /ssl|tls/i.test(msg)
  ) {
    return {
      category: 'NETWORK_OR_WHITELIST_ERROR',
      hint: 'TLS/network handshake to Atlas failed. Verify your current public IP is whitelisted in MongoDB Atlas Network Access and that no proxy/antivirus is intercepting port 27017.',
    };
  }

  return {
    category: 'UNKNOWN_DB_ERROR',
    hint: 'Inspect MongoDB Atlas cluster status and connection string format.',
  };
}

function getDbStatus() {
  const stateCode = mongoose.connection.readyState;
  return {
    state: READY_STATES[stateCode] || 'unknown',
    connected: stateCode === 1,
  };
}

async function connectDB() {
  if (!config.mongoUri) {
    console.warn('[DB] MONGODB_URI is not set. Skipping MongoDB connection.');
    return false;
  }

  const uriInfo = getSafeMongoInfo(config.mongoUri);
  if (!uriInfo.valid) {
    console.error(`[DB] Invalid MONGODB_URI: ${uriInfo.reason}`);
    return false;
  }

  console.log(
    `[DB] Connecting to ${uriInfo.protocol}://${uriInfo.host}/${uriInfo.dbName}...`
  );

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(config.mongoUri, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      family: 4,
    });
    console.log(
      `[DB] Connected to MongoDB (${mongoose.connection.host}, db: ${mongoose.connection.name})`
    );
    return true;
  } catch (error) {
    const diag = classifyMongoError(error);
    console.error(
      `[DB] Connection failed [${diag.category}] (${error.name || 'Error'}${error.code ? ` / ${error.code}` : ''}): ${sanitizeMongoMessage(error.message)}`
    );
    if (error.reason?.servers) {
      for (const [host, srv] of error.reason.servers.entries()) {
        if (srv?.error) {
          console.error(
            `[DB] Shard ${host}: ${srv.error.name || 'Error'}${srv.error.code ? ` (${srv.error.code})` : ''} - ${sanitizeMongoMessage(srv.error.message).trim()}`
          );
        }
      }
    }
    console.error(`[DB] Diagnostic hint: ${diag.hint}`);
    return false;
  }
}

module.exports = {
  connectDB,
  getDbStatus,
  getSafeMongoInfo,
  classifyMongoError,
};
