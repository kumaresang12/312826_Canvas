/**
 * Hook to load and manage V3 hierarchical journey flow data
 *
 * Note: To apply the Graphik font family to journey flow UI, ensure your consuming component or global CSS includes:
 *
 *   font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif;
 *
 * Example (in a React component):
 *   <div style={{ fontFamily: 'Graphik, Inter, Helvetica Neue, Arial, sans-serif' }}>...</div>
 *
 * Or add to your CSS:
 *   body { font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif; }
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { StrategyFlowDocument as FlatStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { cloneStrategyFlowDocument } from '../utils/journeyFlowTypes';
import { migrateToV3, type StrategyFlowDocumentV3, type JourneyFlowV3 } from '../utils/journeyFlowTypesV3';
import { useGetJourneyDraft, useGetVersionDraft } from '../api/session-api';

function hierarchicalStepCount(
  doc: StrategyFlowDocumentV3 | null | undefined,
): number {
  if (!doc) return 0;
  let total = 0;
  for (const phase of doc.phases ?? []) {
    for (const subPhase of phase.subPhases ?? []) {
      total += subPhase.steps?.length ?? 0;
    }
  }
  return total;
}

// Sample V2.5 data: phases → subPhases → steps (no subSteps)
const SAMPLE_V3_JOURNEY: JourneyFlowV3 = {
  project_id: null,
  flow_json: {
    $schema: 'workflow-definition-v2.5',
    version: '2.5',
    workflow: {
      id: 'workflow-6dfb11fc-1c1d-4c01-aba9-0e92b7d7f202',
      title: 'Workflow',
      description: ''
    },
    phases: [
      {
        id: 'phase-1',
        order: 1,
        title: 'Discovery & Assessment',
        phaseIndex: 1,
        description: '',
        subPhases: [
          {
            id: 'subphase-1-1',
            parentPhaseId: 'phase-1',
            title: 'Discovery & Assessment',
            order: 1,
            description: '',
            steps: [
              {
                id: 'step-1-1-1',
                order: 1,
                title: 'Application Portfolio Assessment',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-2',
        order: 2,
        title: 'Strategy & Design',
        phaseIndex: 2,
        description: '',
        subPhases: [
          {
            id: 'subphase-2-2',
            parentPhaseId: 'phase-2',
            title: 'Strategy & Design',
            order: 2,
            description: '',
            steps: [
              {
                id: 'step-2-2-2',
                order: 2,
                title: 'Support Requirements Analysis',
                status: 'pending',
                stepType: 'task'
              },
              {
                id: 'step-2-2-3',
                order: 3,
                title: 'Support Operating Model Design',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-3',
        order: 3,
        title: 'Implementation & Build',
        phaseIndex: 3,
        description: '',
        subPhases: [
          {
            id: 'subphase-3-3',
            parentPhaseId: 'phase-3',
            title: 'Implementation & Build',
            order: 3,
            description: '',
            steps: [
              {
                id: 'step-3-3-4',
                order: 4,
                title: 'Support Infrastructure Setup',
                status: 'pending',
                stepType: 'task'
              },
              {
                id: 'step-3-3-5',
                order: 5,
                title: 'Knowledge Transfer Execution',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      },
      {
        id: 'phase-4',
        order: 4,
        title: 'Delivery & Launch',
        phaseIndex: 4,
        description: '',
        subPhases: [
          {
            id: 'subphase-4-4',
            parentPhaseId: 'phase-4',
            title: 'Delivery & Launch',
            order: 4,
            description: '',
            steps: [
              {
                id: 'step-4-4-6',
                order: 6,
                title: 'Support Operations Launch',
                status: 'pending',
                stepType: 'task'
              }
            ]
          }
        ]
      }
    ],
    edges: [],
    execution: {
      status: 'idle',
      progress: {
        percentage: 0,
        success: 0,
        failed: 0,
        warning: 0,
        timeElapsed: '00:00'
      }
    }
  },
  flow_metadata: {
    schemaVersion: '2.5',
    hierarchyLevels: ['phase', 'subPhase', 'step']
  },
  version: 3,
  status: 'ACTIVE',
  journey_title: 'Workflow'
};

interface UseHierarchicalJourneyFlowOptions {
  journeyId?: string;
  /** When set, fetches the version draft (path-param F) instead of the OC draft. */
  activeVersionId?: string | null;
  /** When true, fetch draft with ?view=true (peek mode). */
  isVersionViewMode?: boolean;
  contextKey?: string;
  useSampleData?: boolean;
}

