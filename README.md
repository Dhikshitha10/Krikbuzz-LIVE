# KRIKBUZZ LIVE

**Every Ball. Every Moment. Every Fan.**

KRIKBUZZ LIVE is a full-stack Live Cricket Match Centre with AI, built for the **India AI Open Round 2 Full Stack Developer** competition.

---

## 1. Project Overview & Problem Statement

Cricket fans watching live matches often juggle disconnected scorecards, unmoderated chats, and static stats pages. **KRIKBUZZ LIVE** unifies real-time ball-by-ball telemetry, smart over predictions, a live leaderboard, AI-moderated fan chat, AI ball-by-ball commentary, and a grounded **Ask the Match** AI assistant inside a single Midnight Stadium interface.

---

## 2. Main Features

- **Authentication & Role-Based Access Control**: JWT authentication with `bcryptjs` password hashing, `fan` and `admin` roles, protected routes, and a secure CLI admin bootstrap.
- **Live Cricket Engine & Demo Simulator**: Deterministic cricket rules supporting dot balls, singles/doubles/triples, boundaries (`4`/`6`), wides, no-balls, byes, leg-byes, wickets, strike rotation, over completion, and 2nd-innings target chases. Admin-controlled continuous demo simulator (1 ball every 3 seconds).
- **Persistent Scoreboard & Sequence Replay**: Every ball is atomically sequenced and persisted in MongoDB before Socket.IO broadcast. Reconnecting clients recover missed balls (`since=<seq>`) in ascending order without duplicates.
- **Smart Over Predictions & Live Leaderboard**: Authenticated fans predict upcoming over runs (`0-5`, `6-10`, `11+`). Predictions lock when the over begins, score automatically (`10` exact, `3` adjacent, `0` miss) from persisted balls, and update the leaderboard in real time.
- **AI-Moderated Fan Chat**: Match-scoped real-time chat with backend sliding-window rate limiting (`5` messages / `10s`) and LLM moderation (HTTP `422` for blocked messages).
- **AI Ball-by-Ball Commentary & Ask the Match**: Non-blocking async commentary saved to MongoDB per ball sequence, plus a grounded conversational Q&A assistant.

---

## 3. Technology Stack

- **Frontend**: React 18, Vite, JavaScript, React Router v6, Tailwind CSS, Lucide React, Axios, Socket.IO Client
- **Backend**: Node.js, Express.js, Mongoose (MongoDB Atlas), Socket.IO, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, Helmet, CORS
- **AI Integration**: Pluggable REST provider supporting **Google Gemini** (`gemini-2.0-flash`) and **OpenAI** (`gpt-4o-mini`) via `backend/services/aiProvider.js`
- **Testing**: Node.js built-in test runner (`node --test`) + `mongodb-memory-server`

---

## 4. System Architecture

```text
[ React + Vite SPA ]  <--- HTTPS / REST (JWT) --->  [ Express.js API ]  <--->  [ MongoDB Atlas ]
         ^                                                  |
         |----------- Socket.IO (/ws, match rooms) ---------|
                                                            +---> [ Gemini / OpenAI API ]
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system design.

---

## 5. Installation & Environment Setup

1. Install dependencies for both backend and frontend:
   ```bash
   npm run install:all
   ```
2. Configure `backend/.env` from `backend/.env.example`:
   ```env
   PORT=5000
   MONGODB_URI=your_mongodb_atlas_connection_string
   JWT_SECRET=your_long_random_jwt_secret
   CLIENT_URL=http://localhost:5173
   NODE_ENV=development

   # AI Provider (set GEMINI_API_KEY or OPENAI_API_KEY)
   AI_PROVIDER=gemini
   GEMINI_API_KEY=
   GEMINI_MODEL=gemini-2.0-flash
   OPENAI_API_KEY=
   OPENAI_MODEL=gpt-4o-mini
   AI_TIMEOUT_MS=8000
   ```
3. Configure `frontend/.env` from `frontend/.env.example`:
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```

---

## 6. Database Configuration

