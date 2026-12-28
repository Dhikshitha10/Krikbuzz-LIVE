import { useState } from 'react';
import {
  Activity,
  MessageSquareText,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useLiveMatch } from '../hooks/useLiveMatch';
import { useAuth } from '../hooks/useAuth';
import { controlMatchSimulator } from '../services/matchService';
import { extractApiError } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

function formatBallBadge(ball) {
  if (ball.wicket?.isWicket) return 'W';
  if (ball.extras?.type === 'wide') {
    return ball.extras.runs > 1 ? `WD+${ball.extras.runs - 1}` : 'WD';
  }
  if (ball.extras?.type === 'noball') {
    return ball.runsScored > 0 ? `NB+${ball.runsScored}` : 'NB';
  }
  if (ball.extras?.type === 'bye') return `B${ball.extras.runs}`;
  if (ball.extras?.type === 'legbye') return `LB${ball.extras.runs}`;
  return String(ball.runsScored);
}

function getBallBadgeClasses(ball) {
  if (ball.wicket?.isWicket) {
    return 'bg-[#FF5364] text-white border-[#FF5364]';
  }
  if (ball.runsScored === 4 || ball.runsScored === 6) {
    return 'bg-[#C7F36B] text-[#090F1C] border-[#C7F36B] font-bold';
  }
  if (ball.extras?.type && ball.extras.type !== 'none') {
    return 'bg-[#39C6B5]/20 text-[#39C6B5] border-[#39C6B5]/50';
  }
  return 'bg-[#090F1C] text-white border-[#26374A]';
}

function describeBall(ball) {
  if (ball.wicket?.isWicket) {
    return `WICKET! ${ball.batter} (${ball.wicket.kind.replace('_', ' ')}) by ${ball.bowler}`;
  }
  if (ball.extras?.type === 'wide') {
    return `Wide ball, ${ball.totalRuns} extra run(s)`;
  }
  if (ball.extras?.type === 'noball') {
    return `No-ball! ${ball.runsScored > 0 ? `${ball.runsScored} off the bat + ` : ''}1 extra`;
  }
  if (ball.extras?.type === 'bye') {
    return `${ball.extras.runs} bye(s)`;
  }
  if (ball.extras?.type === 'legbye') {
    return `${ball.extras.runs} leg bye(s)`;
  }
  if (ball.runsScored === 0) return 'Dot ball, no run';
  if (ball.runsScored === 4) return 'FOUR! Driven to the boundary';
  if (ball.runsScored === 6) return 'SIX! Maximum over the ropes';
  return `${ball.runsScored} run${ball.runsScored > 1 ? 's' : ''}`;
}

