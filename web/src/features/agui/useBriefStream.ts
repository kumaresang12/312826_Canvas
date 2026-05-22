/**
 * useBriefStream — React hook that drives a BriefStreamAgent and surfaces
 * the rolling brief state + raw event log for rendering.
 *
 * Wraps @ag-ui/client's subscriber callbacks. The SDK applies JSON-Patch
 * deltas to `agent.state` for us — we just snapshot it into React state
 * whenever the SDK tells us state changed.
 */

import { useCallback, useMemo, useRef, useState } from 'react';

import type { State } from '@ag-ui/client';

import { umpAuthHeaders } from '../../api/ump-api';
import { BriefStreamAgent } from './briefStreamAgent';
import { EMPTY_BRIEF, type AGUIEventLogEntry, type BriefState } from './types';

interface UseBriefStreamArgs {
  /** Absolute or relative URL of UMP's /v1/briefs:stream endpoint. */
  url: string;
  /** Authoring project id — forms the AG-UI threadId. */
  projectId: string;
  /** UMP tenant slug — sent as the X-Tenant-ID header on every run. */
  tenantId: string;
}

interface UseBriefStreamReturn {
  brief: BriefState;
  events: AGUIEventLogEntry[];
  isRunning: boolean;
  error: string | null;
  run: (prompt: string) => Promise<void>;
  reset: () => void;
}

function summariseEvent(type: string, payload: unknown): string {
  switch (type) {
    case 'RUN_STARTED':
      return 'agent run started';
    case 'STATE_SNAPSHOT':
      return 'received initial brief skeleton';
    case 'STATE_DELTA': {
      const ops = (payload as { delta?: Array<{ path?: string }> } | undefined)?.delta ?? [];
      const fields = ops.map((op) => (op.path ?? '').replace(/^\//, '')).filter(Boolean);
      return `delta -> ${fields.join(', ') || '(no fields)'}`;
    }
    case 'RUN_FINISHED':
      return 'agent run finished';
    case 'RUN_ERROR':
      return `error: ${(payload as { message?: string })?.message ?? 'unknown'}`;
    default:
      return type.toLowerCase().replace(/_/g, ' ');
  }
}

function projectState(state: State | undefined): BriefState {
  if (!state || typeof state !== 'object') return EMPTY_BRIEF;
  const s = state as Partial<BriefState>;
  return {
    ...EMPTY_BRIEF,
    ...s,
    audienceOptions: s.audienceOptions ?? [],
    competitorRefs: s.competitorRefs ?? [],
    channels: s.channels ?? [],
    kpiSuggestions: s.kpiSuggestions ?? [],
  };
}

export function useBriefStream({
  url,
  projectId,
  tenantId,
}: UseBriefStreamArgs): UseBriefStreamReturn {
  const [brief, setBrief] = useState<BriefState>(EMPTY_BRIEF);
  const [events, setEvents] = useState<AGUIEventLogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agentRef = useRef<BriefStreamAgent | null>(null);
  const seqRef = useRef(0);

  const appendEvent = useCallback((type: string, payload: unknown) => {
    seqRef.current += 1;
    setEvents((prev) => [
      ...prev,
      {
        id: `${seqRef.current}`,
        type,
        timestamp: Date.now(),
        summary: summariseEvent(type, payload),
      },
    ]);
  }, []);

  const reset = useCallback(() => {
    setBrief(EMPTY_BRIEF);
    setEvents([]);
    setError(null);
    seqRef.current = 0;
  }, []);

  const run = useCallback(
    async (prompt: string) => {
      reset();
      setIsRunning(true);

      // One agent per run — keeps abort + thread state simple. (We can
      // hoist this if we ever do multi-turn brief authoring.)
      const agent = new BriefStreamAgent({
        url,
        threadId: projectId,
        projectId,
        prompt,
        headers: { 'X-Tenant-ID': tenantId, ...umpAuthHeaders() },
      });
      agentRef.current = agent;

      try {
        await agent.runAgent(
          { forwardedProps: { prompt } },
          {
            onRunStartedEvent: ({ event }) => appendEvent('RUN_STARTED', event),
            onStateSnapshotEvent: ({ event, state }) => {
              appendEvent('STATE_SNAPSHOT', event);
              setBrief(projectState(state));
            },
            onStateDeltaEvent: ({ event, state }) => {
              appendEvent('STATE_DELTA', event);
              setBrief(projectState(state));
            },
            onRunFinishedEvent: ({ event }) => appendEvent('RUN_FINISHED', event),
            onRunErrorEvent: ({ event }) => {
              appendEvent('RUN_ERROR', event);
              setError(event.message);
            },
          },
        );
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        appendEvent('RUN_ERROR', { message });
      } finally {
        setIsRunning(false);
      }
    },
    [appendEvent, projectId, reset, url],
  );

  return useMemo(
    () => ({ brief, events, isRunning, error, run, reset }),
    [brief, events, isRunning, error, run, reset],
  );
}
