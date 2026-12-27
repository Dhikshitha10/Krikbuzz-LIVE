const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { getSafeMongoInfo, classifyMongoError } = require('../config/db');
const { config } = require('../config/env');

describe('Database Diagnostics & Env Loading Tests', () => {
  it('resolves backend/.env path explicitly regardless of cwd', () => {
    assert.ok(config.envPath.endsWith('backend\\.env') || config.envPath.endsWith('backend/.env'));
  });

  it('parses MongoDB URI safely without exposing credentials', () => {
    const info = getSafeMongoInfo(
      'mongodb+srv://secretuser:secretpass@cluster0.abcde.mongodb.net/krikbuzz_live?retryWrites=true'
    );
    assert.equal(info.valid, true);
    assert.equal(info.protocol, 'mongodb+srv');
    assert.equal(info.host, 'cluster0.abcde.mongodb.net');
    assert.equal(info.dbName, 'krikbuzz_live');
    assert.equal(info.hasCredentials, true);
    assert.equal(JSON.stringify(info).includes('secretpass'), false);
    assert.equal(JSON.stringify(info).includes('secretuser'), false);
  });

  it('classifies DNS, auth, timeout, and network/whitelist errors accurately', () => {
    assert.equal(
      classifyMongoError({ message: 'querySrv ENOTFOUND _mongodb._tcp.bad.net', code: 'ENOTFOUND' }).category,
      'DNS_ERROR'
    );
    assert.equal(
      classifyMongoError({ message: 'bad auth : Authentication failed', code: 8000 }).category,
      'AUTH_ERROR'
    );
    assert.equal(
      classifyMongoError({ message: 'connection timed out', code: 'ETIMEDOUT' }).category,
      'TIMEOUT_ERROR'
    );
    assert.equal(
      classifyMongoError({
        name: 'MongooseServerSelectionError',
        message: 'Could not connect to any servers in your MongoDB Atlas cluster. IP whitelist.',
      }).category,
      'NETWORK_OR_WHITELIST_ERROR'
    );
  });
});
