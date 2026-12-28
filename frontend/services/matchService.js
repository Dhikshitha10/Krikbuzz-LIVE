import api from './api';

export async function fetchMatches() {
  const { data } = await api.get('/matches');
  return data.matches || [];
}

export async function fetchMatchById(matchId) {
  const { data } = await api.get(`/matches/${matchId}`);
  return data;
}

export async function fetchBallsSince(matchId, since = 0) {
  const { data } = await api.get(`/matches/${matchId}/balls`, {
    params: { since },
  });
  return data.balls || [];
}

export async function controlMatchSimulator(matchId, action = 'start', intervalMs = 3000) {
  const { data } = await api.post(`/matches/${matchId}/simulate`, {
    action,
    intervalMs,
  });
  return data;
}

export async function fetchMyPredictions(matchId) {
  const { data } = await api.get(`/matches/${matchId}/predictions`);
  return data;
}

export async function submitPrediction(matchId, payload) {
  const { data } = await api.post(`/matches/${matchId}/predictions`, payload);
  return data.prediction;
}

export async function fetchLeaderboard(matchId) {
  const { data } = await api.get(`/matches/${matchId}/leaderboard`);
  return data;
}

export async function fetchChatHistory(matchId, limit = 50) {
  const { data } = await api.get(`/matches/${matchId}/chat`, { params: { limit } });
  return data.messages || [];
}

export async function sendChatMessage(matchId, text) {
  const { data } = await api.post(`/matches/${matchId}/chat`, { text });
  return data.message;
}

export async function askMatchQuestion(matchId, question) {
  const { data } = await api.post(`/matches/${matchId}/ask`, { question });
  return data;
}

export async function fetchAiStatus() {
  const { data } = await api.get('/matches/ai/status');
  return data;
}
