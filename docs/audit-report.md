# ANIX OS — Phase 0 Repository Audit Report

**Audit Date:** 2026-11-29  
**Repository:** `unified-enterprise-workspace` (`c:\Users\Sanket\Desktop\OS Project(Lark,Jera)`)  
**Audited By:** Principal Engineering Transformation Pass

---

## 1. Current Runtime & Verification Baseline

- **Monorepo Layout:** npm workspaces (`packages/shared`, `apps/api`, `apps/web`).
- **Backend Runtime:** Node.js `v22.18.0`, Express `4.19.2`, TypeScript `5.5.4`, `ws` `8.18.0`, `node:sqlite` (`apps/api/data/workspace.db`).
- **Frontend Runtime:** Vite `5.4.21`, React `18.3.1`, Tailwind CSS `3.4.10`, `lucide-react` `0.436.0`.
- **Existing Test Suite (`npm run test`):** `12 PASSED | 0 FAILED` in `apps/api/test/index.test.ts` (crypto/password, NIST check, TOTP, recovery codes, `can()`, SQLite query tenant scoping, dependency DFS cycle check, SHA-256 audit verification, meetings tenant scoping, thread count).
- **Existing Build (`npm run build`):** `packages/shared`, `apps/api`, and `apps/web` compiled cleanly (`apps/web/dist/assets/index-CB7C0A9z.js` 374.22 kB, CSS 93.89 kB).
- **Existing Database Contents (`apps/api/data/workspace.db`):** Contains 4 tenants (`acme-corp`, `stark-industries`, `riya-cloud-studio-6428`, `anix-nova-9791`), 9 users, 11 issues, and 3 notifications. Must be preserved via additive migrations (never wiped).
- **Host Environment Capabilities:** `node`, `npm`, `npx`, `vercel` CLI, Chrome, and Edge are installed; PostgreSQL (`psql`) and Docker are not installed/running locally, so local execution runs via `node:sqlite` while production PostgreSQL + `FORCE ROW LEVEL SECURITY` is supported via a dual-driver DAL (`pg` when `DATABASE_URL` is configured).

---

## 2. Feature Classification Matrix

| Capability | Status | Evidence & Findings |
|---|---|---|
| PBKDF2-SHA512 password hashing & timing equalizer | **BUILT AND VERIFIED** | `apps/api/src/crypto/auth.ts` uses 100k iterations, 32-byte random salt, `crypto.timingSafeEqual`. Tested. |
| NIST SP 800-63B password validation | **BUILT AND VERIFIED** | `packages/shared/src/password.ts` enforces 12–128 chars, breach corpus check, entropy score. Tested. |
| RFC 6238 TOTP MFA & 10 recovery codes | **BUILT AND VERIFIED** | `otpauth` + `qrcode` in `apps/api/src/routes/auth.ts`; SHA-256 hashed single-use recovery codes. Tested. |
| Centralized `can()` RBAC matrix | **BUILT AND VERIFIED** | `packages/shared/src/permissions.ts` + `requirePermission()` middleware. Tested. |
| Issue dependency cycle detection (DFS) | **BUILT AND VERIFIED** | `db.detectDependencyCycle` in `apps/api/src/db/index.ts`. Tested. |
| SHA-256 hash-chained audit ledger & verifier | **BUILT AND VERIFIED** | `db.logAuditEvent` & `db.verifyAuditIntegrity` in `apps/api/src/db/index.ts`. Tested. |
| WebRTC meetings, short-lived TURN HMAC, local-mic consent | **BUILT AND VERIFIED** | `apps/api/src/routes/meetings.ts` (`/ice-config`, `/transcription-consent`, `/notes`, `/save-notes`) and `MeetingsView.tsx`. |
| Owner-to-Team-Member Task Assignment | **PARTIALLY IMPLEMENTED** | `/api/v1/issues/assign`, `/mine/tasks`, `/assigned-by-me` exist, but drops task category, lacks `is_active` user enforcement, lacks assignment history API/UI, lacks realtime notification push, lacks `/app/my-tasks` and `/app/assigned-by-me` UI, lacks Dashboard `Assign Task` CTA, and lacks searchable member Combobox. |
| PostgreSQL Row-Level Security (RLS) | **PARTIALLY IMPLEMENTED** | Documented in `ADR-002` & `README.md`, and `infra/docker-compose.yml` exists, but `apps/api` had no `pg` driver, no `SET LOCAL app.tenant_id`, no SQL RLS migration scripts, and no limited-role tests. |
| Authentication UI & Password Recovery | **BUILT BUT NEEDS IMPROVEMENT** | Missing `/forgot-password`, `/reset-password`, `/change-password`, MFA disable, 6-box TOTP UI, recovery code login field, rate-limit countdown display, and server-backed demo flag. |
| Application Shell & Navigation | **BUILT BUT NEEDS IMPROVEMENT** | No URL router (`/app/*` deep links unsupported); Sidebar lacks `My Tasks`, `Assigned by Me`, `Projects`, `Backlog`, `Analytics`, `Notifications`, `Administration`; `Header.tsx` hardcodes 2 tenants instead of `allMemberships` and includes a client-only `Simulate Role` dropdown. |
| Public Landing Page (`/`) | **BUILT BUT NEEDS IMPROVEMENT** | Missing target headline, missing 4 required buttons (`Explore ANIX`, `View GitHub`, `Watch Demo`, `Read Documentation`), missing security/architecture/stack sections. |
| Dashboard (`/app`) | **BUILT BUT NEEDS IMPROVEMENT** | Missing `Assign Task` button, `Assigned by me`, `Overdue`, `Unread mentions`, sprint ring, upcoming deadlines, team activity, and workload widgets. |
| Kanban Board & Issue Details | **BUILT BUT NEEDS IMPROVEMENT** | Only 4 columns (missing `To Do`); no keyboard drag/move alternative; direct object mutation before API confirm; uses `alert()`; missing history tab & inline edits. |
| Team Chat & Threads | **BUILT BUT NEEDS IMPROVEMENT** | `handleOpenDmModal` calls `api.admin.listUsers()` causing `403 Forbidden` for `Member`/`Guest`; lacks edit/delete message, message search, unread badges, and WebSocket sequence/resume/deduplication. |
| Knowledge Base & Editor | **BUILT BUT NEEDS IMPROVEMENT** | Lacks `/app/docs/:id` routing, favorites, nested pages, `/` slash commands, `table`/`image` block UI, confirmed `Saved` badge, autosave, share/export, backlinks, and permissions badge. |
| Security & Governance Center | **BUILT BUT NEEDS IMPROVEMENT** | Lacks member invite UI, deactivate/remove member, audit search/filter/CSV export/hash inspection, change password, sign out everywhere, and real RLS probe status. |
| Project Directory, Overview & Backlog | **NOT IMPLEMENTED** | Missing `/app/projects`, `/app/projects/:id`, and `/app/projects/:id/backlog` (sprint start/create/bulk edit UI). |
| Notifications Center & Preferences | **NOT IMPLEMENTED** | `notifications` table exists in SQLite, but no API endpoints or UI (`/app/notifications` + topbar popover) exist. |
| Analytics Dashboard (`/app/analytics`) | **NOT IMPLEMENTED** | No backend aggregation endpoint or accessible SVG/table chart views exist. |
| Vercel Deployment Configuration | **NOT IMPLEMENTED** | Missing `vercel.json`, serverless API handler, root `.env.example`, and deployment documentation. |
| E2E, Accessibility & Load Testing | **NOT IMPLEMENTED** | Only backend unit script exists; missing Vitest web/API suites, Playwright E2E, and `axe-core` WCAG 2.2 AA verification. |
| Passkeys/WebAuthn, SAML/SCIM, Yjs CRDT, AI RAG | **ROADMAP** | Explicitly deferred to future phases and clearly labelled if referenced. |

