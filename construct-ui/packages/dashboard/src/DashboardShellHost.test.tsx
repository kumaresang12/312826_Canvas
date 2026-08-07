import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DashboardShellHost } from './DashboardShellHost';

describe('DashboardShellHost', () => {
  it('renders a height-bounded scroll host for dashboard content', () => {
    render(
      <DashboardShellHost>
        <span>dashboard body</span>
      </DashboardShellHost>,
    );

    const host = document.querySelector('[data-dashboard-shell-host]');
    expect(host).toBeTruthy();
    expect(screen.getByText('dashboard body')).toBeTruthy();

    const style = (host as HTMLElement).style;
    expect(style.height).toBe('100%');
    expect(style.minHeight).toBe('0');
    expect(style.overflow).toBe('auto');
  });
});
