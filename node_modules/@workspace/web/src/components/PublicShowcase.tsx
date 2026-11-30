import React, { useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Command,
  FileText,
  Hash,
  LayoutDashboard,
  LockKeyhole,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';

const capabilityCards = [
  {
    icon: LayoutDashboard,
    tone: 'blue',
    eyebrow: 'Move work forward',
    title: 'Project work, with context.',
    description: 'Keep issues, priorities, and project progress together so the next step is always easy to find.',
  },
  {
    icon: MessageSquare,
    tone: 'cyan',
    eyebrow: 'Stay in the loop',
    title: 'Conversations that lead somewhere.',
    description: 'Bring channels, threads, and team decisions into the same workspace as the work they shape.',
  },
  {
    icon: BookOpen,
    tone: 'violet',
    eyebrow: 'Keep useful knowledge close',
    title: 'Documentation with a home.',
    description: 'Give shared notes and project knowledge a clear place beside the teams and work they support.',
  },
  {
    icon: ShieldCheck,
    tone: 'green',
    eyebrow: 'Built for real teams',
    title: 'Clear boundaries. Thoughtful controls.',
    description: 'A workspace shaped around organizations, roles, and visible security settings.',
  },
];

export const PublicShowcase: React.FC = () => {
  useEffect(() => {
    document.body.classList.add('showcase-active');
    const elements = document.querySelectorAll<HTMLElement>('[data-showcase-reveal]');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'));
      return () => document.body.classList.remove('showcase-active');
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });

    elements.forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      document.body.classList.remove('showcase-active');
    };
  }, []);

  return (
    <div className="showcase-page">
      <div className="showcase-ambient showcase-ambient--one" aria-hidden="true" />
      <div className="showcase-ambient showcase-ambient--two" aria-hidden="true" />

      <nav className="showcase-nav" aria-label="Main navigation">
        <a className="showcase-brand" href="#top" aria-label="ANIX OS home">
          <span className="showcase-brand-mark">A</span>
          <span>ANIX<span className="showcase-brand-light"> OS</span></span>
        </a>
        <div className="showcase-nav-links">
          <a href="#capabilities">Workspace</a>
          <a href="#workflow">How it connects</a>
          <a href="#principles">Our approach</a>
        </div>
        <a className="showcase-nav-cta" href="/login">
          Sign in <ArrowUpRight size={15} />
        </a>
      </nav>

      <main id="top">
        <section className="showcase-hero">
          <div className="showcase-hero-copy">
            <div className="showcase-eyebrow"><Sparkles size={14} /> One connected team workspace</div>
            <h1>Work moves better when <span>everything connects.</span></h1>
            <p className="showcase-hero-description">
              Bring projects, conversations, and shared knowledge into one calm, focused space for your team.
            </p>
            <div className="showcase-hero-actions">
              <a href="/login" className="showcase-button showcase-button--primary">
                Explore the workspace <ArrowRight size={16} />
              </a>
              <a href="#workflow" className="showcase-button showcase-button--quiet">
                See how it connects <ChevronRight size={16} />
              </a>
            </div>
            <div className="showcase-hero-note">
              <span className="showcase-note-mark"><Check size={12} /></span>
              A shared home for the work behind every good idea.
            </div>
          </div>

          <div className="showcase-preview-wrap" data-showcase-reveal>
            <div className="showcase-preview-glow" aria-hidden="true" />
            <div className="showcase-preview" aria-label="Illustrative ANIX workspace preview">
              <div className="preview-topbar">
                <div className="preview-brand"><span>A</span> ANIX <i>OS</i></div>
                <div className="preview-crumb">Product <ChevronRight size={12} /> Overview</div>
                <div className="preview-top-actions"><span><Search size={12} /> Search</span><span className="preview-avatar">JD</span></div>
              </div>
              <div className="preview-content">
                <aside className="preview-sidebar">
                  <div className="preview-workspace"><span className="preview-workspace-mark">N</span><span>Northstar Studio<small>Team workspace</small></span><ChevronRight size={12} /></div>
                  <div className="preview-nav-label">WORKSPACE</div>
                  <div className="preview-nav-item preview-nav-item--active"><LayoutDashboard size={13} /> Overview</div>
                  <div className="preview-nav-item"><Workflow size={13} /> Projects</div>
                  <div className="preview-nav-item"><MessageSquare size={13} /> Channels</div>
                  <div className="preview-nav-item"><BookOpen size={13} /> Knowledge</div>
                  <div className="preview-nav-label preview-nav-label--second">YOUR PROJECTS</div>
                  <div className="preview-project"><span className="preview-project-dot" /> Atlas redesign</div>
                  <div className="preview-project"><span className="preview-project-dot preview-project-dot--violet" /> Launch planning</div>
                </aside>
                <div className="preview-main">
                  <div className="preview-welcome"><div><span className="preview-overline">MONDAY, 24 NOVEMBER</span><h2>Your team, in sync.</h2><p>A clear view of what’s moving today.</p></div><span className="preview-period">This week <ChevronRight size={12} /></span></div>
                  <div className="preview-metrics">
                    <div className="preview-metric"><span>OPEN WORK</span><strong>12</strong><small><i className="preview-trend">↗</i> 4 due this week</small></div>
                    <div className="preview-metric"><span>IN PROGRESS</span><strong>08</strong><small><i className="preview-trend preview-trend--cyan">↗</i> Across 3 projects</small></div>
                    <div className="preview-metric"><span>TEAM UPDATES</span><strong>06</strong><small>Since your last visit</small></div>
                  </div>
                  <div className="preview-panels">
                    <div className="preview-panel preview-work-panel">
                      <div className="preview-panel-heading"><div><span className="preview-panel-icon"><Workflow size={12} /></span> <b>Focus for today</b></div><span>View board <ArrowUpRight size={11} /></span></div>
                      <div className="preview-task"><span className="preview-task-check" /><span><b>Review onboarding flow</b><small>ATLAS-24 · Atlas redesign</small></span><i className="preview-priority">HIGH</i></div>
                      <div className="preview-task"><span className="preview-task-check preview-task-check--done"><Check size={9} /></span><span><b>Outline launch milestones</b><small>LAUNCH-08 · Launch planning</small></span><i className="preview-priority preview-priority--low">NORMAL</i></div>
                      <div className="preview-task"><span className="preview-task-check" /><span><b>Share the latest prototype</b><small>ATLAS-19 · Atlas redesign</small></span><span className="preview-assignees"><i>JD</i><i>MK</i></span></div>
                    </div>
                    <div className="preview-side-stack">
                      <div className="preview-panel preview-channel-panel">
                        <div className="preview-panel-heading"><div><span className="preview-panel-icon preview-panel-icon--cyan"><Hash size={12} /></span> <b>team-design</b></div><span className="preview-online-dot" /></div>
                        <p>“The new flow feels much clearer. I’ve added the notes to the project guide.”</p>
                        <div className="preview-message-author"><span className="preview-mini-avatar">MK</span> Maya · 12 min ago</div>
                      </div>
                      <div className="preview-panel preview-doc-panel"><span className="preview-doc-icon"><FileText size={14} /></span><span><b>Product direction</b><small>Updated just now</small></span><ArrowUpRight size={12} /></div>
                    </div>
                  </div>
                  <div className="preview-footnote"><span className="preview-status-light" /> An illustrative workspace preview <span>·</span> Sample content</div>
                </div>
              </div>
            </div>
            <div className="showcase-float-card showcase-float-card--top"><span className="showcase-float-icon"><MessageSquare size={14} /></span><span><b>One conversation</b><small>becomes clear next steps</small></span><span className="showcase-float-check"><Check size={12} /></span></div>
            <div className="showcase-float-card showcase-float-card--bottom"><span className="showcase-float-avatars"><i>JD</i><i>MK</i><i>AR</i></span><span><b>Better, together</b><small>Work shared with your team</small></span></div>
          </div>
        </section>

        <section className="showcase-capabilities" id="capabilities" data-showcase-reveal>
          <div className="showcase-section-heading">
            <div><span className="showcase-section-kicker">ONE SPACE, FOUR WAYS TO MOVE</span><h2>Everything has a place.<br /><span>Everything has a connection.</span></h2></div>
            <p>Keep the tools your team uses every day connected to the people, decisions, and details that make them useful.</p>
          </div>
          <div className="showcase-capability-grid">
            {capabilityCards.map(({ icon: Icon, tone, eyebrow, title, description }, index) => (
              <article className={`showcase-capability-card showcase-capability-card--${tone}`} key={title} style={{ '--card-index': index } as React.CSSProperties}>
                <div className="showcase-capability-top"><span className="showcase-capability-icon"><Icon size={18} /></span><ArrowUpRight size={15} className="showcase-card-arrow" /></div>
                <span className="showcase-capability-eyebrow">{eyebrow}</span>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="showcase-card-rule" />
              </article>
            ))}
          </div>
        </section>

        <section className="showcase-workflow" id="workflow" data-showcase-reveal>
          <div className="showcase-workflow-copy">
            <span className="showcase-section-kicker">THE ANIX THREAD</span>
            <h2>A decision becomes<br /><span>work that moves.</span></h2>
            <p>A useful conversation doesn’t have to disappear into chat. Keep the decision, the task, the project, and the supporting notes close together.</p>
            <a href="/login" className="showcase-inline-link">Step inside ANIX <ArrowRight size={15} /></a>
          </div>
          <div className="showcase-flow" aria-label="Conversation to issue to project to documentation">
            <div className="showcase-flow-line" aria-hidden="true"><span /><span /><span /></div>
            <article className="showcase-flow-card showcase-flow-card--chat"><span className="showcase-flow-icon"><MessageSquare size={17} /></span><span className="showcase-flow-step">01 <i>CONVERSATION</i></span><h3>“Let’s make this easier.”</h3><p>Share the idea with the team.</p><span className="showcase-flow-meta"><span className="preview-mini-avatar">MK</span> # product-team</span></article>
            <article className="showcase-flow-card showcase-flow-card--issue"><span className="showcase-flow-icon"><Check size={17} /></span><span className="showcase-flow-step">02 <i>ISSUE</i></span><h3>Make the next step clear.</h3><p>Turn a good idea into visible work.</p><span className="showcase-flow-meta"><span className="showcase-issue-tag">ANX-24</span> Ready to refine</span></article>
            <article className="showcase-flow-card showcase-flow-card--project"><span className="showcase-flow-icon"><Workflow size={17} /></span><span className="showcase-flow-step">03 <i>PROJECT</i></span><h3>Keep it moving together.</h3><p>See progress in the right place.</p><span className="showcase-flow-meta"><span className="showcase-progress"><i /></span> Project progress</span></article>
            <article className="showcase-flow-card showcase-flow-card--docs"><span className="showcase-flow-icon"><FileText size={17} /></span><span className="showcase-flow-step">04 <i>KNOWLEDGE</i></span><h3>Save what the team learns.</h3><p>Keep the context close to the work.</p><span className="showcase-flow-meta"><BookOpen size={12} /> Product guide</span></article>
          </div>
        </section>

        <section className="showcase-principles" id="principles" data-showcase-reveal>
          <div className="showcase-principles-copy"><span className="showcase-section-kicker">DESIGNED WITH INTENTION</span><h2>Calm by default.<br /><span>Clear where it counts.</span></h2><p>ANIX brings structure to busy work without adding noise. Teams can focus on their work while the workspace keeps ownership and context easy to see.</p></div>
          <div className="showcase-principle-list">
            <article><span className="showcase-principle-icon"><LockKeyhole size={17} /></span><div><h3>Know where work belongs</h3><p>Organizations, projects, and channels give teams a clear working context.</p></div><Check size={15} className="showcase-principle-check" /></article>
            <article><span className="showcase-principle-icon showcase-principle-icon--violet"><Command size={17} /></span><div><h3>Move at the speed of a thought</h3><p>Search and keyboard-first navigation keep useful actions close at hand.</p></div><Check size={15} className="showcase-principle-check" /></article>
            <article><span className="showcase-principle-icon showcase-principle-icon--cyan"><Workflow size={17} /></span><div><h3>Keep the whole story together</h3><p>Link discussions, tracked work, and shared knowledge in one experience.</p></div><Check size={15} className="showcase-principle-check" /></article>
          </div>
        </section>

        <section className="showcase-bottom-cta" data-showcase-reveal>
          <div className="showcase-cta-orbit showcase-cta-orbit--outer" aria-hidden="true" /><div className="showcase-cta-orbit showcase-cta-orbit--inner" aria-hidden="true" />
          <span className="showcase-section-kicker">MAKE SPACE FOR BETTER WORK</span>
          <h2>Bring your team’s work<br /><span>into focus.</span></h2>
          <p>Open your workspace and see how the pieces come together.</p>
          <a href="/login" className="showcase-button showcase-button--primary">Enter the workspace <ArrowRight size={16} /></a>
        </section>
      </main>

      <footer className="showcase-footer"><a className="showcase-brand" href="#top"><span className="showcase-brand-mark">A</span><span>ANIX<span className="showcase-brand-light"> OS</span></span></a><span>One workspace. Every team. Every workflow.</span><a href="/login">Workspace sign in <ArrowUpRight size={14} /></a></footer>
    </div>
  );
};
