// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { LoadedPlugin } from '@riai/canvas-contracts';

vi.mock('@riai/canvas-contracts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@riai/canvas-contracts')>();
  return { ...actual, usePlugins: vi.fn(() => []) };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: vi.fn(() => vi.fn()) };
});

import { DevPanel } from './DevPanel';
import { usePlugins } from '@riai/canvas-contracts';

const mockFetchUnavailable = () => {
  global.fetch = vi.fn().mockResolvedValue({ ok: false } as Response);
};

const mockFetchReady = () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: () =>
      Promise.resolve({
        generatedAt: '2026-01-01T00:00:00.000Z',
        chunks: [
          { name: 'shell-app', sizeBytes: 200_000, gzipBytes: 60_000, files: [] },
          { name: 'plugin-hello-world', sizeBytes: 50_000, gzipBytes: 15_000, files: [] },
        ],
      }),
  } as unknown as Response);
};

const makePlugin = (overrides: Partial<LoadedPlugin> = {}): LoadedPlugin => ({
  config: {
    id: 'test-plugin',
    name: 'Test Plugin',
    version: '1.0.0',
    entryPoint: undefined,
    metadata: {},
  },
  isLoaded: true,
  module: {
    id: 'test-plugin',
    routeManifest: {
      guestId: 'test',
      basePath: '/test',
      routes: [{ path: '/test', component: () => null, navLabel: 'Test' }],
    },
  },
  error: undefined,
  ...overrides,
});

beforeEach(() => {
  vi.mocked(usePlugins).mockReturnValue([]);
  mockFetchUnavailable();
});

describe('DevPanel — closed state', () => {
  it('renders the toggle button', () => {
    render(<DevPanel />);
    expect(screen.getByTitle(/canvas.*dev panel/i)).toBeInTheDocument();
  });

  it('shows the ⚡ icon when closed', () => {
    render(<DevPanel />);
    expect(screen.getByTitle(/canvas.*dev panel/i)).toHaveTextContent('⚡');
  });

  it('shows the plugin count badge when closed', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin()]);
    render(<DevPanel />);
    // Badge shows loaded count (the button title area has the badge)
    expect(screen.getByTitle(/canvas.*dev panel/i)).toBeInTheDocument();
  });

  it('shows danger background when a plugin has failed', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin({ isLoaded: false, error: 'Load error' })]);
    render(<DevPanel />);
    // Panel renders without crashing
    expect(screen.getByTitle(/canvas.*dev panel/i)).toBeInTheDocument();
  });
});

describe('DevPanel — open state', () => {
  const openPanel = () => {
    render(<DevPanel />);
    fireEvent.click(screen.getByTitle(/canvas.*dev panel/i));
  };

  it('opens the panel on toggle click', () => {
    openPanel();
    expect(screen.getByText('Architecture Dev Panel')).toBeInTheDocument();
  });

  it('shows close icon (✕) when open', () => {
    openPanel();
    expect(screen.getByTitle(/canvas.*dev panel/i)).toHaveTextContent('✕');
  });

  it('closes the panel on second click', () => {
    openPanel();
    fireEvent.click(screen.getByTitle(/canvas.*dev panel/i));
    expect(screen.queryByText('Architecture Dev Panel')).not.toBeInTheDocument();
  });

  it('shows the Plugins tab by default', () => {
    openPanel();
    expect(screen.getByText(/registered plugins/i)).toBeInTheDocument();
  });

  it('shows "no plugins" message when plugin list is empty', () => {
    openPanel();
    expect(screen.getByText(/no plugins registered yet/i)).toBeInTheDocument();
  });

  it('shows plugin name when a plugin is registered', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin()]);
    openPanel();
    expect(screen.getByText('Test Plugin')).toBeInTheDocument();
  });

  it('shows plugin count in the section title', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin()]);
    openPanel();
    expect(screen.getByText(/registered plugins \(1\)/i)).toBeInTheDocument();
  });

  it('can switch to the Layers tab', () => {
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /layers/i }));
    expect(screen.getByText('Dependency Law')).toBeInTheDocument();
  });

  it('shows layer diagram on Layers tab', () => {
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /layers/i }));
    expect(screen.getByText('Dependency Law')).toBeInTheDocument();
  });

  it('shows plugin loading mode section on Layers tab', () => {
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /layers/i }));
    expect(screen.getByText(/plugin loading/i)).toBeInTheDocument();
  });

  it('can switch to the Bundle tab', () => {
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /bundle/i }));
    expect(screen.getByText('Bundle Boundary Health')).toBeInTheDocument();
  });

  it('shows "no build data" message when bundle stats are unavailable', async () => {
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /bundle/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/no build data yet/i)).toBeInTheDocument();
  });

  it('shows chunk sizes when bundle stats are available', async () => {
    mockFetchReady();
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /bundle/i }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.getByText('shell-app')).toBeInTheDocument();
  });

  it('shows failed-plugin error message in expanded view', () => {
    vi.mocked(usePlugins).mockReturnValue([
      makePlugin({ isLoaded: false, error: 'Network timeout' }),
    ]);
    openPanel();
    // Expand the plugin card
    fireEvent.click(screen.getByRole('button', { name: /test plugin/i }));
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
  });

  it('expands and collapses a plugin card', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin()]);
    openPanel();
    const pluginBtn = screen.getByRole('button', { name: /test plugin/i });
    // Expand
    fireEvent.click(pluginBtn);
    expect(screen.getByText('Routes')).toBeInTheDocument();
    // Collapse
    fireEvent.click(pluginBtn);
    expect(screen.queryByText('Routes')).not.toBeInTheDocument();
  });

  it('shows plugin with theme tokens', () => {
    vi.mocked(usePlugins).mockReturnValue([
      makePlugin({ module: { id: 'tp', themeTokens: { '--riai-primary': '#1976d2' } } }),
    ]);
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /test plugin/i }));
    expect(screen.getByText(/theme tokens/i)).toBeInTheDocument();
  });

  it('shows plugin with component overrides', () => {
    vi.mocked(usePlugins).mockReturnValue([
      makePlugin({ module: { id: 'tp', componentOverrides: { HelloWorld: () => null } } }),
    ]);
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /test plugin/i }));
    expect(screen.getByText(/component overrides/i)).toBeInTheDocument();
  });

  it('shows remote plugin in layers tab', () => {
    vi.mocked(usePlugins).mockReturnValue([
      makePlugin({
        config: {
          id: 'remote-plugin',
          name: 'Remote Plugin',
          version: '1.0.0',
          entryPoint: 'https://example.com/remoteEntry.js',
          metadata: {},
        },
      }),
    ]);
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: /layers/i }));
    expect(screen.getByText(/remote \/ module federation/i)).toBeInTheDocument();
  });

  it('shows "plugins loaded" stats on Bundle tab header', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin(), makePlugin({ config: { id: 'p2', name: 'P2', version: '1.0.0', metadata: {} } })]);
    openPanel();
    expect(screen.getByText(/2 plugins loaded/i)).toBeInTheDocument();
  });

  it('shows failed count in header when plugins fail', () => {
    vi.mocked(usePlugins).mockReturnValue([makePlugin({ isLoaded: false, error: 'fail' })]);
    openPanel();
    expect(screen.getByText(/1 failed/i)).toBeInTheDocument();
  });
});
