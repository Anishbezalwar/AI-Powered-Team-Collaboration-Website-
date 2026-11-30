# ANIX OS Architecture Overview

## Monorepo Layout

```text
├── api/[...all].ts             # Vercel serverless HTTP handler mounting createApp()
├── apps/
│   ├── api/                    # Express 4 API + WebSocket replay gateway + SQLite / PG RLS
│   │   ├── src/
│   │   │   ├── app.ts          # Stateless Express factory (CORS, CSRF, auth, routes, /health, /ready)
│   │   │   ├── index.ts        # Node HTTP server + WebSocket gateway attachment
│   │   │   ├── db/
│   │   │   │   ├── index.ts    # SQLite initializer & additive migrations (preserves workspace.db)
│   │   │   │   ├── schema.sql  # 26+ tables incl. assignment history, drafts, notifications, RLS targets
│   │   │   │   ├── pg.ts       # Pooled PostgreSQL helper using SET LOCAL app.tenant_id transactions
│   │   │   │   └── postgres/001_init_rls.sql # Postgres 16 DDL + NOBYPASSRLS + FORCE ROW LEVEL SECURITY
│   │   │   ├── middleware/     # requestContext (X-Request-Id, CSRF, env validation) & auth/RBAC
│   │   │   ├── realtime/       # Sequence-numbered WS hub with ?lastSeq= replay & user rooms
│   │   │   └── routes/         # auth, projects, issues, channels, meetings, documents, notifications, analytics, admin, search
│   │   └── test/               # Unit tests (index.test.ts) + Express HTTP suite (workflow.test.ts)
│   └── web/                    # React 18 + Vite + Tailwind + Framer Motion SPA
│       ├── src/
│       │   ├── api.ts          # Typed fetch client sending cookies + Bearer + X-Anix-Csrf
│       │   ├── router.ts       # History-API router covering /, /login, /app/*
│       │   ├── hooks/          # useRealtime WebSocket hook with backoff & dedupe
│       │   └── components/     # ui primitives, shell, dashboard, tasks, projects, chat, meetings, docs, analytics, security, admin
│       └── e2e/                # Playwright end-to-end + Axe WCAG 2.2 AA accessibility suite
└── packages/shared/            # Shared RBAC matrix, Zod schemas, NIST password checker, TypeScript models
```

## Security & Tenant Isolation Model

1. **Server-Derived Tenant Context:** Clients never pass an authoritative `tenantId`. Every authenticated API request resolves `req.tenantId` and `req.role` from the opaque server-side `sessions` record (`Authorization: Bearer` or HttpOnly `anix_sid` cookie).
2. **Defense-in-Depth Persistence:**
   - **Local Dev / Embedded Mode (`node:sqlite`):** Every repository query explicitly filters by `tenant_id = ?` plus active user/membership checks (`u.is_active = 1 AND m.is_active = 1`).
   - **Managed PostgreSQL Production Mode (`apps/api/src/db/postgres/001_init_rls.sql`):** Runs under non-owner role `anix_app` (`NOBYPASSRLS`) with `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` across tenant-scoped tables, binding `app.tenant_id` per transaction via `SET LOCAL app.tenant_id`.
3. **Authentication & Session Hygiene:**
   - Passwords hashed with PBKDF2-SHA512 (100,000 iterations, constant-time `timingSafeEqual`).
   - NIST SP 800-63B minimum 12-character checks rejecting weak passwords.
   - RFC 6238 TOTP MFA (`otpauth` + QR data URLs) with SHA-256 single-use recovery codes.
   - CSRF header/origin enforcement on cookie mutations (`Origin` allowlist + `X-Anix-Csrf`).
   - Immediate session & WebSocket socket revocation when revoking devices, changing passwords, or deactivating users.
4. **Tamper-Evident Audit Ledger:** Every sensitive write links `prev_hash -> event_hash` using SHA-256 per tenant, verified dynamically via `GET /api/v1/admin/audit-verify`.
5. **Realtime Messaging & Task Notifications:** WebSocket broadcasts tag events with tenant scope and monotonic sequence numbers (`realtime_events`), allowing reconnecting clients to replay missed events (`?lastSeq=`) and targeting personal notifications only to authorized recipients (`broadcastUserEvent`).
