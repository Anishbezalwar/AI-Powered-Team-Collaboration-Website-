import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'worknexus-realtime-'));
const tempDbPath = path.join(tempDir, 'workspace.db');
process.env.SQLITE_DB_PATH = tempDbPath;
process.env.NODE_ENV = 'test';

test('replays all missed events across multiple batches and sends a completion checkpoint', async () => {
  const { rawDb, db } = await import('../src/db/index.js');
  const { setupRealtimeGateway } = await import('../src/realtime/gateway.js');
  const now = new Date().toISOString();
  const tenantId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const sessionToken = crypto.randomUUID();

  rawDb.prepare('INSERT INTO tenants (id, slug, name, created_at) VALUES (?, ?, ?, ?)')
    .run(tenantId, `test-${tenantId}`, 'Realtime Test', now);
  rawDb.prepare('INSERT INTO users (id, email, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, `${userId}@example.test`, 'test-hash', 'Realtime Test User', now);
  rawDb.prepare('INSERT INTO memberships (id, tenant_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(crypto.randomUUID(), tenantId, userId, 'Member', now);
  rawDb.prepare(`
    INSERT INTO sessions (id, token, tenant_id, user_id, device_label, ip_address, user_agent, created_at, last_seen_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), sessionToken, tenantId, userId, 'test', '127.0.0.1', 'test', now, now, new Date(Date.now() + 60_000).toISOString());

  for (let index = 0; index < 250; index += 1) {
    db.appendRealtimeEvent(tenantId, 'tenant', null, 'test:event', { index });
  }

  const server = http.createServer();
  const gateway = setupRealtimeGateway(server);

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as { port: number };
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws?token=${sessionToken}&lastSeq=1`);
    const received: Array<Record<string, any>> = [];

    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for replay completion.')), 5000);
        socket.on('error', reject);
        socket.on('message', (raw) => {
          const message = JSON.parse(raw.toString());
          received.push(message);
          if (message.type === 'replay:complete') {
            clearTimeout(timeout);
            resolve();
          }
        });
      });

      const ready = received.find((message) => message.type === 'connection:ready');
      const replayedEvents = received.filter((message) => message.replayed === true);
      const complete = received.find((message) => message.type === 'replay:complete');

      assert.equal(ready?.replayPending, true);
      assert.equal(replayedEvents.length, 249);
      assert.equal(replayedEvents.at(-1)?.seq, 250);
      assert.equal(complete?.latestSeq, 250);
    } finally {
      socket.close();
      await new Promise<void>((resolve) => socket.once('close', () => resolve()));
    }
  } finally {
    gateway.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rawDb.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
