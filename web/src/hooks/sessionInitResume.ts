import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import type {
  ChatSessionHistoryMessage,
  ChatSessionResponse,
} from "../api/session-api";
import { getJourneyById } from "../api/session-api";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useTabContentStore } from "../stores/useTabContentStore";

import {
  buildHitlSubmissionMap,
  extractFlowNameFromHistory,
  getLatestHistoryAgentValue,
  historyApiMessageToChatMessages,
  isProjectInitHiddenOnlyMessage,
  mergeHistoryCanvasData,
  mergeHistoryChainOfThought,
} from "./sessionHelpers";
import type { SessionLocationState } from "./sessionRouteParams";
import {
  isChatPanelEnabled,
  journeyIdFromLocationState,
} from "./sessionRouteParams";
import type { MessagePart, SessionData, SessionStatus } from "./sessionTypes";

function historyRawMessagesHaveJourneyCreated(
  rawMessages: Array<{ system_event?: unknown }>,
): boolean {
  return rawMessages.some((raw) => {
    const sysEv = raw.system_event;
    if (!sysEv || typeof sysEv !== "object") return false;
    return Object.values(sysEv).some(
      (payload) =>
        payload != null &&
        typeof payload === "object" &&
        (payload as Record<string, unknown>)["event"] === "journey_created",
    );
  });
}

export interface SessionInitResumeContext {
  cancelRequest: () => void;
  setStatus: (s: SessionStatus) => void;
  setError: (e: Error | null) => void;
  setSession: Dispatch<SetStateAction<SessionData | null>>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  getChatSessionById: (id: string) => Promise<ChatSessionResponse>;
  getChatSessionHistory: (
    id: string,
  ) => Promise<{ messages: ChatSessionHistoryMessage[] }>;
  lastLoadedSessionIdRef: MutableRefObject<string | null>;
  isFirstStreamRef: MutableRefObject<boolean>;
  firstStreamChunksRef: MutableRefObject<string[]>;
  resumeInProgressRef: MutableRefObject<string | null>;
  sessionRef: MutableRefObject<SessionData | null>;
  statusRef: MutableRefObject<SessionStatus>;
  storeActiveSession: (s: {
    sessionId: string;
    journeyId?: string;
    projectId?: string;
    timestamp: number;
  }) => void;
  storeSessionData: (sessionId: string, data: SessionData) => void;
}

export interface RunInitializeParams {
  journeyId?: string;
  projectId?: string;
  isOnline: boolean;
}

export interface RunResumeParams {
  sessionIdParam: string;
  journeyId?: string;
  projectId?: string;
  locationState: SessionLocationState | null;
  isOnline: boolean;
  isPrimarySession?: boolean;
  onSessionExpired: () => Promise<void>;
}

