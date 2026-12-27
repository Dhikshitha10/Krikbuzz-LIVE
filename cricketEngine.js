const { DELIVERY_TYPES, WICKET_KINDS } = require('../models/Ball');
const AppError = require('../utils/AppError');

const DEFAULT_TEAM_A = {
  name: 'India',
  shortName: 'IND',
  squad: [
    'R. Sharma',
    'Y. Jaiswal',
    'V. Kohli',
    'S. Yadav',
    'R. Pant',
    'H. Pandya',
    'R. Jadeja',
    'A. Patel',
    'K. Yadav',
    'J. Bumrah',
    'A. Singh',
  ],
};

const DEFAULT_TEAM_B = {
  name: 'Australia',
  shortName: 'AUS',
  squad: [
    'T. Head',
    'M. Marsh',
    'S. Smith',
    'G. Maxwell',
    'M. Stoinis',
    'T. David',
    'J. Inglis',
    'P. Cummins',
    'M. Starc',
    'A. Zampa',
    'J. Hazlewood',
  ],
};

function createInitialInningsStates(teamA = DEFAULT_TEAM_A, teamB = DEFAULT_TEAM_B) {
  const teamABowlers = teamA.squad.slice(5).reverse();
  const teamBBowlers = teamB.squad.slice(5).reverse();

  return [
    {
      inningsNumber: 1,
      battingTeam: teamA.shortName,
      bowlingTeam: teamB.shortName,
      battingOrder: [...teamA.squad],
      bowlingOrder: teamBBowlers.length > 0 ? teamBBowlers : [...teamB.squad],
      striker: teamA.squad[0],
      nonStriker: teamA.squad[1],
      nextBatterIndex: 2,
      currentBowler: (teamBBowlers[0] || teamB.squad[0]),
      nextBowlerIndex: 1,
      legalBallsInOver: 0,
      overNumber: 0,
      target: null,
      isCompleted: false,
    },
    {
      inningsNumber: 2,
      battingTeam: teamB.shortName,
      bowlingTeam: teamA.shortName,
      battingOrder: [...teamB.squad],
      bowlingOrder: teamABowlers.length > 0 ? teamABowlers : [...teamA.squad],
      striker: teamB.squad[0],
      nonStriker: teamB.squad[1],
      nextBatterIndex: 2,
      currentBowler: (teamABowlers[0] || teamA.squad[0]),
      nextBowlerIndex: 1,
      legalBallsInOver: 0,
      overNumber: 0,
      target: null,
      isCompleted: false,
    },
  ];
}

