const mongoose = require('mongoose');
const Match = require('../models/Match');
const { Ball } = require('../models/Ball');
const AppError = require('../utils/AppError');
const { getDbStatus } = require('../config/db');
const { calculateScoreboard } = require('./cricketEngine');
const aiProvider = require('./aiProvider');

const ASK_SYSTEM_PROMPT = `You are KRIKBUZZ LIVE's "Ask the Match" cricket intelligence assistant.
STRICT GROUNDING RULES:
1. Answer ONLY using the provided JSON match data and ball statistics.
2. NEVER invent player statistics, match events, historical records, or outcomes not present in the provided data.
3. If the requested information is unavailable in the provided match data (e.g., future events, weather, unrelated trivia, or missing stats), clearly state that it is unavailable from the current match data and politely refuse to guess.
4. Distinguish clearly between current match facts and completed 1st-innings facts.
5. Keep answers concise (2-4 sentences) and in clear cricket language.`;

function buildGroundedMatchContext(match, balls, scoreboard) {
  const batterTotals = new Map();
  let totalFours = 0;
  let totalSixes = 0;

  for (const b of balls) {
    if (b.runsScored === 4) totalFours += 1;
    if (b.runsScored === 6) totalSixes += 1;
    if (b.batter) {
      const prev = batterTotals.get(b.batter) || { name: b.batter, runs: 0, balls: 0 };
      prev.runs += b.runsScored;
      if (b.extras?.type !== 'wide') prev.balls += 1;
      batterTotals.set(b.batter, prev);
    }
  }

  const topBatters = Array.from(batterTotals.values())
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 5);

  const active = scoreboard.activeInnings;
  const lastOverNumber = balls.length > 0 ? balls[balls.length - 1].overNumber : null;
  const lastOverBalls =
    lastOverNumber !== null
      ? balls
          .filter((b) => b.innings === scoreboard.currentInnings && b.overNumber === lastOverNumber)
          .map((b) => ({
            ball: `${b.overNumber}.${b.ballNumber}`,
            deliveryType: b.deliveryType,
            totalRuns: b.totalRuns,
            batter: b.batter,
            bowler: b.bowler,
            wicket: b.wicket?.isWicket ? b.wicket.kind : null,
          }))
      : [];

  return {
    matchTitle: match.title,
    status: match.status,
    resultSummary: match.resultSummary || null,
    currentInnings: scoreboard.currentInnings,
    totalBallsRecorded: balls.length,
    currentScore: `${active.battingTeam} ${active.totalRuns}/${active.wickets} (${active.overs} overs)`,
    currentRunRate: active.currentRunRate,
    target: active.target,
    runsNeededToWin: active.runsNeeded,
    ballsRemaining: active.ballsRemaining,
    requiredRunRate: active.requiredRunRate,
    striker: active.striker,
    nonStriker: active.nonStriker,
    currentBowler: active.currentBowler,
    lastWicket: active.lastWicket,
    extras: active.extras,
    boundaries: { fours: totalFours, sixes: totalSixes, total: totalFours + totalSixes },
    topBattersByRuns: topBatters,
    latestOverSummary: lastOverBalls,
    innings1Summary: {
      team: scoreboard.innings[1]?.battingTeam,
      score: `${scoreboard.innings[1]?.totalRuns ?? 0}/${scoreboard.innings[1]?.wickets ?? 0}`,
      overs: scoreboard.innings[1]?.overs || '0.0',
    },
  };
}

async function askMatchQuestion({ matchId, question, aiClient = aiProvider }) {
  if (!getDbStatus().connected) {
    throw new AppError('Database is not connected.', 503);
  }
  if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
    throw new AppError('Invalid match ID format.', 400);
  }
  if (!question || typeof question !== 'string' || !question.trim()) {
    throw new AppError('Question is required.', 400);
  }
  if (question.trim().length > 400) {
    throw new AppError('Question must not exceed 400 characters.', 400);
  }

  const match = await Match.findById(matchId);
  if (!match) {
    throw new AppError('Match not found.', 404);
  }

  if (!aiClient.isConfigured()) {
    throw new AppError(
      'Ask the Match AI is unavailable because no AI provider is configured (missing GEMINI_API_KEY or OPENAI_API_KEY).',
      503
    );
  }

  const balls = await Ball.find({ matchId: match._id }).sort({ seq: 1 }).lean();
  const scoreboard = calculateScoreboard(match, balls);
  const groundedContext = buildGroundedMatchContext(match, balls, scoreboard);

  const answer = await aiClient.generateText({
    systemPrompt: ASK_SYSTEM_PROMPT,
    userPrompt: `Match Data:\n${JSON.stringify(groundedContext, null, 2)}\n\nFan Question: ${question.trim()}`,
    temperature: 0.2,
    maxOutputTokens: 220,
    jsonMode: false,
  });

  if (!answer || !answer.trim()) {
    throw new AppError('AI assistant returned an empty response.', 502);
  }

  return {
    answer: answer.trim(),
    groundedAtSeq: match.lastSeq || 0,
  };
}

module.exports = {
  buildGroundedMatchContext,
  askMatchQuestion,
};
