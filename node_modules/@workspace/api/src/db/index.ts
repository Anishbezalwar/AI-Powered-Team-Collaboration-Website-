import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { sha256 } from '../crypto/auth.js';
import { MongoMirror } from './mongoMirror.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../../data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(DATA_DIR, 'workspace.db');

const sqliteDb = new DatabaseSync(DB_PATH);
sqliteDb.exec('PRAGMA busy_timeout = 5000;');
let mongoMirror: MongoMirror | null = null;

const isWriteStatement = (sql: string) => /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql);

export const rawDb: DatabaseSync = new Proxy(sqliteDb, {
  get(target, property) {
    if (property === 'prepare') {
      return (sql: string) => {
        const statement = target.prepare(sql);
        return new Proxy(statement, {
          get(statementTarget, statementProperty) {
            if (statementProperty === 'run') {
              return (...args: any[]) => {
                const result = statementTarget.run(...args);
                if (isWriteStatement(sql)) mongoMirror?.scheduleFlush();
                return result;
              };
            }
            const value = Reflect.get(statementTarget, statementProperty, statementTarget);
            return typeof value === 'function' ? value.bind(statementTarget) : value;
          },
        });
      };
    }
    if (property === 'exec') {
      return (sql: string) => {
        const result = target.exec(sql);
        if (/\b(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql)) mongoMirror?.scheduleFlush();
        return result;
      };
    }
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
}) as DatabaseSync;

// Initialize schema safely without destroying existing user rows
const schemaPath = path.join(__dirname, 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
rawDb.exec(schemaSql);

// Safe additive migrations for existing SQLite databases
const safeAlter = (sql: string) => {
  try { rawDb.exec(sql); } catch {}
};

safeAlter('ALTER TABLE tenants ADD COLUMN plan TEXT NOT NULL DEFAULT "Enterprise"');
safeAlter('ALTER TABLE tenants ADD COLUMN updated_at TEXT');
safeAlter('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
safeAlter('ALTER TABLE memberships ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
safeAlter('ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT "active"');
safeAlter('ALTER TABLE projects ADD COLUMN updated_at TEXT');
safeAlter('ALTER TABLE channels ADD COLUMN is_dm INTEGER NOT NULL DEFAULT 0');
safeAlter('ALTER TABLE channels ADD COLUMN dm_user_id TEXT REFERENCES users(id) ON DELETE SET NULL');
safeAlter('ALTER TABLE messages ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0');
safeAlter("ALTER TABLE messages ADD COLUMN attachments TEXT NOT NULL DEFAULT '[]'");
safeAlter('ALTER TABLE messages ADD COLUMN is_edited INTEGER NOT NULL DEFAULT 0');
safeAlter('ALTER TABLE issues ADD COLUMN start_date TEXT');
safeAlter("ALTER TABLE issues ADD COLUMN task_category TEXT DEFAULT 'Development'");
safeAlter('ALTER TABLE issues ADD COLUMN progress INTEGER NOT NULL DEFAULT 0');
safeAlter('ALTER TABLE documents ADD COLUMN parent_id TEXT REFERENCES documents(id) ON DELETE SET NULL');
safeAlter('ALTER TABLE documents ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0');
safeAlter("ALTER TABLE meetings ADD COLUMN transcript TEXT NOT NULL DEFAULT ''");
safeAlter("ALTER TABLE meetings ADD COLUMN summary TEXT NOT NULL DEFAULT ''");
safeAlter("ALTER TABLE meetings ADD COLUMN action_items TEXT NOT NULL DEFAULT '[]'");
safeAlter('ALTER TABLE meetings ADD COLUMN summary_document_id TEXT');
safeAlter('ALTER TABLE meeting_participants ADD COLUMN transcription_consent INTEGER NOT NULL DEFAULT 0');

// Non-destructive upgrade of issues CHECK constraint to support 'todo' column
try {
  const tableDef = rawDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'issues'")
    .get() as { sql?: string } | undefined;

  if (tableDef?.sql && !tableDef.sql.includes("'todo'")) {
    rawDb.exec('PRAGMA foreign_keys = OFF;');
    rawDb.exec('BEGIN;');
    rawDb.exec(`
      CREATE TABLE issues_migrated (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        issue_key TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        type TEXT NOT NULL CHECK(type IN ('epic', 'story', 'task', 'bug', 'subtask')),
        task_category TEXT DEFAULT 'Development',
        status TEXT NOT NULL CHECK(status IN ('backlog', 'todo', 'in_progress', 'review', 'done')),
        priority TEXT NOT NULL CHECK(priority IN ('urgent', 'high', 'medium', 'low')),
        assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        reporter_id TEXT NOT NULL REFERENCES users(id),
        estimate_points INTEGER,
        progress INTEGER NOT NULL DEFAULT 0,
        start_date TEXT,
        due_date TEXT,
        sprint_id TEXT REFERENCES sprints(id) ON DELETE SET NULL,
        labels TEXT NOT NULL DEFAULT '[]',
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, issue_key)
      );
      INSERT INTO issues_migrated (
        id, tenant_id, project_id, issue_key, title, description, type, task_category,
        status, priority, assignee_id, reporter_id, estimate_points, progress,
        start_date, due_date, sprint_id, labels, version, created_at, updated_at
      )
      SELECT
        id, tenant_id, project_id, issue_key, title, description, type,
        COALESCE(task_category, 'Development'),
        status, priority, assignee_id, reporter_id, estimate_points,
        CASE WHEN status = 'done' THEN 100 WHEN status = 'review' THEN 80 WHEN status = 'in_progress' THEN 45 ELSE COALESCE(progress, 0) END,
        start_date, due_date, sprint_id, labels, version, created_at, updated_at
      FROM issues;
      DROP TABLE issues;
      ALTER TABLE issues_migrated RENAME TO issues;
      CREATE INDEX IF NOT EXISTS idx_issues_tenant_project ON issues(tenant_id, project_id);
      CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(tenant_id, status);
      CREATE INDEX IF NOT EXISTS idx_issues_assignee ON issues(tenant_id, assignee_id);
      CREATE INDEX IF NOT EXISTS idx_issues_reporter ON issues(tenant_id, reporter_id);
    `);
    rawDb.exec('COMMIT;');
    rawDb.exec('PRAGMA foreign_keys = ON;');
  }
} catch (migErr) {
  try { rawDb.exec('ROLLBACK;'); } catch {}
  try { rawDb.exec('PRAGMA foreign_keys = ON;'); } catch {}
  console.error('Issues migration warning:', migErr);
}

const mongoUri = process.env.NODE_ENV === 'test' ? '' : process.env.MONGODB_URI?.trim();
if (mongoUri) {
  mongoMirror = new MongoMirror(sqliteDb, mongoUri, process.env.MONGODB_DB?.trim() || 'worknexus');
  await mongoMirror.initialize();
}

export const isMongoPersistenceConfigured = () => Boolean(mongoMirror);
export const getMongoPersistenceStatus = () => mongoMirror?.status() || {
  enabled: false,
  database: null,
  connected: false,
  pendingEvents: 0,
  lastSyncedAt: null,
  error: null,
};
export const pingMongoPersistence = async () => mongoMirror?.ping();
export const closeMongoPersistence = async () => mongoMirror?.close();

export interface AuditEventInput {
  tenantId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export const db = {
  raw: rawDb,

  /**
   * Appends an immutable audit event with SHA-256 hash chaining to detect tampering.
   */
  logAuditEvent(input: AuditEventInput): string {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const detailsJson = JSON.stringify(input.details || {});
    const ipAddress = input.ipAddress || '127.0.0.1';
    const userAgent = input.userAgent || 'system';

    const lastEventStmt = rawDb.prepare(
      'SELECT event_hash FROM audit_events WHERE tenant_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1'
    );
    const lastEvent = lastEventStmt.get(input.tenantId) as { event_hash: string } | undefined;
    const prevHash = lastEvent ? lastEvent.event_hash : '0'.repeat(64);

    const rawToHash = `${prevHash}|${id}|${input.tenantId}|${input.action}|${input.actorId}|${createdAt}|${detailsJson}`;
    const eventHash = sha256(rawToHash);

    rawDb.prepare(`
      INSERT INTO audit_events (
        id, tenant_id, actor_id, actor_email, action, resource_type, resource_id,
        details, ip_address, user_agent, prev_hash, event_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.tenantId,
      input.actorId,
      input.actorEmail,
      input.action,
      input.resourceType,
      input.resourceId,
      detailsJson,
      ipAddress,
      userAgent,
      prevHash,
      eventHash,
      createdAt
    );

    return id;
  },

  /**
   * Cryptographically verifies the audit log hash chain for a tenant.
   */
  verifyAuditIntegrity(tenantId: string): { isValid: boolean; count: number; error?: string; latestHash?: string } {
    const stmt = rawDb.prepare(
      'SELECT * FROM audit_events WHERE tenant_id = ? ORDER BY created_at ASC, rowid ASC'
    );
    const rows = stmt.all(tenantId) as Array<{
      id: string;
      tenant_id: string;
      actor_id: string;
      action: string;
      details: string;
      prev_hash: string;
      event_hash: string;
      created_at: string;
    }>;

    let expectedPrevHash = '0'.repeat(64);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.prev_hash !== expectedPrevHash) {
        return {
          isValid: false,
          count: rows.length,
          error: `Audit chain broken at event ${row.id}: expected prev_hash ${expectedPrevHash}, found ${row.prev_hash}`,
        };
      }

      const rawToHash = `${row.prev_hash}|${row.id}|${row.tenant_id}|${row.action}|${row.actor_id}|${row.created_at}|${row.details}`;
      const computedHash = sha256(rawToHash);
      if (computedHash !== row.event_hash) {
        return {
          isValid: false,
          count: rows.length,
          error: `Audit tamper detected at event ${row.id}: recomputed hash does not match stored hash`,
        };
      }

      expectedPrevHash = row.event_hash;
    }

    return {
      isValid: true,
      count: rows.length,
      latestHash: expectedPrevHash,
    };
  },

  /**
   * Cycle detection algorithm for issue dependency links.
   */
  detectDependencyCycle(
    tenantId: string,
    sourceIssueId: string,
    targetIssueId: string
  ): boolean {
    if (sourceIssueId === targetIssueId) return true;

    const stmt = rawDb.prepare(
      "SELECT source_issue_id, target_issue_id FROM dependency_links WHERE tenant_id = ? AND type = 'blocks'"
    );
    const links = stmt.all(tenantId) as Array<{ source_issue_id: string; target_issue_id: string }>;

    const adj = new Map<string, string[]>();
    for (const link of links) {
      if (!adj.has(link.source_issue_id)) adj.set(link.source_issue_id, []);
      adj.get(link.source_issue_id)!.push(link.target_issue_id);
    }

    if (!adj.has(sourceIssueId)) adj.set(sourceIssueId, []);
    adj.get(sourceIssueId)!.push(targetIssueId);

    const visited = new Set<string>();
    const stack = [targetIssueId];

    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === sourceIssueId) {
        return true;
      }
      if (!visited.has(curr)) {
        visited.add(curr);
        const neighbors = adj.get(curr) || [];
        for (const neighbor of neighbors) {
          stack.push(neighbor);
        }
      }
    }

    return false;
  },

  /**
   * Persists a sequenced realtime event for reconnect recovery and serverless compatibility.
   */
  appendRealtimeEvent(tenantId: string, scope: 'tenant' | 'channel' | 'meeting' | 'user', targetId: string | null, eventType: string, payload: unknown): number {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const result = rawDb.prepare(`
      INSERT INTO realtime_events (id, tenant_id, scope, target_id, event_type, payload, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, tenantId, scope, targetId, eventType, JSON.stringify(payload ?? {}), createdAt);

    return Number(result.lastInsertRowid || 0);
  },

  getLatestRealtimeSeq(tenantId: string): number {
    const row = rawDb.prepare('SELECT COALESCE(MAX(seq), 0) as latest_seq FROM realtime_events WHERE tenant_id = ?')
      .get(tenantId) as { latest_seq: number };
    return Number(row.latest_seq || 0);
  },

  getRealtimeEventsSince(tenantId: string, sinceSeq: number, limit = 100, throughSeq = Number.MAX_SAFE_INTEGER) {
    return rawDb.prepare(`
      SELECT seq, id, tenant_id, scope, target_id, event_type, payload, created_at
      FROM realtime_events
      WHERE tenant_id = ? AND seq > ? AND seq <= ?
      ORDER BY seq ASC
      LIMIT ?
    `).all(tenantId, sinceSeq, throughSeq, limit) as Array<{
      seq: number;
      id: string;
      tenant_id: string;
      scope: string;
      target_id: string | null;
      event_type: string;
      payload: string;
      created_at: string;
    }>;
  },
};
