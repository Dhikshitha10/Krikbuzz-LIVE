import { useCallback, useEffect, useState } from 'react';
import { Database, Play, RotateCcw, ShieldCheck, Square, Users } from 'lucide-react';
import { fetchAdminOverview } from '../services/adminService';
import { controlMatchSimulator, fetchMatches } from '../services/matchService';
import { extractApiError } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';

export function AdminDashboardPage() {
  const [overview, setOverview] = useState(null);
  const [matches, setMatches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [simPendingId, setSimPendingId] = useState(null);
  const [simFeedback, setSimFeedback] = useState('');

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [overviewData, matchList] = await Promise.all([
        fetchAdminOverview(),
        fetchMatches(),
      ]);
      setOverview(overviewData);
      setMatches(matchList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load admin overview.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSimulator = async (matchId, action) => {
    setSimPendingId(matchId);
    setSimFeedback('');
    try {
      const res = await controlMatchSimulator(matchId, action, 3000);
      setSimFeedback(res.message || `Simulator ${action} succeeded.`);
      const matchList = await fetchMatches();
      setMatches(matchList);
    } catch (err) {
      setSimFeedback(extractApiError(err, `Simulator ${action} failed.`).message);
    } finally {
      setSimPendingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Loading admin overview..." />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Admin overview unavailable" message={error} onRetry={loadOverview} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Admin Dashboard</h1>
          <p className="text-sm text-[#A8B4C5]">
            Authenticated as <span className="text-white font-medium">{overview?.admin?.email}</span>
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full text-xs font-semibold bg-[#39C6B5]/15 text-[#39C6B5] border border-[#39C6B5]/30">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Admin Access Verified
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#A8B4C5]">
              Total Users
            </span>
            <Users className="h-4 w-4 text-[#C7F36B]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-display font-bold tabular-nums text-white">
            {overview?.users?.total ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#A8B4C5]">
            {overview?.users?.fans ?? 0} fans • {overview?.users?.admins ?? 0} admins
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#A8B4C5]">
              Database State
            </span>
            <Database className="h-4 w-4 text-[#39C6B5]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold text-white capitalize">
            {overview?.system?.database?.state || 'unknown'}
          </p>
          <p className="mt-1 text-xs text-[#A8B4C5]">MongoDB Atlas / Mongoose</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#A8B4C5]">
              API Uptime
            </span>
            <ShieldCheck className="h-4 w-4 text-[#C7F36B]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-display font-bold tabular-nums text-white">
            {overview?.system?.uptimeSeconds ?? 0}s
          </p>
          <p className="mt-1 text-xs text-[#A8B4C5]">Phase 1 Foundation Active</p>
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-display font-semibold text-white mb-3">
          Match Centre Rollout Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {[
            { label: 'Phase 1: Foundation & Auth', status: overview?.phaseStatus?.phase1Foundation },
            { label: 'Phase 2: Realtime Match Engine', status: overview?.phaseStatus?.phase2MatchEngine },
            {
              label: 'Phase 3: Predictions & Leaderboard',
              status: overview?.phaseStatus?.phase3PredictionsAndLeaderboard,
            },
            { label: 'Phase 4: Fan Chat & AI', status: overview?.phaseStatus?.phase4FanChatAndAI },
          ].map((phase) => {
            const isActive = phase.status === 'active';
            return (
              <div
                key={phase.label}
                className="flex items-center justify-between p-3 rounded-xl bg-[#090F1C] border border-[#26374A]"
              >
                <span className={isActive ? 'text-white' : 'text-[#A8B4C5]'}>{phase.label}</span>
                <span
                  className={
                    isActive
                      ? 'text-xs font-semibold text-[#C7F36B] uppercase'
                      : 'text-xs font-semibold text-[#A8B4C5] uppercase'
                  }
                >
                  {isActive ? 'Active' : 'Pending'}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-semibold text-white">
              Live Match Simulator Controls
            </h2>
            <p className="text-xs text-[#A8B4C5]">
              Start, stop, or reset the continuous demo match ball simulator.
            </p>
          </div>
        </div>

        {simFeedback && (
          <div className="rounded-xl bg-[#090F1C] border border-[#26374A] px-3.5 py-2 text-xs text-[#39C6B5]">
            {simFeedback}
          </div>
        )}

        <div className="space-y-3">
          {matches.map((m) => (
            <div
              key={m.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#090F1C] border border-[#26374A]"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-white">{m.title}</p>
                <p className="text-xs text-[#A8B4C5]">
                  Status: <span className="text-white uppercase">{m.status}</span> • Score:{' '}
                  <span className="text-[#C7F36B] tabular-nums">
                    {m.scoreboard?.activeInnings?.totalRuns ?? 0}/
                    {m.scoreboard?.activeInnings?.wickets ?? 0} (
                    {m.scoreboard?.activeInnings?.overs ?? '0.0'} ov)
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={Play}
                  isLoading={simPendingId === m.id}
                  disabled={m.simulatorRunning}
                  onClick={() => handleSimulator(m.id, 'start')}
                >
                  Start
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={Square}
                  isLoading={simPendingId === m.id}
                  disabled={!m.simulatorRunning}
                  onClick={() => handleSimulator(m.id, 'stop')}
                >
                  Stop
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={RotateCcw}
                  isLoading={simPendingId === m.id}
                  onClick={() => handleSimulator(m.id, 'reset')}
                >
                  Reset
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
