import React, { useState } from 'react';
import type { Meta } from '@storybook/react';
import {
  Home01, Home02,
  User01, Users01,
  Settings01, Settings02,
  SearchLg,
  Bell01, Bell02,
  Mail01,
  Plus, Minus, XClose, Check,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Edit01, Edit02,
  Trash01,
  Upload01, Download01,
  File01, Folder,
  Lock01, Eye, EyeOff,
  AlertCircle, CheckCircle, InfoCircle,
  Copy01, Link01,
  ArrowLeft, ArrowRight,
  DotsVertical,
  BarChart01, PieChart01,
  Globe01, Calendar, Clock,
  Zap, Star01, Heart,
  Share01,
  FilterLines,
} from '@untitledui/icons';
import type { FC } from 'react';

const meta: Meta = {
  title: 'Foundation/Icons',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── Icon data ─────────────────────────────────────────────────────────────────

const iconGroups: { label: string; icons: { name: string; component: FC<{ className?: string }> }[] }[] = [
  {
    label: 'Navigation',
    icons: [
      { name: 'Home01', component: Home01 },
      { name: 'Home02', component: Home02 },
      { name: 'ChevronDown', component: ChevronDown },
      { name: 'ChevronUp', component: ChevronUp },
      { name: 'ChevronLeft', component: ChevronLeft },
      { name: 'ChevronRight', component: ChevronRight },
      { name: 'ArrowLeft', component: ArrowLeft },
      { name: 'ArrowRight', component: ArrowRight },
      { name: 'FilterLines', component: FilterLines },
    ],
  },
  {
    label: 'Actions',
    icons: [
      { name: 'Plus', component: Plus },
      { name: 'Minus', component: Minus },
      { name: 'XClose', component: XClose },
      { name: 'Check', component: Check },
      { name: 'Edit01', component: Edit01 },
      { name: 'Edit02', component: Edit02 },
      { name: 'Trash01', component: Trash01 },
      { name: 'Copy01', component: Copy01 },
      { name: 'Share01', component: Share01 },
      { name: 'DotsVertical', component: DotsVertical },
    ],
  },
  {
    label: 'Communication',
    icons: [
      { name: 'Bell01', component: Bell01 },
      { name: 'Bell02', component: Bell02 },
      { name: 'Mail01', component: Mail01 },
      { name: 'Link01', component: Link01 },
    ],
  },
  {
    label: 'Users',
    icons: [
      { name: 'User01', component: User01 },
      { name: 'Users01', component: Users01 },
    ],
  },
  {
    label: 'Files & Data',
    icons: [
      { name: 'File01', component: File01 },
      { name: 'Folder', component: Folder },
      { name: 'Upload01', component: Upload01 },
      { name: 'Download01', component: Download01 },
      { name: 'BarChart01', component: BarChart01 },
      { name: 'PieChart01', component: PieChart01 },
    ],
  },
  {
    label: 'Security & Auth',
    icons: [
      { name: 'Lock01', component: Lock01 },
      { name: 'Eye', component: Eye },
      { name: 'EyeOff', component: EyeOff },
      { name: 'SearchLg', component: SearchLg },
    ],
  },
  {
    label: 'Status & Feedback',
    icons: [
      { name: 'AlertCircle', component: AlertCircle },
      { name: 'CheckCircle', component: CheckCircle },
      { name: 'InfoCircle', component: InfoCircle },
      { name: 'Zap', component: Zap },
      { name: 'Star01', component: Star01 },
      { name: 'Heart', component: Heart },
    ],
  },
  {
    label: 'Settings & System',
    icons: [
      { name: 'Settings01', component: Settings01 },
      { name: 'Settings02', component: Settings02 },
      { name: 'Globe01', component: Globe01 },
      { name: 'Calendar', component: Calendar },
      { name: 'Clock', component: Clock },
    ],
  },
];

// ─── Icon tile ──────────────────────────────────────────────────────────────────

const IconTile = ({
  name,
  component: Icon,
  size,
  color,
}: {
  name: string;
  component: FC<{ className?: string }>;
  size: number;
  color: string;
}) => (
  <div
    title={name}
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 8,
      padding: '16px 12px',
      border: '1px solid var(--color-border-secondary)',
      borderRadius: 8,
      minWidth: 80,
      background: 'var(--color-bg-primary)',
      cursor: 'default',
    }}
  >
    <Icon
      className="shrink-0"
      style={{ width: size, height: size, color, strokeWidth: '2px' } as React.CSSProperties}
    />
    <span
      style={{
        fontSize: 10,
        color: 'var(--color-text-tertiary)',
        fontFamily: 'monospace',
        textAlign: 'center',
        lineHeight: 1.3,
        wordBreak: 'break-word',
        maxWidth: 72,
      }}
    >
      {name}
    </span>
  </div>
);

