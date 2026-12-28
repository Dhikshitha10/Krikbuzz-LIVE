import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  MessageSquare,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { fetchHealthStatus } from '../services/healthService';
import { fetchMatches } from '../services/matchService';
import { APP_NAME, APP_TAGLINE } from '../utils/constants';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

const MODULES = [
  {
    title: 'Live Match Centre',
    description: 'Real-time ball-by-ball scoreboard, wagon wheel, and WebSocket replay stream.',
    path: '/live',
    icon: Radio,
    phase: 'Phase 2',
  },
  {
    title: 'Ball Predictions',
    description: 'Predict upcoming deliveries and over outcomes before the bowler runs in.',
    path: '/predictions',
    icon: Target,
    phase: 'Phase 3',
  },
  {
    title: 'Fan Leaderboard',
    description: 'Climb the live match rankings based on verified prediction accuracy.',
    path: '/leaderboard',
    icon: Trophy,
    phase: 'Phase 3',
  },
  {
    title: 'Fan Chat',
    description: 'Discuss every boundary and wicket in a moderated, real-time stadium room.',
    path: '/chat',
    icon: MessageSquare,
    phase: 'Phase 4',
  },
  {
    title: 'Ask the Match AI',
    description: 'Query live match context, momentum shifts, and tactical insights with AI.',
    path: '/ask',
    icon: Sparkles,
    phase: 'Phase 4',
  },
];

export function HomePage() {
  const { isAuthenticated, user, isAdmin } = useAuth();
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);
  const [liveMatch, setLiveMatch] = useState(null);
  const [matchesLoaded, setMatchesLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchHealthStatus()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(false);
        }
      })
      .catch(() => {
        if (active) setHealthError(true);
      });

    fetchMatches()
      .then((list) => {
        if (active) {
          setLiveMatch(list[0] || null);
          setMatchesLoaded(true);
        }
      })
      .catch(() => {
        if (active) setMatchesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8">
      {/* Hero Broadcast Banner */}
      <section aria-labelledby="hero-heading">
        <Card className="p-6 sm:p-8 border-[#26374A]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#090F1C] border border-[#26374A]">
                <Zap className="h-3.5 w-3.5 text-[#C7F36B]" aria-hidden="true" />
                <span className="text-xs font-semibold tracking-wider uppercase text-[#C7F36B]">
                  {APP_NAME}
                </span>
                <span className="text-xs text-[#A8B4C5]">• Match Centre Foundation</span>
              </div>

              <h1
                id="hero-heading"
                className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-white"
              >
                {APP_TAGLINE}
              </h1>

              <p className="text-sm sm:text-base text-[#A8B4C5] leading-relaxed">
                A real-time cricket broadcast companion built for live ball-by-ball telemetry,
                fan predictions, moderated stadium chat, and AI match intelligence.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isAuthenticated ? (
                  <>
                    <Link to="/live">
                      <Button variant="primary" rightIcon={ArrowRight}>
                        Open Match Centre
                      </Button>
                    </Link>
                    {isAdmin && (
                      <Link to="/admin">
                        <Button variant="secondary" leftIcon={ShieldCheck}>
                          Admin Dashboard
                        </Button>
                      </Link>
                    )}
                    <span className="text-xs text-[#A8B4C5] ml-1">
                      Signed in as <strong className="text-white">{user?.name}</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <Link to="/signup">
                      <Button variant="primary" rightIcon={ArrowRight}>
                        Create Fan Account
                      </Button>
                    </Link>
                    <Link to="/login">
                      <Button variant="secondary">Log in</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Real System & DB Health Card */}
            <div className="lg:w-72 shrink-0 rounded-2xl bg-[#090F1C] border border-[#26374A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#A8B4C5]">
                  System Status
                </span>
                <Activity className="h-4 w-4 text-[#39C6B5]" aria-hidden="true" />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-[#26374A]">
                  <span className="text-[#A8B4C5]">API Server</span>
                  {healthError ? (
                    <span className="font-semibold text-[#FF5364]">Unreachable</span>
                  ) : health?.status === 'ok' ? (
                    <span className="font-semibold text-[#C7F36B]">Online</span>
                  ) : (
                    <span className="text-[#A8B4C5]">Checking...</span>
                  )}
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-[#A8B4C5]">Database</span>
                  {healthError ? (
                    <span className="text-[#A8B4C5]">Unknown</span>
                  ) : health?.database ? (
                    <span
                      className={
                        health.database.connected
                          ? 'font-semibold text-[#39C6B5]'
                          : 'font-semibold text-[#FF5364]'
                      }
                    >
                      {health.database.connected ? 'Connected' : health.database.state}
                    </span>
                  ) : (
                    <span className="text-[#A8B4C5]">Checking...</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Live Match Container */}
      <section aria-labelledby="live-section-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="live-section-heading" className="text-lg font-display font-semibold text-white">
            Live Match Feed
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A8B4C5]">
            <span
              className={[
                'h-2 w-2 rounded-full',
                liveMatch?.status === 'live' ? 'bg-[#C7F36B] animate-pulse' : 'bg-[#39C6B5]',
              ].join(' ')}
              aria-hidden="true"
            />
            {liveMatch ? liveMatch.status.toUpperCase() : matchesLoaded ? 'Standby' : 'Checking...'}
          </span>
        </div>

        <Card className="p-6">
          {liveMatch ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#39C6B5]">
                  {liveMatch.format} • {liveMatch.venue}
                </p>
                <p className="text-base font-display font-bold text-white">{liveMatch.title}</p>
                {liveMatch.scoreboard?.activeInnings && (
                  <p className="text-sm text-[#A8B4C5] tabular-nums">
                    <strong className="text-[#C7F36B]">
                      {liveMatch.scoreboard.activeInnings.battingTeam}{' '}
                      {liveMatch.scoreboard.activeInnings.totalRuns}/
                      {liveMatch.scoreboard.activeInnings.wickets}
                    </strong>{' '}
                    ({liveMatch.scoreboard.activeInnings.overs} ov) • CRR{' '}
                    {liveMatch.scoreboard.activeInnings.currentRunRate.toFixed(2)}
                  </p>
                )}
              </div>
              <Link to="/live" className="shrink-0">
                <Button variant="primary" size="sm" leftIcon={Radio}>
                  Watch Live Match
                </Button>
              </Link>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  {matchesLoaded ? 'No live match is currently scheduled' : 'Loading match feed...'}
                </p>
                <p className="text-sm text-[#A8B4C5]">
                  Open the Live Match Centre to view match updates and ball-by-ball telemetry.
                </p>
              </div>
              <Link to="/live" className="shrink-0">
                <Button variant="secondary" size="sm" leftIcon={Radio}>
                  View Match Centre
                </Button>
              </Link>
            </div>
          )}
        </Card>
      </section>

      {/* Application Modules Grid */}
      <section aria-labelledby="modules-heading" className="space-y-3">
        <h2 id="modules-heading" className="text-lg font-display font-semibold text-white">
          Match Centre Modules
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.path} to={mod.path} className="group block">
                <Card interactive className="h-full flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-xl bg-[#090F1C] border border-[#26374A] flex items-center justify-center group-hover:border-[#39C6B5]/60 transition-colors">
                        <Icon className="h-5 w-5 text-[#39C6B5]" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#090F1C] text-[#A8B4C5] border border-[#26374A]">
                        {mod.phase}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-display font-semibold text-white group-hover:text-[#C7F36B] transition-colors">
                        {mod.title}
                      </h3>
                      <p className="text-sm text-[#A8B4C5] leading-relaxed">{mod.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C7F36B]">
                    <span>Explore module</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
