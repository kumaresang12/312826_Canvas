import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { GuestErrorBoundary } from './GuestErrorBoundary';

/** Toggle-able child: click button to trigger / clear the thrown error. */
const ToggleError: React.FC = () => {
  const [shouldThrow, setShouldThrow] = useState(false);
  if (shouldThrow) throw new Error('Plugin render error!');
  return (
    <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <p style={{ marginBottom: 12 }}>Plugin is rendering fine.</p>
      <button
        onClick={() => setShouldThrow(true)}
        style={{ padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
      >
        Throw an error
      </button>
    </div>
  );
};

const meta: Meta<typeof GuestErrorBoundary> = {
  title: 'Error States/Plugin Error Boundary',
  component: GuestErrorBoundary,
  parameters: { layout: 'padded' },
  args: { pluginId: 'demo-plugin' },
};

export default meta;
type Story = StoryObj<typeof GuestErrorBoundary>;

export const Healthy: Story = {
  name: 'Healthy plugin (no error)',
  args: {
    children: (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        Plugin content renders normally.
      </div>
    ),
  },
};

export const WithError: Story = {
  name: 'Plugin error state (static)',
  render: (args) => {
    const Broken = () => {
      throw new Error('Simulated plugin crash');
    };
    return (
      <GuestErrorBoundary {...args}>
        <Broken />
      </GuestErrorBoundary>
    );
  },
};

export const Interactive: Story = {
  name: 'Interactive — throw and recover',
  render: (args) => (
    <GuestErrorBoundary {...args}>
      <ToggleError />
    </GuestErrorBoundary>
  ),
};
