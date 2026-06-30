import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, it, expect } from 'vitest';
import pluginModule from './index';

describe('hello-world-plugin module shape', () => {
  it('has the correct plugin id', () => {
    expect(pluginModule.id).toBe('hello-world-plugin');
  });

  it('declares a route manifest', () => {
    expect(pluginModule.routeManifest).toBeDefined();
  });

  it('route manifest has the correct guestId', () => {
    expect(pluginModule.routeManifest?.guestId).toBe('hello-world');
  });

  it('route manifest has the correct basePath', () => {
    expect(pluginModule.routeManifest?.basePath).toBe('/hello');
  });

  it('contributes exactly one route', () => {
    expect(pluginModule.routeManifest?.routes).toHaveLength(1);
  });

  it('route has a navLabel', () => {
    expect(pluginModule.routeManifest?.routes[0].navLabel).toBe('Hello World');
  });

  it('route has a navIcon', () => {
    expect(pluginModule.routeManifest?.routes[0].navIcon).toBeTruthy();
  });

  it('overrides the HelloWorld component', () => {
    expect(pluginModule.componentOverrides?.HelloWorld).toBeDefined();
    expect(typeof pluginModule.componentOverrides?.HelloWorld).toBe('function');
  });

  it('declares theme tokens including --riai-primary', () => {
    expect(pluginModule.themeTokens?.['--riai-primary']).toBeTruthy();
  });

  it('onLoad does not throw', () => {
    expect(() => pluginModule.onLoad?.()).not.toThrow();
  });

  it('onUnload does not throw', () => {
    expect(() => pluginModule.onUnload?.()).not.toThrow();
  });
});

describe('OverriddenHelloWorld', () => {
  const HelloWorldOverride = pluginModule.componentOverrides!
    .HelloWorld as React.FC<{ message?: string }>;

  it('renders without crashing', () => {
    const { container } = render(<HelloWorldOverride />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders with a default message', () => {
    render(<HelloWorldOverride />);
    expect(screen.getByText(/hello from the plugin override/i)).toBeInTheDocument();
  });

  it('renders a custom message', () => {
    render(<HelloWorldOverride message="Custom test message" />);
    expect(screen.getByText(/custom test message/i)).toBeInTheDocument();
  });
});

describe('HelloWorldPage', () => {
  const HelloWorldPage = pluginModule.routeManifest!.routes[0].component;

  it('renders without crashing', () => {
    const { container } = render(<HelloWorldPage />);
    expect(container.firstChild).toBeTruthy();
  });

  it('renders the page heading', () => {
    render(<HelloWorldPage />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
});
