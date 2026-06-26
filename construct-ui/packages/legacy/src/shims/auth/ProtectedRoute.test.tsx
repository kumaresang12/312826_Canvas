/**
 * Co-located test for the legacy ProtectedRoute shim (seed test that also validates the
 * construct-ui jsdom + React Testing Library + react-router setup). The shim gates on the
 * shell's auth: render children when authenticated, redirect to the login landing ('/')
 * when not, render nothing while loading.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// The shim depends only on @riai/canvas-contracts' useAuth — mock it.
const useAuthMock = vi.fn();
vi.mock('@riai/canvas-contracts', () => ({ useAuth: () => useAuthMock() }));

import { ProtectedRoute } from './ProtectedRoute';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>login-landing</div>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute>
              <div>secret-content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('legacy ProtectedRoute shim', () => {
  beforeEach(() => useAuthMock.mockReset());

  it('renders children when authenticated', () => {
    useAuthMock.mockReturnValue({ isAuthenticated: true, state: 'loaded' });
    renderAt('/secret');
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });

  it('redirects to the login landing when unauthenticated', () => {
    useAuthMock.mockReturnValue({ isAuthenticated: false, state: 'loaded' });
    renderAt('/secret');
    expect(screen.queryByText('secret-content')).toBeNull();
    expect(screen.getByText('login-landing')).toBeInTheDocument();
  });

  it('renders nothing while auth is still loading', () => {
    useAuthMock.mockReturnValue({ isAuthenticated: false, state: 'loading' });
    renderAt('/secret');
    expect(screen.queryByText('secret-content')).toBeNull();
    expect(screen.queryByText('login-landing')).toBeNull();
  });
});
