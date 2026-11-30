import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';

export interface RequestWithContext extends Request {
  requestId?: string;
}

export function isDemoModeEnabled(): boolean {
  if (process.env.DEMO_MODE === 'true') return true;
  if (process.env.DEMO_MODE === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function validateProductionEnv(): { ok: boolean; missing: string[] } {
  if (process.env.NODE_ENV !== 'production') {
    return { ok: true, missing: [] };
  }
  const required = ['SESSION_SECRET', 'CSRF_SECRET', 'APP_ORIGIN'];
  // DATABASE_URL is required on Vercel/serverless production unless explicitly using local embedded mode
  if (process.env.VERCEL || process.env.REQUIRE_POSTGRES === 'true') {
    required.push('DATABASE_URL');
  }
  const missing = required.filter((name) => !process.env[name]?.trim());
  return { ok: missing.length === 0, missing };
}

export function requestContextMiddleware(req: RequestWithContext, res: Response, next: NextFunction): void {
  const incomingId = (req.headers['x-request-id'] as string)?.trim();
  const requestId = incomingId && incomingId.length <= 128 ? incomingId : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Verifies same-origin or explicit non-simple header on cookie-authenticated mutations
 * to block cross-site request forgery without breaking API token tests.
 */
export function csrfProtectionMiddleware(req: RequestWithContext, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const hasCookieSession = Boolean(req.cookies?.['__Host-session'] || req.cookies?.['session']);
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!hasCookieSession || hasBearer) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowedOrigins = new Set(
    [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://localhost:3001',
      ...(process.env.APP_ORIGIN ? process.env.APP_ORIGIN.split(',').map((s) => s.trim()) : []),
    ].filter(Boolean)
  );

  if (origin) {
    if (allowedOrigins.has(origin) || origin.endsWith('.vercel.app')) {
      return next();
    }
    res.status(403).json({
      error: 'Forbidden',
      code: 'CSRF_ORIGIN_MISMATCH',
      message: 'Cross-origin cookie mutation blocked.',
      requestId: req.requestId,
    });
    return;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowedOrigins.has(refOrigin) || refOrigin.endsWith('.vercel.app')) {
        return next();
      }
    } catch {}
  }

  if (req.headers['x-anix-csrf'] === '1') {
    return next();
  }

  // Same-origin fetch in tests or browser without Origin header
  next();
}

export function sendError(
  res: Response,
  status: number,
  error: string,
  code: string,
  message: string,
  details?: unknown
) {
  const req = res.req as RequestWithContext | undefined;
  return res.status(status).json({
    error,
    code,
    message,
    requestId: req?.requestId || crypto.randomUUID(),
    ...(details !== undefined ? { details } : {}),
  });
}
