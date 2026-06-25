import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Toggle } from './toggle';

const meta: Meta<typeof Toggle> = {
  title: 'Components/Inputs/Toggle',
  component: Toggle,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Email notifications',
  },
};

export default meta;
type Story = StoryObj<typeof Toggle>;

export const Default: Story = {};

export const On: Story = {
  args: { defaultSelected: true },
};

export const WithHint: Story = {
  args: {
    label: 'Dark mode',
    hint: 'Switch to dark theme across all surfaces',
    defaultSelected: true,
  },
};

export const Disabled: Story = {
  args: { isDisabled: true },
};

export const DisabledOn: Story = {
  args: { label: 'Always on (locked)', isDisabled: true, defaultSelected: true },
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Toggle size="sm" label="Small (default)" />
      <Toggle size="md" label="Medium" />
    </div>
  ),
};

export const SlimVariant: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Toggle size="sm" slim label="Small slim" />
      <Toggle size="md" slim label="Medium slim" />
      <Toggle size="sm" slim defaultSelected label="Small slim (on)" />
      <Toggle size="md" slim defaultSelected label="Medium slim (on)" />
    </div>
  ),
};

export const Group: Story = {
  name: 'Toggle group',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Toggle label="Email notifications" defaultSelected hint="Critical alerts and weekly digest" />
      <Toggle label="SMS alerts" hint="For urgent incidents only" />
      <Toggle label="In-app banners" defaultSelected />
      <Toggle label="Marketing emails" isDisabled hint="Requires account verification" />
    </div>
  ),
};