---

## 3. Specific Defects, Dead Controls, & Security / UX Issues Found

1. **Dead Navigation Buttons (`Sidebar.tsx` lines 350–354):** Security sub-items (`Users & Roles`, `Audit Ledger`, `Security Scanner`, `MFA Center`, `Organization`) render `<button>` tags with no `onClick` handler.
2. **Broken Colleague Picker (`ChannelsView.tsx` line 376):** `handleOpenDmModal` calls `api.admin.listUsers()` which requires `Permissions.USER_MANAGE`, blocking `Member` users from starting DMs. Needs a dedicated `GET /api/v1/channels/colleagues` or tenant member directory endpoint scoped to active tenant members.
3. **Hardcoded Tenant List (`Header.tsx` lines 71–74):** `Header` hardcodes `Acme Corporation` and `Stark Industries` instead of rendering `allMemberships` from `/api/v1/auth/me` (which breaks org switching for newly registered tenants like `anix nova`).
4. **Browser `alert()` / `confirm()` Anti-Patterns:** 25+ `alert(...)` calls across `AgileBoardView.tsx`, `ChannelsView.tsx`, `IssueDetailDrawer.tsx`, `KnowledgeView.tsx`, `MeetingsView.tsx`, `SecurityAdminView.tsx`, `ThreadDrawer.tsx`, and `App.tsx`.
5. **Missing `todo` Status & `task_category`:** `issues.status` constraint lacks `'todo'` needed for the 5-column Kanban board (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`), and `/api/v1/issues/assign` drops `data.type` (`Development`, `Bug Fix`, etc.).
6. **Missing User Active State:** `users` / `memberships` tables lack `is_active` enforcement so deactivated members cannot be reliably rejected by `/api/v1/issues/assign` or login.
7. **WebSocket State & Reconnect Gaps:** `gateway.ts` and `useRealtime.ts` lack sequence numbers, event history buffer for missed-event replay on reconnect, and client-side de-duplication.
8. **Global Overflow Lock (`index.css` line 108):** `body { overflow: hidden; }` clips scrolling on mobile viewports unless explicitly overridden per route.
9. **Unused `role` Switcher in Header (`Header.tsx` line 168):** Client-side `Simulate Role` mutates React state (`setCurrentRole`) without server backing, creating confusion around actual RBAC enforcement.
10. **Missing Production Startup Config Guards & Vercel Entrypoint:** `apps/api/src/index.ts` unconditionally calls `server.listen(PORT)` and relies on local disk SQLite without PostgreSQL pooling or Vercel serverless export.
