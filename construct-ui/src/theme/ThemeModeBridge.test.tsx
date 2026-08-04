/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGACY_MODE_KEY, SHELL_MODE_KEY } from './alignThemeModeStorage';

const shell = vi.hoisted(() => ({
  mode: 'light' as 'light' | 'dark',
  setMode: vi.fn((next: 'light' | 'dark') => {
    shell.mode = next;
  }),
}));

const legacy = vi.hoisted(() => ({
  mode: 'light' as 'light' | 'dark',
  setMode: vi.fn((next: 'light' | 'dark') => {
    legacy.mode = next;
  }),
}));

vi.mock('@riai/canvas-ui', () => ({
  useTheme: () => ({ mode: shell.mode, setMode: shell.setMode }),
}));

vi.mock('@/theme', () => ({
  useTheme: () => ({ mode: legacy.mode, setMode: legacy.setMode }),
}));

import { ThemeModeBridge } from './ThemeModeBridge';

function remount() {
  const view = render(<ThemeModeBridge />);
  view.rerender(<ThemeModeBridge />);
  return view;
}

describe('ThemeModeBridge', () => {
  beforeEach(() => {
    localStorage.clear();
    shell.mode = 'light';
    legacy.mode = 'light';
    shell.setMode.mockClear();
    legacy.setMode.mockClear();
    shell.setMode.mockImplementation((next: 'light' | 'dark') => {
      shell.mode = next;
    });
    legacy.setMode.mockImplementation((next: 'light' | 'dark') => {
      legacy.mode = next;
    });
  });

  it('on mount pushes shell mode onto legacy when they differ', () => {
    shell.mode = 'dark';
    legacy.mode = 'light';

    render(<ThemeModeBridge />);

    expect(legacy.setMode).toHaveBeenCalledWith('dark');
    expect(localStorage.getItem(SHELL_MODE_KEY)).toBe('dark');
    expect(localStorage.getItem(LEGACY_MODE_KEY)).toBe('dark');
  });

  it('mirrors shell toggle to legacy', () => {
    const view = render(<ThemeModeBridge />);

    act(() => {
      shell.mode = 'dark';
    });
    view.rerender(<ThemeModeBridge />);

    expect(legacy.setMode).toHaveBeenCalledWith('dark');
    expect(localStorage.getItem(LEGACY_MODE_KEY)).toBe('dark');
  });

  it('mirrors legacy toggle to shell', () => {
    const view = render(<ThemeModeBridge />);

    act(() => {
      legacy.mode = 'dark';
    });
    view.rerender(<ThemeModeBridge />);

    expect(shell.setMode).toHaveBeenCalledWith('dark');
    expect(localStorage.getItem(SHELL_MODE_KEY)).toBe('dark');
  });

  it('persists matching modes on mount without calling setters', () => {
    remount();
    expect(shell.setMode).not.toHaveBeenCalled();
    expect(legacy.setMode).not.toHaveBeenCalled();
    expect(localStorage.getItem(SHELL_MODE_KEY)).toBe('light');
    expect(localStorage.getItem(LEGACY_MODE_KEY)).toBe('light');
  });
});
