/**
 * GuestErrorBoundary unit tests.
 *
 * Note on React 18 error boundary testing: React 18 concurrent mode "replays"
 * a throwing component once before committing the error boundary state. A
 * module-level shouldThrow flag would be false on the replay, bypassing the
 * boundary. We use AlwaysThrows (unconditional) + rerender-with-safe-children
 * for the reset test instead.
 */

import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GuestErrorBoundary } from './GuestErrorBoundary';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

const AlwaysThrows: React.FC = () => {
  throw new Error('plugin exploded');
};

afterEach(() => {
  componentOverrideRegistry.unregisterPlugin('test');
});

describe('GuestErrorBoundary', () => {
  it('renders children normally when no error occurs', () => {
    render(
      <GuestErrorBoundary pluginId="my-plugin">
        <div>plugin content</div>
      </GuestErrorBoundary>,
    );
    expect(screen.getByText('plugin content')).toBeInTheDocument();
  });

  it('catches a render error and shows the default plugin error UI', () => {
    const consoleError = console.error;
    console.error = () => {};

    render(
      <GuestErrorBoundary pluginId="my-plugin">
        <AlwaysThrows />
      </GuestErrorBoundary>,
    );

    expect(screen.getByRole('heading', { name: /plugin error/i })).toBeInTheDocument();
    console.error = consoleError;
  });

  it('shows the plugin id in the error message', () => {
    const consoleError = console.error;
    console.error = () => {};

    render(
      <GuestErrorBoundary pluginId="my-plugin">
        <AlwaysThrows />
      </GuestErrorBoundary>,
    );

    expect(screen.getByText(/my-plugin/)).toBeInTheDocument();
    console.error = consoleError;
  });

  it('resets and re-renders children after "Try again"', () => {
    const consoleError = console.error;
    console.error = () => {};

    // Render with throwing child to put boundary into error state
    const { rerender } = render(
      <GuestErrorBoundary pluginId="my-plugin">
        <AlwaysThrows />
      </GuestErrorBoundary>,
    );

    expect(screen.getByRole('heading', { name: /plugin error/i })).toBeInTheDocument();

    // Swap to safe children before clicking reset so boundary shows them on recovery
    rerender(
      <GuestErrorBoundary pluginId="my-plugin">
        <div>plugin recovered</div>
      </GuestErrorBoundary>,
    );

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText('plugin recovered')).toBeInTheDocument();

    console.error = consoleError;
  });

  it('uses a registered PluginErrorPage override', () => {
    const consoleError = console.error;
    console.error = () => {};

    const CustomPage: React.FC<{ pluginId: string }> = ({ pluginId }) => (
      <div>custom error for {pluginId}</div>
    );
    componentOverrideRegistry.register('PluginErrorPage', CustomPage as never, 'test');

    render(
      <GuestErrorBoundary pluginId="overridden-plugin">
        <AlwaysThrows />
      </GuestErrorBoundary>,
    );

    expect(screen.getByText(/custom error for overridden-plugin/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /plugin error/i })).not.toBeInTheDocument();

    console.error = consoleError;
  });
});
