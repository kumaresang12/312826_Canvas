// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useIdleSessionManager, DEFAULT_IDLE_TIMEOUT_MS } from './useIdleSessionManager';

describe('DEFAULT_IDLE_TIMEOUT_MS', () => {
  it('is 30 minutes', () => {
    expect(DEFAULT_IDLE_TIMEOUT_MS).toBe(30 * 60 * 1000);
  });
});

describe('useIdleSessionManager', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does not call onTimeout when not authenticated', () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useIdleSessionManager({ isAuthenticated: false, onTimeout, timeoutMs: 1000 }),
    );
    act(() => { vi.advanceTimersByTime(5000); });
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('calls onTimeout after the timeout elapses when authenticated', () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useIdleSessionManager({ isAuthenticated: true, onTimeout, timeoutMs: 1000 }),
    );
    act(() => { vi.advanceTimersByTime(1500); });
    expect(onTimeout).toHaveBeenCalledOnce();
  });

  it('does not timeout before the threshold', () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useIdleSessionManager({ isAuthenticated: true, onTimeout, timeoutMs: 1000 }),
    );
    act(() => { vi.advanceTimersByTime(900); });
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('resets the timer when user activity is detected', () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useIdleSessionManager({ isAuthenticated: true, onTimeout, timeoutMs: 1000 }),
    );
    act(() => { vi.advanceTimersByTime(600); });
    act(() => { window.dispatchEvent(new MouseEvent('mousedown')); });
    act(() => { vi.advanceTimersByTime(700); }); // 700 after reset — under threshold
    expect(onTimeout).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(400); }); // now past the 1000ms reset
    expect(onTimeout).toHaveBeenCalledOnce();
  });

  it('resets on keydown events', () => {
    const onTimeout = vi.fn();
    renderHook(() =>
      useIdleSessionManager({ isAuthenticated: true, onTimeout, timeoutMs: 1000 }),
    );
    act(() => { vi.advanceTimersByTime(800); });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown')); });
    act(() => { vi.advanceTimersByTime(800); });
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('cleans up listeners on unmount', () => {
    const onTimeout = vi.fn();
    const { unmount } = renderHook(() =>
      useIdleSessionManager({ isAuthenticated: true, onTimeout, timeoutMs: 1000 }),
    );
    unmount();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('uses the latest onTimeout callback without re-subscribing', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(
      ({ cb }) => useIdleSessionManager({ isAuthenticated: true, onTimeout: cb, timeoutMs: 1000 }),
      { initialProps: { cb: first } },
    );
    rerender({ cb: second });
    act(() => { vi.advanceTimersByTime(1500); });
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });
});