function formatOvers(legalBalls) {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

function normalizeDeliveryInput(input) {
  if (!input || typeof input !== 'object') {
    throw new AppError('Delivery payload must be an object.', 400);
  }

  const { deliveryType } = input;
  if (!DELIVERY_TYPES.includes(deliveryType)) {
    throw new AppError(`Invalid deliveryType: ${deliveryType}`, 400);
  }

  let runsScored = 0;
  let extras = { type: 'none', runs: 0 };
  let isLegalDelivery = true;
  let wicket = { isWicket: false, kind: 'none', playerOut: null };

  switch (deliveryType) {
    case 'dot':
      runsScored = 0;
      break;
    case 'single':
      runsScored = 1;
      break;
    case 'double':
      runsScored = 2;
      break;
    case 'triple':
      runsScored = 3;
      break;
    case 'four':
      runsScored = 4;
      break;
    case 'six':
      runsScored = 6;
      break;
    case 'wide': {
      isLegalDelivery = false;
      const extraRuns = Number.isInteger(input.extraRuns) && input.extraRuns >= 1 ? input.extraRuns : 1;
      extras = { type: 'wide', runs: extraRuns };
      break;
    }
    case 'noball': {
      isLegalDelivery = false;
      const batRuns = Number.isInteger(input.runsScored) && input.runsScored >= 0 && input.runsScored <= 6
        ? input.runsScored
        : 0;
      runsScored = batRuns;
      extras = { type: 'noball', runs: 1 };
      break;
    }
    case 'bye': {
      const extraRuns = Number.isInteger(input.extraRuns) && input.extraRuns >= 1 && input.extraRuns <= 4
        ? input.extraRuns
        : 1;
      extras = { type: 'bye', runs: extraRuns };
      break;
    }
    case 'legbye': {
      const extraRuns = Number.isInteger(input.extraRuns) && input.extraRuns >= 1 && input.extraRuns <= 4
        ? input.extraRuns
        : 1;
      extras = { type: 'legbye', runs: extraRuns };
      break;
    }
    case 'wicket': {
      const kind = WICKET_KINDS.includes(input.wicketKind) && input.wicketKind !== 'none'
        ? input.wicketKind
        : 'caught';
      wicket = { isWicket: true, kind, playerOut: null };
      runsScored = 0;
      break;
    }
    default:
      throw new AppError(`Unsupported deliveryType: ${deliveryType}`, 400);
  }

  return {
    deliveryType,
    runsScored,
    extras,
    totalRuns: runsScored + extras.runs,
    isLegalDelivery,
    wicket,
  };
}

function summarizeInningsFromBalls(inningsBalls, inningsState, maxOvers) {
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extrasSummary = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 };
  const batterMap = new Map();
  const bowlerMap = new Map();
  let lastWicket = null;

  const ensureBatter = (name) => {
    if (!name) return null;
    if (!batterMap.has(name)) {
      batterMap.set(name, { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0 });
    }
    return batterMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!name) return null;
    if (!bowlerMap.has(name)) {
      bowlerMap.set(name, { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 });
    }
    return bowlerMap.get(name);
  };

  for (const ball of inningsBalls) {
    totalRuns += ball.totalRuns;

    const exType = ball.extras?.type || 'none';
    const exRuns = ball.extras?.runs || 0;
    if (exType !== 'none') {
      extrasSummary.total += exRuns;
      if (extrasSummary[exType] !== undefined) {
        extrasSummary[exType] += exRuns;
      }
    }

    if (ball.isLegalDelivery) {
      legalBalls += 1;
    }

    const batterEntry = ensureBatter(ball.batter);
    if (batterEntry) {
      batterEntry.runs += ball.runsScored;
      // Wides do not count as a ball faced by the batter; legal deliveries & no-balls do
      if (exType !== 'wide') {
        batterEntry.balls += 1;
      }
      if (ball.runsScored === 4) batterEntry.fours += 1;
      if (ball.runsScored === 6) batterEntry.sixes += 1;
      batterEntry.strikeRate =
        batterEntry.balls > 0
          ? Number(((batterEntry.runs / batterEntry.balls) * 100).toFixed(1))
          : 0;
    }

    const bowlerEntry = ensureBowler(ball.bowler);
    if (bowlerEntry) {
      if (ball.isLegalDelivery) {
        bowlerEntry.legalBalls += 1;
        bowlerEntry.overs = formatOvers(bowlerEntry.legalBalls);
      }
      // Byes and leg-byes are not charged to the bowler
      if (exType !== 'bye' && exType !== 'legbye') {
        bowlerEntry.runs += ball.totalRuns;
      }
      if (ball.wicket?.isWicket && ball.wicket.kind !== 'run_out') {
        bowlerEntry.wickets += 1;
      }
      bowlerEntry.economy =
        bowlerEntry.legalBalls > 0
          ? Number((bowlerEntry.runs / (bowlerEntry.legalBalls / 6)).toFixed(2))
          : 0;
    }

    if (ball.wicket?.isWicket) {
      wickets += 1;
      lastWicket = {
        playerOut: ball.wicket.playerOut || ball.batter,
        kind: ball.wicket.kind,
        bowler: ball.bowler,
        scoreAtWicket: `${totalRuns}/${wickets}`,
        oversAtWicket: formatOvers(legalBalls),
      };
    }
  }

  const overs = formatOvers(legalBalls);
  const currentRunRate =
    legalBalls > 0 ? Number((totalRuns / (legalBalls / 6)).toFixed(2)) : 0;

  const target = inningsState?.target ?? null;
  const maxBalls = maxOvers * 6;
  const ballsRemaining = Math.max(0, maxBalls - legalBalls);
  let requiredRunRate = null;
  let runsNeeded = null;

  if (target !== null) {
    runsNeeded = Math.max(0, target - totalRuns);
    if (runsNeeded > 0 && ballsRemaining > 0 && wickets < 10) {
      requiredRunRate = Number((runsNeeded / (ballsRemaining / 6)).toFixed(2));
    } else if (runsNeeded === 0) {
      requiredRunRate = 0;
    }
  }

  const strikerStats = ensureBatter(inningsState?.striker) || {
    name: inningsState?.striker || '',
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
  };
  const nonStrikerStats = ensureBatter(inningsState?.nonStriker) || {
    name: inningsState?.nonStriker || '',
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
  };
  const currentBowlerStats = ensureBowler(inningsState?.currentBowler) || {
    name: inningsState?.currentBowler || '',
    legalBalls: 0,
    overs: '0.0',
    runs: 0,
    wickets: 0,
    economy: 0,
  };

  const activeOverNumber =
    inningsBalls.length > 0 ? inningsBalls[inningsBalls.length - 1].overNumber : 0;
  const currentOverBalls = inningsBalls.filter((b) => b.overNumber === activeOverNumber);

  return {
    inningsNumber: inningsState?.inningsNumber || 1,
    battingTeam: inningsState?.battingTeam || '',
    bowlingTeam: inningsState?.bowlingTeam || '',
    totalRuns,
    wickets,
    legalBalls,
    overs,
    currentRunRate,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    extras: extrasSummary,
    striker: strikerStats,
    nonStriker: nonStrikerStats,
    currentBowler: currentBowlerStats,
    currentOverBalls,
    lastWicket,
  };
}

