import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { RadioGroup, RadioButton } from './radio-group';

const meta: Meta<typeof RadioGroup> = {
  title: 'Components/Inputs/Radio Group',
  component: RadioGroup,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof RadioGroup>;

export const Default: Story = {
  render: () => (
    <RadioGroup defaultValue="monthly" aria-label="Billing frequency">
      <RadioButton value="monthly" label="Monthly" />
      <RadioButton value="yearly" label="Yearly" />
      <RadioButton value="once" label="One-time purchase" />
    </RadioGroup>
  ),
};

export const WithHints: Story = {
  render: () => (
    <RadioGroup defaultValue="team" aria-label="Plan type">
      <RadioButton value="personal" label="Personal" hint="For individual use only" />
      <RadioButton value="team" label="Team" hint="Up to 10 members, shared workspace" />
      <RadioButton value="enterprise" label="Enterprise" hint="Unlimited members, SSO, audit log" />
    </RadioGroup>
  ),
};

export const MediumSize: Story = {
  render: () => (
    <RadioGroup defaultValue="monthly" size="md" aria-label="Billing frequency">
      <RadioButton value="monthly" label="Monthly billing" hint="Billed every month" />
      <RadioButton value="yearly" label="Yearly billing" hint="Save 20% vs monthly" />
    </RadioGroup>
  ),
};

export const WithDisabled: Story = {
  render: () => (
    <RadioGroup defaultValue="monthly" aria-label="Billing frequency">
      <RadioButton value="monthly" label="Monthly" />
      <RadioButton value="yearly" label="Yearly" />
      <RadioButton value="lifetime" label="Lifetime (unavailable)" isDisabled />
    </RadioGroup>
  ),
};
