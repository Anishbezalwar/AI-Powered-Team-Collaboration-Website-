import { Router, Response } from 'express';
import crypto from 'node:crypto';
import { rawDb, db } from '../db/index.js';
import {
  hashPassword,
  verifyPassword,
  fakeTimingEqualizer,
  generateSecureToken,
  generateTotpSecret,
  verifyTotpCode,
  generateRecoveryCodes,
  sha256,
} from '../crypto/auth.js';
import {
  evaluatePasswordNist,
  SignUpSchema,
  LoginSchema,
  ChangePasswordSchema,
  DisableMfaSchema,
  PasswordResetRequestSchema,
  PasswordResetConfirmSchema,
  RolePermissions,
} from '@workspace/shared';
import {
  AuthenticatedRequest,
  requireAuth,
  checkRateLimit,
  recordFailedAttempt,
  resetRateLimit,
} from '../middleware/auth.js';
import { isDemoModeEnabled } from '../middleware/requestContext.js';
import { revokeSessionSockets, revokeUserSockets } from '../realtime/gateway.js';

export const authRouter = Router();

const SESSION_COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-session' : 'session';
const getCookieOptions = (rememberMe = true) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
});

function createSession(res: Response, tenantId: string, userId: string, req: AuthenticatedRequest, rememberMe = true) {
  const token = generateSecureToken();
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);

  const userAgent = req.headers['user-agent'] || 'Unknown Browser';
  const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '127.0.0.1';

  let deviceLabel = 'Desktop Web';
  if (/mobile/i.test(userAgent)) deviceLabel = 'Mobile Web';
  else if (/macintosh|mac os x/i.test(userAgent)) deviceLabel = 'macOS Browser';
  else if (/windows/i.test(userAgent)) deviceLabel = 'Windows Browser';
  else if (/linux/i.test(userAgent)) deviceLabel = 'Linux Browser';

  rawDb.prepare(`
    INSERT INTO sessions (id, token, tenant_id, user_id, device_label, ip_address, user_agent, created_at, last_seen_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(sessionId, token, tenantId, userId, deviceLabel, ipAddress, userAgent, now.toISOString(), now.toISOString(), expiresAt.toISOString());

  res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(rememberMe));
  return { sessionId, token };
}

/**
 * GET /api/v1/auth/config
 * Public capabilities metadata (e.g., demo mode toggle).
 */
authRouter.get('/config', (_req, res: Response) => {
  return res.json({
    demoMode: isDemoModeEnabled(),
    registrationEnabled: true,
    mfaSupported: true,
    passwordPolicyMinLength: 12,
  });
});

/**
 * POST /api/v1/auth/signup
 */
authRouter.post('/signup', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parseResult = SignUpSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Validation Error', details: parseResult.error.format() });
    }

    const { email, password, fullName, tenantName } = parseResult.data;

    const nistEvaluation = evaluatePasswordNist(password);
    if (!nistEvaluation.isValid) {
      return res.status(400).json({
        error: 'Password Policy Violation',
        details: nistEvaluation.feedback,
        score: nistEvaluation.score,
      });
    }

    const existing = rawDb.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
    if (existing) {
      return res.status(400).json({ error: 'Unable to process registration with provided details.' });
    }

    const userId = crypto.randomUUID();
    const tenantId = crypto.randomUUID();
    const now = new Date().toISOString();
    const pwdHash = hashPassword(password);

    const orgName = tenantName?.trim() || `${fullName}'s Organization`;
    const orgSlug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
    const projId = crypto.randomUUID();
    const sprintId = crypto.randomUUID();
    const spaceId = crypto.randomUUID();
    const welcomeDocId = crypto.randomUUID();
    const startDate = now.slice(0, 10);
    const endDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const starterBlocks = JSON.stringify([
      { id: 'b1', type: 'h1', content: `Welcome to ${orgName}` },
      { id: 'b2', type: 'callout', content: 'This workspace connects your Agile Board, Team Channels, Video Huddles, and Knowledge Docs under strict tenant isolation.' },
      { id: 'b3', type: 'checklist', content: 'Create your first issue on the Agile Board', checked: false },
      { id: 'b4', type: 'checklist', content: 'Say hello in #general or invite teammates from Administration', checked: false },
    ]);

    rawDb.exec('BEGIN');
    try {
      rawDb.prepare('INSERT INTO tenants (id, slug, name, plan, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        tenantId, orgSlug, orgName, 'Enterprise', now, now
      );

      rawDb.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, avatar_url, is_email_verified, mfa_enabled, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, 0, 1, ?)
      `).run(userId, email.toLowerCase(), pwdHash, fullName.trim(), '👤', now);

      rawDb.prepare('INSERT INTO memberships (id, tenant_id, user_id, role, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)').run(
        crypto.randomUUID(), tenantId, userId, 'Owner', now
      );

      rawDb.prepare(`
        INSERT INTO projects (id, tenant_id, key, name, description, lead_id, status, created_at, updated_at)
        VALUES (?, ?, 'MAIN', 'General Project', 'Default agile project workspace', ?, 'active', ?, ?)
      `).run(projId, tenantId, userId, now, now);

      rawDb.prepare(`
        INSERT INTO project_members (id, tenant_id, project_id, user_id, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(crypto.randomUUID(), tenantId, projId, userId, now);

      rawDb.prepare(`
        INSERT INTO sprints (id, tenant_id, project_id, name, goal, status, start_date, end_date, created_at)
        VALUES (?, ?, ?, 'Sprint 1', 'Kickoff sprint for your new workspace', 'active', ?, ?, ?)
      `).run(sprintId, tenantId, projId, startDate, endDate, now);

      rawDb.prepare(`
        INSERT INTO channels (id, tenant_id, project_id, name, topic, is_private, created_by_id, created_at)
        VALUES (?, ?, ?, 'general', 'Company-wide discussion', 0, ?, ?)
      `).run(crypto.randomUUID(), tenantId, projId, userId, now);

      rawDb.prepare(`
        INSERT INTO spaces (id, tenant_id, name, icon, description, is_private, created_at)
        VALUES (?, ?, 'General Docs', '📘', 'Team specifications, notes, and onboarding guides.', 0, ?)
      `).run(spaceId, tenantId, now);

      rawDb.prepare(`
        INSERT INTO documents (
          id, tenant_id, space_id, title, icon, status, blocks, version_number,
          is_private, linked_project_id, created_by_id, created_at, updated_at
        ) VALUES (?, ?, ?, 'Getting Started Guide', '🚀', 'approved', ?, 1, 0, ?, ?, ?, ?)
      `).run(welcomeDocId, tenantId, spaceId, starterBlocks, projId, userId, now, now);

      rawDb.exec('COMMIT');
    } catch (txErr) {
      rawDb.exec('ROLLBACK');
      throw txErr;
    }

    db.logAuditEvent({
      tenantId,
      actorId: userId,
      actorEmail: email.toLowerCase(),
      action: 'auth:signup_success',
      resourceType: 'user',
      resourceId: userId,
      details: { tenantName: orgName },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    const { token } = createSession(res, tenantId, userId, req, true);

    return res.status(201).json({
      message: 'Account created successfully',
      token,
      user: { id: userId, email: email.toLowerCase(), fullName, role: 'Owner', mfaEnabled: false },
      tenant: { id: tenantId, name: orgName, slug: orgSlug, plan: 'Enterprise' },
      permissions: RolePermissions['Owner'],
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * POST /api/v1/auth/login
 */
authRouter.post('/login', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parseResult = LoginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Validation Error', details: parseResult.error.format() });
    }

    const { email, password, totpCode, recoveryCode, rememberMe } = parseResult.data;
    const ip = req.ip || '127.0.0.1';
    const rateLimitKey = `${ip}:${email.toLowerCase()}`;

    const rateStatus = checkRateLimit(rateLimitKey);
    if (!rateStatus.allowed) {
      res.setHeader('Retry-After', String(rateStatus.waitSeconds || 60));
      return res.status(429).json({
        error: 'Too Many Requests',
        code: 'RATE_LIMITED',
        waitSeconds: rateStatus.waitSeconds,
        message: `Too many failed attempts. Try again in ${rateStatus.waitSeconds} seconds.`,
      });
    }

    const user = rawDb.prepare(`
      SELECT id, email, password_hash, full_name, avatar_url, is_email_verified, mfa_enabled, mfa_secret, is_active
      FROM users
      WHERE email = ?
    `).get(email.toLowerCase()) as {
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      avatar_url?: string;
      is_email_verified: number;
      mfa_enabled: number;
      mfa_secret?: string;
      is_active: number;
    } | undefined;

    if (!user) {
      fakeTimingEqualizer();
      const attempt = recordFailedAttempt(rateLimitKey);
      if (attempt.waitSeconds) {
        res.setHeader('Retry-After', String(attempt.waitSeconds));
        return res.status(429).json({
          error: 'Too Many Requests',
          code: 'RATE_LIMITED',
          waitSeconds: attempt.waitSeconds,
          message: `Too many failed attempts. Try again in ${attempt.waitSeconds} seconds.`,
        });
      }
      return res.status(401).json({ error: 'Invalid credentials', message: 'Invalid email or password.' });
    }

    const isMatch = verifyPassword(password, user.password_hash);
    if (!isMatch) {
      const attempt = recordFailedAttempt(rateLimitKey);
      if (attempt.waitSeconds) {
        res.setHeader('Retry-After', String(attempt.waitSeconds));
        return res.status(429).json({
          error: 'Too Many Requests',
          code: 'RATE_LIMITED',
          waitSeconds: attempt.waitSeconds,
          message: `Too many failed attempts. Try again in ${attempt.waitSeconds} seconds.`,
        });
      }
      return res.status(401).json({ error: 'Invalid credentials', message: 'Invalid email or password.' });
    }

    if (!user.is_active) {
      return res.status(403).json({
        error: 'Account Deactivated',
        code: 'USER_INACTIVE',
        message: 'This account has been deactivated by an administrator.',
      });
    }

    if (Boolean(user.mfa_enabled)) {
      if (!totpCode && !recoveryCode) {
        return res.status(200).json({
          requireMfa: true,
          message: 'Multi-factor authentication (TOTP or recovery code) required.',
        });
      }

      if (totpCode) {
        if (!user.mfa_secret || !verifyTotpCode(totpCode, user.mfa_secret)) {
          const attempt = recordFailedAttempt(rateLimitKey);
          if (attempt.waitSeconds) {
            res.setHeader('Retry-After', String(attempt.waitSeconds));
            return res.status(429).json({
              error: 'Too Many Requests',
              code: 'RATE_LIMITED',
              waitSeconds: attempt.waitSeconds,
              message: `Too many failed attempts. Try again in ${attempt.waitSeconds} seconds.`,
            });
          }
          return res.status(401).json({ error: 'Invalid MFA Code', message: 'The 6-digit TOTP code is incorrect or expired.' });
        }
      } else if (recoveryCode) {
        const hashedCode = sha256(recoveryCode.trim().toUpperCase());
        const validRecovery = rawDb.prepare(`
          SELECT id FROM recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL
        `).get(user.id, hashedCode) as { id: string } | undefined;

        if (!validRecovery) {
          recordFailedAttempt(rateLimitKey);
          return res.status(401).json({ error: 'Invalid Recovery Code', message: 'Recovery code is invalid or has already been used.' });
        }

        rawDb.prepare('UPDATE recovery_codes SET used_at = ? WHERE id = ?').run(new Date().toISOString(), validRecovery.id);
      }
    }

    resetRateLimit(rateLimitKey);

    const membership = rawDb.prepare(`
      SELECT m.id, m.tenant_id, m.role, m.is_active, t.name as tenant_name, t.slug as tenant_slug, t.plan as tenant_plan
      FROM memberships m
      JOIN tenants t ON t.id = m.tenant_id
      WHERE m.user_id = ? AND m.is_active = 1
      LIMIT 1
    `).get(user.id) as {
      id: string;
      tenant_id: string;
      role: any;
      is_active: number;
      tenant_name: string;
      tenant_slug: string;
      tenant_plan?: string;
    } | undefined;

    if (!membership) {
      return res.status(403).json({ error: 'Access Denied', message: 'User has no active organization membership.' });
    }

    const { token } = createSession(res, membership.tenant_id, user.id, req, rememberMe !== false);

    db.logAuditEvent({
      tenantId: membership.tenant_id,
      actorId: user.id,
      actorEmail: user.email,
      action: 'auth:login_success',
      resourceType: 'session',
      resourceId: token.substring(0, 8),
      details: { mfaUsed: Boolean(user.mfa_enabled), method: recoveryCode ? 'recovery_code' : totpCode ? 'totp' : 'password' },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        avatarUrl: user.avatar_url,
        mfaEnabled: Boolean(user.mfa_enabled),
        role: membership.role,
      },
      tenant: {
        id: membership.tenant_id,
        name: membership.tenant_name,
        slug: membership.tenant_slug,
        plan: membership.tenant_plan || 'Enterprise',
      },
      permissions: RolePermissions[membership.role as keyof typeof RolePermissions] || [],
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * POST /api/v1/auth/forgot-password
 */
authRouter.post('/forgot-password', (req: AuthenticatedRequest, res: Response) => {
  const parse = PasswordResetRequestSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
  }

  const email = parse.data.email.toLowerCase();
  const user = rawDb.prepare('SELECT id, email, is_active FROM users WHERE email = ?').get(email) as {
    id: string;
    email: string;
    is_active: number;
  } | undefined;

  let previewToken: string | undefined;
  if (user && user.is_active) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

    rawDb.prepare(`
      INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now.toISOString());

    const membership = rawDb.prepare('SELECT tenant_id FROM memberships WHERE user_id = ? LIMIT 1').get(user.id) as { tenant_id: string } | undefined;
    if (membership) {
      db.logAuditEvent({
        tenantId: membership.tenant_id,
        actorId: user.id,
        actorEmail: user.email,
        action: 'auth:password_reset_requested',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }

    if (isDemoModeEnabled()) {
      previewToken = rawToken;
    }
  }

  return res.json({
    message: 'If an active account exists for that email, a reset link has been issued (valid for 30 minutes).',
    ...(previewToken ? { resetPath: `/reset-password?token=${previewToken}` } : {}),
  });
});

/**
 * POST /api/v1/auth/reset-password
 */
authRouter.post('/reset-password', (req: AuthenticatedRequest, res: Response) => {
  const parse = PasswordResetConfirmSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
  }

  const { token, newPassword } = parse.data;
  const nist = evaluatePasswordNist(newPassword);
  if (!nist.isValid) {
    return res.status(400).json({ error: 'Password Policy Violation', details: nist.feedback });
  }

  const tokenHash = sha256(token.trim());
  const record = rawDb.prepare(`
    SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?
  `).get(tokenHash) as { id: string; user_id: string; expires_at: string; used_at?: string } | undefined;

  if (!record || record.used_at || new Date() > new Date(record.expires_at)) {
    return res.status(400).json({ error: 'Invalid or expired password reset token.' });
  }

  const now = new Date().toISOString();
  const newHash = hashPassword(newPassword);

  rawDb.exec('BEGIN');
  try {
    rawDb.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, record.user_id);
    rawDb.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(now, record.id);
    rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);
    rawDb.exec('COMMIT');
  } catch (err) {
    rawDb.exec('ROLLBACK');
    throw err;
  }

  revokeUserSockets(record.user_id);

  const user = rawDb.prepare('SELECT email FROM users WHERE id = ?').get(record.user_id) as { email: string } | undefined;
  const membership = rawDb.prepare('SELECT tenant_id FROM memberships WHERE user_id = ? LIMIT 1').get(record.user_id) as { tenant_id: string } | undefined;
  if (user && membership) {
    db.logAuditEvent({
      tenantId: membership.tenant_id,
      actorId: record.user_id,
      actorEmail: user.email,
      action: 'auth:password_reset_completed',
      resourceType: 'user',
      resourceId: record.user_id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  return res.json({ message: 'Password updated successfully. Sign in with your new password.' });
});

/**
 * POST /api/v1/auth/change-password
 */
authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parse = ChangePasswordSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
  }

  const { currentPassword, newPassword, revokeOtherSessions } = parse.data;
  const userRow = rawDb.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string } | undefined;
  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  const nist = evaluatePasswordNist(newPassword);
  if (!nist.isValid) {
    return res.status(400).json({ error: 'Password Policy Violation', details: nist.feedback });
  }

  const newHash = hashPassword(newPassword);
  rawDb.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user!.id);

  if (revokeOtherSessions) {
    const otherSessions = rawDb.prepare('SELECT id FROM sessions WHERE user_id = ? AND id != ?').all(req.user!.id, req.session!.id) as { id: string }[];
    rawDb.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user!.id, req.session!.id);
    otherSessions.forEach((s) => revokeSessionSockets(s.id));
  }

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'auth:password_changed',
    resourceType: 'user',
    resourceId: req.user!.id,
    details: { revokedOtherSessions: revokeOtherSessions },
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({ message: 'Password updated successfully.' });
});

/**
 * POST /api/v1/auth/logout
 */
authRouter.post('/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.session) {
    revokeSessionSockets(req.session.id);
    rawDb.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id);

    db.logAuditEvent({
      tenantId: req.tenantId!,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'auth:logout',
      resourceType: 'session',
      resourceId: req.session.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return res.json({ message: 'Logged out successfully' });
});

/**
 * GET /api/v1/auth/me
 */
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const memberships = rawDb.prepare(`
    SELECT m.tenant_id, m.role, t.name as tenant_name, t.slug as tenant_slug, t.plan as tenant_plan
    FROM memberships m
    JOIN tenants t ON t.id = m.tenant_id
    WHERE m.user_id = ? AND m.is_active = 1
  `).all(req.user!.id);

  const currentTenant = rawDb.prepare('SELECT id, name, slug, plan FROM tenants WHERE id = ?').get(req.tenantId!);
  const pref = rawDb.prepare('SELECT theme FROM user_preferences WHERE user_id = ?').get(req.user!.id) as { theme?: string } | undefined;

  return res.json({
    user: req.user,
    role: req.role,
    tenant: currentTenant,
    memberships,
    theme: pref?.theme || 'dark',
    permissions: req.role ? RolePermissions[req.role] : [],
  });
});

/**
 * PATCH /api/v1/auth/preferences
 */
authRouter.patch('/preferences', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const theme = req.body?.theme === 'light' ? 'light' : 'dark';
  const now = new Date().toISOString();
  rawDb.prepare(`
    INSERT INTO user_preferences (user_id, theme, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET theme = excluded.theme, updated_at = excluded.updated_at
  `).run(req.user!.id, theme, now);
  return res.json({ theme });
});

/**
 * POST /api/v1/auth/mfa/setup
 */
authRouter.post('/mfa/setup', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { secretBase32, qrCodeDataUrl } = await generateTotpSecret(req.user!.email, 'WorkNexus');
    rawDb.prepare('UPDATE users SET mfa_secret = ? WHERE id = ?').run(secretBase32, req.user!.id);

    return res.json({
      secret: secretBase32,
      qrCode: qrCodeDataUrl,
      instructions: 'Scan this QR code with your authenticator app, then enter the 6-digit verification code.',
    });
  } catch (err) {
    console.error('MFA setup error:', err);
    return res.status(500).json({ error: 'Failed to generate MFA credentials' });
  }
});

/**
 * POST /api/v1/auth/mfa/enable
 */
authRouter.post('/mfa/enable', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { totpCode } = req.body;
  if (!totpCode || String(totpCode).length !== 6) {
    return res.status(400).json({ error: 'A 6-digit TOTP code is required' });
  }

  const user = rawDb.prepare('SELECT mfa_secret FROM users WHERE id = ?').get(req.user!.id) as { mfa_secret?: string };
  if (!user?.mfa_secret) {
    return res.status(400).json({ error: 'MFA setup has not been initiated' });
  }

  const isValid = verifyTotpCode(String(totpCode), user.mfa_secret);
  if (!isValid) {
    return res.status(400).json({ error: 'Invalid TOTP code' });
  }

  rawDb.prepare('UPDATE users SET mfa_enabled = 1 WHERE id = ?').run(req.user!.id);

  const { plainCodes, hashedCodes } = generateRecoveryCodes();
  rawDb.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(req.user!.id);

  const insertRecovery = rawDb.prepare(
    'INSERT INTO recovery_codes (id, user_id, code_hash, created_at) VALUES (?, ?, ?, ?)'
  );
  const now = new Date().toISOString();
  for (const hash of hashedCodes) {
    insertRecovery.run(crypto.randomUUID(), req.user!.id, hash, now);
  }

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'auth:mfa_enabled',
    resourceType: 'user',
    resourceId: req.user!.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({
    message: 'TOTP Multi-Factor Authentication enabled successfully.',
    recoveryCodes: plainCodes,
    warning: 'Save these recovery codes securely. Each code can be used once.',
  });
});

/**
 * POST /api/v1/auth/mfa/disable
 */
authRouter.post('/mfa/disable', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parse = DisableMfaSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Validation Error', details: parse.error.format() });
  }

  const user = rawDb.prepare('SELECT password_hash, mfa_enabled, mfa_secret FROM users WHERE id = ?').get(req.user!.id) as {
    password_hash: string;
    mfa_enabled: number;
    mfa_secret?: string;
  } | undefined;

  if (!user || !user.mfa_enabled) {
    return res.status(400).json({ error: 'MFA is not currently enabled.' });
  }

  const { password, totpCode } = parse.data;
  const passwordOk = password ? verifyPassword(password, user.password_hash) : false;
  const totpOk = totpCode && user.mfa_secret ? verifyTotpCode(totpCode, user.mfa_secret) : false;
  if (!passwordOk && !totpOk) {
    return res.status(401).json({ error: 'Enter your current password or a valid 6-digit TOTP code to disable MFA.' });
  }

  rawDb.prepare('UPDATE users SET mfa_enabled = 0, mfa_secret = NULL WHERE id = ?').run(req.user!.id);
  rawDb.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(req.user!.id);

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'auth:mfa_disabled',
    resourceType: 'user',
    resourceId: req.user!.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({ message: 'TOTP Multi-Factor Authentication has been disabled.' });
});

/**
 * POST /api/v1/auth/mfa/recovery-codes/regenerate
 */
authRouter.post('/mfa/recovery-codes/regenerate', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = rawDb.prepare('SELECT mfa_enabled, mfa_secret FROM users WHERE id = ?').get(req.user!.id) as {
    mfa_enabled: number;
    mfa_secret?: string;
  } | undefined;

  if (!user?.mfa_enabled || !user.mfa_secret) {
    return res.status(400).json({ error: 'Enable TOTP MFA before generating recovery codes.' });
  }

  const totpCode = String(req.body?.totpCode || '');
  if (!verifyTotpCode(totpCode, user.mfa_secret)) {
    return res.status(401).json({ error: 'Valid 6-digit TOTP code required to regenerate recovery codes.' });
  }

  const { plainCodes, hashedCodes } = generateRecoveryCodes();
  rawDb.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(req.user!.id);
  const insertRecovery = rawDb.prepare(
    'INSERT INTO recovery_codes (id, user_id, code_hash, created_at) VALUES (?, ?, ?, ?)'
  );
  const now = new Date().toISOString();
  for (const hash of hashedCodes) {
    insertRecovery.run(crypto.randomUUID(), req.user!.id, hash, now);
  }

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'auth:recovery_codes_regenerated',
    resourceType: 'user',
    resourceId: req.user!.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({ recoveryCodes: plainCodes });
});

/**
 * GET /api/v1/auth/mfa/recovery-codes/status
 */
authRouter.get('/mfa/recovery-codes/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const row = rawDb.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN used_at IS NULL THEN 1 ELSE 0 END) as remaining
    FROM recovery_codes
    WHERE user_id = ?
  `).get(req.user!.id) as { total: number; remaining: number | null };
  return res.json({ total: row.total || 0, remaining: row.remaining || 0 });
});

/**
 * GET /api/v1/auth/sessions
 */
authRouter.get('/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const sessions = rawDb.prepare(`
    SELECT s.id, s.device_label, s.ip_address, s.user_agent, s.created_at, s.last_seen_at, s.expires_at,
           t.name as tenant_name
    FROM sessions s
    JOIN tenants t ON t.id = s.tenant_id
    WHERE s.user_id = ?
    ORDER BY s.last_seen_at DESC
  `).all(req.user!.id) as Array<{
    id: string;
    device_label: string;
    ip_address: string;
    user_agent: string;
    created_at: string;
    last_seen_at: string;
    expires_at: string;
    tenant_name: string;
  }>;

  return res.json(sessions.map((s) => ({
    id: s.id,
    deviceLabel: s.device_label,
    ipAddress: s.ip_address,
    userAgent: s.user_agent,
    createdAt: s.created_at,
    lastSeenAt: s.last_seen_at,
    expiresAt: s.expires_at,
    tenantName: s.tenant_name,
    isCurrent: s.id === req.session?.id,
  })));
});

/**
 * POST /api/v1/auth/sessions/:id/revoke
 */
authRouter.post('/sessions/:id/revoke', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const sessionId = req.params.id;
  const target = rawDb.prepare('SELECT id, user_id, tenant_id FROM sessions WHERE id = ?').get(sessionId) as {
    id: string;
    user_id: string;
    tenant_id: string;
  } | undefined;

  if (!target) {
    return res.status(404).json({ error: 'Session not found' });
  }

  const sameTenantAdmin = target.tenant_id === req.tenantId && (req.role === 'Owner' || req.role === 'Admin');
  if (target.user_id !== req.user!.id && !sameTenantAdmin) {
    return res.status(403).json({ error: 'Permission denied to revoke this session' });
  }

  revokeSessionSockets(sessionId);
  rawDb.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'session:revoked',
    resourceType: 'session',
    resourceId: sessionId,
    details: { wasCurrent: sessionId === req.session?.id },
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({ message: 'Session revoked successfully', revokedCurrent: sessionId === req.session?.id });
});

/**
 * POST /api/v1/auth/sessions/revoke-all
 */
authRouter.post('/sessions/revoke-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const includeCurrent = Boolean(req.body?.includeCurrent);
  const targets = (includeCurrent
    ? rawDb.prepare('SELECT id FROM sessions WHERE user_id = ?').all(req.user!.id)
    : rawDb.prepare('SELECT id FROM sessions WHERE user_id = ? AND id != ?').all(req.user!.id, req.session!.id)
  ) as { id: string }[];

  for (const s of targets) {
    revokeSessionSockets(s.id);
  }

  if (includeCurrent) {
    rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user!.id);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  } else {
    rawDb.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user!.id, req.session!.id);
  }

  db.logAuditEvent({
    tenantId: req.tenantId!,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'session:revoked_all',
    resourceType: 'user',
    resourceId: req.user!.id,
    details: { includeCurrent, count: targets.length },
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.json({ message: `Revoked ${targets.length} session(s).`, signedOut: includeCurrent });
});

/**
 * GET /api/v1/auth/security-activity
 */
authRouter.get('/security-activity', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const events = rawDb.prepare(`
    SELECT id, action, resource_type, resource_id, ip_address, user_agent, created_at
    FROM audit_events
    WHERE tenant_id = ? AND actor_id = ?
      AND (action LIKE 'auth:%' OR action LIKE 'session:%')
    ORDER BY created_at DESC, rowid DESC
    LIMIT 20
  `).all(req.tenantId!, req.user!.id);

  return res.json(events);
});

/**
 * POST /api/v1/auth/tenants/switch
 */
authRouter.post('/tenants/switch', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { tenantId } = req.body;
  if (!tenantId) {
    return res.status(400).json({ error: 'tenantId is required' });
  }

  const membership = rawDb.prepare(`
    SELECT m.role, t.name, t.slug, t.plan
    FROM memberships m
    JOIN tenants t ON t.id = m.tenant_id
    WHERE m.tenant_id = ? AND m.user_id = ? AND m.is_active = 1
  `).get(tenantId, req.user!.id) as { role: any; name: string; slug: string; plan?: string } | undefined;

  if (!membership) {
    return res.status(403).json({ error: 'You are not an active member of this tenant' });
  }

  rawDb.prepare('UPDATE sessions SET tenant_id = ? WHERE id = ?').run(tenantId, req.session!.id);

  db.logAuditEvent({
    tenantId,
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'tenant:switched',
    resourceType: 'tenant',
    resourceId: tenantId,
    details: { newRole: membership.role },
  });

  return res.json({
    message: 'Active organization switched successfully',
    tenant: { id: tenantId, name: membership.name, slug: membership.slug, plan: membership.plan || 'Enterprise' },
    role: membership.role,
    permissions: RolePermissions[membership.role as keyof typeof RolePermissions] || [],
  });
});
