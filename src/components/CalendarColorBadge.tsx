import React from 'react';

interface CalendarColorBadgeProps {
  color: string;
  label?: string;
  size?: 'sm' | 'md';
  dimmed?: boolean;
}

/**
 * High-contrast circular color badge rendered inside ListItem's avatarPrimaryContent
 * so users immediately recognize which Google Calendar each event belongs to
 * on the additive 600x600 Meta Ray-Ban Display.
 */
export const CalendarColorBadge: React.FC<CalendarColorBadgeProps> = ({
  color,
  label,
  size = 'md',
  dimmed = false,
}) => {
  const initial = label ? label.trim().charAt(0).toUpperCase() : '';
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        borderRadius: '9999px',
        background: `radial-gradient(circle at 30% 30%, ${color}EE, ${color}88)`,
        border: `2px solid ${color}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: dimmed ? 0.35 : 1,
        boxShadow: dimmed ? 'none' : `0 0 12px ${color}66`,
        color: '#0B0F14',
        fontWeight: 700,
        fontSize: size === 'sm' ? '14px' : '18px',
        lineHeight: 1,
        userSelect: 'none',
      }}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
};
