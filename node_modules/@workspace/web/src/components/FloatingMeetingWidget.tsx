import React from 'react';
import { Maximize2, PhoneOff, Video, Radio } from 'lucide-react';

interface FloatingMeetingWidgetProps {
  meeting: any;
  currentUser: any;
  onExpand: () => void;
  onLeave: () => void;
}

export const FloatingMeetingWidget: React.FC<FloatingMeetingWidgetProps> = ({
  meeting,
  currentUser,
  onExpand,
  onLeave,
}) => {
  if (!meeting) return null;

  const initials = (currentUser?.fullName || 'U')
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="fixed bottom-5 right-5 z-50 w-72 rounded-2xl overflow-hidden select-none animate-spring-in"
      style={{
        background: 'rgba(15, 23, 37, 0.94)',
        border: '1px solid rgba(79, 124, 255, 0.35)',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65), 0 0 24px rgba(79, 124, 255, 0.18)',
        backdropFilter: 'blur(18px)',
      }}
    >
      {/* Top Bar */}
      <div
        className="px-3.5 py-2.5 flex items-center justify-between"
        style={{ background: 'var(--surface-1)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2 truncate">
          <span className="status-dot status-online shrink-0" />
          <span className="text-xs font-bold truncate max-w-[155px]" style={{ color: 'var(--text-primary)' }}>
            {meeting.title}
          </span>
        </div>

        <button
          onClick={onExpand}
          className="btn btn-ghost btn-icon-sm"
          title="Expand to Full Meeting"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mini Stage */}
      <div
        className="relative aspect-video flex flex-col items-center justify-center p-4"
        style={{ background: 'radial-gradient(circle at 50% 35%, rgba(79,124,255,0.16), #070A0F 75%)' }}
      >
        <div className="relative">
          <div
            className="w-12 h-12 rounded-full p-0.5"
            style={{ background: 'linear-gradient(135deg, #4F7CFF, #17A879)' }}
          >
            <div
              className="w-full h-full rounded-full flex items-center justify-center text-sm font-bold"
              style={{ background: 'var(--surface-1)', color: 'var(--text-primary)' }}
            >
              {initials}
            </div>
          </div>
          <span
            className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center"
            style={{ background: '#17A879', border: '2px solid #070A0F' }}
          >
            <Radio className="w-2 h-2 text-white" />
          </span>
        </div>

        <span
          className="text-[11px] font-medium mt-2.5 truncate max-w-[200px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          {currentUser?.fullName} · Active Huddle
        </span>

        {/* Audio Visualizer */}
        <div className="flex items-center gap-1 mt-2 h-4">
          {[8, 14, 6, 12, 9].map((h, i) => (
            <span
              key={i}
              className="w-1 rounded-full animate-pulse"
              style={{
                height: h,
                background: '#17A879',
                animationDelay: `${i * 120}ms`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Footer Controls */}
      <div
        className="p-2.5 flex items-center justify-between"
        style={{ background: 'var(--surface-1)', borderTop: '1px solid var(--border)' }}
      >
        <button onClick={onExpand} className="btn btn-primary btn-sm">
          <Video className="w-3.5 h-3.5" />
          <span>Expand View</span>
        </button>

        <button
          onClick={onLeave}
          className="btn btn-danger btn-icon"
          title="Leave Meeting"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
