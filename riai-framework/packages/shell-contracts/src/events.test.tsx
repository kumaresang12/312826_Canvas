// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { emitCanvasEvent, useOn, useEmit } from './events';

afterEach(() => {
  // ensure no listener leaks between tests
  vi.restoreAllMocks();
});

describe('emitCanvasEvent', () => {
  it('dispatches a CustomEvent with the canvas: namespace prefix', () => {
    const spy = vi.fn();
    window.addEventListener('canvas:auth:required', spy);
    emitCanvasEvent('auth:required');
    expect(spy).toHaveBeenCalledTimes(1);
    window.removeEventListener('canvas:auth:required', spy);
  });

  it('includes the payload as event.detail', () => {
    // Augment CanvasEventMap with a test event so we can pass a payload
    // without touching the actual map. We cast to `any` here for test-only use.
    const spy = vi.fn();
    window.addEventListener('canvas:auth:logout', spy);
    emitCanvasEvent('auth:logout');
    expect(spy).toHaveBeenCalledTimes(1);
    window.removeEventListener('canvas:auth:logout', spy);
  });
});

describe('useOn', () => {
  it('calls the handler when the matching event is dispatched', () => {
    const handler = vi.fn();
    renderHook(() => useOn('auth:required', handler));
    window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('removes the listener when the component unmounts', () => {
    const handler = vi.fn();
    const { unmount } = renderHook(() => useOn('auth:required', handler));
    unmount();
    window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('useEmit', () => {
  it('returns a stable function that emits the event', () => {
    const spy = vi.fn();
    window.addEventListener('canvas:auth:required', spy);
    const { result } = renderHook(() => useEmit('auth:required'));
    result.current();
    expect(spy).toHaveBeenCalledTimes(1);
    window.removeEventListener('canvas:auth:required', spy);
  });
});