// ─── Stories ──────────────────────────────────────────────────────────────────

export const AllIcons = {
  name: 'All Icons',
  render: () => {
    const [size, setSize] = useState(20);
    const [color, setColor] = useState('var(--color-fg-brand-primary)');

    return (
      <div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 32, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500 }}>
              Size:
            </span>
            {[16, 20, 24].map((s) => (
              <button
                key={s}
                onClick={() => setSize(s)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: `1px solid ${size === s ? 'var(--color-border-brand)' : 'var(--color-border-primary)'}`,
                  background: size === s ? 'var(--color-bg-brand-primary)' : 'var(--color-bg-primary)',
                  color: size === s ? 'var(--color-text-brand-primary)' : 'var(--color-text-secondary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {s}px
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500 }}>
              Color:
            </span>
            {[
              { label: 'Secondary', value: 'var(--color-fg-secondary)' },
              { label: 'Brand', value: 'var(--color-fg-brand-primary)' },
              { label: 'Tertiary', value: 'var(--color-fg-tertiary)' },
            ].map(({ label, value }) => (
              <button
                key={label}
                onClick={() => setColor(value)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: `1px solid ${color === value ? 'var(--color-border-brand)' : 'var(--color-border-primary)'}`,
                  background: color === value ? 'var(--color-bg-brand-primary)' : 'var(--color-bg-primary)',
                  color: color === value ? 'var(--color-text-brand-primary)' : 'var(--color-text-secondary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {iconGroups.map(({ label, icons }) => (
          <div key={label} style={{ marginBottom: 32 }}>
            <h3
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--color-text-tertiary)',
                marginBottom: 12,
              }}
            >
              {label}
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {icons.map(({ name, component }) => (
                <IconTile key={name} name={name} component={component} size={size} color={color} />
              ))}
            </div>
          </div>
        ))}

        <p
          style={{
            marginTop: 16,
            fontSize: 12,
            color: 'var(--color-text-tertiary)',
            lineHeight: 1.6,
          }}
        >
          This is a curated subset. The full{' '}
          <code style={{ fontFamily: 'monospace' }}>@untitledui/icons</code> package contains 1,180+
          icons. Import by name: <code style={{ fontFamily: 'monospace' }}>{'import { Home01 } from "@untitledui/icons"'}</code>
        </p>
      </div>
    );
  },
};

export const UsageExample = {
  name: 'Usage',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 12 }}>
          Sizing via className
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {[
            { label: 'size-3 (12px)', className: 'size-3' },
            { label: 'size-4 (16px)', className: 'size-4' },
            { label: 'size-5 (20px)', className: 'size-5' },
            { label: 'size-6 (24px)', className: 'size-6' },
            { label: 'size-8 (32px)', className: 'size-8' },
          ].map(({ label, className }) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <Home01 className={`${className} text-fg-brand-primary`} />
              <span style={{ fontSize: 10, color: 'var(--color-text-tertiary)', fontFamily: 'monospace' }}>
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 12 }}>
          Colour via currentColor / text-* utilities
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {[
            { label: 'text-fg-primary', className: 'text-fg-primary' },
            { label: 'text-fg-secondary', className: 'text-fg-secondary' },
            { label: 'text-fg-tertiary', className: 'text-fg-tertiary' },
            { label: 'text-fg-brand-primary', className: 'text-fg-brand-primary' },
            { label: 'text-fg-error-primary', className: 'text-fg-error-primary' },
            { label: 'text-fg-success-primary', className: 'text-fg-success-primary' },
          ].map(({ label, className }) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <Bell01 className={`size-6 ${className}`} />
              <span style={{ fontSize: 9, color: 'var(--color-text-tertiary)', fontFamily: 'monospace', maxWidth: 80, textAlign: 'center', lineHeight: 1.3 }}>
                {className}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  ),
};
