# TongueTie

A sarcastic AI language coach. Next.js front end, FastAPI back end, one repo, one Vercel project.
No WebSockets: every interaction is a plain REST request.

## Layout

```
tonguetie/
├── vercel.json              two Vercel Services: web (/) and api (/api/*)
├── .env.example
├── api/
│   ├── index.py             FastAPI app and error handlers
│   ├── requirements.txt     (requirements-dev.txt adds test tools)
│   ├── .python-version
│   ├── app/
│   │   ├── config.py  db.py  security.py  limits.py  mailer.py
│   │   ├── gemini.py        transcribe, structured output, embeddings, TTS
│   │   ├── models.py  deps.py
│   │   ├── agents/          flag_detector.py  debugger.py  roast_coach.py
│   │   ├── rag/             qdrant.py  seed_expressions.py
│   │   └── routers/         auth.py  settings.py  sessions.py
│   └── tests/test_api.py
└── frontend/src/
    ├── app/                 login, register, verify, forgot-password, share/[token]
    │   └── (app)/           coach, shadow, settings
    ├── components/          PlushieTutor.tsx, RoastCard, FlagChips, PeekCard, AuthCard
    └── lib/                 api.js, useRecorder.js, useSubmit.js
```

## Data flow

```
Coach   audio/text ─► transcribe ─► Qdrant (past mistakes + expressions)
                  ─► Flag Detector ─► Roast Coach ─► MongoDB ─► Qdrant (update counts)
        then the browser calls /api/sessions/tts for the voice (browser voice as fallback)

Shadow  audio/text ─► transcribe ─► Qdrant ─► Flag Detector ─► Debugger
                  ─► MongoDB (scorecard) ─► Qdrant (update counts)
```

| Agent | Reads | Produces |
|---|---|---|
| Flag Detector | transcript, profile, expression bank | flags; quotes not found in the transcript are discarded |
| Debugger | flags, past patterns | drops false positives, marks repeats, writes roast and tip |
| Roast Coach | profile, mistakes, expressions, last 6 turns, this turn's flags | a short spoken reply |

Qdrant holds `user_mistakes` (one point per habit, always filtered by `user_id`) and
`spoken_expressions` (filtered by `language`, optionally `tone`). If Qdrant is down, sessions still
work and the response says `memory_ok: false`.

## API

| Method and path | Purpose |
|---|---|
| POST `/api/auth/register`, `verify-otp`, `login`, `forgot-password`, `reset-password` | accounts (`verify-otp` needs code **and** password) |
| POST / DELETE `/api/settings/api-key` | save (after a ping) or remove the Gemini key |
| GET / PUT `/api/settings/profile` | profile memory |
| POST `/api/sessions/shadow-analyze` | form: `audio` or `transcript`, optional `session_id` to re-analyze |
| POST `/api/sessions/coach-turn` | form: `audio` or `text`, optional `session_id` |
| POST `/api/sessions/tts` | voice a stored coach reply |
| POST / DELETE `/api/sessions/{id}/share`, GET `/api/share/{token}` | opt-in public scorecard |

## Setup

1. **MongoDB Atlas**: create a free M0 cluster and a database user. Under Network Access allow
   `0.0.0.0/0` (Vercel has no fixed IPs), so use a long random database password.
2. **Qdrant Cloud**: create a free cluster; copy the URL and API key.
3. **Gmail**: turn on 2-Step Verification, create an App Password.
4. `cp .env.example .env` and fill it in (commands for the two generated secrets are in the file).
5. Seed the expression bank once:
   ```bash
   cd api && python -m venv .venv && source .venv/bin/activate
   pip install -r requirements-dev.txt
   set -a; source ../.env; set +a
   python -m app.rag.seed_expressions
   ```

### Run locally
```bash
# terminal 1 (api/, venv active, .env sourced as above)
uvicorn index:app --reload --port 8000
# terminal 2
cd frontend && npm install && npm run dev
```
Open http://localhost:3000. The microphone needs `localhost` or HTTPS.

### Deploy
Push to GitHub, import the repo in Vercel with the repo root as Root Directory, add the variables from
`.env.example` (not `GEMINI_SEED_API_KEY`), and deploy. If asked for a framework preset, choose
Services. Each user then adds their own Gemini key in Settings.

### Tests
```bash
cd api && python -m pytest -q
```
All external services are faked: the tests check this code, not your accounts.

## Limits worth knowing
- **Not yet run against live services.** Do one real register, coach turn and shadow session after deploying.
- Vercel Services is in beta. The Hobby plan is for non-commercial use.
- One spoken coach turn makes several Gemini calls (transcribe, embeddings, detect, reply, voice),
  so a free-tier key can hit rate limits quickly. Models are set by environment variables.
- On Gemini's free tier Google may use submitted content to improve its products. Tell your users.
- Recordings are capped (60 s coach, 5 min shadow, about 3.7 MB) and are not stored. Transcripts are.
- Timestamps are the model's estimate of where each sentence starts.
- Changing `FERNET_KEY` means users must re-enter their keys.
- MongoDB has deprecated Motor in favour of PyMongo's async API; plan to migrate (changes are in `db.py`).
- The JWT is kept in `localStorage`. Move it to an HttpOnly cookie before a serious launch.
- Free database clusters can be paused when idle.
