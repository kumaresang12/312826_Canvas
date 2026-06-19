import React from 'react';
import type { Preview } from '@storybook/react';
import { ThemeProvider } from '../src/theme';

// Load the design tokens + reset so all components get the right CSS variables.
// ThemeProvider sets data-theme on <html> and injects styles.css automatically.
const preview: Preview = {
  decorators: [
    (Story) => (
      <ThemeProvider initialTenant="default" initialMode="light">
        <div style={{ padding: '2rem', minHeight: '100vh', background: 'var(--color-bg-default)' }}>
          <Story />
        </div>
      </ThemeProvider>
    ),
  ],
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Switch between light and dark mode',
      defaultValue: 'light',
      toolbar: {
        icon: 'circlehollow',
        items: ['light', 'dark'],
        showName: true,
      },
    },
  },
  parameters: {
    backgrounds: { disable: true },
    layout: 'fullscreen',
  },
};

export default preview;
