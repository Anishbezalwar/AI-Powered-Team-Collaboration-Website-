import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { MongoClient } from 'mongodb';
import { MongoMirror } from '../src/db/mongoMirror.js';

const mongoUri = process.env.MONGODB_TEST_URI || process.env.MONGODB_URI;

test('MongoDB imports, persists, and restores workspace rows without generating cache writes', {
  skip: !mongoUri,
}, async () => {
  const databaseName = `worknexus_test_${crypto.randomUUID().replaceAll('-', '')}`;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'worknexus-mongo-'));
  const sqlitePath = path.join(tempDir, 'workspace.db');
  const client = new MongoClient(mongoUri!);
  let sqlite = new DatabaseSync(sqlitePath);
  let mirror: MongoMirror | null = null;

  try {
    sqlite.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
      INSERT INTO users (id, name, email) VALUES ('user-1', 'Ada', 'ada@example.test');
    `);

    mirror = new MongoMirror(sqlite, mongoUri!, databaseName);
    await mirror.initialize();
    assert.equal(await client.connect().then(() => client.db(databaseName).collection('users').countDocuments()), 1);

    sqlite.prepare('UPDATE users SET name = ? WHERE id = ?').run('Ada Lovelace', 'user-1');
    await mirror.flush();
    assert.equal(mirror.status().pendingEvents, 0);
    assert.equal((await client.db(databaseName).collection('users').findOne({ _id: 'user-1' }))?.name, 'Ada Lovelace');

    await mirror.close();
    mirror = null;
    sqlite.close();
    sqlite = new DatabaseSync(sqlitePath);

    const restored = new MongoMirror(sqlite, mongoUri!, databaseName);
    await restored.initialize();
    assert.equal((sqlite.prepare('SELECT name FROM users WHERE id = ?').get('user-1') as { name: string }).name, 'Ada Lovelace');
    assert.equal(restored.status().pendingEvents, 0);
    await restored.close();
  } finally {
    if (mirror) await mirror.close();
    try { sqlite.close(); } catch {}
    await client.connect();
    await client.db(databaseName).dropDatabase();
    await client.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
