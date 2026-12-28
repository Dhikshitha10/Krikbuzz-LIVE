import { useCallback, useEffect, useState } from 'react';
import { Award, Trophy, Users } from 'lucide-react';
import { io } from 'socket.io-client';
import { fetchLeaderboard, fetchMatches } from '../services/matchService';
import { extractApiError } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { STORAGE_KEYS } from '../utils/constants';
import { Card } from '../components/ui/Card';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

function getSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function LeaderboardPage() {
  const { user } = useAuth();
  const [match, setMatch] = useState(null);
  const [leaderboardData, setLeaderboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLeaderboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const matches = await fetchMatches();
      if (matches.length === 0) {
        setMatch(null);
        return;
      }
      const activeMatch = matches[0];
      setMatch(activeMatch);
      const data = await fetchLeaderboard(activeMatch.id);
      setLeaderboardData(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load leaderboard.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    if (!match?.id) return undefined;
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    const socket = io(getSocketBaseUrl(), {
      path: '/ws',
      query: { matchId: match.id },
      auth: token ? { token } : undefined,
    });

    socket.on('leaderboard:updated', (payload) => {
      if (!payload || payload.matchId !== match.id) return;
      const currentUserEntry = user?.id
        ? payload.leaderboard?.find((e) => e.userId === user.id) || null
        : null;
      setLeaderboardData({
        ...payload,
        currentUserEntry,
      });
    });

    return () => {
      socket.emit('leave:match', match.id);
      socket.disconnect();
    };
  }, [match?.id, user?.id]);

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Loading Live Leaderboard..." />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState title="Leaderboard Unavailable" message={error} onRetry={loadLeaderboard} />
    );
  }

  const entries = leaderboardData?.leaderboard || [];
  const currentUserEntry = leaderboardData?.currentUserEntry;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Live Leaderboard</h1>
          <p className="text-sm text-[#A8B4C5]">
            {match?.title || 'Match Rankings'} • Updates live after each completed over
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131F30] border border-[#26374A] text-xs text-[#A8B4C5]">
          <Users className="h-4 w-4 text-[#39C6B5]" aria-hidden="true" />
          <span>
            <strong className="text-white tabular-nums">
              {leaderboardData?.totalParticipants ?? 0}
            </strong>{' '}
            participant(s)
          </span>
        </div>
      </div>

      {currentUserEntry && (
        <Card className="p-4 border-[#C7F36B]/50">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#C7F36B] text-[#090F1C] flex items-center justify-center font-display font-bold">
                #{currentUserEntry.rank}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-[#C7F36B] font-semibold">
                  Your Position
                </p>
                <p className="text-sm font-semibold text-white">{currentUserEntry.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-6 text-sm tabular-nums">
              <div>
                <p className="text-xs text-[#A8B4C5]">Points</p>
                <p className="font-bold text-[#C7F36B]">{currentUserEntry.totalPoints}</p>
              </div>
              <div>
                <p className="text-xs text-[#A8B4C5]">Exact Calls</p>
                <p className="font-bold text-white">{currentUserEntry.correctPredictions}</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No Rankings Yet"
          description="No fans have submitted predictions for this match yet. Submit a prediction to claim #1!"
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-[#A8B4C5] border-b border-[#26374A]">
                  <th className="pb-2 font-medium">Rank</th>
                  <th className="pb-2 font-medium">Fan</th>
                  <th className="pb-2 font-medium text-right">Exact (10pt)</th>
                  <th className="pb-2 font-medium text-right">Predictions</th>
                  <th className="pb-2 font-medium text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26374A]/60 tabular-nums">
                {entries.map((row) => {
                  const isMe = user?.id === row.userId;
                  return (
                    <tr
                      key={row.userId}
                      className={isMe ? 'bg-[#C7F36B]/5' : ''}
                    >
                      <td className="py-3 font-display font-bold text-white">
                        {row.rank === 1 ? (
                          <span className="inline-flex items-center gap-1 text-[#C7F36B]">
                            <Award className="h-4 w-4" aria-hidden="true" />
                            #1
                          </span>
                        ) : (
                          `#${row.rank}`
                        )}
                      </td>
                      <td className="py-3 font-medium text-white">
                        {row.name}
                        {isMe && (
                          <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-[#C7F36B]/15 text-[#C7F36B]">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right text-[#39C6B5] font-medium">
                        {row.correctPredictions}
                      </td>
                      <td className="py-3 text-right text-[#A8B4C5]">{row.totalPredictions}</td>
                      <td className="py-3 text-right font-display font-bold text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
