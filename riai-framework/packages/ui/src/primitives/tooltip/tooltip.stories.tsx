import React from 'react';
import type { Meta } from '@storybook/react';
import { Tooltip, TooltipTrigger } from './tooltip';

const meta: Meta = {
  title: 'Components/Overlay/Tooltip',
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;

const TriggerBtn = ({ children }: { children: React.ReactNode }) => (
  <TooltipTrigger
    style={{
      padding: '8px 16px',
      border: '1px solid var(--color-border-primary)',
      borderRadius: 8,
      background: 'var(--color-bg-primary)',
      color: 'var(--color-text-primary)',
      fontSize: 14,
      fontWeight: 500,
      cursor: 'pointer',
    }}
  >
    {children}
  </TooltipTrigger>
);

export const Default = {
  render: () => (
    <Tooltip title="This is a tooltip">
      <TriggerBtn>Hover me</TriggerBtn>
    </Tooltip>
  ),
};

export const WithDescription = {
  render: () => (
    <Tooltip title="Save document" description="Ctrl + S · Auto-saves every 30 seconds">
      <TriggerBtn>With description</TriggerBtn>
    </Tooltip>
  ),
};

export const WithArrow = {
  render: () => (
    <Tooltip title="Arrow tooltip" arrow>
      <TriggerBtn>With arrow</TriggerBtn>
    </Tooltip>
  ),
};

export const Placements = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, auto)',
        gap: 16,
        placeItems: 'center',
        padding: 60,
      }}
    >
      {(
        [
          ['top start', null],
          ['top', null],
          ['top end', null],
          ['start', null],
          [null, null],
          ['end', null],
          ['bottom start', null],
          ['bottom', null],
          ['bottom end', null],
        ] as const
      ).map(([placement], i) =>
        placement ? (
          <Tooltip key={i} title={placement} placement={placement}>
            <TriggerBtn>{placement}</TriggerBtn>
          </Tooltip>
        ) : (
          <span key={i} />
        ),
      )}
    </div>
  ),
};

export const NoDelay = {
  render: () => (
    <Tooltip title="Appears immediately" delay={0}>
      <TriggerBtn>No delay</TriggerBtn>
    </Tooltip>
  ),
};
