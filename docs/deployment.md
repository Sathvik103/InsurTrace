# Deployment

| Part | Host | Deploys from |
|---|---|---|
| Website (`frontend/`) | Vercel, https://insur-trace.vercel.app | every push to `main` |
| API (`backend/`) | Render, Docker, Singapore, https://verisure-api-ucca.onrender.com | every push to `main` |
| Database and sign-in | Supabase | SQL in `database/` |
| Integrity log | Hash chain in the same Postgres database (apply `database/migrations/004_integrity_log.sql` once) | see [ledger.md](ledger.md) |

## API on Render

The service is described in `render.yaml` (Docker, health check `/health`). The image installs
Tesseract so scanned PDFs and photos can be read.

Settings (Render → Environment). Secrets are never committed.

| Variable | Purpose |
|---|---|
| `ENVIRONMENT=production` | Turns on the strict start-up checks below |
| `ALLOWED_ORIGINS` | Exactly the website origin(s), comma-separated. `*` is refused in production |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | The Supabase project. Leave both empty to run the in-memory demo sandbox |
| `ENABLE_DEMO_AUTH` | Allows the demo accounts. Demo tokens are always refused once a real Supabase project is connected in production |
| `FABRIC_MODE` | `auto` (default), `hash_chain`, `gateway`, `local_wsl` or `disabled` |
| `ANTHROPIC_API_KEY` | Optional. Lets signed-in users switch the assistant to Claude. `ASSISTANT_MODEL` and `RATE_LIMIT_ASSISTANT` tune it |
| `PIGGYBACK_URL` | Optional. The Piggyback demo that answers “See affected parcels” in fleet triage. Defaults to the public one; empty turns it off |
| `GATEWAY_URL`, `GATEWAY_API_KEY` | A reachable Fabric gateway over `https://`. Leave empty until there is one |

If a push to `main` doesn't start a deploy (Render's link to the GitHub repository can stop firing),
use **Manual Deploy** on the service in the Render dashboard, or reconnect the repository in the
service's settings. Don't assume the API is current just because Vercel is: after a push, confirm it
with the checks below.

Checks after a deploy:

- `GET /health` returns `{"status":"healthy"}`
- `GET /ready` shows the data mode and ledger mode
- `GET /api/v1/system/status` shows every part honestly, including what is not connected

The free plan sleeps after about 15 idle minutes; the first request then takes 30 to 60 seconds.
The website wakes it as soon as someone opens a page, holds requests until it answers, and says why
it is waiting. Keep imports light: Python start-up is part of that wait, so the Claude library is
loaded only when the assistant first uses it. Demo-sandbox data lives in memory and resets
on restart.

## Website on Vercel

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | The API's URL, no trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For real sign-in |
| `NEXT_PUBLIC_SITE_URL` | Optional; defaults to https://insur-trace.vercel.app (used for SEO links) |

`NEXT_PUBLIC_*` values are built into the site, so change them and then redeploy.

## Database on Supabase

Run `database/schema.sql`, then the files in `database/migrations` in order. All six are
applied to the live project:

1. `001_secure_signup_role.sql`: sign-up can never choose an insurer, surveyor or admin role
2. `002_align_schema_with_api.sql`: columns the API uses; demo organisations
3. `003_org_signup_and_premium.sql`: fleet and workshop sign-up; renewal premium per vehicle
4. `004_integrity_log.sql`: the append-only log that seals saved records
5. `005_lock_down_browser_access.sql`: browsers can no longer write to any table (this let users make themselves admin)
6. `006_faster_reads.sql`: read rules check the user once per query; an index for every link between tables

## Running locally

```bash
# API (http://localhost:8000), demo sandbox
cd backend
python -m venv venv && venv/Scripts/pip install -r requirements-dev.txt   # Windows
venv/Scripts/uvicorn main:app --reload

# Website (http://localhost:3000)
cd frontend
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local`. Reading photos needs
Tesseract on your machine; without it the API explains that only PDFs can be read.

## Tests

```bash
cd backend && venv/Scripts/python -m pytest          # API tests (ledger tests skipped)
cd frontend && npm run test:unit                     # engine parity, triage, body types, repair-or-sell
cd frontend && npm run lint && npx tsc --noEmit      # lint and types
cd database/tests && npm install && npm test         # database permissions, on an in-memory Postgres
```

To check the production image: `docker build -t clearclaim-api backend`.
