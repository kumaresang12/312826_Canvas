/**
 * NotFoundPage unit tests.
 *
 * Covers:
 *  - Renders "404" heading and "Page not found" text
 *  - Displays the pathname when provided
 *  - Falls back to a generic message when no pathname given
 *  - "Back to home" link uses the default homeHref
 *  - Custom homeHref is applied to the link
 *  - Defers to a componentOverrideRegistry 'NotFoundPage' override
 */

import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NotFoundPage } from './NotFoundPage';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

afterEach(() => {
  componentOverrideRegistry.unregisterPlugin('test');
});

describe('NotFoundPage', () => {
  it('renders 404 heading and page-not-found text', () => {
    render(<NotFoundPage />);
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });

  it('shows the pathname in the error message', () => {
    render(<NotFoundPage pathname="/missing/route" />);
    expect(screen.getByText('/missing/route')).toBeInTheDocument();
  });

  it('shows a generic message when no pathname is provided', () => {
    render(<NotFoundPage />);
    expect(screen.getByText(/doesn't exist or has moved/i)).toBeInTheDocument();
  });

  it('links back to "/" by default', () => {
    render(<NotFoundPage />);
    expect(screen.getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/');
  });

  it('uses a custom homeHref when provided', () => {
    render(<NotFoundPage homeHref="/dashboard" />);
    expect(screen.getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/dashboard');
  });

  it('renders the NotFoundPage override when one is registered', () => {
    const Custom: React.FC<{ pathname?: string }> = ({ pathname }) => (
      <div>custom 404 for {pathname}</div>
    );
    componentOverrideRegistry.register('NotFoundPage', Custom as never, 'test');
    render(<NotFoundPage pathname="/foo" />);
    expect(screen.getByText('custom 404 for /foo')).toBeInTheDocument();
    expect(screen.queryByText('404')).not.toBeInTheDocument();
  });
});
