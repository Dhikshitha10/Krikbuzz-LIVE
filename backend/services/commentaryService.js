const { Ball } = require('../models/Ball');
const aiProvider = require('./aiProvider');

const COMMENTARY_SYSTEM_PROMPT = `You are a live cricket broadcast commentator for KRIKBUZZ LIVE.
Generate 1 concise, vivid commentary sentence (max 28 words) for the given ball event.
STRICT RULES:
- Use ONLY the provided ball and scoreboard facts.
- NEVER invent runs, wickets, players, or statistics not present in the input.
- Avoid repetitive phrasing across deliveries.
- Output plain commentary text only (no quotes, no JSON).`;

async function generateBallCommentary({ matchId, ball, scoreboard, io = null, aiClient = aiProvider }) {
  try {
    await Ball.updateOne(
      { matchId, seq: ball.seq },
      { $set: { commentaryStatus: 'pending' } }
    );

    if (!aiClient.isConfigured()) {
      await Ball.updateOne(
        { matchId, seq: ball.seq },
        { $set: { commentaryStatus: 'failed' } }
      );
      return { status: 'failed', reason: 'AI provider not configured' };
    }

    const active = scoreboard?.activeInnings || {};
    const context = {
      overAndBall: `${ball.overNumber}.${ball.ballNumber}`,
      innings: ball.innings,
      battingTeam: active.battingTeam,
      score: `${active.totalRuns ?? 0}/${active.wickets ?? 0}`,
      overs: active.overs || '0.0',
      batter: ball.batter,
      bowler: ball.bowler,
      deliveryType: ball.deliveryType,
      runsScored: ball.runsScored,
      extras: ball.extras,
      totalRunsOnBall: ball.totalRuns,
      wicket: ball.wicket,
    };

    const text = await aiClient.generateText({
      systemPrompt: COMMENTARY_SYSTEM_PROMPT,
      userPrompt: `Ball event context: ${JSON.stringify(context)}`,
      temperature: 0.7,
      maxOutputTokens: 90,
      jsonMode: false,
      retryOn429: false,
    });

    if (!text || !text.trim()) {
      throw new Error('Empty commentary returned');
    }

    const cleanText = text.trim().replace(/^["']|["']$/g, '');

    await Ball.updateOne(
      { matchId, seq: ball.seq },
      {
        $set: {
          commentaryStatus: 'ready',
          commentaryText: cleanText,
        },
      }
    );

    if (io) {
      io.to(`match:${String(matchId)}`).emit('commentary:ready', {
        type: 'commentary',
        matchId: String(matchId),
        seq: ball.seq,
        commentaryText: cleanText,
        commentaryStatus: 'ready',
      });
    }

    return { status: 'ready', commentaryText: cleanText };
  } catch (err) {
    await Ball.updateOne(
      { matchId, seq: ball.seq },
      { $set: { commentaryStatus: 'failed' } }
    ).catch(() => {});

    if (io) {
      io.to(`match:${String(matchId)}`).emit('commentary:failed', {
        type: 'commentary:failed',
        matchId: String(matchId),
        seq: ball.seq,
        commentaryStatus: 'failed',
      });
    }

    return { status: 'failed', reason: err.message };
  }
}

function scheduleBallCommentary(params) {
  setImmediate(() => {
    generateBallCommentary(params).catch(() => {});
  });
}

module.exports = {
  generateBallCommentary,
  scheduleBallCommentary,
};
