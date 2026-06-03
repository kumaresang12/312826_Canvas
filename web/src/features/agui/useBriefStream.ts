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

import { setUmpTenantId, umpStreamHeaders } from '../../api/ump-api';
import { reauthIfSessionMissing } from '../../api/umpReauth';
import { applyPatchOps, type JsonPatchOp } from './applyPatchOps';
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

// Narrow shapes for the AG-UI SDK events. The `@ag-ui/client` package
// doesn't expose `snapshot` / `delta` on its TypeScript event types yet,
// so we declare the shape we actually receive once here. Lets the
// subscriber callbacks below use a single cast instead of scattering
// `as unknown as { ... }` across two callsites. (Sergio review on PR
// #486.) When the SDK starts typing these fields, delete these aliases
// and use the SDK types directly.
interface StateSnapshotRaw {
  snapshot?: Record<string, unknown>;
}
interface StateDeltaRaw {
  delta?: JsonPatchOp[];
}

// applyPatchOps + JsonPatchOp moved to ./applyPatchOps so they can be
// unit-tested without pulling Keycloak/runtime config through this hook.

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
  // The @ag-ui/client SDK calls subscribers BEFORE applying STATE_SNAPSHOT
  // (replace `agent.state` with `event.snapshot`) or STATE_DELTA (JSON-Patch
  // on top of `agent.state`). That means the `state` parameter in our
  // callbacks is the *previous* state — empty on the very first snapshot —
  // not what the server just sent. To get the right value into React state
  // we keep our own rolling snapshot driven by `event.snapshot` /
  // `event.delta` directly and ignore the SDK's `state` argument.
  const briefStateRef = useRef<Record<string, unknown>>({});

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
    briefStateRef.current = {};
  }, []);

  const run = useCallback(
    async (prompt: string) => {
      reset();
      setIsRunning(true);

      // RIAI-5824: a dead BFF session would otherwise surface as an opaque
      // stream RUN_ERROR with no path to recovery. Probe first; if the session
      // is gone, re-auth (the prompt is preserved in the page's return_to URL,
      // so the stream restarts after sign-in). Only redirects when re-login can
      // actually help — a valid-session failure falls through to the real run.
      if (await reauthIfSessionMissing()) {
        setIsRunning(false);
        return;
      }

      // Publish this run's tenant slug to the shared ump-api module so
      // the post-stream REST calls (getBrief, patchBrief, submitBrief)
      // resolve the same row. Previously the stream sent `tenantId` but
      // REST helpers hardcoded `being-global` — multi-tenant briefs 404'd
      // on the first PATCH after streaming completed.
      setUmpTenantId(tenantId);

      // One agent per run — keeps abort + thread state simple. (We can
      // hoist this if we ever do multi-turn brief authoring.)
      const agent = new BriefStreamAgent({
        url,
        threadId: projectId,
        projectId,
        prompt,
        headers: umpStreamHeaders(),
      });
      agentRef.current = agent;

      try {
        await agent.runAgent(
          { forwardedProps: { prompt } },
          {
            onRunStartedEvent: ({ event }) => appendEvent('RUN_STARTED', event),
            onStateSnapshotEvent: ({ event }) => {
              appendEvent('STATE_SNAPSHOT', event);
              const snapshot = (event as unknown as StateSnapshotRaw).snapshot;
              if (snapshot && typeof snapshot === 'object') {
                briefStateRef.current = snapshot;
                setBrief(projectState(snapshot as State));
              }
            },
            onStateDeltaEvent: ({ event }) => {
              appendEvent('STATE_DELTA', event);
              const delta = (event as unknown as StateDeltaRaw).delta;
              if (!Array.isArray(delta)) return;
              const next = applyPatchOps(briefStateRef.current, delta);
              briefStateRef.current = next;
              setBrief(projectState(next as State));
            },
            onRunFinishedEvent: ({ event }) => appendEvent('RUN_FINISHED', event),
            onRunErrorEvent: ({ event }) => {
              appendEvent('RUN_ERROR', event);
              setError(event.message);
            },
          },
        );
      } catch (e) {
        // A mid-stream 401 (session expired during the run) throws here.
        // Recover via the same probe-then-reauth path; only surface the error
        // banner when re-login won't help (valid session, real failure).
        if (await reauthIfSessionMissing()) {
          return;
        }
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        appendEvent('RUN_ERROR', { message });
      } finally {
        setIsRunning(false);
      }
    },
    [appendEvent, projectId, reset, tenantId, url],
  );

  return useMemo(
    () => ({ brief, events, isRunning, error, run, reset }),
    [brief, events, isRunning, error, run, reset],
  );
}
