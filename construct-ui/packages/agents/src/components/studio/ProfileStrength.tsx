import React from 'react';

export type ProfileStrengthProps = {
  percent: number;
};

export const ProfileStrength: React.FC<ProfileStrengthProps> = ({ percent }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '12px 14px',
        border: '1px solid var(--color-border-brand, rgba(70, 175, 184, 0.35))',
        borderRadius: 12,
        background:
          'var(--gradient-profile-strength, linear-gradient(135deg, #eef9f7 0%, #f8f6e8 100%))',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--color-fg-brand-primary, #46afb8)',
        }}
      >
        Profile strength
      </span>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Profile strength"
        style={{
          height: 6,
          borderRadius: 99,
          background: 'var(--color-bg-primary_alt, rgba(255, 255, 255, 0.85))',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${clamped}%`,
            minWidth: 4,
            height: '100%',
            borderRadius: 99,
            background: 'var(--gradient-linear-01, linear-gradient(90deg, #46afb8 0%, #d9a439 100%))',
          }}
        />
      </div>
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--color-fg-brand-primary, #46afb8)',
        }}
      >
        {clamped}% complete
      </span>
    </div>
  );
};
