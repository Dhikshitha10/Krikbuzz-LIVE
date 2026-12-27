# KRIKBUZZ LIVE — System Architecture

## 1. Frontend Architecture (`frontend/src/`)

- **Routing & Guards**: `App.jsx` uses React Router v6 with `MainLayout`, `ProtectedRoute` (authenticated fans/admins for `/predictions`, `/chat`, `/ask`), and `RoleBasedRoute` (`admin` only for `/admin`).
- **State & Networking**:
  - `AuthContext.jsx` manages JWT session persistence in `localStorage`, verifies sessions via `/api/auth/me`, and clears invalid sessions on `401`.
  - `services/api.js` configures Axios with `VITE_API_URL`, automatic `Authorization: Bearer <token>` injection, and normalized error extraction.
  - `hooks/useLiveMatch.js` manages Socket.IO `/ws` connections, `seenSeqsRef` deduplication, ascending ball sorting, reconnect replay recovery, and async commentary updates.
- **Design System**: Midnight Stadium (`#090F1C`, `#131F30`, `#26374A`) + Electric Lime (`#C7F36B`), Teal (`#39C6B5`), and Wicket Red (`#FF5364`).

---

## 2. Backend Architecture (`backend/`)

- **Express & Security (`server.js`)**: `helmet()` security headers, multi-origin `cors` (`CLIENT_URL`), `express.json({ limit: '1mb' })`, `trust proxy` in production, centralized `errorHandler`, and `SIGTERM`/`SIGINT` graceful shutdown.
- **Service Layer**:
  - `authService.js`: `bcryptjs` (12 salt rounds), JWT signing, strict `fan` default on public signup.
  - `cricketEngine.js`: Pure, deterministic cricket scoring and state transition functions.
  - `matchService.js` & `simulatorService.js`: Atomic sequence allocation, persistence-first Socket.IO emission, and concurrency-guarded demo simulator.
  - `predictionService.js` & `leaderboardService.js`: Over locking, atomic over scoring, and deterministic ranking.
  - `chatService.js`: 5-msgs/10s backend sliding-window rate limiter + LLM moderation.
  - `aiProvider.js`, `moderationService.js`, `commentaryService.js`, `askMatchService.js`: Isolated AI tasks with timeouts and output validation.

---

## 3. Database Design (MongoDB Atlas / Mongoose)

- **`User`**: `name`, `email` (unique, lowercase), `passwordHash` (`select: false`), `role` (`fan` | `admin`, indexed), `timestamps`.
- **`Match`**: `title`, `venue`, `format`, `maxOvers`, `status`, `isDemo`, `simulatorRunning`, `currentInnings`, `lastSeq` (atomic counter), `teams`, `inningsState`.
- **`Ball`**: `matchId`, `innings`, `overNumber`, `ballNumber`, `seq`, `runsScored`, `extras`, `totalRuns`, `isLegalDelivery`, `deliveryType`, `wicket`, `batter`, `nonStriker`, `bowler`, `commentaryStatus`, `commentaryText`, `timestamp`.
  - Unique index: `{ matchId: 1, seq: 1 }`.
- **`Prediction`**: `matchId`, `userId`, `userName`, `innings`, `over`, `bucket`, `status` (`pending` | `scored`), `actualRuns`, `actualBucket`, `pointsAwarded`, `scoredAt`.
  - Unique index: `{ matchId: 1, userId: 1, innings: 1, over: 1 }`.
- **`ChatMessage`**: `matchId`, `userId`, `userName`, `userRole`, `text`, `moderationStatus`, `timestamp`.
  - Index: `{ matchId: 1, timestamp: 1 }`.

---

## 4. Real-Time Data Flow, Sequence & Replay Mechanism

1. A delivery enters `recordBallEvent(matchId, deliveryInput, io)`.
2. `Match.findOneAndUpdate({ _id }, { $inc: { lastSeq: 1 } })` atomically assigns `seq`.
3. `Ball.create(...)` persists the delivery in MongoDB (unique `{ matchId, seq }` prevents duplicates).
4. Only after persistence succeeds does `io.to('match:' + matchId).emit('ball', { type: 'ball', seq, ball, scoreboard, match })` broadcast to fans.
5. On client reconnect, Socket.IO passes `?matchId=<id>&since=<seq>` (and `join:match` / `GET /api/matches/:id/balls?since=<seq>`), replaying missed balls in ascending `seq` order.

---

## 5. Prediction Calculation & AI Integration

- **Predictions**: Over `N` (1-indexed) locks as soon as any ball (legal or illegal) is recorded for `overNumber === N - 1`. On over completion, `scoreCompletedOver` sums `Ball.totalRuns` (including extras), maps to `0-5` / `6-10` / `11+`, awards `10` (exact), `3` (adjacent), or `0` (miss) using atomic `{ status: 'pending' }` updates, and broadcasts `leaderboard:updated`.
- **AI Integration**: `commentaryService` runs asynchronously via `setImmediate` so AI latency or failure (`commentaryStatus: 'failed'`) never blocks ball delivery. `moderationService` and `askMatchService` validate AI responses and return explicit `503` errors when no AI provider key is configured.

---

## 6. Deployment Architecture

- **Frontend**: Static SPA on Vercel/Netlify (`frontend/dist`, `frontend/vercel.json` rewrite) pointing `VITE_API_URL` to the backend URL.
- **Backend**: Persistent Node.js WebSocket-capable host (Render/Railway/Fly.io) connected to **MongoDB Atlas** over TLS.
