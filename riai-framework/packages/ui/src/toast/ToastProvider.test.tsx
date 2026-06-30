import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ToastProvider, useToast } from './ToastProvider';

const ToastTrigger: React.FC = () => {
  const toast = useToast();
  return (
    <div>
      <button onClick={() => toast.success('Saved!')}>success</button>
      <button onClick={() => toast.error('Failed!')}>error</button>
      <button onClick={() => toast.info('Heads up')}>info</button>
      <button onClick={() => toast.warning('Careful')}>warning</button>
    </div>
  );
};

describe('ToastProvider', () => {
  it('renders children', () => {
    render(
      <ToastProvider>
        <span>content</span>
      </ToastProvider>,
    );
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('shows a success toast when triggered', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'success' }));
    expect(screen.getByText('Saved!')).toBeInTheDocument();
  });

  it('shows an error toast', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'error' }));
    expect(screen.getByText('Failed!')).toBeInTheDocument();
  });

  it('shows an info toast', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'info' }));
    expect(screen.getByText('Heads up')).toBeInTheDocument();
  });

  it('shows a warning toast', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'warning' }));
    expect(screen.getByText('Careful')).toBeInTheDocument();
  });

  it('dismisses a toast when the ✕ button is clicked', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider duration={0}>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'success' }));
    expect(screen.getByText('Saved!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Saved!')).not.toBeInTheDocument();
  });

  it('auto-dismisses a toast after the configured duration', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider duration={500}>
        <ToastTrigger />
      </ToastProvider>,
    );
    act(() => { screen.getByRole('button', { name: 'info' }).click(); });
    expect(screen.getByText('Heads up')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.queryByText('Heads up')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('useToast throws when called outside a ToastProvider', () => {
    const ThrowsComponent = () => { useToast(); return null; };
    expect(() => render(<ThrowsComponent />)).toThrow(/ToastProvider/);
  });

  it('can show multiple toasts simultaneously', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider duration={0}>
        <ToastTrigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'success' }));
    await user.click(screen.getByRole('button', { name: 'error' }));
    expect(screen.getByText('Saved!')).toBeInTheDocument();
    expect(screen.getByText('Failed!')).toBeInTheDocument();
  });
});
