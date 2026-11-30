import './env.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getMongoPersistenceStatus, isMongoPersistenceConfigured, pingMongoPersistence, rawDb, } from './db/index.js';
import { isPostgresConfigured, inspectPgRlsRuntime } from './db/pg.js';
import { authMiddleware } from './middleware/auth.js';
import { requestContextMiddleware, csrfProtectionMiddleware, validateProductionEnv, } from './middleware/requestContext.js';
import { authRouter } from './routes/auth.js';
import { projectsRouter } from './routes/projects.js';
import { issuesRouter } from './routes/issues.js';
import { channelsRouter } from './routes/channels.js';
import { documentsRouter } from './routes/documents.js';
import { adminRouter } from './routes/admin.js';
import { searchRouter } from './routes/search.js';
import { meetingsRouter } from './routes/meetings.js';
import { notificationsRouter } from './routes/notifications.js';
import { analyticsRouter } from './routes/analytics.js';
export function createApp() {
    const envCheck = validateProductionEnv();
    if (!envCheck.ok) {
        throw new Error(`Missing required production environment variables: ${envCheck.missing.join(', ')}. Configure them in Vercel / .env before starting in production.`);
    }
    const app = express();
    const allowedOrigins = [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        ...(process.env.APP_ORIGIN ? process.env.APP_ORIGIN.split(',').map((o) => o.trim()) : []),
    ].filter(Boolean);
    app.use(requestContextMiddleware);
    app.use(cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
                callback(null, true);
            }
            else {
                callback(new Error('CORS origin rejected'));
            }
        },
        credentials: true,
    }));
    app.use(cookieParser());
    app.use(express.json({ limit: '2mb' }));
    app.use(csrfProtectionMiddleware);
    app.use(authMiddleware);
    // API Routes (URL-Versioned /api/v1)
    app.use('/api/v1/auth', authRouter);
    app.use('/api/v1/projects', projectsRouter);
    app.use('/api/v1/issues', issuesRouter);
    app.use('/api/v1/channels', channelsRouter);
    app.use('/api/v1/meetings', meetingsRouter);
    app.use('/api/v1/documents', documentsRouter);
    app.use('/api/v1/notifications', notificationsRouter);
    app.use('/api/v1/analytics', analyticsRouter);
    app.use('/api/v1/admin', adminRouter);
    app.use('/api/v1/search', searchRouter);
    app.get(['/health', '/api/v1/health'], (_req, res) => {
        res.json({
            status: 'ok',
            system: 'ANIX OS Enterprise API',
            version: '2.4.0',
            databaseDriver: isMongoPersistenceConfigured() ? 'mongodb' : isPostgresConfigured() ? 'postgresql' : 'sqlite',
            storageMode: isMongoPersistenceConfigured() ? 'mongodb-with-sqlite-query-cache' : undefined,
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
        });
    });
    app.get(['/ready', '/api/v1/ready'], async (_req, res) => {
        try {
            rawDb.prepare('SELECT 1 as ok').get();
            if (isMongoPersistenceConfigured())
                await pingMongoPersistence();
            const pg = isPostgresConfigured() ? await inspectPgRlsRuntime() : null;
            if (isPostgresConfigured() && !pg?.connected) {
                return res.status(503).json({ status: 'not_ready', reason: pg?.error || 'PostgreSQL unreachable' });
            }
            const mongodb = getMongoPersistenceStatus();
            return res.json({
                status: 'ready',
                sqliteOk: true,
                mongodb,
                postgres: pg,
                timestamp: new Date().toISOString(),
            });
        }
        catch (err) {
            return res.status(503).json({ status: 'not_ready', reason: 'Configured database is unavailable.' });
        }
    });
    return app;
}
