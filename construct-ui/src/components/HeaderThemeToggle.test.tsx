import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const setMode = vi.fn();

vi.mock('@riai/canvas-ui', () => ({
  useTheme: () => ({ mode: 'light' as const, setMode }),
}));

vi.mock('@untitledui/icons', () => ({
  Moon01: (props: { 'aria-hidden'?: string }) => (
    <svg data-testid="moon-icon" aria-hidden={props['aria-hidden']} />
  ),
  Sun: (props: { 'aria-hidden'?: string }) => (
    <svg data-testid="sun-icon" aria-hidden={props['aria-hidden']} />
  ),
}));

import { HeaderThemeToggle } from './HeaderThemeToggle';

describe('HeaderThemeToggle', () => {
  beforeEach(() => {
    setMode.mockClear();
  });

  it('shows moon in light mode and toggles to dark', () => {
    render(<HeaderThemeToggle />);

    const btn = screen.getByRole('button', { name: /toggle dark mode/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('moon-icon')).toBeInTheDocument();

    fireEvent.click(btn);
    expect(setMode).toHaveBeenCalledWith('dark');
  });
});
