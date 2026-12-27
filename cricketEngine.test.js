const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  createInitialInningsStates,
  calculateScoreboard,
  applyDeliveryToMatchState,
  DEFAULT_TEAM_A,
  DEFAULT_TEAM_B,
} = require('../services/cricketEngine');

function createMockMatch(maxOvers = 20) {
  return {
    id: 'mock-match-1',
    title: 'Test Match',
    format: 'T20',
    maxOvers,
    status: 'scheduled',
    resultSummary: '',
    currentInnings: 1,
    lastSeq: 0,
    teams: { teamA: DEFAULT_TEAM_A, teamB: DEFAULT_TEAM_B },
    inningsState: createInitialInningsStates(DEFAULT_TEAM_A, DEFAULT_TEAM_B),
  };
}

describe('Cricket Engine Unit Tests', () => {
  it('counts legal balls and formats overs correctly', () => {
    const match = createMockMatch(20);
    const balls = [];

    for (let i = 1; i <= 4; i++) {
      const sb = calculateScoreboard(match, balls);
      const draft = applyDeliveryToMatchState(match, { deliveryType: 'dot' }, sb.activeInnings);
      balls.push({ ...draft, seq: i });
    }

    const scoreboard = calculateScoreboard(match, balls);
    assert.equal(scoreboard.activeInnings.legalBalls, 4);
    assert.equal(scoreboard.activeInnings.overs, '0.4');
    assert.equal(scoreboard.activeInnings.totalRuns, 0);
  });

  it('does not increment legal ball count for wides and no-balls', () => {
    const match = createMockMatch(20);
    const balls = [];

    const deliveries = [
      { deliveryType: 'wide', extraRuns: 1 },
      { deliveryType: 'noball', runsScored: 4 },
      { deliveryType: 'single' },
    ];

    deliveries.forEach((d, idx) => {
      const sb = calculateScoreboard(match, balls);
      const draft = applyDeliveryToMatchState(match, d, sb.activeInnings);
      balls.push({ ...draft, seq: idx + 1 });
    });

    const scoreboard = calculateScoreboard(match, balls);
    assert.equal(scoreboard.activeInnings.legalBalls, 1);
    assert.equal(scoreboard.activeInnings.overs, '0.1');
    // 1 (wide) + 5 (noball + 4) + 1 (single) = 7
    assert.equal(scoreboard.activeInnings.totalRuns, 7);
    assert.equal(scoreboard.activeInnings.extras.wide, 1);
    assert.equal(scoreboard.activeInnings.extras.noball, 1);
    assert.equal(scoreboard.activeInnings.extras.total, 2);
  });

  it('rotates strike on odd runs and on over completion', () => {
    const match = createMockMatch(20);
    const balls = [];
    const opener1 = match.inningsState[0].striker;
    const opener2 = match.inningsState[0].nonStriker;
    const firstBowler = match.inningsState[0].currentBowler;

    // Ball 1: single -> openers swap
    let sb = calculateScoreboard(match, balls);
    let draft = applyDeliveryToMatchState(match, { deliveryType: 'single' }, sb.activeInnings);
    balls.push({ ...draft, seq: 1 });
    assert.equal(match.inningsState[0].striker, opener2);
    assert.equal(match.inningsState[0].nonStriker, opener1);

    // Balls 2..6: dots -> over completes, strike swaps back and bowler rotates
    for (let seq = 2; seq <= 6; seq++) {
      sb = calculateScoreboard(match, balls);
      draft = applyDeliveryToMatchState(match, { deliveryType: 'dot' }, sb.activeInnings);
      balls.push({ ...draft, seq });
    }

    sb = calculateScoreboard(match, balls);
    assert.equal(sb.activeInnings.overs, '1.0');
    assert.equal(match.inningsState[0].overNumber, 1);
    assert.equal(match.inningsState[0].legalBallsInOver, 0);
    assert.equal(match.inningsState[0].striker, opener1);
    assert.notEqual(match.inningsState[0].currentBowler, firstBowler);
  });

  it('handles wickets and brings in replacement batter', () => {
    const match = createMockMatch(20);
    const balls = [];
    const opener1 = match.inningsState[0].striker;
    const thirdBatter = match.inningsState[0].battingOrder[2];

    const sbBefore = calculateScoreboard(match, balls);
    const draft = applyDeliveryToMatchState(
      match,
      { deliveryType: 'wicket', wicketKind: 'bowled' },
      sbBefore.activeInnings
    );
    balls.push({ ...draft, seq: 1 });

    const sbAfter = calculateScoreboard(match, balls);
    assert.equal(sbAfter.activeInnings.wickets, 1);
    assert.equal(sbAfter.activeInnings.legalBalls, 1);
    assert.equal(match.inningsState[0].striker, thirdBatter);
    assert.equal(sbAfter.activeInnings.lastWicket.playerOut, opener1);
    assert.equal(sbAfter.activeInnings.lastWicket.kind, 'bowled');
  });

  it('transitions to innings 2 with target and required run rate after maxOvers', () => {
    const match = createMockMatch(1); // 1-over match for fast transition test
    const balls = [];

    for (let seq = 1; seq <= 6; seq++) {
      const sb = calculateScoreboard(match, balls);
      const draft = applyDeliveryToMatchState(match, { deliveryType: 'four' }, sb.activeInnings);
      balls.push({ ...draft, seq });
    }

    assert.equal(match.currentInnings, 2);
    const sb = calculateScoreboard(match, balls);
    assert.equal(sb.innings[1].totalRuns, 24);
    assert.equal(sb.activeInnings.inningsNumber, 2);
    assert.equal(sb.activeInnings.target, 25);
    assert.equal(sb.activeInnings.requiredRunRate, 25);
  });
});
