import { useCallback, useEffect, useState } from 'react';
import { Bot, Send, ShieldAlert, Sparkles, User as UserIcon } from 'lucide-react';
import {
  askMatchQuestion,
  fetchAiStatus,
  fetchMatches,
} from '../services/matchService';
import { extractApiError } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';

const SUGGESTED_QUESTIONS = [
  'What is the current score?',
  'Who is batting now?',
  'What is the current run rate?',
  'How many boundaries have been scored?',
  'How did the last over go?',
];

export function AskMatchPage() {
  const [match, setMatch] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState('');
  const [askError, setAskError] = useState('');

  const loadContext = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [matches, ai] = await Promise.all([fetchMatches(), fetchAiStatus()]);
      setAiStatus(ai);
      setMatch(matches[0] || null);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load Ask the Match.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const submitQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (!match?.id || !trimmed || isAsking) return;

    setIsAsking(true);
    setAskError('');
    const userMsg = { id: `q-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');

    try {
      const res = await askMatchQuestion(match.id, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          groundedAtSeq: res.groundedAtSeq,
        },
      ]);
    } catch (err) {
      setAskError(extractApiError(err, 'Unable to answer question.').message);
    } finally {
      setIsAsking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Loading Ask the Match AI..." />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Ask the Match Unavailable" message={error} onRetry={loadContext} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-white">Ask the Match</h1>
        <p className="text-sm text-[#A8B4C5]">
          {match?.title || 'Match Assistant'} • Answers grounded strictly in persisted match data
        </p>
      </div>

      {aiStatus && !aiStatus.configured && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl bg-[#FF5364]/10 border border-[#FF5364]/40 p-3.5 text-xs text-[#FF5364]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Ask the Match AI is currently unavailable because no AI provider API key (
            <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code>) is configured in{' '}
            <code>backend/.env</code>.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            disabled={isAsking || !match}
            className="text-xs px-3 py-1.5 rounded-full bg-[#131F30] border border-[#26374A] text-[#A8B4C5] hover:text-[#C7F36B] hover:border-[#C7F36B]/60 transition-colors disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <Card className="p-0 overflow-hidden flex flex-col min-h-[420px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center gap-2 text-[#A8B4C5]">
              <Sparkles className="h-8 w-8 text-[#C7F36B]" aria-hidden="true" />
              <p className="text-sm font-medium text-white">Ask anything about the live match</p>
              <p className="text-xs max-w-md">
                Responses are generated strictly from persisted ball-by-ball records. Questions
                outside available match data are safely declined.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={[
                  'flex items-start gap-3 p-3.5 rounded-2xl border',
                  m.role === 'user'
                    ? 'bg-[#18273B] border-[#26374A] ml-auto max-w-[85%]'
                    : 'bg-[#090F1C] border-[#39C6B5]/40 mr-auto max-w-[90%]',
                ].join(' ')}
              >
                <div className="h-7 w-7 rounded-lg bg-[#131F30] border border-[#26374A] flex items-center justify-center shrink-0">
                  {m.role === 'user' ? (
                    <UserIcon className="h-4 w-4 text-[#C7F36B]" aria-hidden="true" />
                  ) : (
                    <Bot className="h-4 w-4 text-[#39C6B5]" aria-hidden="true" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-white leading-relaxed">{m.text}</p>
                  {typeof m.groundedAtSeq === 'number' && (
                    <p className="text-[11px] text-[#A8B4C5] tabular-nums">
                      Grounded at ball seq #{m.groundedAtSeq}
                    </p>
                  )}
                </div>
              </div>
            ))
          )}

          {isAsking && (
            <div className="py-2">
              <LoadingSpinner size="sm" label="Analyzing match telemetry..." />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="border-t border-[#26374A] p-3 bg-[#090F1C] space-y-2"
        >
          {askError && (
            <p role="alert" className="text-xs text-[#FF5364] px-1">
              {askError}
            </p>
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="ask-match-input" className="sr-only">
              Ask a question about the match
            </label>
            <input
              id="ask-match-input"
              type="text"
              maxLength={400}
              placeholder="Ask about score, batters, run rate, wickets..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="flex-1 rounded-xl bg-[#131F30] border border-[#26374A] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#39C6B5]"
            />
            <Button
              type="submit"
              variant="primary"
              isLoading={isAsking}
              disabled={!question.trim() || !match}
              leftIcon={Send}
            >
              Ask
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
