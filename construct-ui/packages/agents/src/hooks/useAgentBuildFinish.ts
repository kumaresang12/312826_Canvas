import { useCallback, useRef, useState } from 'react';
import {
  buildAgent,
  getAgentStatus,
  getEmConfig,
  pingAgentWarmup,
  streamBuildStatus,
  updateAgent,
  type BuildStatusEvent,
  type EnterpriseMemoryConfig,
} from '../api/agentBuild';
import { mapStudioFormToBuildPayload } from '../api/mapStudioToBuild';
import type { StudioFormState } from '../types/studio';

export const BUILD_TIMEOUT_MS = 10 * 60 * 1000;

export type StudioBuildPhase = 'idle' | 'building' | 'warming' | 'failed' | 'ready';

export type UseAgentBuildFinishOptions = {
  form: StudioFormState;
  onAgentId: (agentId: string) => void;
};

/**
 * Save & Finish pipeline — POST /build (with agent_id when known) → SSE → warmup.
 */
export function useAgentBuildFinish({ form, onAgentId }: UseAgentBuildFinishOptions) {
  const [phase, setPhase] = useState<StudioBuildPhase>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [deployUrl, setDeployUrl] = useState<string | null>(null);
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null);

  const buildStartedRef = useRef(false);
  const streamRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warmupPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warmupInFlightRef = useRef(false);
  const finishActiveRef = useRef(false);

  const stopStream = useCallback(() => {
    streamRef.current?.abort();
    streamRef.current = null;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const stopWarmup = useCallback(() => {
    if (warmupPollRef.current) {
      clearInterval(warmupPollRef.current);
      warmupPollRef.current = null;
    }
    warmupInFlightRef.current = false;
  }, []);

  const reset = useCallback(() => {
    stopStream();
    stopWarmup();
    buildStartedRef.current = false;
    finishActiveRef.current = false;
    setPhase('idle');
    setMessage(null);
    setError(null);
    setTimedOut(false);
    setDeployUrl(null);
  }, [stopStream, stopWarmup]);

  const startWarmupPolling = useCallback(
    (agentId: string) => {
      stopWarmup();
      setPhase('warming');
      setMessage('Starting up your agent…');

      const doCheck = async () => {
        if (warmupInFlightRef.current) return;
        warmupInFlightRef.current = true;
        try {
          const result = await pingAgentWarmup(agentId);
          if (result.ready) {
            stopWarmup();
            setPhase('ready');
            setMessage(null);
            finishActiveRef.current = false;
          }
        } catch {
          // retry next interval
        } finally {
          warmupInFlightRef.current = false;
        }
      };

      void doCheck();
      warmupPollRef.current = setInterval(() => void doCheck(), 10_000);
    },
    [stopWarmup],
  );

  const attachBuildStream = useCallback(
    (agentId: string) => {
      setTimedOut(false);
      timeoutRef.current = setTimeout(() => {
        stopStream();
        setTimedOut(true);
        setMessage('Taking longer than expected — still checking…');
      }, BUILD_TIMEOUT_MS);

      streamRef.current = streamBuildStatus(
        agentId,
        (event: BuildStatusEvent) => {
          if (event.type === 'status') {
            if (event.message) setMessage(event.message);
            else if (event.status) setMessage(event.status);
          } else if (event.type === 'ready') {
            stopStream();
            if (event.deploy_url) setDeployUrl(event.deploy_url);
            void getAgentStatus(agentId).catch(() => undefined);
            startWarmupPolling(agentId);
          } else if (event.type === 'failed') {
            stopStream();
            const errMsg = event.error || 'Build failed';
            setError(errMsg);
            setMessage(errMsg);
            setPhase('failed');
            buildStartedRef.current = false;
          }
        },
        () => {
          /* terminal handled in onEvent */
        },
        (err) => {
          stopStream();
          if (err === 'Connection lost — build status unknown') {
            setTimedOut(true);
            setMessage(err);
          } else {
            setError(err);
            setMessage(err);
            setPhase('failed');
            buildStartedRef.current = false;
          }
        },
      );
    },
    [startWarmupPolling, stopStream],
  );

  const runBuild = useCallback(
    async (formState: StudioFormState) => {
      if (buildStartedRef.current) return;
      buildStartedRef.current = true;
      finishActiveRef.current = true;
      setPhase('building');
      setError(null);
      setTimedOut(false);
      setMessage('Starting build…');
      streamRef.current = new AbortController();

      try {
        let emConfig: Omit<EnterpriseMemoryConfig, 'ingestion_ids'> | null = null;
        try {
          emConfig = await getEmConfig();
        } catch {
          emConfig = null;
        }

        const { buildPayload, updatePayload } = mapStudioFormToBuildPayload(
          formState,
          emConfig,
        );

        let agentId = formState.agentId.trim();
        // Always POST /build — pass agent_id when Guardrails already created the agent.
        const created = await buildAgent({
          ...buildPayload,
          ...(agentId ? { agent_id: agentId } : {}),
        });
        agentId = created.agent_id?.trim() || agentId;
        if (!agentId) {
          throw new Error('Build did not return an agent id.');
        }
        onAgentId(agentId);

        // Persist catalog / extended fields that are not always on the build wire.
        await updateAgent(agentId, {
          catalog_config: updatePayload.catalog_config,
          tone: updatePayload.tone,
          style: updatePayload.style,
          target_audience: updatePayload.target_audience,
          success_metrics: updatePayload.success_metrics,
        });

        setActiveAgentId(agentId);
        attachBuildStream(agentId);
      } catch (err) {
        stopStream();
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        setMessage(msg);
        setPhase('failed');
        buildStartedRef.current = false;
      }
    },
    [attachBuildStream, onAgentId, stopStream],
  );

  const startFinish = useCallback(() => {
    void runBuild(form);
  }, [form, runBuild]);

  const retry = useCallback(() => {
    stopStream();
    stopWarmup();
    buildStartedRef.current = false;
    setError(null);
    setMessage('Retrying build…');
    void runBuild(form);
  }, [form, runBuild, stopStream, stopWarmup]);

  const checkStatus = useCallback(async () => {
    const agentId = activeAgentId || form.agentId.trim();
    if (!agentId) return;
    setMessage('Checking build status…');
    try {
      const status = await getAgentStatus(agentId);
      const st = (status.status || '').toUpperCase();
      if (st === 'PREPARED' || st === 'PUBLISHED' || status.deploy_url) {
        if (status.deploy_url) setDeployUrl(status.deploy_url);
        setTimedOut(false);
        startWarmupPolling(agentId);
        return;
      }
      if (st === 'FAILED') {
        setPhase('failed');
        setError(status.build_error || 'Build failed');
        setMessage(status.build_error || 'Build failed');
        buildStartedRef.current = false;
        return;
      }
      setPhase('building');
      attachBuildStream(agentId);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to check status');
    }
  }, [activeAgentId, attachBuildStream, form.agentId, startWarmupPolling]);

  const dismiss = useCallback(() => {
    reset();
  }, [reset]);

  /** Hydrate build chrome from GET /v1/agents/{id} (edit existing agent). */
  const hydrateFromStatus = useCallback(
    (params: {
      agentId: string;
      phase: StudioBuildPhase;
      deployUrl?: string | null;
      errorMessage?: string | null;
    }) => {
      stopStream();
      stopWarmup();
      buildStartedRef.current = false;
      finishActiveRef.current = false;
      setActiveAgentId(params.agentId.trim() || null);
      setDeployUrl(params.deployUrl?.trim() || null);
      setTimedOut(false);
      setError(params.errorMessage ?? null);
      setMessage(params.errorMessage ?? null);
      setPhase(params.phase);
    },
    [stopStream, stopWarmup],
  );

  return {
    phase,
    message,
    error,
    timedOut,
    deployUrl,
    activeAgentId,
    isBusy: phase === 'building' || phase === 'warming',
    showProgress: phase === 'building' || phase === 'warming' || phase === 'failed',
    showReady: phase === 'ready',
    startFinish,
    retry,
    checkStatus,
    dismiss,
    reset,
    hydrateFromStatus,
  };
}
