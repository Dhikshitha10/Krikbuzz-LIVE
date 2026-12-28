import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, MessageSquare, Send, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { io } from 'socket.io-client';
import {
  fetchAiStatus,
  fetchChatHistory,
  fetchMatches,
  sendChatMessage,
} from '../services/matchService';
import { extractApiError } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { STORAGE_KEYS } from '../utils/constants';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorState } from '../components/ui/ErrorState';

function getSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function FanChatPage() {
  const { user } = useAuth();
  const [match, setMatch] = useState(null);
  const [messages, setMessages] = useState([]);
  const [aiStatus, setAiStatus] = useState(null);
  const [text, setText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('disconnected');

  const seenIdsRef = useRef(new Set());
  const listEndRef = useRef(null);

  const loadChat = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [matches, ai] = await Promise.all([fetchMatches(), fetchAiStatus()]);
      setAiStatus(ai);
      if (matches.length === 0) {
        setMatch(null);
        return;
      }
      const activeMatch = matches[0];
      setMatch(activeMatch);
      const history = await fetchChatHistory(activeMatch.id, 50);
      seenIdsRef.current = new Set(history.map((m) => m.id));
      setMessages(history);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load fan chat.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!match?.id) return undefined;
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    setConnectionStatus('connecting');

    const socket = io(getSocketBaseUrl(), {
      path: '/ws',
      query: { matchId: match.id },
      auth: token ? { token } : undefined,
      reconnection: true,
    });

    socket.on('connect', () => setConnectionStatus('connected'));
    socket.on('disconnect', () => setConnectionStatus('disconnected'));
    socket.io.on('reconnect_attempt', () => setConnectionStatus('reconnecting'));
    socket.io.on('reconnect', async () => {
      setConnectionStatus('connected');
      try {
        const history = await fetchChatHistory(match.id, 50);
        seenIdsRef.current = new Set(history.map((m) => m.id));
        setMessages(history);
      } catch {
        // Ignore transient reload error
      }
    });

    socket.on('chat:message', (payload) => {
      const msg = payload?.message;
      if (!msg?.id || seenIdsRef.current.has(msg.id)) return;
      seenIdsRef.current.add(msg.id);
      setMessages((prev) => [...prev, msg]);
    });

    return () => {
      socket.emit('leave:match', match.id);
      socket.disconnect();
    };
  }, [match?.id]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!match?.id || !text.trim() || isSending) return;

    setIsSending(true);
    setSendError('');
    try {
      const saved = await sendChatMessage(match.id, text.trim());
      if (saved?.id && !seenIdsRef.current.has(saved.id)) {
        seenIdsRef.current.add(saved.id);
        setMessages((prev) => [...prev, saved]);
      }
      setText('');
    } catch (err) {
      setSendError(extractApiError(err, 'Failed to send message.').message);
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner label="Loading Fan Chat..." />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Fan Chat Unavailable" message={error} onRetry={loadChat} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Fan Chat</h1>
          <p className="text-sm text-[#A8B4C5]">
            {match?.title} • Rate limit: 5 messages / 10s
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131F30] border border-[#26374A] text-xs font-medium self-start">
          {connectionStatus === 'connected' ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-[#39C6B5]" aria-hidden="true" />
              <span className="text-[#39C6B5]">Connected</span>
            </>
          ) : connectionStatus === 'reconnecting' || connectionStatus === 'connecting' ? (
            <>
              <Activity className="h-3.5 w-3.5 text-[#C7F36B] animate-pulse" aria-hidden="true" />
              <span className="text-[#C7F36B]">Reconnecting...</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-[#FF5364]" aria-hidden="true" />
              <span className="text-[#FF5364]">Disconnected</span>
            </>
          )}
        </div>
      </div>

      {aiStatus && !aiStatus.configured && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl bg-[#FF5364]/10 border border-[#FF5364]/40 p-3.5 text-xs text-[#FF5364]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            AI moderation is currently unavailable because no AI provider API key
            (<code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code>) is configured in{' '}
            <code>backend/.env</code>. Sending messages is disabled until moderation is active.
          </span>
        </div>
      )}

      <Card className="p-0 overflow-hidden flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-[#A8B4C5] gap-2">
              <MessageSquare className="h-8 w-8 text-[#39C6B5]" aria-hidden="true" />
              <p className="text-sm font-medium text-white">No messages yet</p>
              <p className="text-xs max-w-xs">
                Start the conversation! All messages are checked by AI moderation.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.userId === user?.id;
              return (
                <div
                  key={msg.id}
                  className={[
                    'flex flex-col max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 border',
                    isMine
                      ? 'ml-auto bg-[#18273B] border-[#39C6B5]/40'
                      : 'mr-auto bg-[#090F1C] border-[#26374A]',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-2 text-[11px] mb-1">
                    <span className={isMine ? 'font-semibold text-[#C7F36B]' : 'font-semibold text-[#39C6B5]'}>
                      {msg.userName}
                    </span>
                    <span className="text-[#A8B4C5]">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-white break-words">{msg.text}</p>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        <form onSubmit={handleSend} className="border-t border-[#26374A] p-3 bg-[#090F1C] space-y-2">
          {sendError && (
            <p role="alert" className="text-xs text-[#FF5364] px-1">
              {sendError}
            </p>
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="chat-message-input" className="sr-only">
              Chat message
            </label>
            <input
              id="chat-message-input"
              type="text"
              maxLength={500}
              placeholder="Share your match reaction..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="flex-1 rounded-xl bg-[#131F30] border border-[#26374A] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#39C6B5]"
            />
            <Button
              type="submit"
              variant="primary"
              isLoading={isSending}
              disabled={!text.trim()}
              leftIcon={Send}
            >
              Send
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
