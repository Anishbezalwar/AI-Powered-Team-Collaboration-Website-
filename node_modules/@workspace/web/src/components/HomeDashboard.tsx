import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleDot,
  Clock3,
  FileText,
  Hash,
  Layers3,
  MessageSquare,
  Plus,
  Sparkles,
  Video,
  Workflow,
  Zap,
} from 'lucide-react';
import type { ActiveTab } from './Sidebar.js';

interface HomeDashboardProps {
  currentUser: any;
  currentTenant: any;
  selectedProject: any | null;
  projects: any[];
  issues: any[];
  sprints: any[];
  channels: any[];
  onSelectTab: (tab: ActiveTab) => void;
  onSelectIssue: (issue: any) => void;
  onCreateIssue: () => void;
}

const formatDate = () => new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'long', day: 'numeric',
}).format(new Date());

const formatSprintEnd = (value?: string) => {
  if (!value) return 'In progress';
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'In progress' : `Ends ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)}`;
};

const prettyStatus = (value = '') => value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  currentUser,
  currentTenant,
  selectedProject,
  projects,
  issues,
  sprints,
  channels,
  onSelectTab,
  onSelectIssue,
  onCreateIssue,
}) => {
  const openIssues = issues.filter((issue) => issue.status !== 'done');
  const inProgress = issues.filter((issue) => issue.status === 'in_progress').length;
  const completed = issues.filter((issue) => issue.status === 'done').length;
  const activeSprint = sprints.find((sprint) => sprint.status === 'active');
  const sprintIssues = activeSprint
    ? issues.filter((issue) => issue.sprint_id === activeSprint.id || issue.sprintId === activeSprint.id)
    : [];
  const sprintCompleted = sprintIssues.filter((issue) => issue.status === 'done').length;
  const sprintProgress = sprintIssues.length ? Math.round((sprintCompleted / sprintIssues.length) * 100) : 0;
  const firstName = currentUser?.fullName?.split(' ')[0] || currentUser?.name?.split(' ')[0] || 'there';
  const recentWork = openIssues.slice(0, 5);
  const metrics = [
    { label: 'Open work', value: openIssues.length, note: selectedProject?.name || 'Selected project', icon: Workflow, tone: 'blue' },
    { label: 'In progress', value: inProgress, note: 'Moving through the board', icon: Zap, tone: 'cyan' },
    { label: 'Completed', value: completed, note: 'On the selected board', icon: CheckCircle2, tone: 'green' },
    { label: 'Projects', value: projects.length, note: `${channels.length} channels and direct messages`, icon: Layers3, tone: 'violet' },
  ];

  return (
    <div className="workspace-route workspace-route--home home-dashboard flex-1 h-full overflow-y-auto">
      <div className="home-dashboard-inner">
        <header className="home-dashboard-header">
          <div>
            <div className="home-date"><CalendarDays size={14} /> {formatDate()}</div>
            <h1>Good to see you, <span>{firstName}.</span></h1>
            <p>Here’s the shape of work in <strong>{currentTenant?.name || 'your workspace'}</strong>.</p>
          </div>
          <div className="home-header-actions">
            <button onClick={() => onSelectTab('channels')} className="home-quiet-action"><MessageSquare size={15} /> Open conversations</button>
            <button onClick={onCreateIssue} className="home-primary-action"><Plus size={16} /> Create issue</button>
          </div>
        </header>

        <section className="home-metric-grid" aria-label="Selected project summary">
          {metrics.map(({ label, value, note, icon: Icon, tone }, index) => (
            <article className={`home-metric-card home-metric-card--${tone}`} key={label} style={{ '--metric-index': index } as React.CSSProperties}>
              <div className="home-metric-top"><span>{label}</span><span className="home-metric-icon"><Icon size={16} /></span></div>
              <strong>{value}</strong>
              <small>{note}</small>
              <i className="home-metric-spark" aria-hidden="true" />
            </article>
          ))}
        </section>

        <section className="home-dashboard-grid">
          <div className="home-panel home-focus-panel">
            <div className="home-panel-heading">
              <div><span className="home-panel-icon"><CircleDot size={15} /></span><div><h2>Pick up where you left off</h2><p>{selectedProject?.name || 'Your selected project'} · {openIssues.length} open items</p></div></div>
              <button onClick={() => onSelectTab('agile')} className="home-panel-link">Open board <ArrowUpRight size={14} /></button>
            </div>

            {recentWork.length ? (
              <div className="home-work-list">
                {recentWork.map((issue) => {
                  const priority = String(issue.priority || 'normal').toLowerCase();
                  return (
                    <button className="home-work-row" key={issue.id} onClick={() => onSelectIssue(issue)}>
                      <span className={`home-work-status home-work-status--${issue.status || 'open'}`}><CircleDot size={14} /></span>
                      <span className="home-work-copy"><strong>{issue.title}</strong><small>{issue.issue_key || issue.issueKey || 'Issue'} <i>·</i> {prettyStatus(issue.status)}</small></span>
                      <span className={`home-priority home-priority--${priority}`}>{prettyStatus(priority)}</span>
                      <ArrowRight className="home-work-arrow" size={14} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="home-empty-work"><span><Check size={18} /></span><strong>You’re all caught up.</strong><p>Create an issue when there’s a new next step to track.</p><button onClick={onCreateIssue}><Plus size={14} /> Create an issue</button></div>
            )}
          </div>

          <div className="home-side-column">
            <article className="home-panel home-sprint-panel">
              <div className="home-panel-heading">
                <div><span className="home-panel-icon home-panel-icon--violet"><Workflow size={15} /></span><div><h2>Active sprint</h2><p>{activeSprint?.name || 'Sprint overview'}</p></div></div>
                <button onClick={() => onSelectTab('agile')} className="home-icon-action" aria-label="Open project board"><ArrowUpRight size={15} /></button>
              </div>
              {activeSprint ? (
                <>
                  <div className="home-sprint-progress"><div><strong>{sprintProgress}%</strong><span>{sprintCompleted} of {sprintIssues.length} issues complete</span></div><div className="home-progress-track"><i style={{ width: `${sprintProgress}%` }} /></div></div>
                  <div className="home-sprint-foot"><span><Clock3 size={13} /> {formatSprintEnd(activeSprint.end_date || activeSprint.endDate)}</span><span>{sprintIssues.length - sprintCompleted} remaining</span></div>
                </>
              ) : (
                <div className="home-sprint-empty"><span className="home-sprint-orbit"><Workflow size={18} /></span><p>There’s no active sprint in this project yet.</p><button onClick={() => onSelectTab('agile')}>View project board <ArrowRight size={13} /></button></div>
              )}
            </article>

            <article className="home-panel home-quick-panel">
              <div className="home-panel-heading"><div><span className="home-panel-icon home-panel-icon--cyan"><Sparkles size={15} /></span><div><h2>Go to a space</h2><p>Keep your team’s context close</p></div></div></div>
              <div className="home-space-links">
                <button onClick={() => onSelectTab('channels')}><span className="home-space-icon home-space-icon--cyan"><Hash size={14} /></span><span><b>Team channels</b><small>{channels.length} spaces for conversation</small></span><ArrowRight size={14} /></button>
                <button onClick={() => onSelectTab('knowledge')}><span className="home-space-icon home-space-icon--violet"><BookOpen size={14} /></span><span><b>Knowledge base</b><small>Shared pages and references</small></span><ArrowRight size={14} /></button>
                <button onClick={() => onSelectTab('meetings')}><span className="home-space-icon home-space-icon--green"><Video size={14} /></span><span><b>Meetings</b><small>Open the team meeting space</small></span><ArrowRight size={14} /></button>
              </div>
            </article>
          </div>
        </section>

        <footer className="home-dashboard-footer"><span><FileText size={13} /> Board summary is based on {selectedProject?.name || 'the selected project'}.</span><button onClick={() => onSelectTab('security')}>Workspace security <ArrowUpRight size={13} /></button></footer>
      </div>
    </div>
  );
};
