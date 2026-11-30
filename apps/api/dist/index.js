import http from 'node:http';
import { createApp } from './app.js';
import { setupRealtimeGateway } from './realtime/gateway.js';
export { createApp } from './app.js';
const PORT = process.env.PORT || 3001;
const app = createApp();
const server = http.createServer(app);
setupRealtimeGateway(server);
server.listen(PORT, () => {
    console.log(`=====================================================`);
    console.log(`ANIX OS Enterprise API Server (v2.4)`);
    console.log(`Listening on: http://localhost:${PORT}`);
    console.log(`WebSocket Gateway active at: ws://localhost:${PORT}/ws`);
    console.log(`=====================================================`);
});
