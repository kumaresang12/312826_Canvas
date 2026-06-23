import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { emitCanvasEvent, useOn } from '@riai/canvas-contracts';

describe('canvas event bus', () => {
  it('emitCanvasEvent dispatches a CustomEvent with the namespaced key', () => {
    const listener = vi.fn();
    window.addEventListener('canvas:auth:required', listener);
    emitCanvasEvent('auth:required');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toBeInstanceOf(CustomEvent);
    window.removeEventListener('canvas:auth:required', listener);
  });

  it('useOn receives the payload and cleans up on unmount', () => {
    const handler = vi.fn();
    const Probe = () => {
      useOn('auth:required', handler);
      return null;
    };
    const { unmount } = render(<Probe />);
    act(() => {
      window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    });
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();
    act(() => {
      window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
