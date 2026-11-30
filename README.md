# ANIX OS — Enterprise Collaboration & Delivery Operating System

ANIX OS unifies **Agile Task Management & Delegation** (Jira-class), **Realtime Channels & Threads** (Lark-class), **WebRTC Video Huddles & Whiteboards**, and **Collaborative Knowledge Docs** (Notion-class) under strict multi-tenant isolation, role-based access control, and cryptographic SHA-256 audit verification.

---

## 1. Quick Start

```bash
# Install workspace dependencies
npm install

# Build shared contracts, backend API, and React frontend
npm run build

# Run backend + frontend unit and integration tests
npm test

# Launch local API (:3001) + Vite dev client (:5173) concurrently
npm run dev
```

- **Frontend SPA:** `http://localhost:5173`
- **Backend API & WebSockets:** `http://localhost:3001`
- **Health & Readiness:** `http://localhost:3001/health`, `http://localhost:3001/ready`

> Note: Existing local databases under `apps/api/data/workspace.db` are preserved via additive schema migrations on API startup. Only run `npm run seed` when provisioning a fresh demo database (`seed.ts` seeds sample Acme Corp and Stark Industries datasets).

---

## 2. Demo Credentials (When `DEMO_MODE=true`)

### Acme Corporation (`acme-corp`)
| Persona | Email | Password | Role | Access Scope |
|---|---|---|---|---|
| **Alice Vance** | `owner@acme.com` | `Password12345!` | **Owner** | Full workspace ownership, billing/settings, security, delegation |
| **Bob Smith** | `admin@acme.com` | `Password12345!` | **Admin** | Projects, member administration, audit ledger, isolation scanner |
| **Charlie Day** | `dev@acme.com` | `Password12345!` | **Member** | Task assignment, boards, sprints, chat, DMs, meetings, docs |
| **Grace Hopper** | `guest@acme.com` | `Password12345!` | **Guest** | Read-only scoped access to issues, public channels, and docs |

### Stark Industries (`stark-industries`)
| Persona | Email | Password | Role | Access Scope |
|---|---|---|---|---|
| **Tony Stark** | `tony@stark.com` | `Password12345!` | **Owner** | Isolated secondary tenant organization |
| **Pepper Potts** | `pepper@stark.com` | `Password12345!` | **Admin** | Isolated organization administration |
| **Peter Parker** | `peter@stark.com` | `Password12345!` | **Member** | Isolated engineering workspace |

---

## 3. Core Implemented Capabilities

- **Direct Task Assignment & Tracking (`/app`, `/app/my-tasks`, `/app/assigned-by-me`):**
  - Searchable active project-member assignment with start/due dates, priority, effort points, and saved drafts.
  - Idempotent submission keys (`idempotencyKey`), chronological `issue_assignment_history`, automatic single notification delivery, and live WebSocket push.
- **Work Management (`/app/projects`, `/app/projects/:id/:tab`):**
  - Project directory with search, filter, sort, pagination, archive/restore, and explicit member access control.
  - 5-stage Kanban board (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) with drag-and-drop AND `Space` + Arrow-key keyboard transitions + priority swimlanes.
  - Sprint planning, carry-over completion dialog, multi-select bulk updates, and DAG dependency cycle rejection.
- **Realtime Communication & Video Huddles (`/app/chat/:channelId`, `/app/meetings`):**
  - Public channels, private channels, direct messages (`/channels/colleagues`), reactions, pins, edit/delete, `@mention` alerts, message-to-task conversion cards, and floating PiP huddle widget.
  - WebRTC audio/video/screen sharing with `/ice-config` ephemeral HMAC TURN credentials, shared whiteboard, notes recap, and consent-gated local-microphone SpeechRecognition.
- **Knowledge Base & Global Search (`/app/docs/:id`, `Ctrl/Cmd+K`):**
  - Spaces, favorites, `/` slash block palette, confirmed save + autosave, version snapshot restore, backlinks, and `.md`/`.json` export.
- **Analytics, Personal Security & Admin Center (`/app/analytics`, `/app/settings/security`, `/app/admin/*`):**
  - Live SQL-computed velocity/priority/workload metrics with `View as table` accessibility toggles.
  - NIST SP 800-63B passwords, TOTP MFA + single-use recovery codes, device session revocation, tamper-evident SHA-256 audit ledger verification + CSV export, and 6 automated cross-tenant probes.

---

## 4. Meeting Media & Browser Transcription Notice

- WebRTC huddles use `TURN_URLS` + HMAC `TURN_SECRET` when configured; otherwise calls fall back to public STUN.
- Browser live transcription operates exclusively on the **local microphone** using the browser speech-recognition engine after obtaining explicit consent from active attendees.

---

## 5. Documentation & Verification

- [Architecture Overview](docs/architecture.md)
- [REST & Realtime API Reference](docs/api.md)
- [Vercel & PostgreSQL RLS Deployment Guide](docs/deployment-vercel.md)
- [Repository Audit Report](docs/audit-report.md)
- [Interactive Controls Inventory](docs/interaction-inventory.md)
- [Performance, Security & Accessibility Report](docs/performance-security-a11y-report.md)
- [E2E Playwright & Axe Accessibility Suite](apps/web/e2e/anix.spec.ts)
- [PostgreSQL 16 Force-RLS Initialization SQL](apps/api/src/db/postgres/001_init_rls.sql)
