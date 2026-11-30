import React from 'react';

export const AnixMark: React.FC<{ size?: number; showWordmark?: boolean; className?: string }> = ({
  size = 28,
  showWordmark = true,
  className = '',
}) => (
  <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <span
      className="inline-flex items-center justify-center rounded-lg font-display font-extrabold text-white shrink-0 shadow-sm"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.5),
        background: 'linear-gradient(135deg, #4F7CFF 0%, #7C63F6 100%)',
      }}
    >
      W
    </span>
    {showWordmark && (
      <span className="font-display font-bold tracking-tight text-sm text-[var(--text-primary)] whitespace-nowrap">
        WorkNexus
      </span>
    )}
  </div>
);