interface UseHierarchicalJourneyFlowResult {
  document: StrategyFlowDocumentV3 | null;
  isLoading: boolean;
  error: Error | null;
  reload: () => void | Promise<void>;
}

export function useHierarchicalJourneyFlow(
  options: UseHierarchicalJourneyFlowOptions = {}
): UseHierarchicalJourneyFlowResult {
  const { journeyId, activeVersionId, isVersionViewMode = false, contextKey, useSampleData = false } = options;
  // Live mode always uses bare /draft (backend uses active_version_id). Only
  // change the fetch key when entering/leaving View so restore-while-live can
  // refresh draft elsewhere without a duplicate hierarchical GET.
  const draftScopeKey = isVersionViewMode
    ? `view:${activeVersionId ?? "none"}`
    : "live";
  const [document, setDocument] = useState<StrategyFlowDocumentV3 | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const getJourneyDraft = useGetJourneyDraft();
  const getVersionDraft = useGetVersionDraft();
  const lastContextKeyRef = useRef<string | undefined>(contextKey);
  const contextDocumentCacheRef = useRef<Record<string, StrategyFlowDocumentV3>>({});
  const emptyPhaseRetryCountRef = useRef(0);
  const emptyPhaseRetryTimerRef = useRef<number | null>(null);
  const documentRef = useRef<StrategyFlowDocumentV3 | null>(null);
  /** Incremented on every loadData call; async completions check against this to discard stale results. */
  const loadRevisionRef = useRef(0);
  documentRef.current = document;

  const clearEmptyPhaseRetryTimer = useCallback(() => {
    if (emptyPhaseRetryTimerRef.current != null) {
      window.clearTimeout(emptyPhaseRetryTimerRef.current);
      emptyPhaseRetryTimerRef.current = null;
    }
  }, []);

  const cacheDocumentForContext = useCallback(
    (doc: StrategyFlowDocumentV3) => {
      if (!contextKey) return;
      contextDocumentCacheRef.current[contextKey] = doc;
    },
    [contextKey],
  );

  const loadData = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force === true;
    // Stamp this invocation; any async continuation that sees a different revision is stale and must be discarded.
    loadRevisionRef.current += 1;
    const myRevision = loadRevisionRef.current;

    const contextChanged = lastContextKeyRef.current !== contextKey;
    lastContextKeyRef.current = contextKey;

    // Don't load anything if no journeyId and not using sample data
    if (!journeyId && !useSampleData) {
      clearEmptyPhaseRetryTimer();
      emptyPhaseRetryCountRef.current = 0;
      const cachedForContext = contextKey
        ? contextDocumentCacheRef.current[contextKey]
        : undefined;
      setDocument((prev) => {
        // If we have a cached document for this specific context key, restore it.
        if (cachedForContext) return cachedForContext;
        // Keep the previous document when the context is the same (journeyId briefly undefined during session load).
        if (!contextChanged && prev) return prev;
        // Context changed (e.g. switched to a new/pending tab that has no journey) →
        // return null so the parent knows there is nothing to render here.
        // Do NOT fall back to the previous document: that is exactly the bleed-through bug.
        if (contextChanged) return null;
        // Same context, no journey yet – keep whatever is already shown (avoids
        // clearing the view mid-session before a journeyId arrives).
        return prev ?? null;
      });
      setIsLoading(false);
      setError(null);
      return;
    }

    const hasExistingDocument = (documentRef.current?.phases?.length ?? 0) > 0;
    if (!hasExistingDocument) {
      setIsLoading(true);
    }
    setError(null);

    try {
      if (useSampleData) {
        if (myRevision !== loadRevisionRef.current) return;
        clearEmptyPhaseRetryTimer();
        emptyPhaseRetryCountRef.current = 0;
        setDocument(SAMPLE_V3_JOURNEY.flow_json);
        cacheDocumentForContext(SAMPLE_V3_JOURNEY.flow_json);
        setIsLoading(false);
      } else if (journeyId) {
        // View mode: version-scoped draft with view=true.
        // Live/restored: bare draft (no version query params).
        let flowDocument: FlatStrategyFlowDocument;
        if (activeVersionId && isVersionViewMode) {
          const draftResponse = await getVersionDraft(journeyId, activeVersionId, { view: true });
          if (myRevision !== loadRevisionRef.current) return;  // stale — discard
          const raw = draftResponse?.flow_json ?? (draftResponse as unknown as FlatStrategyFlowDocument);
          flowDocument = raw as FlatStrategyFlowDocument;
        } else {
          flowDocument = await getJourneyDraft(journeyId);
          if (myRevision !== loadRevisionRef.current) return;  // stale — discard
        }
        // Check if response has hierarchical structure (V3) or flat structure
        const hasPhases = flowDocument && 
          'phases' in flowDocument && 
          Array.isArray(flowDocument.phases);
        
        if (!hasPhases || !flowDocument.phases || flowDocument.phases.length === 0) {
          const MAX_EMPTY_PHASE_RETRIES = 3;
          const EMPTY_PHASE_RETRY_DELAY_MS = 450;
          if (
            !documentRef.current &&
            emptyPhaseRetryCountRef.current < MAX_EMPTY_PHASE_RETRIES
          ) {
            emptyPhaseRetryCountRef.current += 1;
            clearEmptyPhaseRetryTimer();
            emptyPhaseRetryTimerRef.current = window.setTimeout(() => {
              void loadData();
            }, EMPTY_PHASE_RETRY_DELAY_MS);
            return;
          }

          clearEmptyPhaseRetryTimer();
          emptyPhaseRetryCountRef.current = 0;

          if (documentRef.current) {
            console.warn(
              '[useHierarchicalJourneyFlow] No phases in response, preserving previous document',
            );
          }
          setIsLoading(false);
          return;
        }

        clearEmptyPhaseRetryTimer();
        emptyPhaseRetryCountRef.current = 0;

        const migrationSource: FlatStrategyFlowDocument = flowDocument as unknown as FlatStrategyFlowDocument;
        const migrated = migrateToV3({
          phases: migrationSource.phases?.map((phase) => ({ ...phase })),
          steps: migrationSource.steps?.map((step) => ({ ...step })),
          edges: migrationSource.edges,
          workflow: migrationSource.workflow,
          execution: migrationSource.execution as unknown as StrategyFlowDocumentV3['execution'],
          journey_description: flowDocument.journey_description,
        });
        const prevStepCount = hierarchicalStepCount(documentRef.current);
        const nextStepCount = hierarchicalStepCount(migrated);
        if (prevStepCount > 0 && nextStepCount === 0) {
          clearEmptyPhaseRetryTimer();
          emptyPhaseRetryCountRef.current = 0;
          setIsLoading(false);
          return;
        }

        // Deep-clone so canvas CRUD/layout mutations never corrupt hook/cache state.
        const documentV3 = cloneStrategyFlowDocument(
          migrated as unknown as FlatStrategyFlowDocument,
        ) as unknown as StrategyFlowDocumentV3;

        const prevPhaseCount = documentRef.current?.phases?.length ?? 0;
        const nextPhaseCount = documentV3.phases?.length ?? 0;
        // Skip no-op updates only for automatic live-mode loads. In version view mode,
        // two consecutive versions can have identical step/phase counts but different
        // content (e.g. V2 and V3 both have 2 steps), so we must always apply the
        // update when switching versions.
        if (
          !force &&
          draftScopeKey === "live" &&
          hasExistingDocument &&
          prevPhaseCount === nextPhaseCount &&
          prevStepCount === nextStepCount
        ) {
          setIsLoading(false);
          return;
        }

        setDocument(documentV3);
        cacheDocumentForContext(documentV3);
        setIsLoading(false);
      }
    } catch (err) {
      if (myRevision !== loadRevisionRef.current) return;  // stale error — discard
      console.error('[useHierarchicalJourneyFlow] Error loading data:', err);
      clearEmptyPhaseRetryTimer();
      emptyPhaseRetryCountRef.current = 0;
      setError(err instanceof Error ? err : new Error('Failed to load journey'));
      setIsLoading(false);
    }
  }, [
    journeyId,
    draftScopeKey,
    isVersionViewMode,
    contextKey,
    useSampleData,
    getJourneyDraft,
    getVersionDraft,
    cacheDocumentForContext,
    clearEmptyPhaseRetryTimer,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      clearEmptyPhaseRetryTimer();
    };
  }, [clearEmptyPhaseRetryTimer]);

  const reload = useCallback(() => {
    return loadData({ force: true });
  }, [loadData]);

  return {
    document,
    isLoading,
    error,
    reload,
  };
}

export { SAMPLE_V3_JOURNEY };