export function LiveMatchPage() {
  const { isAdmin } = useAuth();
  const {
    matches,
    match,
    scoreboard,
    balls,
    isLoading,
    error,
    connectionStatus,
    refreshMatch,
    selectMatch,
  } = useLiveMatch();

  const [simPending, setSimPending] = useState(false);
  const [simError, setSimError] = useState('');

  const handleSimAction = async (action) => {
    if (!match?.id) return;
    setSimPending(true);
    setSimError('');
    try {
      await controlMatchSimulator(match.id, action, 3000);
      await refreshMatch();
    } catch (err) {
      setSimError(extractApiError(err, `Failed to ${action} simulator.`).message);
    } finally {
      setSimPending(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Connecting to Live Match Centre..." />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Live Match Centre Unavailable"
        message={error}
        onRetry={refreshMatch}
      />
    );
  }

  if (!match || !scoreboard) {
    return (
      <EmptyState
        icon={Radio}
        title="No Matches Available"
        description="No cricket matches were found in the database."
        action={
          <Button variant="secondary" onClick={refreshMatch} leftIcon={RefreshCw}>
            Refresh
          </Button>
        }
      />
    );
  }

  const active = scoreboard.activeInnings;
  const recentBallsReversed = [...balls].reverse().slice(0, 18);

  return (
    <div className="space-y-6">
      {/* 1. Live Match Header & Connection Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={[
                'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border',
                match.status === 'live'
                  ? 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/40'
                  : match.status === 'completed'
                    ? 'bg-[#39C6B5]/15 text-[#39C6B5] border-[#39C6B5]/40'
                    : 'bg-[#131F30] text-[#A8B4C5] border-[#26374A]',
              ].join(' ')}
            >
              {match.status === 'live' && (
                <span className="h-2 w-2 rounded-full bg-[#C7F36B] animate-pulse" aria-hidden="true" />
              )}
              {match.status}
            </span>
            <span className="text-xs text-[#A8B4C5]">
              {match.format} • {match.venue}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white">
            {match.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {matches.length > 1 && (
            <select
              aria-label="Select match"
              value={match.id}
              onChange={(e) => selectMatch(e.target.value)}
              className="rounded-xl bg-[#131F30] border border-[#26374A] px-3 py-2 text-xs text-white"
            >
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          )}

          {/* WebSocket Connection Indicator */}
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131F30] border border-[#26374A] text-xs font-medium"
          >
            {connectionStatus === 'connected' ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-[#39C6B5]" aria-hidden="true" />
                <span className="text-[#39C6B5]">Live Stream Connected</span>
              </>
            ) : connectionStatus === 'reconnecting' || connectionStatus === 'connecting' ? (
              <>
                <Activity className="h-3.5 w-3.5 text-[#C7F36B] animate-pulse" aria-hidden="true" />
                <span className="text-[#C7F36B]">
                  {connectionStatus === 'reconnecting' ? 'Reconnecting...' : 'Connecting...'}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-[#FF5364]" aria-hidden="true" />
                <span className="text-[#FF5364]">Disconnected</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Admin Simulator Controls */}
      {isAdmin && (
        <Card className="p-4 border-[#39C6B5]/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Admin Match Simulator Control</p>
              <p className="text-xs text-[#A8B4C5]">
                Persists 1 ball every 3s to MongoDB and broadcasts via Socket.IO (/ws).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                leftIcon={Play}
                isLoading={simPending}
                disabled={match.simulatorRunning}
                onClick={() => handleSimAction('start')}
              >
                Start
              </Button>
              <Button
                variant="danger"
                size="sm"
                leftIcon={Square}
                isLoading={simPending}
                disabled={!match.simulatorRunning}
                onClick={() => handleSimAction('stop')}
              >
                Stop
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={RotateCcw}
                isLoading={simPending}
                onClick={() => handleSimAction('reset')}
              >
                Reset
              </Button>
            </div>
          </div>
          {simError && (
            <p role="alert" className="mt-2 text-xs text-[#FF5364]">
              {simError}
            </p>
          )}
        </Card>
      )}

      {/* 2. Prominent Live Scoreboard */}
      <Card className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-[#090F1C] border border-[#26374A] text-xs font-bold tracking-wider text-[#C7F36B]">
                {active.battingTeam}
              </span>
              <span className="text-xs text-[#A8B4C5]">
                vs {active.bowlingTeam} • Innings {active.inningsNumber}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-display font-bold tabular-nums text-white">
                {active.totalRuns}/{active.wickets}
              </span>
              <span className="text-lg sm:text-xl font-display font-semibold tabular-nums text-[#A8B4C5]">
                ({active.overs} ov)
              </span>
            </div>

            {match.resultSummary && (
              <p className="text-sm font-semibold text-[#C7F36B]">{match.resultSummary}</p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-4">
            <div className="rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-[#A8B4C5]">CRR</p>
              <p className="text-lg font-display font-bold tabular-nums text-white">
                {active.currentRunRate.toFixed(2)}
              </p>
            </div>

            <div className="rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-[#A8B4C5]">Extras</p>
              <p className="text-lg font-display font-bold tabular-nums text-white">
                {active.extras?.total ?? 0}
              </p>
            </div>

            {active.target !== null ? (
              <>
                <div className="rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-[#A8B4C5]">Target</p>
                  <p className="text-lg font-display font-bold tabular-nums text-[#C7F36B]">
                    {active.target}
                  </p>
                </div>
                <div className="rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-[#A8B4C5]">RRR</p>
                  <p className="text-lg font-display font-bold tabular-nums text-[#39C6B5]">
                    {active.requiredRunRate !== null ? active.requiredRunRate.toFixed(2) : '—'}
                  </p>
                </div>
              </>
            ) : (
              <div className="col-span-2 rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2.5">
                <p className="text-[11px] uppercase tracking-wider text-[#A8B4C5]">Sequence</p>
                <p className="text-lg font-display font-bold tabular-nums text-[#39C6B5]">
                  #{scoreboard.lastSeq}
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* 3. Batting & Bowling Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A8B4C5] mb-3">
            Batters at the Crease
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-[#A8B4C5] border-b border-[#26374A]">
                  <th className="pb-2 font-medium">Batter</th>
                  <th className="pb-2 font-medium text-right">R</th>
                  <th className="pb-2 font-medium text-right">B</th>
                  <th className="pb-2 font-medium text-right">4s</th>
                  <th className="pb-2 font-medium text-right">6s</th>
                  <th className="pb-2 font-medium text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26374A]/60 tabular-nums">
                {[
                  { ...active.striker, onStrike: true },
                  { ...active.nonStriker, onStrike: false },
                ].map((batter, idx) => (
                  <tr key={batter.name || idx}>
                    <td className="py-2.5 font-medium text-white">
                      {batter.name || '—'}
                      {batter.onStrike && batter.name && (
                        <span className="ml-1.5 text-[#C7F36B]" title="On strike">
                          *
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-white">{batter.runs}</td>
                    <td className="py-2.5 text-right text-[#A8B4C5]">{batter.balls}</td>
                    <td className="py-2.5 text-right text-[#A8B4C5]">{batter.fours}</td>
                    <td className="py-2.5 text-right text-[#A8B4C5]">{batter.sixes}</td>
                    <td className="py-2.5 text-right text-[#39C6B5]">{batter.strikeRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A8B4C5] mb-3">
              Current Bowler
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="text-xs text-[#A8B4C5] border-b border-[#26374A]">
                    <th className="pb-2 font-medium">Bowler</th>
                    <th className="pb-2 font-medium text-right">O</th>
                    <th className="pb-2 font-medium text-right">R</th>
                    <th className="pb-2 font-medium text-right">W</th>
                    <th className="pb-2 font-medium text-right">ECON</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  <tr>
                    <td className="py-2.5 font-medium text-white">
                      {active.currentBowler?.name || '—'}
                    </td>
                    <td className="py-2.5 text-right text-[#A8B4C5]">
                      {active.currentBowler?.overs || '0.0'}
                    </td>
                    <td className="py-2.5 text-right text-white">
                      {active.currentBowler?.runs ?? 0}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#C7F36B]">
                      {active.currentBowler?.wickets ?? 0}
                    </td>
                    <td className="py-2.5 text-right text-[#39C6B5]">
                      {active.currentBowler?.economy ?? 0}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {active.lastWicket && (
            <div className="rounded-xl bg-[#090F1C] border border-[#FF5364]/30 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#FF5364]">Last Wicket: </span>
              <span className="text-white">{active.lastWicket.playerOut}</span>
              <span className="text-[#A8B4C5]">
                {' '}
                ({active.lastWicket.kind.replace('_', ' ')} b {active.lastWicket.bowler}) •{' '}
                {active.lastWicket.scoreAtWicket} ({active.lastWicket.oversAtWicket} ov)
              </span>
            </div>
          )}
        </Card>
      </div>

      {/* 4. Current Over Ball-by-Ball Display */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A8B4C5]">
            This Over
          </h2>
          <span className="text-xs text-[#A8B4C5] tabular-nums">
            {active.currentOverBalls?.length || 0} delivery event(s)
          </span>
        </div>

        {active.currentOverBalls && active.currentOverBalls.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {active.currentOverBalls.map((ball) => (
              <span
                key={ball.seq}
                title={`Seq #${ball.seq}: ${describeBall(ball)}`}
                className={[
                  'inline-flex items-center justify-center min-w-[2.25rem] h-9 px-2.5 rounded-xl border text-xs tabular-nums',
                  getBallBadgeClasses(ball),
                ].join(' ')}
              >
                {formatBallBadge(ball)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#A8B4C5]">
            Waiting for the first delivery of this innings.
          </p>
        )}
      </Card>

      {/* 5 & 6. Recent Ball Timeline + Commentary Integration Placeholder */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A8B4C5]">
              Recent Ball Timeline
            </h2>
            <span className="text-xs text-[#A8B4C5] tabular-nums">
              {balls.length} persisted ball(s)
            </span>
          </div>

          {recentBallsReversed.length === 0 ? (
            <p className="text-sm text-[#A8B4C5]">
              No deliveries recorded yet. An authorized admin can start the live match simulator.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {recentBallsReversed.map((ball) => (
                <li
                  key={ball.seq}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#090F1C] border border-[#26374A]"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={[
                        'inline-flex items-center justify-center min-w-[2.25rem] h-8 px-2 rounded-lg border text-xs shrink-0 tabular-nums',
                        getBallBadgeClasses(ball),
                      ].join(' ')}
                    >
                      {formatBallBadge(ball)}
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-sm text-white font-medium">
                        <span className="text-[#C7F36B] tabular-nums mr-2">
                          {ball.overNumber}.{ball.ballNumber}
                        </span>
                        {ball.bowler} to {ball.batter}
                      </p>
                      <p className="text-xs text-[#A8B4C5]">{describeBall(ball)}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#A8B4C5] tabular-nums shrink-0">
                    #{ball.seq}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-[#39C6B5]" aria-hidden="true" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A8B4C5]">
                AI Live Commentary
              </h2>
            </div>
            <span className="text-[11px] text-[#A8B4C5]">Chronological</span>
          </div>

          {balls.length === 0 ? (
            <div className="rounded-xl bg-[#090F1C] border border-[#26374A] p-4">
              <p className="text-xs text-[#A8B4C5]">
                AI ball-by-ball commentary will appear here as deliveries are bowled.
              </p>
            </div>
          ) : (
            <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {balls.slice(-15).map((ball) => (
                <li
                  key={ball.seq}
                  className="rounded-xl bg-[#090F1C] border border-[#26374A] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#A8B4C5] tabular-nums">
                    <span className="font-semibold text-[#C7F36B]">
                      {ball.overNumber}.{ball.ballNumber}
                    </span>
                    <span>#{ball.seq}</span>
                  </div>
                  {ball.commentaryStatus === 'ready' && ball.commentaryText ? (
                    <p className="text-xs text-white leading-relaxed">{ball.commentaryText}</p>
                  ) : ball.commentaryStatus === 'pending' ? (
                    <p className="text-xs text-[#39C6B5] italic">Generating AI commentary...</p>
                  ) : (
                    <p className="text-xs text-[#A8B4C5] italic">
                      {describeBall(ball)} (AI commentary unavailable)
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
