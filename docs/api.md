# ANIX OS API Reference (`/api/v1`)

All endpoints return JSON (`Content-Type: application/json`) with `X-Request-Id` response headers unless noted otherwise (CSV export returns `text/csv`). Protected routes require an active server session via `anix_sid` cookie or `Authorization: Bearer <token>`, plus `X-Anix-Csrf: 1` for cookie-authenticated mutations.

## Health & Readiness
- `GET /health` or `GET /api/v1/health` — Returns service metadata, database driver (`sqlite` | `postgresql`), and uptime.
- `GET /ready` or `GET /api/v1/ready` — Verifies database connectivity (`sqliteOk` and PostgreSQL pool check when `DATABASE_URL` is configured).

## Authentication & Personal Security (`/api/v1/auth`)
- `GET /config` — Public auth configuration (`{ demoMode, registrationEnabled, mfaSupported }`).
- `POST /signup` — Creates a new organization tenant, Owner membership, starter project/sprint/channel/space, and active session.
- `POST /login` — Authenticates credentials with IP+email rate limiting (`429` + `waitSeconds`), active user/membership verification, optional `rememberMe`, and Step 2 TOTP/recovery code challenge (`{ requireMfa: true }`).
- `POST /forgot-password` — Issues a 30-minute single-use password reset token (returns `resetPath` only when `DEMO_MODE=true`).
- `POST /reset-password` — Validates token hash + NIST password rules, updates password hash, marks token used, and revokes existing sessions.
- `POST /change-password` — Verifies current password, enforces NIST policy, and optionally revokes other active sessions.
- `GET /me` — Returns signed-in user profile, active tenant, role, `memberships[]` across organizations, theme preference, and RBAC permission array.
- `PATCH /preferences` — Persists `'dark' | 'light'` theme preference per user.
- `POST /mfa/setup` — Generates Base32 TOTP secret and QR code data URL.
- `POST /mfa/enable` — Verifies 6-digit TOTP code and returns hashed single-use recovery codes.
- `POST /mfa/disable` — Requires current password or 6-digit TOTP code before disabling 2FA.
- `GET /mfa/recovery-codes/status` & `POST /mfa/recovery-codes/regenerate` — Inspect remaining unused codes or rotate recovery codes with TOTP verification.
- `GET /sessions`, `POST /sessions/:id/revoke`, `POST /sessions/revoke-all` — Manage active device sessions and immediately close associated WebSockets.
- `GET /security-activity` — Lists the current user's recent auth and session audit entries.
- `POST /tenants/switch` — Switches active session tenant across memberships cleanly.

## Projects & Sprints (`/api/v1/projects`)
- `GET /` — Lists tenant projects with `total_issues`, `done_issues`, `member_count`, `progressPct`, and `last_activity_at`.
- `GET /:id` — Returns project metadata, eligible `members[]`, `explicitMemberCount`, and recent project `activity[]`.
- `POST /`, `PATCH /:id` — Create, edit, or archive/restore project (`status: 'active' | 'archived'`).
- `POST /:id/members`, `DELETE /:id/members/:userId` — Manage explicit project member access lists.
- `GET /:id/sprints`, `POST /:id/sprints`, `PATCH /sprints/:id`, `POST /sprints/:id/start`, `POST /sprints/:id/complete` — Sprint lifecycle including carry-over of unfinished issues to a target sprint or backlog.

## Issues & Task Delegation (`/api/v1/issues`)
- `GET /assignable-members/:projectId` — Lists active non-guest tenant teammates eligible for assignment in the target project.
- `GET /drafts`, `POST /drafts`, `DELETE /drafts/:draftId` — Persist and resume draft task assignments.
- `POST /assign` — Atomic Section 8 vertical slice: idempotency key deduplication, active non-guest & project membership check, due-date >= start-date check, `'todo'`/`'in_progress'`/`'backlog'`/`'review'` creation, `issue_assignment_history`, `task.assigned` audit entry, single deduped `notifications` row, and `issue:created` + `notification:new` WS pushes.
- `GET /mine/tasks`, `GET /assigned-by-me` — Filtered personal task queue and delegated task tracker (including chronological `history[]`).
- `GET /`, `GET /:id` (accepts UUID or `issue_key`), `POST /`, `PATCH /:id` (optimistic locking + reassignment history & notification), `POST /bulk`, `DELETE /:id`, `POST /:id/links` (with cycle detection), `POST /:id/comments`.

## Notifications (`/api/v1/notifications`)
- `GET /?category=all|unread|tasks|mentions|security` — Returns notifications and `unreadCount`.
- `POST /:id/read`, `POST /read-all`, `DELETE /clear` — Mark individual/all read or clear read items.
- `GET /preferences`, `PATCH /preferences` — Read/save per-user notification category toggles and digest cadence.

## Channels, Meetings, Documents, Analytics, Search & Admin
- `GET /channels`, `GET /channels/colleagues`, `POST /channels`, `POST /channels/:id/read`, `POST /channels/dm`, `GET /channels/:id/messages?q=`, `POST /channels/:id/messages`, `PATCH /channels/messages/:id`, `DELETE /channels/messages/:id`, `GET /channels/:id/messages/:messageId/replies`, `POST /channels/messages/:id/pin`, `POST /channels/messages/:id/reactions`, `POST /channels/messages/:id/convert-to-issue`.
- `GET /meetings`, `POST /meetings`, `GET /meetings/:id`, `GET /meetings/:id/ice-config`, `POST /meetings/:id/join`, `POST /meetings/:id/leave`, `PATCH /meetings/:id/state`, `PATCH /meetings/:id/transcription-consent`, `POST /meetings/:id/notes`, `PATCH /meetings/:id/notes`, `POST /meetings/:id/save-notes`, `POST /meetings/:id/end`.
- `GET /documents/spaces`, `POST /documents/spaces`, `GET /documents`, `GET /documents/:id` (includes `backlinks` and `relatedIssues`), `POST /documents`, `PATCH /documents/:id`, `PATCH /documents/:id/favorite`, `DELETE /documents/:id`, `GET /documents/:id/versions`, `POST /documents/:id/versions/:versionNumber/restore`.
- `GET /analytics?range=7d|30d|90d|all&projectId=&assigneeId=&status=` — Summary KPIs, `sprintVelocity`, `priorityDistribution`, `activityTrend`, `workloadByMember`.
- `GET /search?q=term` — Global search across `projects`, `issues`, `channels`, `messages`, `documents`, and `people`.
- `GET /admin/users`, `GET /admin/invitations`, `POST /admin/users/invite`, `PATCH /admin/users/:userId/role`, `PATCH /admin/users/:userId/status`, `DELETE /admin/users/:userId`, `GET/PATCH /admin/tenant`, `GET /admin/audit-events`, `GET /admin/audit-events/export` (CSV), `GET /admin/audit-verify`, `POST /admin/penetration-test`.