function calculateScoreboard(match, allBalls = []) {
  const sortedBalls = [...allBalls].sort((a, b) => a.seq - b.seq);
  const innings1Balls = sortedBalls.filter((b) => b.innings === 1);
  const innings2Balls = sortedBalls.filter((b) => b.innings === 2);

  const state1 = match.inningsState?.find((s) => s.inningsNumber === 1);
  const state2 = match.inningsState?.find((s) => s.inningsNumber === 2);

  const innings1 = summarizeInningsFromBalls(innings1Balls, state1, match.maxOvers);
  const innings2 = summarizeInningsFromBalls(innings2Balls, state2, match.maxOvers);

  const activeInnings = match.currentInnings === 2 ? innings2 : innings1;
  const recentDeliveries = sortedBalls.slice(-12);

  return {
    matchId: match.id || match._id?.toString(),
    status: match.status,
    resultSummary: match.resultSummary || '',
    currentInnings: match.currentInnings,
    lastSeq: match.lastSeq || 0,
    activeInnings,
    innings: {
      1: innings1,
      2: innings2,
    },
    recentDeliveries,
  };
}

function applyDeliveryToMatchState(match, deliveryInput, currentInningsStats) {
  if (match.status === 'completed') {
    throw new AppError('Cannot record a ball on a completed match.', 400);
  }

  const normalized = normalizeDeliveryInput(deliveryInput);
  const stateIndex = match.inningsState.findIndex(
    (s) => s.inningsNumber === match.currentInnings
  );

  if (stateIndex === -1) {
    throw new AppError('Active innings state not found on match.', 500);
  }

  const state = match.inningsState[stateIndex];
  const batter = state.striker;
  const nonStriker = state.nonStriker;
  const bowler = state.currentBowler;

  const ballRecord = {
    innings: match.currentInnings,
    overNumber: state.overNumber,
    ballNumber: state.legalBallsInOver + 1,
    runsScored: normalized.runsScored,
    extras: normalized.extras,
    totalRuns: normalized.totalRuns,
    isLegalDelivery: normalized.isLegalDelivery,
    deliveryType: normalized.deliveryType,
    wicket: normalized.wicket.isWicket
      ? { ...normalized.wicket, playerOut: batter }
      : normalized.wicket,
    batter,
    nonStriker,
    bowler,
    commentaryStatus: 'none',
    commentaryText: '',
  };

  // Update legal balls & strike rotation
  if (normalized.isLegalDelivery) {
    state.legalBallsInOver += 1;
  }

  // Handle wicket & replacement batter
  let nextWickets = (currentInningsStats?.wickets || 0) + (ballRecord.wicket.isWicket ? 1 : 0);
  if (ballRecord.wicket.isWicket) {
    if (state.nextBatterIndex < state.battingOrder.length) {
      state.striker = state.battingOrder[state.nextBatterIndex];
      state.nextBatterIndex += 1;
    } else {
      state.striker = '';
    }
  } else {
    // Rotate strike on odd bat runs or odd running extras (bye, legbye, or extra wide runs)
    let runningRuns = normalized.runsScored;
    if (normalized.extras.type === 'bye' || normalized.extras.type === 'legbye') {
      runningRuns += normalized.extras.runs;
    } else if (normalized.extras.type === 'wide' && normalized.extras.runs > 1) {
      runningRuns += normalized.extras.runs - 1;
    }

    if (runningRuns % 2 === 1) {
      const prevStriker = state.striker;
      state.striker = state.nonStriker;
      state.nonStriker = prevStriker;
    }
  }

  // Handle over completion
  if (state.legalBallsInOver >= 6) {
    state.overNumber += 1;
    state.legalBallsInOver = 0;

    // End of over strike swap & bowler rotation
    const prevStriker = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = prevStriker;

    if (state.bowlingOrder.length > 0) {
      state.currentBowler = state.bowlingOrder[state.nextBowlerIndex % state.bowlingOrder.length];
      state.nextBowlerIndex += 1;
    }
  }

  const nextTotalRuns = (currentInningsStats?.totalRuns || 0) + normalized.totalRuns;
  const inningsAllOut = nextWickets >= 10;
  const inningsOversDone = state.overNumber >= match.maxOvers;

  match.status = 'live';

  if (match.currentInnings === 1) {
    if (inningsAllOut || inningsOversDone) {
      state.isCompleted = true;
      match.currentInnings = 2;
      const state2 = match.inningsState.find((s) => s.inningsNumber === 2);
      if (state2) {
        state2.target = nextTotalRuns + 1;
      }
    }
  } else if (match.currentInnings === 2) {
    const target = state.target;
    const chasedTarget = target !== null && nextTotalRuns >= target;
    if (chasedTarget || inningsAllOut || inningsOversDone) {
      state.isCompleted = true;
      match.status = 'completed';
      if (chasedTarget) {
        match.resultSummary = `${state.battingTeam} won by ${10 - nextWickets} wicket(s)`;
      } else if (target !== null && nextTotalRuns === target - 1) {
        match.resultSummary = 'Match tied';
      } else if (target !== null) {
        match.resultSummary = `${state.bowlingTeam} won by ${target - 1 - nextTotalRuns} run(s)`;
      }
    }
  }

  return ballRecord;
}

