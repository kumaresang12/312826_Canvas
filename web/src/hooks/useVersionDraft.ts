import { useCallback, useRef, useState } from "react";

import {
  useCommitVersionDraft,
  useDiscardVersionChanges,
  useGetVersionHistory,
  useGetVersionDraft,
  useGetJourneyVersions,
  type JourneyVersionItem,
} from "../api/session-api";
import { versionHistoryMsgToChatMessage } from "./sessionHelpers";
import { normalizeStrategyFlowDocument } from "../utils/journeyFlowTypes";
import type { ChatMessage } from "./useSession";
import type { StrategyFlowDocument } from "../utils/journeyFlowTypes";

interface UseVersionDraftOptions {
  chatSessionId: string | null;
  journeyId: string | null;
  activeVersionId: string | null;
  setActiveVersionId: (id: string | null) => void;
  setVersionMessages: (msgs: ChatMessage[] | null) => void;
  setVersionHasDraftMessages: (has: boolean) => void;
  setVersions: (versions: JourneyVersionItem[]) => void;
  setDocument: (doc: StrategyFlowDocument) => void;
}

export interface UseVersionDraftReturn {
  showDraftModal: boolean;
  setShowDraftModal: (show: boolean) => void;
  isDraftCommitting: boolean;
  draftResolutionCallbackRef: React.MutableRefObject<(() => Promise<void>) | null>;
  handleDraftModalCommit: () => Promise<void>;
  handleDraftModalDiscard: () => Promise<void>;
  handleDraftModalCancel: () => void;
}

export function useVersionDraft({
  chatSessionId,
  journeyId,
  activeVersionId,
  setActiveVersionId,
  setVersionMessages,
  setVersionHasDraftMessages,
  setVersions,
  setDocument,
}: UseVersionDraftOptions): UseVersionDraftReturn {
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [isDraftCommitting, setIsDraftCommitting] = useState(false);
  const draftResolutionCallbackRef = useRef<(() => Promise<void>) | null>(null);

  const commitVersionDraft = useCommitVersionDraft();
  const discardVersionChanges = useDiscardVersionChanges();
  const getVersionHistory = useGetVersionHistory();
  const getVersionDraft = useGetVersionDraft();
  const getJourneyVersions = useGetJourneyVersions();

  const handleDraftModalCommit = useCallback(async () => {
    if (!journeyId || !activeVersionId || !chatSessionId) return;
    setIsDraftCommitting(true);
    try {
      const newVersion = await commitVersionDraft(journeyId, activeVersionId);
      const newVersionId = newVersion.journey_version_id;
      const [histRes, versionsResult] = await Promise.all([
        getVersionHistory(chatSessionId, newVersionId),
        getJourneyVersions(journeyId),
      ]);
      const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
      setVersionMessages(msgs);
      setVersionHasDraftMessages(false);
      setActiveVersionId(newVersionId);
      setVersions(versionsResult.versions ?? []);
      setShowDraftModal(false);
    } catch (err) {
      console.warn("[useVersionDraft] commit failed:", err);
      setShowDraftModal(false);
    } finally {
      setIsDraftCommitting(false);
      const cb = draftResolutionCallbackRef.current;
      draftResolutionCallbackRef.current = null;
      await cb?.();
    }
  }, [journeyId, activeVersionId, chatSessionId, commitVersionDraft, getVersionHistory, getJourneyVersions, setVersionMessages, setVersionHasDraftMessages, setActiveVersionId, setVersions]);

  const handleDraftModalDiscard = useCallback(async () => {
    if (!journeyId || !activeVersionId || !chatSessionId) return;
    try {
      await discardVersionChanges(journeyId, activeVersionId);
      setVersionHasDraftMessages(false);
      const [draft, histRes] = await Promise.all([
        getVersionDraft(journeyId, activeVersionId),
        getVersionHistory(chatSessionId, activeVersionId),
      ]);
      if (draft?.flow_json) {
        setDocument(normalizeStrategyFlowDocument(draft.flow_json as unknown as StrategyFlowDocument));
      }
      const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
      setVersionMessages(msgs);
    } catch (err) {
      console.warn("[useVersionDraft] discard failed:", err);
    } finally {
      setShowDraftModal(false);
      const cb = draftResolutionCallbackRef.current;
      draftResolutionCallbackRef.current = null;
      await cb?.();
    }
  }, [journeyId, activeVersionId, chatSessionId, discardVersionChanges, getVersionDraft, getVersionHistory, setVersionMessages, setVersionHasDraftMessages, setDocument]);

  const handleDraftModalCancel = useCallback(() => {
    draftResolutionCallbackRef.current = null;
    setShowDraftModal(false);
  }, []);

  return {
    showDraftModal,
    setShowDraftModal,
    isDraftCommitting,
    draftResolutionCallbackRef,
    handleDraftModalCommit,
    handleDraftModalDiscard,
    handleDraftModalCancel,
  };
}
