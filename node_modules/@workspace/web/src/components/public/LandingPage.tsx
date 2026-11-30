import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  FolderKanban,
  Github,
  Kanban,
  Layers,
  Lock,
  MessageSquare,
  Moon,
  PlayCircle,
  Send,
  Shield,
  ShieldCheck,
  Sun,
  Video,
} from 'lucide-react';
import { AnixMark } from '../shell/AnixMark.js';
import { Badge, Button, Card, Modal } from '../ui/index.js';
import { navigate } from '../../router.js';

interface LandingPageProps {
  isAuthenticated: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const TOUR_STEPS = [
  {
    id: 'assign',
    title: 'Direct Task Assignment & History',
    desc: 'Assign work to project-scoped active teammates with deadlines, priority, story points, idempotency protection, and automatic notification + assignment audit logs.',
    highlights: ['Active member search', 'Idempotent submission', 'Chronological reassignment log'],
  },
  {
    id: 'board',
    title: '5-Stage Agile Board & Sprints',
    desc: 'Transition items across Backlog, To Do, In Progress, In Review, and Done with drag-and-drop or full keyboard navigation, sprint carry-over, and bulk actions.',
    highlights: ['Space + Arrow keyboard move', 'Priority swimlanes', 'Sprint point tracking'],
  },
  {
    id: 'chat',
    title: 'Channels, Threads & Task Conversion',
    desc: 'Communicate via public channels, private rooms, and direct messages, react inline, search history, or convert any discussion message straight into a linked task.',
    highlights: ['@Mention alerts', 'Linked issue preview cards', 'WebRTC huddle launch'],
  },
  {
    id: 'security',
    title: 'Tenant Isolation & Chained Ledger',
    desc: 'Every workspace boundary is enforced via server-side sessions, NIST SP 800-63B passwords, RFC 6238 TOTP MFA, PostgreSQL RLS readiness, and SHA-256 audit chains.',
    highlights: ['SHA-256 prev_hash -> event_hash', 'PostgreSQL FORCE ROW LEVEL SECURITY', '6 live isolation probes'],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  isAuthenticated,
  theme,
  onToggleTheme,
}) => {
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [archModalOpen, setArchModalOpen] = useState(false);
  const [activeTourStep, setActiveTourStep] = useState(0);

  const primaryCta = () => navigate(isAuthenticated ? '/app' : '/login');
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface-1)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-2">
            <AnixMark size={30} showWordmark />
          </button>

