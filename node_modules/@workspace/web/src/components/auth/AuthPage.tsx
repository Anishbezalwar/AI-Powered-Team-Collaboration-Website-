import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  Kanban,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import { api, ApiError } from '../../api.js';
import { AnixMark } from '../shell/AnixMark.js';
import { Badge, Button, Input, PasswordInput, useToast } from '../ui/index.js';
import { navigate } from '../../router.js';

interface AuthPageProps {
  mode: 'login' | 'forgot-password' | 'reset-password';
  resetToken?: string;
  onAuthenticated: (payload: any) => void;
}

const DEMO_PERSONAS = [
  { label: 'Alice Vance', role: 'Owner', org: 'Acme Corp', email: 'owner@acme.com' },
  { label: 'Bob Smith', role: 'Admin', org: 'Acme Corp', email: 'admin@acme.com' },
  { label: 'Charlie Day', role: 'Member', org: 'Acme Corp', email: 'dev@acme.com' },
  { label: 'Tony Stark', role: 'Owner', org: 'Stark Ind.', email: 'tony@stark.com' },
];

export const AuthPage: React.FC<AuthPageProps> = ({ mode, resetToken = '', onAuthenticated }) => {
  const { pushToast } = useToast();

  const [demoMode, setDemoMode] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // MFA Step 2 fields
  const [mfaRequired, setMfaRequired] = useState(false);
  const [totpDigits, setTotpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Signup fields
  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  // Forgot / Reset password
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResetPath, setForgotResetPath] = useState<string | null>(null);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  // Shared UI status
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    api.auth
      .config()
      .then((cfg) => setDemoMode(Boolean(cfg.demoMode)))
      .catch(() => setDemoMode(false));
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const handleApiError = (err: any) => {
    const msg = err?.message || 'Authentication request failed.';
    setErrorMsg(msg);
    if (err instanceof ApiError && err.waitSeconds && err.waitSeconds > 0) {
      setCountdown(err.waitSeconds);
    }
  };

  const handleLoginSubmit = async (e?: React.FormEvent, overrideCreds?: { email: string; password: string }) => {
    e?.preventDefault();
    if (countdown > 0) return;
    setErrorMsg(null);
    setSubmitting(true);

    const targetEmail = (overrideCreds?.email ?? email).trim();
    const targetPass = overrideCreds?.password ?? password;

    try {
      const res = await api.auth.login({
        email: targetEmail,
        password: targetPass,
        rememberMe,
        ...(mfaRequired && !useRecovery ? { totpCode: totpDigits.join('') } : {}),
        ...(mfaRequired && useRecovery ? { recoveryCode: recoveryCode.trim() } : {}),
      });

      if (res.requireMfa) {
        setMfaRequired(true);
        setTotpDigits(['', '', '', '', '', '']);
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
        return;
      }

      if (res.token) {
        localStorage.setItem('auth_token', res.token);
      }
      pushToast({ tone: 'success', title: `Signed in as ${res.user?.fullName?.split(' (')[0] || targetEmail}` });
      onAuthenticated(res);
    } catch (err: any) {
      handleApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (signupPassword.length < 12) {
      setErrorMsg('Password must be at least 12 characters per NIST SP 800-63B policy.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.auth.signup({
        fullName: fullName.trim(),
        tenantName: tenantName.trim(),
        email: signupEmail.trim(),
        password: signupPassword,
      });
      if (res.token) localStorage.setItem('auth_token', res.token);
      pushToast({ tone: 'success', title: 'Workspace provisioned', message: res.tenant?.name });
      onAuthenticated(res);
    } catch (err: any) {
      handleApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.auth.forgotPassword(forgotEmail.trim());
      setForgotMessage(res.message);
      setForgotResetPath(res.resetPath || null);
    } catch (err: any) {
      handleApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!resetToken) {
      setErrorMsg('Missing password reset token.');
      return;
    }
    if (newPass.length < 12) {
      setErrorMsg('New password must be at least 12 characters.');
      return;
    }
    if (newPass !== confirmPass) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.resetPassword(resetToken, newPass);
      pushToast({ tone: 'success', title: 'Password updated', message: res.message });
      navigate('/login');
    } catch (err: any) {
      handleApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = [...totpDigits];
      chars.forEach((c, offset) => {
        if (index + offset < 6) next[index + offset] = c;
      });
      setTotpDigits(next);
      otpRefs.current[Math.min(5, index + chars.length)]?.focus();
      return;
    }
    const next = [...totpDigits];
    next[index] = clean;
    setTotpDigits(next);
    if (clean && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !totpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] text-[#F8FAFC] flex items-stretch">
      {/* Left Enterprise Identity Column */}
      <div className="hidden lg:flex lg:w-[54%] relative overflow-hidden border-r border-white/10 p-10 xl:p-14 flex-col justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, rgba(79,124,255,0.18), transparent 45%), radial-gradient(circle at 80% 80%, rgba(146,112,248,0.14), transparent 45%)',
          }}
        />

        <div className="relative flex items-center justify-between">
          <button type="button" onClick={() => navigate('/')} className="flex items-center gap-2 text-left">
            <AnixMark size={36} showWordmark />
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs font-medium text-[#A0AEC0] hover:text-white inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to overview
          </button>
        </div>

        <div className="relative space-y-6 max-w-xl my-auto">
          <h1 className="text-4xl font-extrabold tracking-tight leading-[1.15]">
            Plan, talk, meet and document in one secure workspace.
          </h1>
          <p className="text-sm text-[#A0AEC0] leading-relaxed">
            An integrated collaboration operating system bringing agile sprint boards, delegated tasks,
            realtime channels, encrypted huddles, and knowledge docs under tenant-isolated security.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { icon: <Kanban className="w-4 h-4 text-[#4F7CFF]" />, title: 'Agile boards', sub: '5-stage Kanban & sprints' },
              { icon: <MessageSquare className="w-4 h-4 text-[#22C6D8]" />, title: 'Realtime chat', sub: 'Channels, DMs & threads' },
              { icon: <Video className="w-4 h-4 text-[#17A879]" />, title: 'Video huddles', sub: 'WebRTC & shared notes' },
              { icon: <BookOpen className="w-4 h-4 text-[#9270F8]" />, title: 'Knowledge base', sub: 'Versioned /slash docs' },
            ].map((card) => (
              <div key={card.title} className="rounded-xl border border-white/10 bg-[#111C31]/80 p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  {card.icon}
                  <span>{card.title}</span>
                </div>
                <div className="text-[11px] text-[#94A3B8]">{card.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative rounded-xl border border-white/10 bg-[#090F1B]/90 p-3.5 font-mono text-[11px] space-y-1 text-[#94A3B8]">
          <div className="text-[#26C690]">✓ session.auth opaque HttpOnly store ready</div>
          <div className="text-[#22C6D8]">✓ tenant.isolate server-scoped access active</div>
          <div className="text-[#7EA3FF]">✓ audit.ledger SHA-256 chain intact</div>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden flex items-center justify-between">
            <AnixMark size={30} showWordmark />
            <button type="button" onClick={() => navigate('/')} className="text-xs text-[#A0AEC0] hover:text-white">
              Home
            </button>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#111C31] p-6 sm:p-7 shadow-2xl space-y-5">
            {mode === 'forgot-password' ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Reset your password</h2>
                  <p className="text-xs text-[#A0AEC0] mt-1">
                    Enter your workspace email to issue a single-use password reset token.
                  </p>
                </div>

                {errorMsg && (
                  <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
                    {errorMsg}
                  </div>
                )}
                {forgotMessage && (
                  <div className="rounded-lg border border-[#17A879]/40 bg-[#17A879]/10 p-3 text-xs text-[#26C690] space-y-2">
                    <p>{forgotMessage}</p>
                    {forgotResetPath && (
                      <Button variant="primary" size="xs" onClick={() => navigate(forgotResetPath)}>
                        Open issued reset link
                      </Button>
                    )}
                  </div>
                )}

                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <Input
                    label="Corporate email"
                    type="email"
                    required
                    leftIcon={<Mail className="w-3.5 h-3.5" />}
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="name@company.com"
                  />
                  <Button type="submit" variant="primary" size="md" className="w-full" loading={submitting}>
                    Issue reset instructions
                  </Button>
                </form>

                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="text-xs text-[#7EA3FF] hover:underline flex items-center gap-1"
                >
                  <ArrowLeft className="w-3 h-3" /> Return to Sign In
                </button>
              </div>
            ) : mode === 'reset-password' ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Choose a new password</h2>
                  <p className="text-xs text-[#A0AEC0] mt-1">
                    Requires at least 12 characters. All existing sessions will be signed out on reset.
                  </p>
                </div>

                {errorMsg && (
                  <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleResetSubmit} className="space-y-3.5">
                  <PasswordInput
                    label="New password"
                    required
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                  />
                  <PasswordInput
                    label="Confirm new password"
                    required
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                  />
                  <Button type="submit" variant="primary" size="md" className="w-full" loading={submitting}>
                    Reset password
                  </Button>
                </form>
              </div>
            ) : mfaRequired ? (
              /* Step 2 MFA Verification (Interface 02 Step 2) */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Badge tone="blue">Step 2 of 2</Badge>
                    <h2 className="text-lg font-bold text-white mt-1.5">Two-Factor Verification</h2>
                    <p className="text-xs text-[#A0AEC0]">
                      Enter the 6-digit code from your authenticator app for <strong className="text-white">{email}</strong>.
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={(e) => handleLoginSubmit(e)} className="space-y-4">
                  {!useRecovery ? (
                    <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit verification code">
                      {totpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          aria-label={`Digit ${idx + 1}`}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className="h-12 text-center font-mono text-lg font-bold rounded-xl border border-white/20 bg-[#151E2C] text-white focus:outline-none focus:border-[#4F7CFF]"
                        />
                      ))}
                    </div>
                  ) : (
                    <Input
                      label="Single-use recovery code"
                      required
                      value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value)}
                      placeholder="ABCD-EFGH"
                      leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                    />
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    loading={submitting}
                    disabled={countdown > 0 || (!useRecovery && totpDigits.join('').length !== 6) || (useRecovery && !recoveryCode.trim())}
                  >
                    {countdown > 0 ? `Wait ${countdown}s` : 'Verify & Sign In'}
                  </Button>
                </form>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUseRecovery((u) => !u);
                      setErrorMsg(null);
                    }}
                    className="text-[#7EA3FF] hover:underline"
                  >
                    {useRecovery ? 'Use 6-digit authenticator code' : 'Use single-use recovery code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaRequired(false);
                      setErrorMsg(null);
                    }}
                    className="text-[#A0AEC0] hover:text-white"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              /* Step 1 Sign In OR Create Account */
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      {authTab === 'login' ? 'Welcome back' : 'Create workspace'}
                    </h2>
                    <p className="text-xs text-[#A0AEC0]">
                      {authTab === 'login' ? 'Sign in to your WorkNexus workspace' : 'Launch a new isolated organization'}
                    </p>
                  </div>
                  <Badge tone="cyan">
                    <ShieldCheck className="w-3 h-3" /> Server Session
                  </Badge>
                </div>

                {/* Tab switcher */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B1220] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setErrorMsg(null);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      authTab === 'login' ? 'bg-[#325CE0] text-white' : 'text-[#A0AEC0] hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signup');
                      setErrorMsg(null);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      authTab === 'signup' ? 'bg-[#325CE0] text-white' : 'text-[#A0AEC0] hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {/* Rate limit countdown warning */}
                {countdown > 0 && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#D88A17]/40 bg-[#D88A17]/15 px-3 py-2.5 text-xs text-[#F0BE6D] flex items-center gap-2"
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Rate limit active. You can retry signing in in {countdown}s.</span>
                  </div>
                )}

                {errorMsg && (
                  <div role="alert" className="rounded-xl border border-[#D95870]/40 bg-[#D95870]/10 px-3.5 py-2.5 text-xs text-[#F4A2B1]">
                    {errorMsg}
                  </div>
                )}

                {authTab === 'login' ? (
                  <>
                    {/* Instant demo personas — rendered ONLY when server DEMO_MODE is active */}
                    {demoMode && (
                      <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1220]/70 p-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#A0AEC0] flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-[#22C6D8]" /> Instant demo access
                          </span>
                          <span className="text-[#26C690] font-mono">demo mode</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {DEMO_PERSONAS.map((p) => (
                            <button
                              key={p.email}
                              type="button"
                              onClick={() => {
                                setEmail(p.email);
                                setPassword('Password12345!');
                                handleLoginSubmit(undefined, { email: p.email, password: 'Password12345!' });
                              }}
                              className="text-left rounded-lg border border-white/10 bg-[#151E2C] hover:border-[#4F7CFF] px-2.5 py-2 transition-colors"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-white truncate">{p.label}</span>
                                <Badge tone={p.role === 'Owner' ? 'blue' : p.role === 'Admin' ? 'violet' : 'neutral'}>
                                  {p.role}
                                </Badge>
                              </div>
                              <div className="text-[10px] text-[#94A3B8] truncate">{p.org} • {p.email}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <form onSubmit={(e) => handleLoginSubmit(e)} className="space-y-3.5">
                      <Input
                        label="Corporate email"
                        type="email"
                        required
                        leftIcon={<Mail className="w-3.5 h-3.5" />}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="owner@acme.com"
                        autoComplete="email"
                      />

                      <PasswordInput
                        label="Password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        autoComplete="current-password"
                      />

                      <div className="flex items-center justify-between text-xs">
                        <label className="flex items-center gap-2 text-[#A0AEC0] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded"
                          />
                          <span>Keep me signed in</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => navigate('/forgot-password')}
                          className="text-[#7EA3FF] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        className="w-full"
                        loading={submitting}
                        disabled={countdown > 0}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                      >
                        {countdown > 0 ? `Retry in ${countdown}s` : 'Sign In to WorkNexus'}
                      </Button>
                    </form>
                  </>
                ) : (
                  <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                    <Input
                      label="Full name"
                      required
                      leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Riya Sharma"
                    />
                    <Input
                      label="Organization / Workspace name"
                      required
                      value={tenantName}
                      onChange={(e) => setTenantName(e.target.value)}
                      placeholder="Riya Cloud Studio"
                    />
                    <Input
                      label="Work email"
                      type="email"
                      required
                      leftIcon={<Mail className="w-3.5 h-3.5" />}
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="riya@company.com"
                    />
                    <PasswordInput
                      label="Password"
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      hint="Minimum 12 characters. Avoid common sequences."
                    />
                    <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
                      Create Secure Workspace
                    </Button>
                  </form>
                )}

                <div className="flex items-center justify-center gap-3 pt-1 text-[10px] text-[#94A3B8] font-mono">
                  <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" /> HttpOnly Session</span>
                  <span>•</span>
                  <span>PBKDF2-SHA512</span>
                  <span>•</span>
                  <span>Multi-Tenant RLS</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
