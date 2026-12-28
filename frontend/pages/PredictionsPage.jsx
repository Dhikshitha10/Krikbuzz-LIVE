import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { io } from 'socket.io-client';
import {
  fetchMatches,
  fetchMyPredictions,
  submitPrediction,
} from '../services/matchService';
import { extractApiError } from '../services/api';
import { STORAGE_KEYS } from '../utils/constants';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

const BUCKETS = [
  { value: '0-5', label: '0–5 Runs', subtitle: 'Tight over / Wickets' },
  { value: '6-10', label: '6–10 Runs', subtitle: 'Balanced scoring' },
  { value: '11+', label: '11+ Runs', subtitle: 'Big hitting over' },
];

function getSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function PredictionsPage() {
  const [match, setMatch] = useState(null);
  const [upcoming, setUpcoming] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [selectedBucket, setSelectedBucket] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const loadPredictions = useCallback(async () => {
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
      const data = await fetchMyPredictions(activeMatch.id);
      setUpcoming(data.upcoming);
      setPredictions(data.predictions || []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load predictions.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions]);

  useEffect(() => {
    if (!match?.id) return undefined;
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    const socket = io(getSocketBaseUrl(), {
      path: '/ws',
      query: { matchId: match.id },
      auth: token ? { token } : undefined,
    });

    const refreshQuietly = async () => {
      try {
        const data = await fetchMyPredictions(match.id);
        setUpcoming(data.upcoming);
        setPredictions(data.predictions || []);
      } catch {
        // Ignore transient refresh error
      }
    };

    socket.on('prediction:scored', refreshQuietly);
    socket.on('ball', refreshQuietly);
    socket.on('match:reset', refreshQuietly);

    return () => {
      socket.emit('leave:match', match.id);
      socket.disconnect();
    };
  }, [match?.id]);

  const existingForUpcoming =
    upcoming?.over != null
      ? predictions.find(
          (p) => p.innings === upcoming.innings && p.over === upcoming.over
        )
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!match?.id || !upcoming?.canPredict || !selectedBucket) return;

    setIsSubmitting(true);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      await submitPrediction(match.id, {
        innings: upcoming.innings,
        over: upcoming.over,
        bucket: selectedBucket,
      });
      setSubmitSuccess(
        `Prediction locked in: ${selectedBucket} runs for Innings ${upcoming.innings}, Over ${upcoming.over}.`
      );
      setSelectedBucket('');
      const data = await fetchMyPredictions(match.id);
      setUpcoming(data.upcoming);
      setPredictions(data.predictions || []);
    } catch (err) {
      setSubmitError(extractApiError(err, 'Failed to submit prediction.').message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Loading Smart Over Predictions..." />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Predictions Unavailable" message={error} onRetry={loadPredictions} />;
  }

  if (!match) {
    return (
      <EmptyState
        icon={Target}
        title="No Active Match"
        description="Predictions will open when a match is available."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Smart Over Predictions</h1>
          <p className="text-sm text-[#A8B4C5]">{match.title}</p>
        </div>
        <div className="text-xs text-[#A8B4C5] bg-[#131F30] border border-[#26374A] px-3 py-1.5 rounded-xl">
          Exact: <strong className="text-[#C7F36B]">10 pts</strong> • Adjacent:{' '}
          <strong className="text-[#39C6B5]">3 pts</strong> • Miss: <strong>0 pts</strong>
        </div>
      </div>

      {/* Upcoming Over Prediction Card */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#39C6B5]">
              Upcoming Over Target
            </p>
            <h2 className="text-xl font-display font-bold text-white mt-0.5">
              {upcoming?.canPredict
                ? `Innings ${upcoming.innings} • Over ${upcoming.over}`
                : 'Predictions Closed'}
            </h2>
          </div>

          {existingForUpcoming ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#39C6B5]/15 text-[#39C6B5] border border-[#39C6B5]/30">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Submitted: {existingForUpcoming.bucket} runs
            </span>
          ) : !upcoming?.canPredict ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FF5364]/15 text-[#FF5364] border border-[#FF5364]/30">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Locked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30">
              Open for Prediction
            </span>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-xl bg-[#FF5364]/10 border border-[#FF5364]/40 px-4 py-3 text-sm text-[#FF5364]"
          >
            {submitError}
          </div>
        )}

        {submitSuccess && (
          <div
            role="status"
            className="rounded-xl bg-[#39C6B5]/10 border border-[#39C6B5]/40 px-4 py-3 text-sm text-[#39C6B5]"
          >
            {submitSuccess}
          </div>
        )}

        {upcoming?.canPredict && !existingForUpcoming ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset>
              <legend className="text-sm font-medium text-[#A8B4C5] mb-3">
                Select one run bucket for Over {upcoming.over} (including extras):
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {BUCKETS.map((b) => {
                  const isSelected = selectedBucket === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => setSelectedBucket(b.value)}
                      aria-pressed={isSelected}
                      className={[
                        'text-left p-4 rounded-xl border transition-colors',
                        isSelected
                          ? 'bg-[#C7F36B]/15 border-[#C7F36B] text-white'
                          : 'bg-[#090F1C] border-[#26374A] text-[#A8B4C5] hover:border-[#39C6B5] hover:text-white',
                      ].join(' ')}
                    >
                      <p className="text-base font-display font-bold text-white">{b.label}</p>
                      <p className="text-xs text-[#A8B4C5] mt-0.5">{b.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Button
              type="submit"
              variant="primary"
              disabled={!selectedBucket}
              isLoading={isSubmitting}
              leftIcon={Target}
            >
              Submit Over {upcoming.over} Prediction
            </Button>
          </form>
        ) : existingForUpcoming ? (
          <p className="text-sm text-[#A8B4C5]">
            Your prediction (<strong className="text-white">{existingForUpcoming.bucket}</strong>{' '}
            runs) is recorded. Points will be awarded automatically once Over {upcoming.over}{' '}
            completes.
          </p>
        ) : (
          <p className="text-sm text-[#A8B4C5]">{upcoming?.reason || 'No upcoming over open.'}</p>
        )}
      </Card>

      {/* Prediction History */}
      <Card>
        <h2 className="text-base font-display font-semibold text-white mb-4">
          Your Match Predictions
        </h2>

        {predictions.length === 0 ? (
          <p className="text-sm text-[#A8B4C5]">
            You have not submitted any predictions for this match yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-[#A8B4C5] border-b border-[#26374A]">
                  <th className="pb-2 font-medium">Innings / Over</th>
                  <th className="pb-2 font-medium">Your Pick</th>
                  <th className="pb-2 font-medium">Actual Runs</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26374A]/60 tabular-nums">
                {predictions.map((pred) => (
                  <tr key={pred.id}>
                    <td className="py-3 text-white font-medium">
                      Inn {pred.innings} • Over {pred.over}
                    </td>
                    <td className="py-3 text-[#C7F36B] font-semibold">{pred.bucket}</td>
                    <td className="py-3 text-[#A8B4C5]">
                      {pred.status === 'scored'
                        ? `${pred.actualRuns} (${pred.actualBucket})`
                        : '—'}
                    </td>
                    <td className="py-3">
                      <span
                        className={[
                          'px-2 py-0.5 rounded-full text-xs font-medium capitalize',
                          pred.status === 'scored'
                            ? 'bg-[#39C6B5]/15 text-[#39C6B5]'
                            : 'bg-[#090F1C] text-[#A8B4C5] border border-[#26374A]',
                        ].join(' ')}
                      >
                        {pred.status}
                      </span>
                    </td>
                    <td className="py-3 text-right font-bold text-white">
                      {pred.status === 'scored' ? `+${pred.pointsAwarded}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
