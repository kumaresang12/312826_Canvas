import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@riai/canvas-contracts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@riai/canvas-contracts')>();
  return {
    ...actual,
    useAuth: vi.fn(() => ({
      user: { email: 'test@example.com', name: 'Test User', groups: ['canvas:admin'] },
      isAuthenticated: true,
      state: 'loaded' as const,
      logout: vi.fn(),
    })),
    useFeatureFlag: vi.fn(() => false),
  };
});

vi.mock('@riai/canvas-ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@riai/canvas-ui')>();
  return {
    ...actual,
    useToast: vi.fn(() => ({
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
      show: vi.fn(),
      dismiss: vi.fn(),
    })),
  };
});

import pluginModule from './index';

describe('kitchen-sink-plugin module shape', () => {
  it('has the correct plugin id', () => {
    expect(pluginModule.id).toBe('kitchen-sink-plugin');
  });

  it('declares exactly 4 routes', () => {
    expect(pluginModule.routeManifest?.routes).toHaveLength(4);
  });

  it('has a bypassLayout route at /showcase/standalone', () => {
    const route = pluginModule.routeManifest?.routes.find((r) => r.bypassLayout);
    expect(route).toBeDefined();
    expect(route?.path).toBe('/showcase/standalone');
  });

  it('has a requiredGroups route at /showcase/admin', () => {
    const route = pluginModule.routeManifest?.routes.find(
      (r) => r.requiredGroups?.includes('canvas:admin'),
    );
    expect(route).toBeDefined();
    expect(route?.path).toBe('/showcase/admin');
  });

  it('has a nav-hidden route at /support (no navLabel)', () => {
    const route = pluginModule.routeManifest?.routes.find((r) => r.path === '/support');
    expect(route).toBeDefined();
    expect(route?.navLabel).toBeUndefined();
  });

  it('has no componentOverrides', () => {
    expect(pluginModule.componentOverrides).toBeUndefined();
  });

  it('has no themeTokens', () => {
    expect(pluginModule.themeTokens).toBeUndefined();
  });

  it('onLoad does not throw', () => {
    expect(() => pluginModule.onLoad?.()).not.toThrow();
  });

  it('onUnload does not throw', () => {
    expect(() => pluginModule.onUnload?.()).not.toThrow();
  });
});

describe('StandalonePage', () => {
  const StandalonePage = pluginModule.routeManifest!.routes.find((r) => r.bypassLayout)!.component;

  it('renders without crashing', () => {
    const { container } = render(<StandalonePage />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders the "Standalone Page" heading', () => {
    render(<StandalonePage />);
    expect(screen.getByRole('heading', { name: /standalone page/i })).toBeInTheDocument();
  });

  it('renders the back button', () => {
    render(<StandalonePage />);
    expect(screen.getByRole('button', { name: /back/i })).toBeInTheDocument();
  });
});

describe('SupportPage', () => {
  const SupportPage = pluginModule.routeManifest!.routes.find((r) => r.path === '/support')!
    .component;

  it('renders without crashing', () => {
    const { container } = render(<SupportPage />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders the Support heading', () => {
    render(<SupportPage />);
    expect(screen.getByRole('heading', { name: /support/i })).toBeInTheDocument();
  });
});

describe('ShowcasePage', () => {
  const ShowcasePage = pluginModule.routeManifest!.routes.find(
    (r) => r.path === '/showcase',
  )!.component;

  it('renders without crashing with mocked auth and toast', () => {
    const { container } = render(<ShowcasePage />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders the Contract Showcase heading', () => {
    render(<ShowcasePage />);
    expect(screen.getByRole('heading', { name: /contract showcase/i })).toBeInTheDocument();
  });

  it('shows the authenticated user email', () => {
    render(<ShowcasePage />);
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
  });
});

describe('AdminPage', () => {
  const AdminPage = pluginModule.routeManifest!.routes.find(
    (r) => r.path === '/showcase/admin',
  )!.component;

  it('renders without crashing', () => {
    const { container } = render(<AdminPage />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders the Admin Area heading', () => {
    render(<AdminPage />);
    expect(screen.getByRole('heading', { name: /admin area/i })).toBeInTheDocument();
  });
});