          <nav aria-label="Landing sections" className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--text-secondary)]">
            <button type="button" onClick={() => scrollTo('capabilities')} className="hover:text-[var(--text-primary)]">
              Capabilities
            </button>
            <button type="button" onClick={() => scrollTo('security')} className="hover:text-[var(--text-primary)]">
              Security
            </button>
            <button type="button" onClick={() => scrollTo('architecture')} className="hover:text-[var(--text-primary)]">
              Architecture
            </button>
            <button type="button" onClick={() => scrollTo('docs')} className="hover:text-[var(--text-primary)]">
              Docs
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            {!isAuthenticated && (
              <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
                Sign In
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={primaryCta} rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
              {isAuthenticated ? 'Open Workspace' : 'Explore WorkNexus'}
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section (Interface 01) */}
        <section className="relative overflow-hidden border-b border-[var(--border)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 20%, rgba(79,124,255,0.16), transparent 45%), radial-gradient(circle at 80% 30%, rgba(34,198,216,0.12), transparent 40%)',
            }}
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#4F7CFF]/35 bg-[#4F7CFF]/10 text-[11px] font-semibold text-[#7EA3FF]">
                <span>WorkNexus Enterprise Workspace</span>
                <span className="text-[var(--text-muted)]">•</span>
                <span>Multi-Tenant Workspace</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-[var(--text-primary)]">
                Everything Your Team Needs. One Secure Workspace.
              </h1>

              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Unify agile sprint boards, delegated task workflows, realtime channels, encrypted WebRTC huddles,
                collaborative docs, and verifiable tenant security under one coherent platform.
              </p>

              {/* 4 Required Hero CTAs */}
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="lg" onClick={primaryCta} rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Explore WorkNexus
                </Button>
                <Button variant="secondary" size="lg" onClick={() => setArchModalOpen(true)} leftIcon={<Github className="w-4 h-4" />}>
                  View GitHub
                </Button>
                <Button variant="secondary" size="lg" onClick={() => setDemoModalOpen(true)} leftIcon={<PlayCircle className="w-4 h-4 text-[#22C6D8]" />}>
                  Watch Demo
                </Button>
                <Button variant="ghost" size="lg" onClick={() => scrollTo('docs')} leftIcon={<BookOpen className="w-4 h-4" />}>
                  Read Documentation
                </Button>
              </div>

              {/* Real Implementation Trust Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Badge tone="blue">Server-side opaque sessions</Badge>
                <Badge tone="cyan">NIST SP 800-63B + TOTP MFA</Badge>
                <Badge tone="success">SHA-256 tamper-evident ledger</Badge>
                <Badge tone="violet">PostgreSQL RLS ready</Badge>
              </div>
            </div>

            {/* Live Workspace Preview Window */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-2xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D95870]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D88A17]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#17A879]" />
                    <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">worknexus / app / board</span>
                  </div>
                  <Badge tone="success">Live</Badge>
                </div>

                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">Q4 Platform Launch — Sprint 14</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Tenant: Acme Corp • Zero-Trust RLS Enforced</div>
                    </div>
                    <Button variant="primary" size="xs" onClick={primaryCta} leftIcon={<Send className="w-3 h-3" />}>
                      Assign Task
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-left">
                    {[
                      { col: 'To Do', tone: 'bg-[#22C6D8]', item: 'CLOUD-14 Rotate TURN secret', tag: 'P High' },
                      { col: 'In Progress', tone: 'bg-[#4F7CFF]', item: 'CLOUD-12 Enforce PG RLS policy', tag: 'P Urgent' },
                      { col: 'Done', tone: 'bg-[#17A879]', item: 'CLOUD-09 Audit SHA-256 chain', tag: 'Verified' },
                    ].map((card) => (
                      <div key={card.col} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                          <span className={`w-2 h-2 rounded-full ${card.tone}`} />
                          {card.col}
                        </div>
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-2 space-y-1.5">
                          <div className="text-[11px] font-medium text-[var(--text-primary)] leading-snug">{card.item}</div>
                          <Badge tone="blue">{card.tag}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[#26C690]">audit.verify: VERIFIED_TAMPER_FREE</span>
                    <span className="text-[var(--text-muted)]">RBAC • WebSocket seq #48</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <Badge tone="blue">Core Capabilities</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Built for High-Trust Product & Engineering Teams</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Every module shares a single tenant boundary, permission matrix, realtime WebSocket bus, and audit ledger.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: <Send className="w-5 h-5 text-[#4F7CFF]" />,
                title: 'Task Delegation & History',
                desc: 'Assign work with active teammate verification, saved drafts, idempotent submit tokens, instant alerts, and reassignment trails.',
              },
              {
                icon: <Kanban className="w-5 h-5 text-[#22C6D8]" />,
                title: '5-Column Kanban & Sprints',
                desc: 'Manage Backlog, To Do, In Progress, In Review, and Done via drag-and-drop or accessible keyboard transitions with sprint carry-over.',
              },
              {
                icon: <MessageSquare className="w-5 h-5 text-[#17A879]" />,
                title: 'Channels, DMs & Threads',
                desc: 'Organize discussions with reactions, pins, inline edit/delete, @mention notifications, and one-click task conversion.',
              },
              {
                icon: <Video className="w-5 h-5 text-[#9270F8]" />,
                title: 'WebRTC Huddles & Whiteboards',
                desc: 'Launch instant encrypted audio/video rooms with HMAC TURN credentials, shared whiteboards, notes, and consent-gated local transcription.',
              },
              {
                icon: <BookOpen className="w-5 h-5 text-[#D88A17]" />,
                title: 'Structured Knowledge Docs',
                desc: 'Author team runbooks and ADRs using / slash blocks, autosave, version restore, backlinks, and Markdown/JSON export.',
              },
              {
                icon: <Layers className="w-5 h-5 text-[#4F7CFF]" />,
                title: 'Live Workspace Analytics',
                desc: 'Monitor sprint velocity, cycle times, priority mix, and team workload with chart-to-table accessibility toggles.',
              },
            ].map((item) => (
              <Card key={item.title} padding="lg" className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center">
                  {item.icon}
                </div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{item.title}</h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Security Architecture */}
        <section id="security" className="border-y border-[var(--border)] bg-[var(--surface-1)]/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <Badge tone="success">Security Architecture</Badge>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Defense-in-Depth Across Every Layer</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Implemented in application middleware, opaque server sessions, PostgreSQL RLS policies, and cryptographic hash chaining.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  icon: <Lock className="w-4 h-4 text-[#4F7CFF]" />,
                  title: 'Opaque Server Sessions',
                  desc: '256-bit cryptographically random tokens stored hashed/server-side in HttpOnly cookies with immediate device & WS revocation.',
                },
                {
                  icon: <ShieldCheck className="w-4 h-4 text-[#17A879]" />,
                  title: 'Tenant Isolation + PG RLS',
                  desc: 'Server-derived req.tenantId combined with non-bypassable PostgreSQL FORCE ROW LEVEL SECURITY policies via SET LOCAL app.tenant_id.',
                },
                {
                  icon: <Shield className="w-4 h-4 text-[#22C6D8]" />,
                  title: 'SHA-256 Audit Ledger',
                  desc: 'Every mutation chains prev_hash -> event_hash so administrators can cryptographically verify tamper-free workspace logs.',
                },
                {
                  icon: <CheckCircle2 className="w-4 h-4 text-[#9270F8]" />,
                  title: 'NIST 800-63B & TOTP MFA',
                  desc: 'PBKDF2-SHA512 (100k iterations), 12+ character password rules, RFC 6238 authenticator setup, and single-use recovery codes.',
                },
              ].map((sec) => (
                <Card key={sec.title} padding="md" className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    {sec.icon}
                    <span>{sec.title}</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{sec.desc}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture & Stack + Docs */}
        <section id="architecture" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <Badge tone="violet">Architecture & Tech Stack</Badge>
            <h2 className="text-2xl font-bold tracking-tight">Clean Monorepo Stack</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Shared Zod schemas and RBAC permissions (`@workspace/shared`), Express 4 + WebSocket API (`apps/api`),
              React 18 + TypeScript + Tailwind SPA (`apps/web`), dual SQLite/PostgreSQL RLS schema support, and Vercel deployment config.
            </p>
            <div className="flex flex-wrap gap-2">
              {['TypeScript 5', 'React 18', 'Vite', 'Tailwind CSS', 'Express 4', 'WebSocket (ws)', 'Node SQLite / PostgreSQL 16', 'WebRTC', 'Zod'].map((tech) => (
                <Badge key={tech} tone="neutral">{tech}</Badge>
              ))}
            </div>
          </div>

          <div id="docs" className="lg:col-span-5">
            <Card padding="lg" className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7EA3FF]">
                <Code2 className="w-4 h-4" />
                <span>Quickstart & Documentation</span>
              </div>
              <pre className="rounded-xl bg-[#090E18] border border-[var(--border)] p-3 font-mono text-[11px] text-[#E2E8F0] overflow-x-auto leading-relaxed">
{`npm install
npm run build
npm test
npm run dev`}
              </pre>
              <p className="text-xs text-[var(--text-muted)]">
                API docs, system architecture diagrams, and Vercel + PostgreSQL RLS deployment guides live under{' '}
                <code className="font-mono text-[var(--text-secondary)]">docs/</code>.
              </p>
              <Button variant="primary" size="sm" onClick={primaryCta} rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                Launch Workspace
              </Button>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface-1)] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <AnixMark size={22} showWordmark />
            <span>• Enterprise Collaboration & Delivery OS</span>
          </div>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/login')} className="hover:text-[var(--text-primary)]">
              Sign In
            </button>
            <button type="button" onClick={() => scrollTo('security')} className="hover:text-[var(--text-primary)]">
              Security
            </button>
            <button type="button" onClick={() => scrollTo('docs')} className="hover:text-[var(--text-primary)]">
              Documentation
            </button>
          </div>
        </div>
      </footer>

      {/* Watch Demo Interactive Preview Modal */}
      <Modal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        title="WorkNexus Interactive Walkthrough"
        subtitle="Explore core workflows before signing into the live workspace"
        size="lg"
        footer={
          <div className="flex justify-between items-center w-full">
            <span className="text-xs text-[var(--text-muted)]">
              Step {activeTourStep + 1} of {TOUR_STEPS.length}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDemoModalOpen(false)}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={() => { setDemoModalOpen(false); primaryCta(); }}>
                Try Live Workspace
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {TOUR_STEPS.map((st, idx) => (
              <Button
                key={st.id}
                variant={activeTourStep === idx ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => setActiveTourStep(idx)}
              >
                {idx + 1}. {st.title.split('&')[0]}
              </Button>
            ))}
          </div>

          <Card padding="md" className="space-y-3 bg-[var(--surface-2)]">
            <h3 className="text-base font-bold text-[var(--text-primary)]">{TOUR_STEPS[activeTourStep].title}</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{TOUR_STEPS[activeTourStep].desc}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {TOUR_STEPS[activeTourStep].highlights.map((h) => (
                <Badge key={h} tone="success">{h}</Badge>
              ))}
            </div>
          </Card>
        </div>
      </Modal>

      {/* View GitHub / Monorepo Architecture Summary Modal */}
      <Modal
        open={archModalOpen}
        onClose={() => setArchModalOpen(false)}
        title="Monorepo Structure & Architecture"
        size="md"
        footer={
          <Button variant="primary" size="sm" onClick={() => setArchModalOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <p>This workspace monorepo organizes shared contracts, API services, and UI surfaces:</p>
          <pre className="rounded-xl bg-[#090E18] border border-[var(--border)] p-3 font-mono text-[11px] text-[#E2E8F0] overflow-x-auto">
{`packages/shared   # Zod schemas, RBAC permissions, TypeScript models
apps/api          # Express 4, WebSocket replay gateway, SQLite + PG RLS SQL
apps/web          # React 18 SPA, design tokens, Kanban, WebRTC, Docs
api/[...all].ts   # Vercel serverless adapter
docs/             # Architecture, API reference, Vercel deploy, audit reports`}
          </pre>
        </div>
      </Modal>
    </div>
  );
};
