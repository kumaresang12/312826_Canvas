import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import type {
  ChatSessionHistoryMessage,
  ChatSessionResponse,
  JourneyEntityResponse,
} from "../api/session-api";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useTabContentStore } from "../stores/useTabContentStore";

import {
  buildHitlSubmissionMap,
  extractFlowNameFromHistory,
  getLatestHistoryAgentValue,
  getLatestHistoryModelValue,
  historyApiMessageToChatMessages,
  isProjectInitHiddenOnlyMessage,
  mergeHistoryCanvasData,
  mergeHistoryChainOfThought,
} from "./sessionHelpers";
import type { SessionLocationState } from "./sessionRouteParams";
import { journeyIdFromLocationState } from "./sessionRouteParams";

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
import type { MessagePart, SessionData, SessionStatus } from "./sessionTypes";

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
  getJourneyById: (journeyId: string) => Promise<JourneyEntityResponse>;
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
  const {
    cancelRequest,
    setStatus,
    setError,
    setSession,
    abortControllerRef,
    getChatSessionById,
    getChatSessionHistory,
    getJourneyById,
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

    // Phase 11: Resolve journey ID from session response first (without needing full history),
    // then fetch the journey entity to get active_version_id, then fetch history once
    // with the correct version scope. This avoids the wasted OC history fetch + re-fetch.
    const isFreshNewTabSession =
      locationState?.chatInitiator === "new-tab" &&
      locationState?.sessionId === sessionIdParam;
    const locationJourneyId = journeyIdFromLocationState(locationState);
    const isViewTaskIntent = locationState?.isViewTask === true;
    const isTemplatePreviewSession =
      sessionResponse?.type === "template-noedit" ||
      (typeof sessionResponse?.template_id === "string" &&
        sessionResponse.template_id.trim().length > 0);

    // Speculatively resolve journey ID from session response before fetching history.
    // When the chat API returns journey_ids: [] that is authoritative — do NOT fall
    // back to location.state (shell tab switches often still carry the previous chat's
    // journey_ids, which stamps the wrong journey onto Greeting and fires its /draft).
    const apiJourneyIds = Array.isArray(sessionResponse?.journey_ids)
      ? sessionResponse.journey_ids.filter(
          (value): value is string =>
            typeof value === "string" && value.trim().length > 0,
        )
      : null;
    const apiSaysNoJourney = apiJourneyIds !== null && apiJourneyIds.length === 0;

    const speculativeJourneyId = apiSaysNoJourney
      ? // Empty API list wins for normal chats (stops shell-tab journey bleed).
        // View-task / template preview may still carry the journey only in route state.
        isViewTaskIntent || isTemplatePreviewSession
        ? journeyId ?? locationJourneyId ?? undefined
        : undefined
      : journeyId ??
        locationJourneyId ??
        (isViewTaskIntent || isTemplatePreviewSession
          ? apiJourneyIds?.[0]
          : undefined) ??
        (isFreshNewTabSession ? undefined : apiJourneyIds?.[0]) ??
        undefined;

    // Fetch journey entity for active_version_id / label (UI seed). History is always
    // the bare GET — the backend auto-scopes to the active version (including drafts)
    // when one exists. Explicit ?version_id= is reserved for View (?view=true).
    let journeyActiveVersionId: string | null = null;
    let journeyActiveVersionLabel: string | null = null;
    if (speculativeJourneyId) {
      try {
        const journeyEntity = await getJourneyById(speculativeJourneyId);
        if (!controller.signal.aborted) {
          journeyActiveVersionId = journeyEntity.active_version_id ?? null;
          journeyActiveVersionLabel =
            typeof journeyEntity.active_version_label === "string"
              ? journeyEntity.active_version_label
              : null;
        }
      } catch {
        // Non-fatal: fall back to bare history without version seed
      }
    }
    if (controller.signal.aborted) return;

    const historyResponse = await getChatSessionHistory(sessionIdParam);
    if (controller.signal.aborted) return;

    const rawMsgs = historyResponse.messages ?? [];
    const historyAgentValue = getLatestHistoryAgentValue(rawMsgs);
    const historyModelValue = getLatestHistoryModelValue(rawMsgs);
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

    // Version-scoped history includes OC anchor messages (which contain the
    // journey_created event), so hasJourneyCreatedInHistory works correctly
    // regardless of whether rawMsgs is OC or version-scoped.
    const hasJourneyCreatedInHistory =
      historyRawMessagesHaveJourneyCreated(rawMsgs);

    const resolvedJourneyId = apiSaysNoJourney
      ? isViewTaskIntent || isTemplatePreviewSession
        ? journeyId ?? locationJourneyId ?? undefined
        : undefined
      : journeyId ??
        locationJourneyId ??
        (isViewTaskIntent || isTemplatePreviewSession
          ? apiJourneyIds?.[0]
          : undefined) ??
        (isFreshNewTabSession || !hasJourneyCreatedInHistory
          ? undefined
          : apiJourneyIds?.[0]) ??
        undefined;
    const resolvedJourneyStatus =
      typeof sessionResponse?.journey_status === "string"
        ? sessionResponse.journey_status
        : undefined;
    const resolvedJourneyIds: string[] = apiSaysNoJourney
      ? []
      : apiJourneyIds !== null
        ? apiJourneyIds
        : Array.isArray(locationState?.journey_ids)
          ? locationState.journey_ids.filter(
              (value): value is string =>
                typeof value === "string" && value.trim().length > 0,
            )
          : typeof locationState?.journey_ids === "string" &&
              locationState.journey_ids.trim().length > 0
            ? [locationState.journey_ids]
            : [];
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
      templateId: sessionResponse?.template_id ?? null,
      journeyStatus: resolvedJourneyStatus,
      messages,
      canvasState: currentSession?.canvasState || null,
      metadata:
        historyAgentValue || historyModelValue
          ? {
              ...(historyAgentValue ? { historyAgentValue } : {}),
              ...(historyModelValue ? { historyModelValue } : {}),
            }
          : undefined,
      journeyActiveVersionId,
      journeyActiveVersionLabel,
    };

    setSession(resumedSession);
    setStatus("ready");
    lastLoadedSessionIdRef.current = resumedSession.sessionId;
    isFirstStreamRef.current = true;
    firstStreamChunksRef.current = [];

    const sessionIdsPayload: {
      projectId: string | null;
      chatId: string;
      journeyId: string | null;
      journeyIds: string[];
    } = {
      projectId: resumedSession.projectId ?? null,
      chatId: resumedSession.sessionId,
      journeyId: resumedSession.journeyId ?? null,
      journeyIds: resolvedJourneyIds,
    };
    useCanvasSessionStore.getState().setSessionIds(sessionIdsPayload);

    // Seed step execution status so the journey diagram shows completed/in-progress badges when opening a recent session. Reset first so we don't show another session's badges when this session has no journey_step_statuses.
    const stepStatuses = sessionResponse?.journey_step_statuses;
    const mappedStepStatuses =
      Array.isArray(stepStatuses) && stepStatuses.length > 0
        ? stepStatuses.map((s) => ({
            step_index: s.step_index,
            status: s.status,
            step_uuid: s.step_uuid,
          }))
        : null;
    if (mappedStepStatuses) {
      useStepProgressStore
        .getState()
        .setProgressFromJourneyStepStatuses(mappedStepStatuses, sessionIdParam);
    } else {
      useStepProgressStore.getState().resetProgress(sessionIdParam);
    }

    // If the journey was started but never completed, mark it as interrupted so
    // the Resume banner appears in PreviewMarkdown on page reload.
    const journeyStatus = sessionResponse?.journey_status;
    const isInterrupted =
      journeyStatus === 'execution_started' || journeyStatus === 'partially_executed' || journeyStatus === 'execution_paused';
    useStepProgressStore.getState().setJourneyInterrupted(isInterrupted);

    // Persist per-session so the historyHydrated fast path can restore progress on tab switch.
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