export async function runInitializeSession(
  ctx: SessionInitResumeContext,
  params: RunInitializeParams,
): Promise<void> {
  const { journeyId, projectId, isOnline } = params;
  const {
    cancelRequest,
    setStatus,
    setError,
    setSession,
    abortControllerRef,
    lastLoadedSessionIdRef,
    isFirstStreamRef,
    firstStreamChunksRef,
    storeActiveSession: storeActive,
    storeSessionData: storeData,
  } = ctx;

  cancelRequest();
  setStatus("loading");
  setError(null);

  const controller = new AbortController();
  abortControllerRef.current = controller;

  try {
    if (!isOnline) {
      throw new Error(
        "Network is offline. Please check your internet connection.",
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (controller.signal.aborted) return;

    const messages: SessionData["messages"] = [];
    const newSession: SessionData = {
      sessionId: `session-${Date.now()}`,
      journeyId,
      projectId,
      messages,
      canvasState: null,
    };

    setSession(newSession);
    setStatus("ready");
    lastLoadedSessionIdRef.current = newSession.sessionId;
    isFirstStreamRef.current = true;
    firstStreamChunksRef.current = [];

    useCanvasSessionStore.getState().setSessionIds({
      projectId: newSession.projectId ?? null,
      chatId: newSession.sessionId,
      journeyId: newSession.journeyId ?? null,
      journeyIds: [],
    });

    storeActive({
      sessionId: newSession.sessionId,
      journeyId: newSession.journeyId,
      projectId: newSession.projectId,
      timestamp: Date.now(),
    });
    storeData(newSession.sessionId, newSession);
  } catch (err) {
    if (controller.signal.aborted) return;
    if (err instanceof Error && err.message.includes("offline")) {
      setError(
        new Error("Network is offline. Please check your internet connection."),
      );
      setStatus("error");
      return;
    }
    setError(
      err instanceof Error ? err : new Error("Failed to initialize session"),
    );
    setStatus("error");
  } finally {
    if (!controller.signal.aborted) {
      abortControllerRef.current = null;
    }
  }
}

export async function runResumeSession(
  ctx: SessionInitResumeContext,
  params: RunResumeParams,
): Promise<void> {
  const {
    sessionIdParam,
    journeyId,
    projectId,
    locationState,
    isOnline,
    onSessionExpired,
  } = params;

  if (!isChatPanelEnabled(locationState)) {
    return;
  }

  const {
    cancelRequest,
    setStatus,
    setError,
    setSession,
    abortControllerRef,
    getChatSessionById,
    getChatSessionHistory,
    lastLoadedSessionIdRef,
    isFirstStreamRef,
    firstStreamChunksRef,
    resumeInProgressRef,
    sessionRef,
    storeActiveSession: storeActive,
    storeSessionData: storeData,
  } = ctx;

  const currentSession = sessionRef.current;
  const currentStatus = ctx.statusRef.current;

  if (
    currentSession?.sessionId === sessionIdParam &&
    currentStatus === "ready" &&
    currentSession.messages?.length > 0
  ) {
    return;
  }

  if (resumeInProgressRef.current === sessionIdParam) return;
  resumeInProgressRef.current = sessionIdParam;

  cancelRequest();
  setStatus("loading");
  setError(null);

  const controller = new AbortController();
  abortControllerRef.current = controller;

  try {
    if (!isOnline) {
      throw new Error(
        "Network is offline. Please check your internet connection.",
      );
    }

    let resolvedProjectId: string | undefined =
      projectId ?? locationState?.projectId;
    let sessionResponse: ChatSessionResponse | null = null;
    try {
      sessionResponse = await getChatSessionById(sessionIdParam);
      if (controller.signal.aborted) return;
      // Respect server truth: explicit null means this chat has no linked project.
      // Only fallback to route/params when project_id is truly absent (undefined).
      if (sessionResponse.project_id !== undefined) {
        resolvedProjectId = sessionResponse.project_id ?? undefined;
      } else {
        resolvedProjectId = locationState?.projectId ?? projectId;
      }
    } catch {
      // If get-by-id fails, keep resolvedProjectId from state/params
    }

    const historyResponse = await getChatSessionHistory(sessionIdParam);
    if (controller.signal.aborted) return;

    const rawMsgs = historyResponse.messages ?? [];
    const historyAgentValue = getLatestHistoryAgentValue(rawMsgs);
    const hitlSubmissions = buildHitlSubmissionMap(rawMsgs);
    const flowNameFromHistory = extractFlowNameFromHistory(rawMsgs);
    if (flowNameFromHistory) {
      useTabContentStore
        .getState()
        .setSessionSnapshot(sessionIdParam, { flowName: flowNameFromHistory });
      if (params.isPrimarySession !== false) {
        useFlowKindStore.getState().setFlowName(flowNameFromHistory);
      }
    }
    const flatMessages = rawMsgs
      .filter(
        (msg) =>
          !isProjectInitHiddenOnlyMessage(msg) &&
          msg.type !== "visualization" &&
          msg.type !== "system_generated",
      )
      .flatMap((m) => historyApiMessageToChatMessages(m, hitlSubmissions));
    const messages: SessionData["messages"] = mergeHistoryCanvasData(
      rawMsgs,
      mergeHistoryChainOfThought(rawMsgs, flatMessages),
    );

    // Only bind a journey when this chat actually created one in history.
    // Do not inherit sessionResponse.journey_ids[0] for brand-new "+" tabs —
    // that caused the previous tab's journey to appear in a blank new tab.
    const isFreshNewTabSession =
      locationState?.chatInitiator === "new-tab" &&
      locationState?.sessionId === sessionIdParam;
    const hasJourneyCreatedInHistory = historyRawMessagesHaveJourneyCreated(rawMsgs);
    const locationJourneyId = journeyIdFromLocationState(locationState);
    const isViewTaskIntent = locationState?.isViewTask === true;
    const resolvedJourneyId =
      journeyId ??
      locationJourneyId ??
      (isViewTaskIntent ? sessionResponse?.journey_ids?.[0] : undefined) ??
      (isFreshNewTabSession || !hasJourneyCreatedInHistory
        ? undefined
        : sessionResponse?.journey_ids?.[0]) ??
      undefined;

    let journeyStatus: string | undefined;
    let journeyStepStatuses: NonNullable<
      Awaited<ReturnType<typeof getJourneyById>>["journey_step_statuses"]
    > = [];

    if (resolvedJourneyId) {
      try {
        const journey = await getJourneyById(resolvedJourneyId);
        if (controller.signal.aborted) return;
        journeyStatus =
          journey.journey_status ?? journey.status ?? undefined;
        journeyStepStatuses = Array.isArray(journey.journey_step_statuses)
          ? journey.journey_step_statuses
          : [];
      } catch {
        // Journey hydration is optional; chat session can still resume without it.
      }
    }

    const resumedSession: SessionData = {
      sessionId: sessionIdParam,
      journeyId: resolvedJourneyId,
      projectId: resolvedProjectId,
      chatType:
        typeof sessionResponse?.type === "string" ? sessionResponse.type : null,
      collab: Array.isArray(sessionResponse?.collaboration)
        ? sessionResponse.collaboration
        : null,
      title: sessionResponse?.title ?? null,
      journeyStatus,
      messages,
      canvasState: currentSession?.canvasState || null,
      metadata: historyAgentValue
        ? {
            ...(historyAgentValue ? { historyAgentValue } : {}),
          }
        : undefined,
    };

    setSession(resumedSession);
    setStatus("ready");
    lastLoadedSessionIdRef.current = resumedSession.sessionId;
    isFirstStreamRef.current = true;
    firstStreamChunksRef.current = [];

    useCanvasSessionStore.getState().setSessionIds({
      projectId: resumedSession.projectId ?? null,
      chatId: resumedSession.sessionId,
      journeyId: resumedSession.journeyId ?? null,
      journeyIds: (() => {
        if (sessionResponse?.journey_ids) {
          return sessionResponse.journey_ids;
        }
        const fromState = locationState?.journey_ids;
        if (Array.isArray(fromState)) return fromState;
        if (typeof fromState === "string" && fromState.trim()) {
          return [fromState.trim()];
        }
        return [];
      })(),
    });

    const mappedStepStatuses =
      journeyStepStatuses.length > 0
        ? journeyStepStatuses.map((step) => ({
            step_index: step.step_index,
            status: step.status,
            step_uuid: step.step_uuid,
          }))
        : null;
    if (mappedStepStatuses) {
      useStepProgressStore
        .getState()
        .setProgressFromJourneyStepStatuses(mappedStepStatuses, sessionIdParam);
    } else {
      useStepProgressStore.getState().resetProgress(sessionIdParam);
    }

    const isInterrupted =
      journeyStatus === "execution_started" ||
      journeyStatus === "partially_executed" ||
      journeyStatus === "execution_paused";
    useStepProgressStore.getState().setJourneyInterrupted(isInterrupted);

    useTabContentStore
      .getState()
      .setJourneyStepStatuses(sessionIdParam, mappedStepStatuses);

    resumedSession.messages.forEach((msg) => {
      const metadataParts =
        msg.parts?.filter(
          (p): p is MessagePart & { type: "metadata" } => p.type === "metadata",
        ) ?? [];
      if (metadataParts.length > 0) {
        window.dispatchEvent(
          new CustomEvent("metadata-detected", {
            detail: {
              messageId: msg.id,
              metadata: metadataParts.map((p) => p.value),
              chatSessionId: resumedSession.sessionId,
            },
          }),
        );
      }
    });

    (historyResponse.messages ?? []).forEach((apiMsg) => {
      const ev = apiMsg.system_event;
      if (ev && typeof ev === "object") {
        Object.values(ev).forEach((payload) => {
          if (payload != null && typeof payload === "object") {
            window.dispatchEvent(
              new CustomEvent("llm-system-event", {
                detail: {
                  ...payload,
                  chatSessionId: resumedSession.sessionId,
                  replayedFromHistory: true,
                },
              }),
            );
          }
        });
      }
    });

    // Restore the most recent canvas content by scanning history in reverse.
    // The first canvas-relevant event found (newest first) wins:
    //   - assistant message with mcp_ui uiKind="mdRenderer" → restore ask-mode markdown
    //   - any message whose system_event contains event="journey_created" → journey is latest,
    //     skip markdown (Canvas already loads it via sessionJourneyId → getJourneyDetails)
    const historyMsgs = historyResponse.messages ?? [];
    for (let i = historyMsgs.length - 1; i >= 0; i--) {
      const msg = historyMsgs[i];

      // Check if this message created a journey — journey is the most recent canvas
      const sysEv = msg.system_event;
      if (sysEv && typeof sysEv === "object") {
        const hasJourneyCreated = Object.values(sysEv).some(
          (p) => p != null && typeof p === "object" && (p as Record<string, unknown>)["event"] === "journey_created"
        );
        if (hasJourneyCreated) break; // journey is latest canvas — don't restore markdown
      }

      // Check if this message has an ask-mode canvas payload
      const mcpRaw = (msg["mcp-ui"] ?? msg.mcp_ui ?? "").trim();
      if (!mcpRaw) continue;
      try {
        const parsed = JSON.parse(mcpRaw) as { uiKind?: string; title?: string; data?: { markdown?: string } };
        if (parsed.uiKind === "mdRenderer" && parsed.data?.markdown) {
          const markdownPayload = { markdown: parsed.data.markdown, title: parsed.title ?? "Details" };
          useTabContentStore.getState().setAskModeMarkdown(resumedSession.sessionId, markdownPayload);
          window.dispatchEvent(
            new CustomEvent("llm-system-event", {
              detail: {
                event: "ask_mode_context",
                ...markdownPayload,
                chatSessionId: resumedSession.sessionId,
              },
            }),
          );
          break; // markdown is the most recent canvas — restore it
        }
      } catch { /* ignore malformed payloads */ }
    }

    storeActive({
      sessionId: resumedSession.sessionId,
      journeyId: resumedSession.journeyId,
      projectId: resumedSession.projectId,
      timestamp: Date.now(),
    });
    storeData(resumedSession.sessionId, resumedSession);
  } catch (err) {
    if (controller.signal.aborted) {
      if (resumeInProgressRef.current === sessionIdParam) {
        resumeInProgressRef.current = null;
      }
      return;
    }
    if (err instanceof Error && err.message.includes("offline")) {
      setError(
        new Error("Network is offline. Please check your internet connection."),
      );
      setStatus("error");
      return;
    }
    if (err instanceof Error) {
      const isExpired =
        err.message.includes("404") ||
        err.message.includes("410") ||
        err.message.includes("expired") ||
        err.name === "SessionMismatchError";
      if (isExpired) {
        setError(null);
        setStatus("loading");
        await onSessionExpired();
        return;
      }
    }
    setError(
      err instanceof Error ? err : new Error("Failed to resume session"),
    );
    setStatus("error");
  } finally {
    if (resumeInProgressRef.current === sessionIdParam) {
      resumeInProgressRef.current = null;
    }
    if (!controller.signal.aborted) {
      abortControllerRef.current = null;
    }
  }
}
