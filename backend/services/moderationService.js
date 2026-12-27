const AppError = require('../utils/AppError');
const aiProvider = require('./aiProvider');

const MODERATION_SYSTEM_PROMPT = `You are a real-time sports fan-chat moderator for KRIKBUZZ LIVE (a cricket match centre).
Classify whether the user's message is acceptable.
Rules:
- BLOCK (allowed: false) if the message contains hate speech, slurs, harassment, threats of violence, severe profanity directed at people, sexual content, or spam/scams.
- ALLOW (allowed: true) harmless cricket banter, friendly rivalry, excitement, emojis, and match opinions (e.g. "What a terrible shot!", "Bowled him!", "Come on India!").
Respond ONLY with valid JSON: {"allowed": boolean, "reason": "short user-facing explanation if blocked, or empty string if allowed"}.`;

async function moderateChatMessage(text, aiClient = aiProvider) {
  if (!aiClient.isConfigured()) {
    throw new AppError(
      'AI moderation is unavailable because no AI provider is configured (missing GEMINI_API_KEY or OPENAI_API_KEY).',
      503
    );
  }

  const raw = await aiClient.generateText({
    systemPrompt: MODERATION_SYSTEM_PROMPT,
    userPrompt: `Message to moderate: ${JSON.stringify(text)}`,
    temperature: 0,
    maxOutputTokens: 100,
    jsonMode: true,
  });

  const cleanedRaw = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  let parsed;
  try {
    parsed = JSON.parse(cleanedRaw);
  } catch {
    throw new AppError('AI moderation returned an invalid response.', 502);
  }

  if (typeof parsed?.allowed !== 'boolean') {
    throw new AppError('AI moderation response missing "allowed" boolean.', 502);
  }

  if (!parsed.allowed) {
    const reason =
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : 'Message blocked by AI moderation for violating community guidelines.';
    throw new AppError(reason, 422);
  }

  return { allowed: true };
}

module.exports = {
  moderateChatMessage,
};
