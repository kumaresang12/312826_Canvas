import React from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

export interface HelloWorldProps {
  message?: string;
  /** Override the accent border colour for per-guest theming */
  accentColor?: string;
}

/**
 * Skeleton "Hello World" component.
 *
 * Intentionally simple — its main purpose is to demonstrate two things:
 *  1. A shared @riai/canvas-ui component that plugins can consume
 *  2. A component that can be replaced via ComponentOverrideRegistry
 *     (guests with their own design language swap this out — see docs/design-language.md)
 *
 * At render time this checks the registry for an override. If a plugin has
 * registered one, that version is rendered instead — transparently, everywhere
 * <HelloWorld> is used (shell pages, other plugins, etc.). The override is
 * registered by the shell's PluginRegistry when a plugin loads.
 */
export const HelloWorld: React.FC<HelloWorldProps> = (props) => {
  const Override = componentOverrideRegistry.resolve('HelloWorld') as React.ComponentType<HelloWorldProps> | null;
  if (Override) return <Override {...props} />;

  const { message = 'Hello from @riai/canvas-ui', accentColor } = props;
  return (
  <div
    style={{
      display: 'inline-block',
      padding: '16px 20px',
      border: `1px solid ${accentColor ?? 'var(--riai-divider, #e0e0e0)'}`,
      borderRadius: '8px',
      background: 'var(--riai-surface, #ffffff)',
    }}
  >
    <p
      style={{
        margin: 0,
        color: 'var(--riai-text-primary, #1a1a1a)',
        fontFamily: 'inherit',
        fontSize: '14px',
        lineHeight: 1.5,
      }}
    >
      {message}
    </p>
  </div>
  );
};
