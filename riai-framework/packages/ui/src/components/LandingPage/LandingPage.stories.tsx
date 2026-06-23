import type { Meta, StoryObj } from '@storybook/react';
import { LandingPage } from './LandingPage';
import { HeaderBar } from '../shell-frame/HeaderBar';

const meta: Meta<typeof LandingPage> = {
  title: 'Components/LandingPage',
  component: LandingPage,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Full-screen splash / login page. Dumb presentational component — zero auth/router deps. Wire up `onLogin` and pass branding props. For auth-aware usage see `@riai/canvas-shell` `CanvasLandingPage`.',
      },
    },
  },
  args: {
    appName: 'Canvas',
    onLogin: () => alert('Login clicked'),
  },
  argTypes: {
    onLogin: { action: 'login clicked' },
    onDismissSessionExpired: { action: 'session expired dismissed' },
  },
};

export default meta;
type Story = StoryObj<typeof LandingPage>;

export const Default: Story = {
  name: 'Default (Canvas)',
};

export const WithHeader: Story = {
  name: 'With header bar (no actions)',
  args: {
    header: (
      <HeaderBar
        left={
          <strong style={{ fontSize: 14, color: 'var(--color-text-primary)' }}>
            Canvas
          </strong>
        }
      />
    ),
  },
};

export const UMPStyle: Story = {
  name: 'UMP',
  args: {
    appName: 'UMP',
    heroSubtitle: 'Unified Management Platform',
    heroBadgeText: 'ENTERPRISE',
    cardTitle: 'Sign In',
    copyrightText: '© 2026 Accenture. All rights reserved.',
  },
};

export const RIAIStyle: Story = {
  name: 'Reinvention AI',
  args: {
    appName: 'Reinvention AI',
    heroTitle: 'Reinvention',
    heroSubtitle: 'Reinvent Smarter with AI',
    heroBadgeText: 'AI-DRIVEN',
    cardTitle: 'Get Started with AI',
    loginButtonText: 'Login with SSO',
    supportHref: 'mailto:riai.demo.support@accenture.com?subject=Reinvention.ai%20support',
    copyrightText: '© 2026 Accenture. All rights reserved.',
  },
};

export const WithSupportLink: Story = {
  name: 'With support link',
  args: {
    supportHref: 'mailto:it-support@example.com',
    copyrightText: '© 2026 Example Corp.',
  },
};

export const Loading: Story = {
  name: 'Loading (login in progress)',
  args: {
    isLoading: true,
  },
};

export const SessionExpired: Story = {
  name: 'Session expired banner',
  args: {
    sessionExpired: true,
  },
};
