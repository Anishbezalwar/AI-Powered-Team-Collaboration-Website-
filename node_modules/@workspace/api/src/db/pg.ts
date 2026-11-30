import { Pool, PoolClient } from 'pg';

let pool: Pool | null = null;

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL));
}

export function getPgPool(): Pool {
  if (!isPostgresConfigured()) {
    throw new Error('DATABASE_URL is not configured for PostgreSQL.');
  }
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pool;
}

/**
 * Executes a callback inside a PostgreSQL transaction with session-local tenant context.
 * Uses SET LOCAL app.tenant_id so Row-Level Security policies isolate every query inside the transaction.
 */
export async function withTenantTransaction<T>(
  tenantId: string,
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPgPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}

export async function inspectPgRlsRuntime(): Promise<{
  connected: boolean;
  roleName?: string;
  rolbypassrls?: boolean;
  rlsTablesCount?: number;
  error?: string;
}> {
  if (!isPostgresConfigured()) {
    return { connected: false, error: 'PostgreSQL DATABASE_URL not set; running local SQLite mode.' };
  }
  try {
    const client = await getPgPool().connect();
    try {
      const roleRes = await client.query(
        'SELECT current_user AS role_name, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user'
      );
      const rlsRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relrowsecurity = true AND c.relforcerowsecurity = true"
      );
      return {
        connected: true,
        roleName: roleRes.rows[0]?.role_name,
        rolbypassrls: Boolean(roleRes.rows[0]?.rolbypassrls),
        rlsTablesCount: rlsRes.rows[0]?.cnt ?? 0,
      };
    } finally {
      client.release();
    }
  } catch (err: any) {
    return { connected: false, error: err?.message || 'PostgreSQL connection failed' };
  }
}
