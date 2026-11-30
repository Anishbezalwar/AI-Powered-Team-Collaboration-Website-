import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Flag, Flame } from 'lucide-react';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}> = ({ children, className = '', padding = 'md' }) => {
  const pad =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-3'
      : padding === 'lg'
      ? 'p-6'
      : 'p-4';
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface-1)] ${pad} ${className}`}
    >
      {children}
    </div>
  );
};

export type BadgeTone = 'neutral' | 'blue' | 'cyan' | 'violet' | 'success' | 'warning' | 'danger';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-3)] text-[var(--text-secondary)] border-[var(--border-strong)]',
  blue: 'bg-[#4F7CFF]/15 text-[#93B3FF] border-[#4F7CFF]/30',
  cyan: 'bg-[#22C6D8]/15 text-[#3CD3E4] border-[#22C6D8]/30',
  violet: 'bg-[#9270F8]/15 text-[#C3B0FF] border-[#9270F8]/30',
  success: 'bg-[#17A879]/15 text-[#37D6A2] border-[#17A879]/30',
  warning: 'bg-[#D88A17]/15 text-[#F2B34B] border-[#D88A17]/30',
  danger: 'bg-[#D95870]/15 text-[#FF8EA3] border-[#D95870]/30',
};

export const Badge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${BADGE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const PriorityBadge: React.FC<{ priority?: string }> = ({ priority = 'medium' }) => {
  const p = priority.toLowerCase();
  const cfg: Record<string, { tone: BadgeTone; label: string; icon: React.ReactNode }> = {
    urgent: { tone: 'danger', label: 'P Urgent', icon: <Flame className="w-3 h-3" aria-hidden="true" /> },
    high: { tone: 'warning', label: 'P High', icon: <Flag className="w-3 h-3" aria-hidden="true" /> },
    medium: { tone: 'blue', label: 'P Medium', icon: <Flag className="w-3 h-3" aria-hidden="true" /> },
    low: { tone: 'neutral', label: 'P Low', icon: <Flag className="w-3 h-3" aria-hidden="true" /> },
  };
  const item = cfg[p] || cfg.medium;
  return <Badge tone={item.tone}>{item.icon}{item.label}</Badge>;
};

export const StatusBadge: React.FC<{ status?: string; isOverdue?: boolean }> = ({
  status = 'backlog',
  isOverdue = false,
}) => {
  if (isOverdue && status !== 'done') {
    return (
      <Badge tone="danger">
        <AlertCircle className="w-3 h-3" aria-hidden="true" />
        Overdue
      </Badge>
    );
  }
  const s = status.toLowerCase();
  const cfg: Record<string, { tone: BadgeTone; label: string; icon?: React.ReactNode }> = {
    backlog: { tone: 'neutral', label: 'Backlog' },
    todo: { tone: 'cyan', label: 'To Do', icon: <Clock className="w-3 h-3" aria-hidden="true" /> },
    in_progress: { tone: 'blue', label: 'In Progress' },
    review: { tone: 'violet', label: 'In Review' },
    done: { tone: 'success', label: 'Done', icon: <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> },
  };
  const item = cfg[s] || { tone: 'neutral', label: status };
  return (
    <Badge tone={item.tone}>
      {item.icon}
      {item.label}
    </Badge>
  );
};

const AVATAR_TONES = [
  'bg-[#4F7CFF]/25 text-[#8AB0FF] border-[#4F7CFF]/40',
  'bg-[#9270F8]/25 text-[#BCA3FF] border-[#9270F8]/40',
  'bg-[#17A879]/25 text-[#49D4A6] border-[#17A879]/40',
  'bg-[#22C6D8]/25 text-[#5BD8E6] border-[#22C6D8]/40',
  'bg-[#D88A17]/25 text-[#F0B04D] border-[#D88A17]/40',
];

export function getInitials(name?: string): string {
  if (!name) return '?';
  const cleaned = name.replace(/\([^)]*\)/g, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const Avatar: React.FC<{
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ name, size = 'sm', className = '' }) => {
  const hash = (name || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  const dims =
    size === 'xs'
      ? 'w-5 h-5 text-[9px]'
      : size === 'sm'
      ? 'w-6 h-6 text-[10px]'
      : size === 'lg'
      ? 'w-9 h-9 text-xs'
      : 'w-7 h-7 text-[11px]';

  return (
    <span
      title={name}
      aria-label={name || 'User'}
      className={`inline-flex items-center justify-center rounded-full font-bold border shrink-0 select-none ${dims} ${tone} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
};

export const AvatarGroup: React.FC<{ names: string[]; max?: number }> = ({ names, max = 4 }) => {
  const visible = names.slice(0, max);
  const extra = names.length - visible.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((name, i) => (
        <Avatar key={`${name}-${i}`} name={name} size="sm" className="ring-2 ring-[var(--surface-1)]" />
      ))}
      {extra > 0 && (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-semibold bg-[var(--surface-3)] text-[var(--text-secondary)] ring-2 ring-[var(--surface-1)]">
          +{extra}
        </span>
      )}
    </div>
  );
};

export const ProgressBar: React.FC<{
  value: number;
  tone?: 'blue' | 'success' | 'warning' | 'danger';
  heightClass?: string;
  label?: string;
}> = ({ value, tone = 'blue', heightClass = 'h-1.5', label }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const fill =
    tone === 'success'
      ? 'bg-[#17A879]'
      : tone === 'warning'
      ? 'bg-[#D88A17]'
      : tone === 'danger'
      ? 'bg-[#D95870]'
      : 'bg-[#4F7CFF]';
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || `${pct}% progress`}
      className={`w-full rounded-full bg-[var(--surface-3)] overflow-hidden ${heightClass}`}
    >
      <div className={`h-full rounded-full transition-all duration-300 ${fill}`} style={{ width: `${pct}%` }} />
    </div>
  );
};

export const ProgressRing: React.FC<{
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ value, size = 84, strokeWidth = 8, label }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label || `${pct}% complete`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#4F7CFF"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 320ms ease' }}
        />
      </svg>
      <span className="absolute text-sm font-bold text-[var(--text-primary)]">{pct}%</span>
    </div>
  );
};

export interface DataTableColumn<T> {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  selectedKey,
  emptyState,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  emptyState?: React.ReactNode;
}) {
  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {columns.map((col) => (
              <th key={col.key} className={`px-4 py-3 whitespace-nowrap ${col.className || ''}`}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.map((row) => {
            const key = getRowKey(row);
            const isSelected = selectedKey === key;
            return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors ${
                  onRowClick ? 'cursor-pointer hover:bg-[var(--surface-hover)]' : ''
                } ${isSelected ? 'bg-[#4F7CFF]/10' : ''}`}
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-3 align-middle ${col.className || ''}`}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
