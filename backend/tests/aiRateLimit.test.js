const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  generateText,
  getCooldownRemainingSeconds,
  resetRateLimitStateForTests,
} = require('../services/aiProvider');

describe('AI Provider Backoff & Cooldown Tests', () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const originalProvider = process.env.AI_PROVIDER;

  beforeEach(() => {
    resetRateLimitStateForTests();
    process.env.AI_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'dummy-key-for-mock-fetch-test';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = originalProvider;
    resetRateLimitStateForTests();
  });

  it('retries once with backoff on transient 429 and succeeds on 200', async () => {
    let calls = 0;
    global.fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), {
          status: 429,
          headers: { 'retry-after': '1' },
        });
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }),
        { status: 200 }
      );
    };

    const text = await generateText({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxRetries: 1,
    });
    assert.equal(text, 'OK');
    assert.equal(calls, 2);
    assert.equal(getCooldownRemainingSeconds(), 0);
  });

  it('enters shared cooldown after persistent 429 and fails fast without hammering API', async () => {
    let calls = 0;
    global.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), {
        status: 429,
        headers: { 'retry-after': '15' },
      });
    };

    await assert.rejects(
      () =>
        generateText({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          retryOn429: false,
        }),
      (err) => err.statusCode === 429 && err.message.includes('Please wait 15s')
    );

    // Subsequent call during cooldown must fail fast without calling fetch again
    await assert.rejects(
      () =>
        generateText({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          retryOn429: true,
        }),
      (err) => err.statusCode === 429 && err.message.includes('Please wait')
    );

    assert.equal(calls, 1);
  });
});
