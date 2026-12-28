import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { STORAGE_KEYS } from '../utils/constants';
import { extractApiError } from '../services/api';
import {
  fetchBallsSince,
  fetchMatchById,
  fetchMatches,
} from '../services/matchService';

function getSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function useLiveMatch() {
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [match, setMatch] = useState(null);
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('disconnected');

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const socketRef = useRef(null);

  const mergeBalls = useCallback((incomingBalls) => {
    if (!Array.isArray(incomingBalls) || incomingBalls.length === 0) return;

    setBalls((prev) => {
      let changed = false;
      const next = [...prev];
      for (const b of incomingBalls) {
        if (b && typeof b.seq === 'number' && !seenSeqsRef.current.has(b.seq)) {
          seenSeqsRef.current.add(b.seq);
          next.push(b);
          if (b.seq > lastSeqRef.current) {
            lastSeqRef.current = b.seq;
          }
          changed = true;
        }
      }
      if (!changed) return prev;
      next.sort((a, b) => a.seq - b.seq);
      return next;
    });
  }, []);

  const loadInitialData = useCallback(async (preferredId = null) => {
    setIsLoading(true);
    setError('');
    try {
      const list = await fetchMatches();
      setMatches(list);

      if (list.length === 0) {
        setSelectedMatchId(null);
        setMatch(null);
        setScoreboard(null);
        setBalls([]);
        lastSeqRef.current = 0;
        seenSeqsRef.current = new Set();
        return;
      }

      const target =
        (preferredId && list.find((m) => m.id === preferredId)) || list[0];
      setSelectedMatchId(target.id);

      const [detail, initialBalls] = await Promise.all([
        fetchMatchById(target.id),
        fetchBallsSince(target.id, 0),
      ]);

      seenSeqsRef.current = new Set();
      lastSeqRef.current = 0;
      for (const b of initialBalls) {
        seenSeqsRef.current.add(b.seq);
        if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
      }

      setMatch(detail.match);
      setScoreboard(detail.scoreboard);
      setBalls(initialBalls);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load live match data.').message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Socket.IO connection for the selected match
  useEffect(() => {
    if (!selectedMatchId) return undefined;

    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    setConnectionStatus('connecting');

    const socket = io(getSocketBaseUrl(), {
      path: '/ws',
      query: {
        matchId: selectedMatchId,
        since: String(lastSeqRef.current),
      },
      auth: token ? { token } : undefined,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    const recoverMissedBalls = async () => {
      try {
        const missed = await fetchBallsSince(selectedMatchId, lastSeqRef.current);
        if (missed.length > 0) {
          mergeBalls(missed);
          const detail = await fetchMatchById(selectedMatchId);
          setMatch(detail.match);
          setScoreboard(detail.scoreboard);
        }
      } catch {
        // Reconnection will retry if transient
      }
    };

    socket.on('connect', () => {
      setConnectionStatus('connected');
      socket.emit('join:match', {
        matchId: selectedMatchId,
        since: lastSeqRef.current,
      });
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setConnectionStatus('connected');
      recoverMissedBalls();
    });

    socket.on('connect_error', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('ball', (payload) => {
      if (!payload?.ball) return;
      mergeBalls([payload.ball]);
      if (payload.scoreboard) {
        setScoreboard(payload.scoreboard);
      }
      if (payload.match) {
        setMatch(payload.match);
      }
    });

    socket.on('replay:complete', async (info) => {
      if (info?.replayedCount > 0) {
        try {
          const detail = await fetchMatchById(selectedMatchId);
          setMatch(detail.match);
          setScoreboard(detail.scoreboard);
        } catch {
          // Ignore transient refresh error
        }
      }
    });

    socket.on('match:reset', (payload) => {
      seenSeqsRef.current = new Set();
      lastSeqRef.current = 0;
      setBalls([]);
      if (payload?.match) setMatch(payload.match);
      if (payload?.scoreboard) setScoreboard(payload.scoreboard);
    });

    socket.on('commentary:ready', (payload) => {
      if (!payload || typeof payload.seq !== 'number') return;
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === payload.seq
            ? {
                ...b,
                commentaryText: payload.commentaryText,
                commentaryStatus: 'ready',
              }
            : b
        )
      );
    });

    socket.on('commentary:failed', (payload) => {
      if (!payload || typeof payload.seq !== 'number') return;
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === payload.seq ? { ...b, commentaryStatus: 'failed' } : b
        )
      );
    });

    return () => {
      socket.emit('leave:match', selectedMatchId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [selectedMatchId, mergeBalls]);

  const refreshMatch = useCallback(() => {
    return loadInitialData(selectedMatchId);
  }, [loadInitialData, selectedMatchId]);

  const selectMatch = useCallback(
    (matchId) => {
      if (matchId && matchId !== selectedMatchId) {
        loadInitialData(matchId);
      }
    },
    [loadInitialData, selectedMatchId]
  );

  return {
    matches,
    match,
    scoreboard,
    balls,
    isLoading,
    error,
    connectionStatus,
    refreshMatch,
    selectMatch,
  };
}
