import type { ReactNode } from "react";
import React, { useEffect } from "react";

import { useStepProgressStore } from "../stores/stepProgressStore";
import { useCanvasRuntimeStore } from "../stores/useCanvasRuntimeStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { isUuid } from "../utils/journeyFlowTypes";

const LLM_SYSTEM_EVENT = "llm-system-event";

type LLMSystemEventDetail = {
  event?: string;
  chatSessionId?: string;
  step_id?: string;
  step_uuid?: string;
  stepUuid?: string;
  step_UUID?: string;
  content?: string;
  message?: string;
  [key: string]: unknown;
};

/**
 * Listens to llm-system-event and updates the step progress store.
 * Renders children only. No context – consumers use useStepProgress from the store.
 */
export const StepProgressEffects: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LLMSystemEventDetail>).detail;
      if (!detail?.event) return;

      // activeChatId is set by AppShell whenever the user switches tabs (useCanvasRuntimeStore.setActiveChatId).
      // If an event carries an explicit chatSessionId that doesn't match the active tab, ignore it.
      const activeChatSessionId = useCanvasRuntimeStore.getState().activeChatId;
      if (
        detail.chatSessionId != null &&
        activeChatSessionId != null &&
        detail.chatSessionId !== activeChatSessionId
      ) {
        return;
      }

      const eventString = detail.event;
      const parseStepNumber = (value: unknown): number | null => {
        if (typeof value !== "string") return null;
        const numberMatch = value.match(/step\s*[:_]?\s*(\d+)/i);
        if (!numberMatch) return null;
        const parsed = Number.parseInt(numberMatch[1], 10);
        return Number.isFinite(parsed) ? parsed : null;
      };

      const numberedMatch = eventString.match(
        /step\s*[:_]?\s*(\d+)\s*[:_\- ]?\s*(started|in_progress|completed|failed|blocked)/i,
      );
      const suffixMatch = eventString.match(
        /(started|in_progress|completed|failed|blocked)$/i,
      );

      const stepNumber =
        (numberedMatch ? parseInt(numberedMatch[1], 10) : null) ??
        parseStepNumber(detail.step_id) ??
        parseStepNumber(detail.content) ??
        parseStepNumber(detail.message);
      const stepKey = stepNumber != null ? `step-${stepNumber}` : null;
      const eventType = (numberedMatch?.[2] ?? suffixMatch?.[1] ?? "").toLowerCase();
      if (!eventType) return;

      const stepUuid =
        detail.step_UUID ??
        detail.stepUuid ??
        detail.step_uuid ??
        (isUuid(detail.step_id) ? detail.step_id : null) ??
        null;

      const statusKey = stepKey ?? (stepUuid && isUuid(stepUuid) ? stepUuid : null);
      if (!statusKey) return;

      const store = useStepProgressStore.getState();

      // Keep currentSessionId in sync so resetProgress/restore logic stays accurate.
      const resolvedSessionId =
        (detail.chatSessionId as string | null | undefined) ??
        activeChatSessionId ??
        null;
      if (resolvedSessionId !== null) {
        useStepProgressStore.setState({ currentSessionId: resolvedSessionId });
      }

      store._setCurrentStepId(stepUuid);
      if (stepUuid && isUuid(stepUuid) && stepKey) {
        store._setStepUuidByStepKey((prev) => ({
          ...prev,
          [stepKey]: stepUuid,
        }));
      }
      store._setStartedSteps((prev) =>
        prev.includes(statusKey) ? prev : [...prev, statusKey],
      );

      if (eventType === "started" || eventType === "in_progress") {
        if (stepKey) {
          store._setCurrentStartedStepKey(stepKey);
        }
        store._setFailedSteps((prev) => prev.filter((key) => key !== statusKey));
      }

      if (eventType === "completed") {
        store._setCompletedSteps((prev) =>
          prev.includes(statusKey) ? prev : [...prev, statusKey],
        );
        store._setFailedSteps((prev) => prev.filter((key) => key !== statusKey));
        if (stepKey && store.currentStartedStepKey === stepKey) {
          store._setCurrentStartedStepKey(null);
        }
      }

      if (eventType === "failed" || eventType === "blocked") {
        store._setFailedSteps((prev) =>
          prev.includes(statusKey) ? prev : [...prev, statusKey],
        );
      }

      // Persist the live step status into TabContentStore so that restoring the tab
      // after a switch (or after execution finishes while on another tab) shows correct badges.
      if (resolvedSessionId && stepNumber != null) {
        const tabStore = useTabContentStore.getState();
        const currentStatuses =
          tabStore.contentByChatId[resolvedSessionId]?.journeyStepStatuses ??
          [];
        const statusMap = new Map(
          (currentStatuses ?? []).map((s) => [s.step_index, { ...s }]),
        );
        const liveStatus =
          eventType === "completed"
            ? "completed"
            : eventType === "failed" || eventType === "blocked"
              ? "failed"
              : "in_progress";
        statusMap.set(stepNumber, {
          step_index: stepNumber,
          status: liveStatus,
          ...(stepUuid != null && isUuid(stepUuid)
            ? { step_uuid: stepUuid as string }
            : {}),
        });
        tabStore.setJourneyStepStatuses(
          resolvedSessionId,
          Array.from(statusMap.values()),
        );
      }
    };

    window.addEventListener(LLM_SYSTEM_EVENT, handler);
    return () => window.removeEventListener(LLM_SYSTEM_EVENT, handler);
  }, []);

  return <>{children}</>;
};
