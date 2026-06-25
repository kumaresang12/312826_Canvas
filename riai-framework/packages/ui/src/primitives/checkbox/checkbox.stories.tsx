import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Checkbox } from './checkbox';

const meta: Meta<typeof Checkbox> = {
  title: 'Components/Inputs/Checkbox',
  component: Checkbox,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Accept terms and conditions',
  },
};

export default meta;
type Story = StoryObj<typeof Checkbox>;

export const Default: Story = {};

export const Checked: Story = {
  args: { defaultSelected: true },
};

export const WithHint: Story = {
  args: {
    label: 'Marketing emails',
    hint: 'Receive product news and promotional offers',
  },
};

export const Indeterminate: Story = {
  args: {
    label: 'Select all items',
    isIndeterminate: true,
  },
};

export const Disabled: Story = {
  args: { isDisabled: true },
};

export const DisabledChecked: Story = {
  args: { isDisabled: true, defaultSelected: true },
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Checkbox size="sm" label="Small (default)" hint="Size sm — default" />
      <Checkbox size="md" label="Medium" hint="Size md — slightly larger hit area" />
    </div>
  ),
};

export const Group: Story = {
  name: 'Checkbox group',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Checkbox label="Notify by email" defaultSelected />
      <Checkbox label="Notify by SMS" />
      <Checkbox label="Notify in-app" defaultSelected />
      <Checkbox label="Weekly digest" isDisabled />
    </div>
  ),
};
