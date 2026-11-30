import { MongoClient } from 'mongodb';
const META_COLLECTION = '__worknexus_meta';
const META_ID = 'sqlite-query-cache-v1';
const OUTBOX_TABLE = 'mongo_sync_outbox';
const MAX_BATCH_SIZE = 500;
function quoteIdentifier(value) {
    return `"${value.replaceAll('"', '""')}"`;
}
function rowKey(table, row) {
    const parts = table.primaryKey.map((column) => String(row[column.name]));
    return parts.length === 1 ? parts[0] : JSON.stringify(parts);
}
function toSqliteValue(value) {
    if (value === undefined)
        return null;
    if (value && typeof value === 'object' && 'toNumber' in value && typeof value.toNumber === 'function') {
        return value.toNumber();
    }
    return value;
}
export class MongoMirror {
    sqlite;
    databaseName;
    client;
    database = null;
    tables = [];
    initialized = false;
    flushTimer = null;
    flushPromise = null;
    lastError = null;
    lastSyncedAt = null;
    constructor(sqlite, uri, databaseName) {
        this.sqlite = sqlite;
        this.databaseName = databaseName;
        this.client = new MongoClient(uri, {
            appName: 'WorkNexus',
            serverSelectionTimeoutMS: 5000,
            connectTimeoutMS: 5000,
            retryWrites: true,
            maxPoolSize: 10,
            minPoolSize: 0,
        });
    }
    async initialize() {
        await this.client.connect();
        this.database = this.client.db(this.databaseName);
        this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS ${OUTBOX_TABLE} (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        operation TEXT NOT NULL CHECK(operation IN ('upsert', 'delete')),
        row_key TEXT NOT NULL,
        payload TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mongo_sync_outbox_seq ON ${OUTBOX_TABLE}(seq);
    `);
        this.tables = this.readTables();
        const metadata = await this.metaCollection().findOne({ _id: META_ID });
        if (metadata?.initialized === true) {
            // Apply any writes left in the durable local outbox before reloading the cache.
            await this.flushOutbox();
            await this.restoreFromMongo();
        }
        else {
            // First connection imports the existing SQLite workspace without dropping rows.
            await this.copySqliteToMongo();
            await this.metaCollection().replaceOne({ _id: META_ID }, {
                _id: META_ID,
                initialized: true,
                schemaVersion: 1,
                tables: this.tables.map((table) => table.name),
                initializedAt: new Date().toISOString(),
            }, { upsert: true });
        }
        this.installTriggers();
        this.initialized = true;
        this.lastError = null;
        this.lastSyncedAt = new Date().toISOString();
        if (this.pendingCount() > 0)
            this.scheduleFlush(0);
    }
    get db() {
        if (!this.database)
            throw new Error('MongoDB mirror is not initialized.');
        return this.database;
    }
    metaCollection() {
        return this.db.collection(META_COLLECTION);
    }
    readTables() {
        const rows = this.sqlite.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != ?
      ORDER BY rowid
    `).all(OUTBOX_TABLE);
        return rows.map(({ name }) => {
            const columns = this.sqlite.prepare(`PRAGMA table_info(${quoteIdentifier(name)})`).all();
            const primaryKey = columns.filter((column) => column.pk > 0).sort((a, b) => a.pk - b.pk);
            if (!primaryKey.length)
                throw new Error(`MongoDB sync requires a primary key on table ${name}.`);
            return { name, columns, primaryKey };
        });
    }
    installTriggers() {
        for (const table of this.tables) {
            const quotedTable = quoteIdentifier(table.name);
            const keyExpression = table.primaryKey.length === 1
                ? `CAST(NEW.${quoteIdentifier(table.primaryKey[0].name)} AS TEXT)`
                : `json_array(${table.primaryKey.map((column) => `CAST(NEW.${quoteIdentifier(column.name)} AS TEXT)`).join(', ')})`;
            const jsonPairs = table.columns
                .flatMap((column) => [`'${column.name.replaceAll("'", "''")}'`, `NEW.${quoteIdentifier(column.name)}`])
                .join(', ');
            const tableLiteral = `'${table.name.replaceAll("'", "''")}'`;
            const nowSql = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
            this.sqlite.exec(`
        CREATE TRIGGER IF NOT EXISTS ${quoteIdentifier(`mongo_${table.name}_insert`)}
        AFTER INSERT ON ${quotedTable}
        BEGIN
          INSERT INTO ${OUTBOX_TABLE}(table_name, operation, row_key, payload, created_at)
          VALUES (${tableLiteral}, 'upsert', ${keyExpression}, json_object(${jsonPairs}), ${nowSql});
        END;
        CREATE TRIGGER IF NOT EXISTS ${quoteIdentifier(`mongo_${table.name}_update`)}
        AFTER UPDATE ON ${quotedTable}
        BEGIN
          INSERT INTO ${OUTBOX_TABLE}(table_name, operation, row_key, payload, created_at)
          VALUES (${tableLiteral}, 'upsert', ${keyExpression}, json_object(${jsonPairs}), ${nowSql});
        END;
        CREATE TRIGGER IF NOT EXISTS ${quoteIdentifier(`mongo_${table.name}_delete`)}
        AFTER DELETE ON ${quotedTable}
        BEGIN
          INSERT INTO ${OUTBOX_TABLE}(table_name, operation, row_key, payload, created_at)
          VALUES (${tableLiteral}, 'delete', CAST(OLD.${quoteIdentifier(table.primaryKey[0].name)} AS TEXT), NULL, ${nowSql});
        END;
      `);
        }
    }
    dropSyncTriggers() {
        for (const table of this.tables) {
            for (const operation of ['insert', 'update', 'delete']) {
                this.sqlite.exec(`DROP TRIGGER IF EXISTS ${quoteIdentifier(`mongo_${table.name}_${operation}`)};`);
            }
        }
    }
    async copySqliteToMongo() {
        for (const table of this.tables) {
            const collection = this.db.collection(table.name);
            const rows = this.sqlite.prepare(`SELECT * FROM ${quoteIdentifier(table.name)}`).all();
            await collection.deleteMany({});
            for (let offset = 0; offset < rows.length; offset += MAX_BATCH_SIZE) {
                const documents = rows.slice(offset, offset + MAX_BATCH_SIZE).map((row) => ({
                    ...row,
                    _id: rowKey(table, row),
                }));
                if (documents.length)
                    await collection.insertMany(documents, { ordered: true });
            }
        }
    }
    async restoreFromMongo() {
        // Cache rebuilds are not user writes. Disable the outbox triggers while
        // replacing the cache so startup does not enqueue a duplicate sync for every row.
        this.dropSyncTriggers();
        this.sqlite.exec('PRAGMA foreign_keys = OFF;');
        try {
            this.sqlite.exec('BEGIN IMMEDIATE;');
            for (const table of [...this.tables].reverse()) {
                this.sqlite.exec(`DELETE FROM ${quoteIdentifier(table.name)};`);
            }
            for (const table of this.tables) {
                const cursor = this.db.collection(table.name).find({});
                for await (const document of cursor) {
                    const available = table.columns.filter((column) => Object.prototype.hasOwnProperty.call(document, column.name));
                    if (!available.length)
                        continue;
                    const columnNames = available.map((column) => quoteIdentifier(column.name)).join(', ');
                    const placeholders = available.map(() => '?').join(', ');
                    const statement = this.sqlite.prepare(`INSERT OR REPLACE INTO ${quoteIdentifier(table.name)} (${columnNames}) VALUES (${placeholders})`);
                    statement.run(...available.map((column) => toSqliteValue(document[column.name])));
                }
            }
            this.sqlite.exec('COMMIT;');
        }
        catch (error) {
            try {
                this.sqlite.exec('ROLLBACK;');
            }
            catch { }
            throw error;
        }
        finally {
            this.sqlite.exec('PRAGMA foreign_keys = ON;');
            this.installTriggers();
        }
    }
    pendingCount() {
        return Number(this.sqlite.prepare(`SELECT COUNT(*) AS count FROM ${OUTBOX_TABLE}`).get().count || 0);
    }
    async flushOutbox() {
        if (!this.database)
            return;
        const rows = this.sqlite.prepare(`
      SELECT seq, table_name, operation, row_key, payload
      FROM ${OUTBOX_TABLE}
      ORDER BY seq ASC
      LIMIT ?
    `).all(MAX_BATCH_SIZE);
        if (!rows.length)
            return;
        const latestByKey = new Map();
        for (const event of rows)
            latestByKey.set(`${event.table_name}\u0000${event.row_key}`, event);
        const byTable = new Map();
        for (const event of latestByKey.values()) {
            const batch = byTable.get(event.table_name) || [];
            batch.push(event);
            byTable.set(event.table_name, batch);
        }
        for (const [tableName, events] of byTable) {
            const operations = events.map((event) => {
                if (event.operation === 'delete') {
                    return { deleteOne: { filter: { _id: event.row_key } } };
                }
                const payload = JSON.parse(event.payload || '{}');
                return {
                    replaceOne: {
                        filter: { _id: event.row_key },
                        replacement: { ...payload, _id: event.row_key },
                        upsert: true,
                    },
                };
            });
            if (operations.length)
                await this.db.collection(tableName).bulkWrite(operations, { ordered: true });
        }
        const lastSeq = rows[rows.length - 1].seq;
        this.sqlite.prepare(`DELETE FROM ${OUTBOX_TABLE} WHERE seq <= ?`).run(lastSeq);
        this.lastSyncedAt = new Date().toISOString();
    }
    scheduleFlush(delayMs = 80) {
        if (!this.initialized || this.flushTimer)
            return;
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            void this.flush().catch((error) => {
                this.lastError = 'MongoDB data sync is delayed. Local changes remain queued for retry.';
                console.error('MongoDB mirror sync failed:', error);
                this.scheduleFlush(1500);
            });
        }, delayMs);
        this.flushTimer.unref?.();
    }
    async flush() {
        if (!this.initialized)
            return;
        if (this.flushPromise)
            return this.flushPromise;
        this.flushPromise = (async () => {
            try {
                while (this.pendingCount() > 0)
                    await this.flushOutbox();
                this.lastError = null;
            }
            catch (error) {
                this.lastError = 'MongoDB data sync is delayed. Local changes remain queued for retry.';
                throw error;
            }
            finally {
                this.flushPromise = null;
                if (this.pendingCount() > 0)
                    this.scheduleFlush(1500);
            }
        })();
        return this.flushPromise;
    }
    async ping() {
        await this.db.command({ ping: 1 });
        await this.flush();
    }
    status() {
        return {
            enabled: true,
            database: this.databaseName,
            connected: this.initialized && this.lastError === null,
            pendingEvents: this.pendingCount(),
            lastSyncedAt: this.lastSyncedAt,
            error: this.lastError,
        };
    }
    async close() {
        if (this.flushTimer)
            clearTimeout(this.flushTimer);
        this.flushTimer = null;
        await this.flush();
        await this.client.close();
    }
}
