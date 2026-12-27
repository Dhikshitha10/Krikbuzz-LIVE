const AppError = require('../utils/AppError');

const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite-preview';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

// Shared cooldown state across AI features so background commentary does not
// continue hammering the provider while a rate-limit window is recovering.
let rateLimitUntilMs = 0;
let consecutive429Count = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getCooldownRemainingSeconds(now = Date.now()) {
  if (rateLimitUntilMs <= now) return 0;
  return Math.ceil((rateLimitUntilMs - now) / 1000);
}

function resetRateLimitStateForTests() {
  rateLimitUntilMs = 0;
  consecutive429Count = 0;
}

function parseRetryAfterMs(retryAfterHeader, errBodyText = '') {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 60000);
    }
  }
  const match = String(errBodyText).match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (match) {
    const seconds = Number(match[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(Math.ceil(seconds * 1000), 60000);
    }
  }
  return null;
}

function recordRateLimitCooldown(retryAfterMs) {
  consecutive429Count += 1;
  const fallbackMs = Math.min(10000 * Math.pow(2, consecutive429Count - 1), 60000);
  const cooldownMs = retryAfterMs || fallbackMs;
  rateLimitUntilMs = Math.max(rateLimitUntilMs, Date.now() + cooldownMs);
  return Math.ceil(cooldownMs / 1000);
}

function clearRateLimitCooldown() {
  rateLimitUntilMs = 0;
  consecutive429Count = 0;
}

function getAiStatus() {
  const preferred = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim());

  const cooldownSeconds = getCooldownRemainingSeconds();

  if (preferred === 'openai' && hasOpenAI) {
    return {
      configured: true,
      provider: 'openai',
      model: process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL,
      cooldownSeconds,
    };
  }

  if (preferred === 'gemini' && hasGemini) {
    return {
      configured: true,
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      cooldownSeconds,
    };
  }

  if (hasGemini) {
    return {
      configured: true,
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      cooldownSeconds,
    };
  }

  if (hasOpenAI) {
    return {
      configured: true,
      provider: 'openai',
      model: process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL,
      cooldownSeconds,
    };
  }

  return {
    configured: false,
    provider: null,
    model: null,
    cooldownSeconds: 0,
  };
}

function isConfigured() {
  return getAiStatus().configured;
}

async function callGemini({ systemPrompt, userPrompt, temperature, maxOutputTokens, jsonMode, signal }) {
  const apiKey = process.env.GEMINI_API_KEY.trim();
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens: Math.max(Number(maxOutputTokens) || 256, 256),
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const rawBody = await res.text().catch(() => '');
    let errDetail = '';
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed?.error?.message) errDetail = parsed.error.message;
    } catch {
      // Ignore non-JSON error body
    }

    if (res.status === 429) {
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'), rawBody);
      const err = new AppError('AI provider rate limit reached.', 429);
      err.retryAfterMs = retryAfterMs;
      throw err;
    }

    if (res.status === 503) {
      throw new AppError(
        `AI provider temporarily unavailable (503)${errDetail ? `: ${errDetail}` : '.'}`,
        503
      );
    }

    throw new AppError(
      `AI provider request failed with status ${res.status}${errDetail ? ` (${errDetail})` : '.'}`,
      502
    );
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text || typeof text !== 'string') {
    throw new AppError('AI provider returned an empty response.', 502);
  }
  return text.trim();
}

async function callOpenAI({ systemPrompt, userPrompt, temperature, maxOutputTokens, jsonMode, signal }) {
  const apiKey = process.env.OPENAI_API_KEY.trim();
  const model = process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;

  const payload = {
    model,
    temperature,
    max_tokens: maxOutputTokens,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const rawBody = await res.text().catch(() => '');
    if (res.status === 429) {
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'), rawBody);
      const err = new AppError('AI provider rate limit reached.', 429);
      err.retryAfterMs = retryAfterMs;
      throw err;
    }
    throw new AppError(`AI provider request failed with status ${res.status}.`, 502);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text || typeof text !== 'string') {
    throw new AppError('AI provider returned an empty response.', 502);
  }
  return text.trim();
}

async function executeSingleProviderCall(status, params, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (status.provider === 'gemini') {
      return await callGemini({ ...params, signal: controller.signal });
    }
    return await callOpenAI({ ...params, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AppError('AI provider request timed out.', 504);
    }
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('AI provider communication failed.', 502);
  } finally {
    clearTimeout(timeout);
  }
}

async function generateText({
  systemPrompt,
  userPrompt,
  temperature = 0.4,
  maxOutputTokens = 250,
  jsonMode = false,
  retryOn429 = true,
  maxRetries = 2,
}) {
  const status = getAiStatus();
  if (!status.configured) {
    throw new AppError(
      'AI provider is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env.',
      503
    );
  }

  const cooldownSec = getCooldownRemainingSeconds();
  if (cooldownSec > 0) {
    throw new AppError(
      `AI provider rate limit active. Please wait ${cooldownSec}s before trying again.`,
      429
    );
  }

  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 8000;
  const attemptsAllowed = retryOn429 ? Math.max(0, maxRetries) + 1 : 1;

  for (let attempt = 0; attempt < attemptsAllowed; attempt++) {
    try {
      const result = await executeSingleProviderCall(
        status,
        { systemPrompt, userPrompt, temperature, maxOutputTokens, jsonMode },
        timeoutMs
      );
      clearRateLimitCooldown();
      return result;
    } catch (err) {
      if (err.statusCode === 429) {
        const isLastAttempt = attempt >= attemptsAllowed - 1;
        // Only do a short bounded backoff if Retry-After is absent or <= 4s
        if (!isLastAttempt && (!err.retryAfterMs || err.retryAfterMs <= 4000)) {
          const jitter = Math.floor(Math.random() * 250);
          const backoffMs = err.retryAfterMs || 1000 * Math.pow(2, attempt) + jitter;
          await sleep(backoffMs);
          continue;
        }
        const waitSec = recordRateLimitCooldown(err.retryAfterMs);
        throw new AppError(
          `AI provider rate limit reached. Please wait ${waitSec}s before trying again.`,
          429
        );
      }
      throw err;
    }
  }
}

module.exports = {
  getAiStatus,
  isConfigured,
  generateText,
  getCooldownRemainingSeconds,
  resetRateLimitStateForTests,
};
