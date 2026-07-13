import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { DefaultErrorPage } from './ErrorBoundary';
import type { ErrorPageProps } from './ErrorBoundary';

const meta: Meta<typeof DefaultErrorPage> = {
  title: 'Error States/App Error Page',
  component: DefaultErrorPage,
  parameters: { layout: 'fullscreen' },
  args: {
    error: new Error('Something went wrong in the application.'),
    reset: () => alert('Reset clicked'),
  },
};

export default meta;
type Story = StoryObj<typeof DefaultErrorPage>;

export const Default: Story = {
  name: 'Default error page',
};

export const LongMessage: Story = {
  name: 'Long error message (dev mode)',
  args: {
    error: new Error(
      'TypeError: Cannot read properties of undefined (reading "map")\n' +
        '    at PluginList (plugin-list.tsx:42:18)\n' +
        '    at renderWithHooks (react-dom.development.js:16305:18)',
    ),
  },
};

/** Show what a host app's custom error page looks like wired into the boundary. */
const CustomErrorPage: React.FC<ErrorPageProps> = ({ reset }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      gap: 16,
      fontFamily: 'system-ui, sans-serif',
    }}
  >
    <span style={{ fontSize: 64 }}>🛸</span>
    <h1 style={{ margin: 0, fontSize: 24 }}>Houston, we have a problem.</h1>
    <button onClick={reset} style={{ padding: '8px 20px', borderRadius: 8, cursor: 'pointer' }}>
      Retry
    </button>
  </div>
);

export const CustomOverride: Story = {
  name: 'Custom override (via componentOverrideRegistry)',
  render: (args) => <CustomErrorPage {...args} />,
};
