import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const tempDbPath = path.join(os.tmpdir(), `anix-workflow-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.db`);
process.env.SQLITE_DB_PATH = tempDbPath;
process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';

let server: http.Server;
let baseUrl = '';
let rawDbRef: any;

async function reqJson(
  endpoint: string,
  opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'X-Anix-Csrf': '1',
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    ...(opts.headers || {}),
  };

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json };
}

describe('ANIX OS Comprehensive API Workflow & Security Suite', () => {
  let ownerToken = '';
  let adminToken = '';
  let devToken = '';
  let guestToken = '';
  let starkToken = '';
  let devUserId = '';
  let adminUserId = '';
  let guestUserId = '';
  let starkUserId = '';
  let acmeProjectId = '';

  before(async () => {
    const { runSeed } = await import('../src/db/seed.js');
    runSeed();
    const dbMod = await import('../src/db/index.js');
    rawDbRef = dbMod.rawDb;
    const { createApp } = await import('../src/app.js');
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      rawDbRef?.close?.();
    } catch {}
    try {
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    } catch {}
  });

  it('exposes /health, /ready, and /api/v1/auth/config with request IDs', async () => {
    const health = await reqJson('/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.ok(health.headers.get('x-request-id'));

    const ready = await reqJson('/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.data.sqliteOk, true);

    const cfg = await reqJson('/api/v1/auth/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.demoMode, true);
    assert.equal(cfg.data.mfaSupported, true);
  });

  it('authenticates seeded personas across tenants & resolves roles cleanly', async () => {
    const login = async (email: string) => {
      const r = await reqJson('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password: 'Password12345!' },
      });
      assert.equal(r.status, 200);
      assert.ok(r.data.token);
      return r.data;
    };

    const owner = await login('owner@acme.com');
    const admin = await login('admin@acme.com');
    const dev = await login('dev@acme.com');
    const guest = await login('guest@acme.com');
    const stark = await login('tony@stark.com');

    ownerToken = owner.token;
    adminToken = admin.token;
    devToken = dev.token;
    guestToken = guest.token;
    starkToken = stark.token;

    devUserId = dev.user.id;
    adminUserId = admin.user.id;
    guestUserId = guest.user.id;
    starkUserId = stark.user.id;

    const projs = await reqJson('/api/v1/projects', { token: ownerToken });
    assert.equal(projs.status, 200);
    assert.ok(projs.data.length > 0);
    acmeProjectId = projs.data[0].id;
  });

  it('enforces RBAC: Member accesses colleagues DMs (200) & cannot read admin audit (403); Guest cannot assign tasks (403)', async () => {
    const cols = await reqJson('/api/v1/channels/colleagues', { token: devToken });
    assert.equal(cols.status, 200);
    assert.ok(cols.data.length > 0);

    const adminAuditAttempt = await reqJson('/api/v1/admin/audit-events', { token: devToken });
    assert.equal(adminAuditAttempt.status, 403);

    const guestAssignAttempt = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: guestToken,
      body: {
        idempotencyKey: crypto.randomUUID(),
        projectId: acmeProjectId,
        title: 'Guest unauthorized task',
        assigneeId: devUserId,
      },
    });
    assert.equal(guestAssignAttempt.status, 403);
  });

  it('completes Section 8 Task Assignment vertical slice: validation, cross-tenant block, idempotency, reassignment & notifications', async () => {
    const crossTenant = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        idempotencyKey: crypto.randomUUID(),
        projectId: acmeProjectId,
        title: 'Cross-tenant leak test',
        assigneeId: starkUserId,
      },
    });
    assert.equal(crossTenant.status, 400);

    const guestTarget = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        idempotencyKey: crypto.randomUUID(),
        projectId: acmeProjectId,
        title: 'Assign to guest rejected',
        assigneeId: guestUserId,
      },
    });
    assert.equal(guestTarget.status, 400);

    const badDates = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        idempotencyKey: crypto.randomUUID(),
        projectId: acmeProjectId,
        title: 'Backwards dates',
        assigneeId: devUserId,
        startDate: '2026-06-15',
        dueDate: '2026-06-01',
      },
    });
    assert.equal(badDates.status, 400);

    const idemKey = crypto.randomUUID();
    const first = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        idempotencyKey: idemKey,
        projectId: acmeProjectId,
        title: 'Enforce idempotent notification delivery',
        description: 'Section 8 verification task',
        type: 'Development',
        priority: 'High',
        status: 'todo',
        assigneeId: devUserId,
        startDate: '2026-06-01',
        dueDate: '2026-06-10',
        estimatePoints: 5,
        labels: ['security', 'vertical-slice'],
      },
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.status, 'todo');
    assert.equal(first.data.taskCategory, 'Development');

    const replay = await reqJson('/api/v1/issues/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        idempotencyKey: idemKey,
        projectId: acmeProjectId,
        title: 'Enforce idempotent notification delivery',
        assigneeId: devUserId,
      },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.id, first.data.id);
    assert.equal(replay.data.idempotentReplay, true);

    const devNotifs = await reqJson('/api/v1/notifications?category=tasks', { token: devToken });
    assert.equal(devNotifs.status, 200);
    const matchingNotifs = devNotifs.data.items.filter((n: any) => n.resourceId === first.data.id);
    assert.equal(matchingNotifs.length, 1);

    const readRes = await reqJson(`/api/v1/notifications/${matchingNotifs[0].id}/read`, {
      method: 'POST',
      token: devToken,
    });
    assert.equal(readRes.status, 200);
    assert.ok(readRes.data.readAt);

    const mine = await reqJson('/api/v1/issues/mine/tasks', { token: devToken });
    assert.equal(mine.status, 200);
    assert.equal(mine.data.some((t: any) => t.id === first.data.id), true);

    const byMe = await reqJson('/api/v1/issues/assigned-by-me', { token: ownerToken });
    assert.equal(byMe.status, 200);
    const createdEntry = byMe.data.find((t: any) => t.id === first.data.id);
    assert.ok(createdEntry);
    assert.ok(createdEntry.history.length >= 1);

    const reassign = await reqJson(`/api/v1/issues/${first.data.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { assigneeId: adminUserId, reason: 'Handoff to admin reviewer', version: first.data.version },
    });
    assert.equal(reassign.status, 200);

    const detail = await reqJson(`/api/v1/issues/${first.data.issueKey}`, { token: ownerToken });
    assert.equal(detail.status, 200);
    assert.ok(detail.data.history.length >= 2);
  });

  it('supports projects, sprints, docs & version restore, and tenant isolation', async () => {
    const s1 = await reqJson(`/api/v1/projects/${acmeProjectId}/sprints`, {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Verification Sprint A', goal: 'Test carry-over' },
    });
    assert.equal(s1.status, 201);

    const spaces = await reqJson('/api/v1/documents/spaces', { token: ownerToken });
    const spaceId = spaces.data[0].id;
    const doc = await reqJson('/api/v1/documents', {
      method: 'POST',
      token: ownerToken,
      body: { spaceId, title: 'Verification Spec', isPrivate: false },
    });
    assert.equal(doc.status, 201);

    const fav = await reqJson(`/api/v1/documents/${doc.data.id}/favorite`, { method: 'PATCH', token: ownerToken });
    assert.equal(fav.status, 200);
    assert.equal(fav.data.isFavorite, true);

    const upd = await reqJson(`/api/v1/documents/${doc.data.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { title: 'Verification Spec v2', blocks: [{ id: 'b1', type: 'h1', content: 'Updated heading' }] },
    });
    assert.equal(upd.status, 200);

    const restore = await reqJson(`/api/v1/documents/${doc.data.id}/versions/1/restore`, {
      method: 'POST',
      token: ownerToken,
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.data.title, 'Verification Spec');

    const starkFetch = await reqJson(`/api/v1/documents/${doc.data.id}`, { token: starkToken });
    assert.equal(starkFetch.status, 404);
  });

  it('returns live analytics, verifies tamper-free audit ledger, exports CSV, and passes all 6 pentest probes', async () => {
    const analytics = await reqJson('/api/v1/analytics?range=30d', { token: ownerToken });
    assert.equal(analytics.status, 200);
    assert.equal(typeof analytics.data.summary.totalIssues, 'number');
    assert.equal(Array.isArray(analytics.data.workloadByMember), true);

    const verify = await reqJson('/api/v1/admin/audit-verify', { token: adminToken });
    assert.equal(verify.status, 200);
    assert.equal(verify.data.isValid, true);
    assert.equal(verify.data.status, 'VERIFIED_TAMPER_FREE');

    const csv = await reqJson('/api/v1/admin/audit-events/export', { token: adminToken });
    assert.equal(csv.status, 200);
    assert.ok(String(csv.data).includes('event_hash'));

    const pentest = await reqJson('/api/v1/admin/penetration-test', { method: 'POST', token: adminToken });
    assert.equal(pentest.status, 200);
    assert.ok(pentest.data.tests.length >= 6);
    assert.equal(pentest.data.tests.every((t: any) => t.status === 'PASS'), true);
  });

  it('allows non-owner signup and immediately enforces deactivated user session blocking', async () => {
    const signup = await reqJson('/api/v1/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'Temp QA User',
        email: `qa-${Date.now()}@example.com`,
        password: 'StrongPassword#2026!',
        tenantName: `QA Studio ${Date.now()}`,
      },
    });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);

    const deactivate = await reqJson(`/api/v1/admin/users/${guestUserId}/status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { isActive: false },
    });
    assert.equal(deactivate.status, 200);

    const blockedAfterDeactivate = await reqJson('/api/v1/projects', { token: guestToken });
    assert.equal(blockedAfterDeactivate.status, 401);
  });
});
