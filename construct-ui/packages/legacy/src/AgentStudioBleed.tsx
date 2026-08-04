import React, { useLayoutEffect, useRef } from 'react';
import { useLegacyChromeContext } from '@/contexts/LegacyChromeContext';

type ScrollportPrev = {
  overflow: string;
  overflowY: string;
  position: string;
};

function findShellScrollport(from: HTMLElement): HTMLElement | null {
  let parent: HTMLElement | null = from.parentElement;
  while (parent && parent !== document.body) {
    if (parent.dataset.agentStudioScrollport === '1') return parent;
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Pins Agent Studio to the shell content slot so only the form column scrolls.
 *
 * Canvas shell `contentChrome: 'page'` wraps the outlet in `overflowY: auto` and
 * `PageLayout.standard` adds a height-less `.canvas-page` wrapper. A plain
 * `height: 100%` + inner absolute fill collapses to 0px against that wrapper.
 *
 * New shell: absolute-fill against the scrollport (position:relative + overflow
 * locked). Legacy Layout: cancel main padding for full-bleed (no web/ edit).
 */
export const AgentStudioBleed: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { hideLegacyChrome } = useLegacyChromeContext();
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!hideLegacyChrome) return;
    const node = rootRef.current;
    if (!node) return;

    const scrollport = findShellScrollport(node);
    if (!scrollport) return;

    const prev: ScrollportPrev = {
      overflow: scrollport.style.overflow,
      overflowY: scrollport.style.overflowY,
      position: scrollport.style.position,
    };

    scrollport.dataset.agentStudioScrollport = '1';
    scrollport.style.overflow = 'hidden';
    scrollport.style.overflowY = 'hidden';
    if (getComputedStyle(scrollport).position === 'static') {
      scrollport.style.position = 'relative';
    }

    return () => {
      scrollport.style.overflow = prev.overflow;
      scrollport.style.overflowY = prev.overflowY;
      scrollport.style.position = prev.position;
      delete scrollport.dataset.agentStudioScrollport;
    };
  }, [hideLegacyChrome]);

  if (!hideLegacyChrome) {
    return (
      <div
        data-testid="legacy-agent-studio-bleed"
        style={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          height: 'calc(100% + 2 * var(--spacing-xl, 1.25rem))',
          width: 'calc(100% + 64px)',
          margin: 'calc(-1 * var(--spacing-xl, 1.25rem)) -32px',
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-testid="legacy-agent-studio-bleed"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      {children}
    </div>
  );
};
