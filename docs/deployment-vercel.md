# Deploying ANIX OS to Vercel

## Architecture on Vercel

- **Static SPA:** `apps/web/dist` is built via Vite (`npm run build --workspace=apps/web`) and served from Vercel's CDN edge with SPA fallback rewrite `/(.*) -> /index.html`.
- **Serverless REST API:** `/api/(.*)`, `/health`, and `/ready` rewrite cleanly to `api/[...all].ts`, which mounts `createApp()` from `apps/api/dist/app.js`.
- **Security Headers:** Configured in `vercel.json` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).

## Required Environment Variables (Vercel Production)

Set these inside **Project Settings → Environment Variables** before deploying:

| Variable | Example / Requirement | Purpose |
|---|---|---|
| `NODE_ENV` | `production` | Enables strict env checks, secure cookies, and disables debug shortcuts |
| `SESSION_SECRET` | 64-char random hex (`openssl rand -hex 32`) | Session/cryptographic signing secret (API refuses startup if unset/insecure in prod) |
| `TURN_SECRET` | 64-char random hex | Ephemeral HMAC TURN credentials (`GET /api/v1/meetings/:id/ice-config`) |
| `DATABASE_URL` | `postgresql://anix_app:...@host:5432/anix_os?sslmode=require` | Managed PostgreSQL 16 (Neon / Supabase / RDS) enforcing RLS |
| `APP_ORIGIN` | `https://your-domain.vercel.app` | Comma-separated CORS/CSRF allowed origin list |
| `DEMO_MODE` | `false` | Hides instant demo persona buttons on `/login` and disables reset token preview in responses |

## Provisioning PostgreSQL 16 with Non-Owner RLS

Run `apps/api/src/db/postgres/001_init_rls.sql` against your managed Postgres database before first traffic:

1. Ensure the application role `anix_app` exists **without `SUPERUSER` or `BYPASSRLS`** (the script grants `NOBYPASSRLS`).
2. Update the placeholder password on `anix_app` inside `001_init_rls.sql` or set it separately in SQL before running.
3. All tenant-scoped tables enable `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` paired with `tenant_isolation` policy matching `current_setting('app.tenant_id', true)`.

## Known Serverless Limitation (WebSockets)

Vercel Serverless Functions terminate after each HTTP response and cannot hold persistent WebSocket upgrade sockets (`ws`) cleanly.
- REST polling/initial hydration, authentication, task assignment, boards, sprints, docs, notifications inbox, analytics, and admin tools work identically over Vercel HTTPS (`/api/v1/*`).
- For live push WebSocket (`wss://.../ws`) & WebRTC signaling relay, either deploy `apps/api` to a persistent Node service (Fly.io / Railway / Render / Azure Container Apps) alongside the Vercel frontend (`VITE_API_BASE_URL`), or plug a managed Pub/Sub relay in a future extension.
