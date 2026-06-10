/**
 * ErrorBoundary + DefaultErrorPage unit tests.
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
import { ErrorBoundary, DefaultErrorPage } from './ErrorBoundary';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

const TEST_ERROR = new Error('boom');

const AlwaysThrows: React.FC = () => {
  throw TEST_ERROR;
};

afterEach(() => {
  componentOverrideRegistry.unregisterPlugin('test');
});

// ── DefaultErrorPage ─────────────────────────────────────────────────────────

describe('DefaultErrorPage', () => {
  it('renders heading, message, and action buttons', () => {
    render(<DefaultErrorPage error={TEST_ERROR} reset={() => {}} />);
    expect(screen.getByRole('heading', { name: /something went wrong/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /back to home/i })).toBeInTheDocument();
  });

  it('calls reset when "Try again" is clicked', () => {
    let called = false;
    render(<DefaultErrorPage error={TEST_ERROR} reset={() => { called = true; }} />);
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(called).toBe(true);
  });

  it('renders the override when one is registered', () => {
    const CustomErrorPage: React.FC<{ error: Error; reset: () => void }> = () => (
      <div>custom error page</div>
    );
    componentOverrideRegistry.register('ErrorPage', CustomErrorPage as never, 'test');
    render(<DefaultErrorPage error={TEST_ERROR} reset={() => {}} />);
    expect(screen.getByText('custom error page')).toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
  });
});

// ── ErrorBoundary ────────────────────────────────────────────────────────────

describe('ErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary fallback={DefaultErrorPage}>
        <div>all good</div>
      </ErrorBoundary>,
    );
    expect(screen.getByText('all good')).toBeInTheDocument();
  });

  it('catches a child render error and shows the fallback', () => {
    const consoleError = console.error;
    console.error = () => {};

    render(
      <ErrorBoundary fallback={DefaultErrorPage}>
        <AlwaysThrows />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('heading', { name: /something went wrong/i })).toBeInTheDocument();
    console.error = consoleError;
  });

  it('resets and re-renders children after clicking "Try again"', () => {
    const consoleError = console.error;
    console.error = () => {};

    // Render with throwing child to put boundary into error state
    const { rerender } = render(
      <ErrorBoundary fallback={DefaultErrorPage}>
        <AlwaysThrows />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('heading', { name: /something went wrong/i })).toBeInTheDocument();

    // Swap to safe children before clicking reset so boundary shows them on recovery
    rerender(
      <ErrorBoundary fallback={DefaultErrorPage}>
        <div>recovered</div>
      </ErrorBoundary>,
    );

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText('recovered')).toBeInTheDocument();

    console.error = consoleError;
  });
});