- Uses **MongoDB Atlas** via Mongoose (`backend/config/db.js`).
- `GET /api/health` accurately reports the live Mongoose connection state (`connected: true/false`) and never fakes a healthy database.
- Ensure your deployment/local IP address is whitelisted in **MongoDB Atlas -> Network Access**.

---

## 7. Running Locally & Demo Match Instructions

Start backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
```bash
npm run dev:backend
npm run dev:frontend
```

Bootstrap an admin account (optional):
```bash
cd backend
ADMIN_EMAIL=admin@krikbuzz.live ADMIN_PASSWORD=StrongPassword123! npm run bootstrap:admin
```

Log in as Admin, open **Admin Dashboard** (`/admin`) or **Live Match** (`/live`), and click **Start** on the demo match simulator to stream 1 ball every 3 seconds.

---

## 8. API Documentation

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & database health status |
| `POST` | `/api/auth/signup` | Public | Register a `fan` user |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue JWT |
| `GET` | `/api/auth/me` | Authenticated | Current user profile |
| `GET` | `/api/admin/overview` | Admin | System & user metrics |
| `GET` | `/api/matches` | Public | List matches & scoreboards |
| `GET` | `/api/matches/:id` | Public | Match details & scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Replay balls with `seq > since` |
| `POST` | `/api/matches/:id/simulate` | Admin | Control simulator (`start`, `stop`, `reset`) |
| `GET` | `/api/matches/:id/predictions` | Authenticated | Upcoming over & user predictions |
| `POST` | `/api/matches/:id/predictions` | Authenticated | Submit prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public / Auth | Ranked match leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved chat history |
| `POST` | `/api/matches/:id/chat` | Authenticated | Send chat message (rate-limited & AI-moderated) |
| `POST` | `/api/matches/:id/ask` | Authenticated | Grounded AI match Q&A |
| `GET` | `/api/matches/ai/status` | Public | Configured AI provider status |

---

## 9. WebSocket Documentation (`/ws`)

- **Path**: `/ws` (Socket.IO)
- **Query params**: `matchId`, `since` (optional last seen ball sequence)
- **Client -> Server events**:
  - `join:match` (`matchId` or `{ matchId, since }`)
  - `leave:match` (`matchId`)
- **Server -> Client events**:
  - `ball`: `{ type: "ball", seq, ball, scoreboard, match }` (or `{ type: "ball", seq, ball, replayed: true }` on replay)
  - `replay:complete`: `{ matchId, since, replayedCount }`
  - `commentary:ready` / `commentary:failed`: async AI commentary updates per `seq`
  - `prediction:scored` / `leaderboard:updated`: live leaderboard refresh after over completion
  - `chat:message`: `{ type: "chat:message", message }`
  - `match:reset`: emitted when an admin resets the demo match

---

## 10. Testing Instructions

Run the complete backend test suite (unit + integration + QA tests using `mongodb-memory-server`):
```bash
npm --prefix backend test
```

Build the frontend for production:
```bash
npm --prefix frontend run build
```

---

## 11. Deployment Instructions

- **Frontend (Vercel / Netlify)**:
  - Root directory: `frontend`
  - Build command: `npm run build`
  - Output directory: `dist`
  - Env var: `VITE_API_URL=https://<your-backend-domain>/api`
  - `frontend/vercel.json` is included for React Router SPA fallback rewrites.
- **Backend (Render / Railway / Fly.io)**:
  - Root directory: `backend`
  - Start command: `npm start`
  - Requires a host supporting persistent **WebSocket** connections and long-lived Node.js processes (do not deploy the Socket.IO server to stateless serverless functions).
  - Env vars: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (comma-separated allowed origins), `NODE_ENV=production`, and `GEMINI_API_KEY` or `OPENAI_API_KEY`.

---

## 12. Known Limitations

- **Single-Instance State**: The simulator timer map (`activeSimulators`), chat sliding-window rate limiter, and Socket.IO adapter are in-memory for a single Node.js process. Multi-instance horizontal scaling would require a Redis adapter and distributed locks.
- **AI Provider Dependency**: AI moderation, commentary, and Ask the Match require `GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env`. When unconfigured, AI endpoints honestly return `503` without faking responses, while live cricket scoring and WebSockets remain fully operational.
