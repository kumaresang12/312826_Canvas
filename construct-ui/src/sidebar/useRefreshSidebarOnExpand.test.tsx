/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRefreshSidebarOnExpand } from './useRefreshSidebarOnExpand';

function Probe({
  refresh,
}: {
  refresh: {
    chats: () => Promise<void>;
    projects: () => Promise<void>;
    archived: () => Promise<void>;
  };
}) {
  useRefreshSidebarOnExpand(refresh);
  return null;
}

describe('useRefreshSidebarOnExpand', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('refreshes only when the sidebar class goes from collapsed to expanded', async () => {
    const aside = document.createElement('aside');
    aside.className = 'canvas-sidebar canvas-sidebar--collapsed';
    document.body.appendChild(aside);

    const refresh = {
      chats: vi.fn(async () => undefined),
      projects: vi.fn(async () => undefined),
      archived: vi.fn(async () => undefined),
    };

    render(React.createElement(Probe, { refresh }));
    await act(async () => {
      vi.runOnlyPendingTimers();
    });

    expect(refresh.chats).not.toHaveBeenCalled();

    await act(async () => {
      aside.classList.remove('canvas-sidebar--collapsed');
    });

    expect(refresh.chats).toHaveBeenCalledTimes(1);
    expect(refresh.projects).toHaveBeenCalledTimes(1);
    expect(refresh.archived).toHaveBeenCalledTimes(1);

    await act(async () => {
      aside.classList.add('canvas-sidebar--collapsed');
    });
    expect(refresh.chats).toHaveBeenCalledTimes(1);

    await act(async () => {
      aside.classList.remove('canvas-sidebar--collapsed');
    });
    expect(refresh.chats).toHaveBeenCalledTimes(2);
  });
});
