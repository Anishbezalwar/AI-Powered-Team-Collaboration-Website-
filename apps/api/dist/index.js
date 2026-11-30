import http from 'node:http';
import { createApp } from './app.js';
import { setupRealtimeGateway } from './realtime/gateway.js';
import { closeMongoPersistence } from './db/index.js';
export { createApp } from './app.js';
const PORT = process.env.PORT || 3001;
const app = createApp();
const server = http.createServer(app);
const realtime = setupRealtimeGateway(server);
server.listen(PORT, () => {
    console.log(`=====================================================`);
    console.log(`ANIX OS Enterprise API Server (v2.4)`);
    console.log(`Listening on: http://localhost:${PORT}`);
    console.log(`WebSocket Gateway active at: ws://localhost:${PORT}/ws`);
    console.log(`=====================================================`);
});
let shuttingDown = false;
const shutdown = (signal) => {
    if (shuttingDown)
        return;
    shuttingDown = true;
    console.log(`Received ${signal}; flushing pending MongoDB writes.`);
    for (const client of realtime.clients)
        client.close(1001, 'Server shutting down');
    realtime.close();
    server.close(() => {
        void closeMongoPersistence().finally(() => process.exit(0));
    });
    const timeout = setTimeout(() => {
        void closeMongoPersistence().finally(() => process.exit(1));
    }, 10_000);
    timeout.unref();
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
