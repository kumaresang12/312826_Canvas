import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NotFoundPage } from './NotFoundPage';

const meta: Meta<typeof NotFoundPage> = {
  title: 'Error States/Not Found',
  component: NotFoundPage,
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof NotFoundPage>;

export const Default: Story = {
  name: 'Default (no pathname)',
};

export const WithPathname: Story = {
  name: 'With pathname',
  args: {
    pathname: '/projects/123/unknown-tab',
  },
};

export const CustomHomeHref: Story = {
  name: 'Custom home link',
  args: {
    pathname: '/settings/advanced',
    homeHref: '/dashboard',
  },
};