function generateRealisticDelivery() {
  const roll = Math.random();
  if (roll < 0.32) return { deliveryType: 'dot' };
  if (roll < 0.62) return { deliveryType: 'single' };
  if (roll < 0.72) return { deliveryType: 'double' };
  if (roll < 0.74) return { deliveryType: 'triple' };
  if (roll < 0.85) return { deliveryType: 'four' };
  if (roll < 0.90) return { deliveryType: 'six' };
  if (roll < 0.93) return { deliveryType: 'wide', extraRuns: 1 };
  if (roll < 0.95) return { deliveryType: 'noball', runsScored: Math.random() < 0.4 ? 1 : 0 };
  if (roll < 0.97) return { deliveryType: 'legbye', extraRuns: 1 };
  if (roll < 0.98) return { deliveryType: 'bye', extraRuns: 1 };

  const kinds = ['caught', 'bowled', 'lbw', 'run_out', 'stumped'];
  const wicketKind = kinds[Math.floor(Math.random() * kinds.length)];
  return { deliveryType: 'wicket', wicketKind };
}

module.exports = {
  DEFAULT_TEAM_A,
  DEFAULT_TEAM_B,
  createInitialInningsStates,
  formatOvers,
  normalizeDeliveryInput,
  calculateScoreboard,
  applyDeliveryToMatchState,
  generateRealisticDelivery,
};
