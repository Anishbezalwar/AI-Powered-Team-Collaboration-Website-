import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../apps/api/dist/app.js';

let cachedApp: ReturnType<typeof createApp> | null = null;

function getApp() {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const app = getApp();
  return app(req as any, res as any);
}
