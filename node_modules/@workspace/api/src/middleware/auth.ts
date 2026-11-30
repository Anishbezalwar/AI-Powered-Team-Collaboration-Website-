import { Request, Response, NextFunction } from 'express';
import { rawDb } from '../db/index.js';
import { can, Permission, SystemRole } from '@workspace/shared';
import { RequestWithContext } from './requestContext.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  isActive: boolean;
}

export interface AuthenticatedRequest extends RequestWithContext {
  session?: {
    id: string;
    token: string;
    tenantId: string;
    userId: string;
  };
  user?: AuthenticatedUser;
  tenantId?: string;
  role?: SystemRole;
  membership?: {
    id: string;
    role: SystemRole;
  };
}

interface RateLimitRecord {
  count: number;
  lockedUntil?: number;
}
const failedAttemptsMap = new Map<string, RateLimitRecord>();

export function checkRateLimit(
  key: string,
  _maxAttempts = 5,
  _lockWindowMs = 15 * 60 * 1000
): { allowed: boolean; waitSeconds?: number } {
  const now = Date.now();
  const record = failedAttemptsMap.get(key);

  if (record?.lockedUntil && record.lockedUntil > now) {
    return {
      allowed: false,
      waitSeconds: Math.ceil((record.lockedUntil - now) / 1000),
    };
  }

  if (record?.lockedUntil && record.lockedUntil <= now) {
    failedAttemptsMap.delete(key);
  }

  return { allowed: true };
}

export function recordFailedAttempt(key: string, maxAttempts = 5, lockWindowMs = 15 * 60 * 1000): {
  attempts: number;
  lockedUntil?: number;
  waitSeconds?: number;
} {
  const now = Date.now();
  const record = failedAttemptsMap.get(key) || { count: 0 };
  record.count += 1;

  if (record.count >= maxAttempts) {
    record.lockedUntil = now + lockWindowMs;
  }
  failedAttemptsMap.set(key, record);
  return {
    attempts: record.count,
    lockedUntil: record.lockedUntil,
    waitSeconds: record.lockedUntil ? Math.ceil((record.lockedUntil - now) / 1000) : undefined,
  };
}

export function resetRateLimit(key: string): void {
  failedAttemptsMap.delete(key);
}

/**
 * Global authentication & tenant context middleware.
 * Inspects session cookie (__Host-session, session) or Authorization header.
 */
export function authMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const sessionToken =
    req.cookies?.['__Host-session'] ||
    req.cookies?.['session'] ||
    req.headers.authorization?.replace(/^Bearer\s+/i, '');

  if (!sessionToken) {
    return next();
  }

  try {
    const sessionStmt = rawDb.prepare(`
      SELECT s.id as session_id, s.token, s.tenant_id, s.user_id, s.expires_at,
             u.id as u_id, u.email, u.full_name, u.avatar_url, u.is_email_verified, u.mfa_enabled, u.is_active as user_active,
             m.id as m_id, m.role, m.is_active as member_active
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      JOIN memberships m ON m.tenant_id = s.tenant_id AND m.user_id = u.id
      WHERE s.token = ?
    `);

    const result = sessionStmt.get(sessionToken) as {
      session_id: string;
      token: string;
      tenant_id: string;
      user_id: string;
      expires_at: string;
      u_id: string;
      email: string;
      full_name: string;
      avatar_url?: string;
      is_email_verified: number;
      mfa_enabled: number;
      user_active: number;
      m_id: string;
      role: SystemRole;
      member_active: number;
    } | undefined;

    if (!result) {
      return next();
    }

    if (!result.user_active || !result.member_active) {
      rawDb.prepare('DELETE FROM sessions WHERE id = ?').run(result.session_id);
      return next();
    }

    const now = new Date();
    const expiresAt = new Date(result.expires_at);
    if (now > expiresAt) {
      rawDb.prepare('DELETE FROM sessions WHERE id = ?').run(result.session_id);
      return next();
    }

    // Avoid writing the same session row for every API request. The timestamp
    // is only operational metadata, so one refresh per minute is sufficient.
    const lastSeenCutoff = new Date(now.getTime() - 60_000).toISOString();
    rawDb.prepare(`
      UPDATE sessions SET last_seen_at = ?
      WHERE id = ? AND last_seen_at <= ?
    `).run(now.toISOString(), result.session_id, lastSeenCutoff);

    req.session = {
      id: result.session_id,
      token: result.token,
      tenantId: result.tenant_id,
      userId: result.user_id,
    };

    req.user = {
      id: result.u_id,
      email: result.email,
      fullName: result.full_name,
      avatarUrl: result.avatar_url,
      isEmailVerified: Boolean(result.is_email_verified),
      mfaEnabled: Boolean(result.mfa_enabled),
      isActive: Boolean(result.user_active),
    };

    req.tenantId = result.tenant_id;
    req.role = result.role;
    req.membership = {
      id: result.m_id,
      role: result.role,
    };
  } catch (err) {
    console.error('Auth middleware error:', err);
  }

  next();
}

/**
 * Guard ensuring that the request is authenticated with an active session.
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.session || !req.user || !req.tenantId) {
    return res.status(401).json({
      error: 'Unauthorized',
      code: 'AUTH_REQUIRED',
      message: 'Authentication session required for this resource.',
      requestId: req.requestId,
    });
  }
  next();
}

/**
 * Central Authorization Guard evaluating can(role, permission).
 */
export function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.role || !can(req.role, permission)) {
      return res.status(403).json({
        error: 'Forbidden',
        code: 'INSUFFICIENT_PERMISSIONS',
        message: `Action requires permission: ${permission}. Current role '${req.role || 'None'}' lacks authorization.`,
        requestId: req.requestId,
      });
    }
    next();
  };
}
