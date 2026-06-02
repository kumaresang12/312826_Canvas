import { Toast } from "@reinvention-ai/canvas-core";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FaExternalLinkAlt } from "react-icons/fa";
import { CiFilter } from "react-icons/ci";
import AmsAskAiStepOnlyPreview from "./AmsAskAiStepOnlyPreview";

type RemediateToast = {
  title: string;
  message?: string;
  variant: "success" | "error" | "info";
};

import {
  type JourneyStepStatusFromApi,
  type ServiceNowDashboardTicketItem,
  useGetChatSessionById,
  useExecuteJourneyAllSteps,
  subscribeRemediationStream,
  useGetServiceNowIncidentsByPriority,
  useGetServiceNowDashboardTickets,
  useGetServiceNowIncidentsMttr,
  useGetServiceNowIncidentsSummary,
  useRemediateServiceNowIncident,
} from "../../api/session-api";
import { useAmsSessionHydrationStore } from "../../stores/useAmsSessionHydrationStore";
import { useHitlStore } from "../../stores/useHitlStore";
import { useRightPanel } from "../../stores";
import { useAuth } from "../../auth/hooks/useAuth";

function normalizeLinkedId(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function getIncidentLinkage(incident: ServiceNowDashboardTicketItem): {
  chatSessionId: string | null;
  journeyId: string | null;
  hasLinkedSessionAndJourney: boolean;
} {
  const chatSessionId = normalizeLinkedId(incident.chat_id);
  const journeyId = normalizeLinkedId(incident.journey_id);

  return {
    chatSessionId,
    journeyId,
    hasLinkedSessionAndJourney: Boolean(chatSessionId && journeyId),
  };
}

type IncidentActionState = {
  chatSessionId: string | null;
  journeyId: string | null;
  journeyStepStatuses: JourneyStepStatusFromApi[] | null;
  canExecute: boolean;
  isHydrationEnabled: boolean;
  isRemediateLoading: boolean;
  isExecuteLoading: boolean;
};

function getIncidentKey(incident: ServiceNowDashboardTicketItem): string {
  return (incident.sys_id || incident.id || "").trim();
}

function createInitialIncidentActionState(
  incident: ServiceNowDashboardTicketItem,
  _index: number,
): IncidentActionState {
  const linkage = getIncidentLinkage(incident);

  return {
    chatSessionId: linkage.chatSessionId,
    journeyId: linkage.journeyId,
    journeyStepStatuses: null,
    canExecute: false,
    isHydrationEnabled: linkage.hasLinkedSessionAndJourney,
    isRemediateLoading: false,
    isExecuteLoading: false,
  };
}

type ActionButtonKind = "remediate" | "execute" | "view" | "none";

const EXECUTED_OR_RUNNING_STATUSES = new Set([
  "execution_started",
  "execution_completed",
  "execution_failed",
]);

const NON_ACTIONABLE_TICKET_STATUSES = new Set([
  "resolved",
  "closed",
  "completed",
]);

function getActionKind(
  row: ServiceNowDashboardTicketItem,
  currentUserId: string | undefined,
): ActionButtonKind {
  const normalizedTicketStatus = (row.status ?? "").trim().toLowerCase();
  const isOwnedByCurrentUser =
    Boolean(row.created_by) && row.created_by === currentUserId;

  // Resolved/closed tickets show actions only when they belong to
  // the current logged-in user.
  if (NON_ACTIONABLE_TICKET_STATUSES.has(normalizedTicketStatus)) {
    if (!isOwnedByCurrentUser) return "none";
  }

  // Tickets tied to another user should never expose row actions.
  if (row.created_by && row.created_by !== currentUserId) return "none";

  // No journey yet → always show Remediate
  if (!row.journey_id) return "remediate";
  // Journey created by current user → Open / Execute
  const normalized = (row.journey_status ?? "").toLowerCase();
  if (EXECUTED_OR_RUNNING_STATUSES.has(normalized)) return "view";
  return "execute";
}

type IncidentStatus = string;

type PrioritySegment = {
  label: string;
  value: number;
  pct: number;
  color: string;
};

function getPriorityColor(code: string, label: string): string {
  const normalizedCode = code.trim();
  const normalizedLabel = label.toLowerCase();
  if (normalizedCode === "1" || normalizedLabel.includes("priority 1"))
    return "#96A4E7";
  if (normalizedCode === "2" || normalizedLabel.includes("priority 2"))
    return "#39B8AA";
  if (normalizedCode === "3" || normalizedLabel.includes("priority 3"))
    return "#E0C988";
  if (normalizedCode === "4" || normalizedLabel.includes("priority 4"))
    return "#D37A8A";
  return "#C2C8D6";
}

function StatusPill({ status }: { status: IncidentStatus }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-[#E7F8F5] px-2.5 py-1 text-[11px] font-medium text-brand-teal">
      <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden />
      {status}
    </span>
  );
}

function DonutChart({
  total,
  segments,
}: {
  total: number;
  segments: PrioritySegment[];
}) {
  let cumulativeOffset = 0;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 42 42" className="h-20 w-20 -rotate-90" aria-hidden>
        <circle
          cx="21"
          cy="21"
          r="15.915"
          fill="transparent"
          stroke="#EEF2F4"
          strokeWidth="5"
        />
        {segments.map((segment) => {
          const pct = Math.max(0, Math.min(segment.pct, 100));
          const circle = (
            <circle
              key={`${segment.label}-${segment.value}`}
              cx="21"
              cy="21"
              r="15.915"
              fill="transparent"
              stroke={segment.color}
              strokeWidth="5"
              strokeDasharray={`${pct} ${100 - pct}`}
              strokeDashoffset={`-${cumulativeOffset}`}
            />
          );
          cumulativeOffset += pct;
          return circle;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[18px] font-semibold leading-none text-text-primary">
          {total}
        </span>
        <span className="mt-0.5 text-[10px] leading-none text-text-secondary">
          Total
        </span>
      </div>
    </div>
  );
}

function AssigneeInitials({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3F5F8] text-[9px] font-semibold text-text-secondary">
      {initials}
    </span>
  );
}

function getTicketType(id: string): string {
  const normalized = (id ?? "").trim();
  const prefix = (normalized.match(/^[A-Za-z]+/)?.[0] ?? "").toUpperCase();
  if (prefix === "CHG") return "Change request";
  if (prefix === "INC") return "Incident";
  if (prefix === "PRB") return "Problem";
  if (prefix === "SCTASK" || prefix === "TASK") return "Task";
  return "Ticket";
}

function formatTicketDate(value: string): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const day = parsed.getDate();
  const month = parsed.toLocaleString("en-US", { month: "short" });
  const hours = String(parsed.getHours()).padStart(2, "0");
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  return `${day} ${month}, ${hours}:${minutes}`;
}

function splitLastUpdated(value: string): { time: string; date: string } {
  const normalized = value.trim();
  if (!normalized) return { time: "-", date: "-" };

  const parts = normalized.split(" ");
  if (parts.length >= 2) {
    return { time: parts.slice(1).join(" "), date: parts[0] };
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return { time: normalized, date: "-" };
  }

  return {
    time: parsed.toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    date: parsed.toLocaleDateString("en-CA"),
  };
}

type AmsIncidentDashboardProps = {
  initialChatSessionId?: string;
  forceAskAiTab?: boolean;
  disableDashboardTab?: boolean;
  /** Step ID to auto-focus in the step preview when the dashboard opens (e.g. from a notification). */
  initialStepId?: string;
  onSelectChatSession?: (chatSessionId: string) => void;
  onActiveTabChange?: (tab: "dashboard" | "ask-ai") => void;
  /** Called when remediation starts and the backend returns a chat_id. */
  onRemediationStarted?: (chatId: string) => void;
  /**
   * Called for every raw SSE event emitted by the remediation stream that
   * `handleRemediate` is already consuming. Letting the parent piggy-back on
   * this single stream avoids opening a duplicate SSE connection just to pipe
   * events into the chat panel.
   */
  onRemediationEvent?: (data: string) => void;
  /** Called when the remediation SSE stream finishes (success or failure). */
  onRemediationComplete?: () => void;
};

export const AmsIncidentDashboard: React.FC<AmsIncidentDashboardProps> = ({
  initialChatSessionId,
  forceAskAiTab = false,
  disableDashboardTab: _disableDashboardTab = false,
  initialStepId,
  onSelectChatSession,
  onActiveTabChange,
  onRemediationStarted,
  onRemediationEvent,
  onRemediationComplete,
}) => {
  const [activeTab, setActiveTab] = useState<"dashboard" | "ask-ai">(
    forceAskAiTab ? "ask-ai" : "dashboard",
  );
  const updateActiveTab = useCallback(
    (nextTab: "dashboard" | "ask-ai") => {
      setActiveTab(nextTab);
      onActiveTabChange?.(nextTab);
    },
    [onActiveTabChange],
  );
  const { user } = useAuth();
  const currentUserId = user?.id;
  const getChatSessionById = useGetChatSessionById();
  const getServiceNowIncidentsSummary = useGetServiceNowIncidentsSummary();
  const getServiceNowIncidentsMttr = useGetServiceNowIncidentsMttr();
  const getServiceNowIncidentsByPriority =
    useGetServiceNowIncidentsByPriority();
  const getServiceNowDashboardTickets = useGetServiceNowDashboardTickets();
  const remediateIncident = useRemediateServiceNowIncident();
  const executeJourneyAll = useExecuteJourneyAllSteps();
  const [remediatingIncidents, setRemediatingIncidents] = useState<
    Record<string, boolean>
  >({});
  const [remediateToast, setRemediateToast] = useState<RemediateToast | null>(
    null,
  );
  const [dashboardTickets, setDashboardTickets] = useState<
    ServiceNowDashboardTicketItem[]
  >([]);
  const [isTicketsLoading, setIsTicketsLoading] = useState(true);
  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);
  const [totalTickets, setTotalTickets] = useState(0);
  const totalPages = Math.max(1, Math.ceil(totalTickets / PAGE_SIZE));

  const STATUS_FILTER_OPTIONS = useMemo(
    () => ["Resolved", "In Progress", "New", "On Hold"] as const,
    [],
  );
  const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
  const [selectedStatusFilters, setSelectedStatusFilters] = useState<string[]>([
    "In Progress",
    "New",
    "On Hold",
  ]);
  const statusFilterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isStatusFilterOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        statusFilterRef.current &&
        !statusFilterRef.current.contains(event.target as Node)
      ) {
        setIsStatusFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isStatusFilterOpen]);

  const toggleStatusFilter = useCallback((status: string) => {
    setSelectedStatusFilters((prev) =>
      prev.includes(status)
        ? prev.filter((value) => value !== status)
        : [...prev, status],
    );
  }, []);

  const filteredDashboardTickets = useMemo(() => {
    if (selectedStatusFilters.length === 0) return [];
    const normalizedSelected = selectedStatusFilters.map((value) =>
      value.trim().toLowerCase(),
    );
    return dashboardTickets.filter((ticket) =>
      normalizedSelected.includes((ticket.status || "").trim().toLowerCase()),
    );
  }, [dashboardTickets, selectedStatusFilters]);

  const [incidentActionStateByKey, setIncidentActionStateByKey] = useState<
    Record<string, IncidentActionState>
  >({});
  const { showChat } = useRightPanel();

  const summaryRequestRef = useRef<unknown>(null);
  const mttrRequestRef = useRef<unknown>(null);
  const priorityRequestRef = useRef<unknown>(null);
  const ticketsRequestRef = useRef<unknown>(null);
  const ticketsRequestSeqRef = useRef(0);
  const autoActivatedJourneyByIncidentRef = useRef<Record<string, string>>({});
  const activeStreamAbortRef = useRef<AbortController | null>(null);

  const refreshTickets = useCallback(async () => {
    const seq = ++ticketsRequestSeqRef.current;
    setIsTicketsLoading(true);
    try {
      const result = await getServiceNowDashboardTickets(
        PAGE_SIZE,
        (currentPage - 1) * PAGE_SIZE,
      );
      if (seq !== ticketsRequestSeqRef.current) return;
      setDashboardTickets(result.items);
      setTotalTickets(result.total);
      setIncidentActionStateByKey((prev) => {
        const next: Record<string, IncidentActionState> = {};
        result.items.forEach((incident, index) => {
          const key = getIncidentKey(incident);
          if (!key) return;
          const existing = prev[key];
          const initialState = createInitialIncidentActionState(
            incident,
            index,
          );
          next[key] = existing
            ? {
                ...existing,
                chatSessionId:
                  existing.chatSessionId ?? initialState.chatSessionId,
                journeyId: existing.journeyId ?? initialState.journeyId,
                journeyStepStatuses:
                  existing.journeyStepStatuses ??
                  initialState.journeyStepStatuses,
              }
            : initialState;
        });
        return next;
      });
    } catch (error) {
      if (seq !== ticketsRequestSeqRef.current) return;
      console.error(
        "[AmsIncidentDashboard] Failed to load dashboard tickets",
        error,
      );
    } finally {
      if (seq === ticketsRequestSeqRef.current) {
        setIsTicketsLoading(false);
      }
    }
  }, [getServiceNowDashboardTickets, currentPage, PAGE_SIZE]);

  const handleExecute = useCallback(
    async (
      row: ServiceNowDashboardTicketItem,
      index: number,
      actionState: IncidentActionState,
    ) => {
      const incidentKey = getIncidentKey(row);
      const optimisticStepStatuses = Array.isArray(
        actionState.journeyStepStatuses,
      )
        ? actionState.journeyStepStatuses.map((step, stepIndex, allSteps) => {
            const normalizedStatus = String(step.status ?? "").toLowerCase();
            const hasEarlierInProgress = allSteps.some(
              (candidate, candidateIndex) =>
                candidateIndex < stepIndex &&
                String(candidate.status ?? "").toLowerCase() === "in_progress",
            );
            if (
              !hasEarlierInProgress &&
              (normalizedStatus === "pending" || normalizedStatus === "default")
            ) {
              return { ...step, status: "in_progress" };
            }
            return step;
          })
        : actionState.journeyStepStatuses;

      if (incidentKey) {
        setIncidentActionStateByKey((prev) => ({
          ...prev,
          [incidentKey]: {
            ...(prev[incidentKey] ?? actionState),
            journeyStepStatuses: optimisticStepStatuses,
            isHydrationEnabled: true,
          },
        }));
      }

      setDashboardTickets((tickets) =>
        tickets.map((ticket) =>
          ticket.id === row.id
            ? {
                ...ticket,
                journey_status: "execution_started",
              }
            : ticket,
        ),
      );

      await openHydratedIncidentSession(row, index, {
        ...actionState,
        journeyStepStatuses: optimisticStepStatuses,
        isHydrationEnabled: true,
      });

      const chatId = actionState.chatSessionId ?? row.chat_id;
      const journeyId = actionState.journeyId ?? row.journey_id;
      if (!chatId || !journeyId) {
        setRemediateToast({
          title: "Unable to execute plan",
          message: "Missing chat or journey reference for this incident.",
          variant: "error",
        });
        return;
      }

      let stepIds: string[] = (actionState.journeyStepStatuses ?? [])
        .map((s) => s.step_id)
        .filter((id): id is string => Boolean(id));
      if (stepIds.length === 0) {
        try {
          const session = await getChatSessionById(chatId);
          stepIds = (session.journey_step_statuses ?? [])
            .map((s) => s.step_id)
            .filter((id): id is string => Boolean(id));
        } catch (error) {
          setRemediateToast({
            title: "Unable to execute plan",
            message:
              error instanceof Error
                ? error.message
                : "Could not load journey steps.",
            variant: "error",
          });
          return;
        }
      }
      if (stepIds.length === 0) {
        console.info(
          "[AmsIncidentDashboard] journey_step_statuses empty; executing journey without explicit step list",
          { chatId, journeyId, incidentId: row.id },
        );
      }

      try {
        await executeJourneyAll({ chatId, journeyId, stepIds });
      } catch (error) {
        setRemediateToast({
          title: "Unable to execute plan",
          message:
            error instanceof Error
              ? error.message
              : "Failed to start execution",
          variant: "error",
        });
      }
    },
    [executeJourneyAll, getChatSessionById],
  );

  const [summaryTotal, setSummaryTotal] = useState<number | null>(null);
  const [summaryDeltaPct, setSummaryDeltaPct] = useState<number | null>(null);
  const [summaryByState, setSummaryByState] = useState<Record<string, number>>(
    {},
  );
  const [isSummaryLoading, setIsSummaryLoading] = useState(true);
  const [mttrAvgHours, setMttrAvgHours] = useState<number | null>(null);
  const [mttrDeltaPct, setMttrDeltaPct] = useState<number | null>(null);
  const [mttrSeries, setMttrSeries] = useState<
    Array<{ date: string; hours: number }>
  >([]);
  const [isMttrLoading, setIsMttrLoading] = useState(true);
  const [priorityTotal, setPriorityTotal] = useState<number | null>(null);
  const [priorityItems, setPriorityItems] = useState<PrioritySegment[]>([]);
  const [isPriorityLoading, setIsPriorityLoading] = useState(true);
  const [selectedIncident, setSelectedIncident] =
    useState<ServiceNowDashboardTicketItem | null>(null);
  const [notificationSelectedStepId, setNotificationSelectedStepId] =
    useState<string | undefined>(undefined);
  const [isAskAiUnlocked, setIsAskAiUnlocked] = useState(forceAskAiTab);
  const handledInitialChatHydrationRef = useRef<string | null>(null);
  const [isInitialAskAiHydrationResolved, setIsInitialAskAiHydrationResolved] =
    useState(false);
  const [initialHydratedJourneyId, setInitialHydratedJourneyId] = useState<
    string | null
  >(null);
  const [initialHydratedStepStatuses, setInitialHydratedStepStatuses] =
    useState<JourneyStepStatusFromApi[] | null>(null);
  const requestSessionHydration = useAmsSessionHydrationStore(
    (state) => state.requestSessionHydration,
  );

  const getIncidentActionState = (
    incident: ServiceNowDashboardTicketItem,
    index: number,
  ): IncidentActionState => {
    const key = getIncidentKey(incident);
    if (!key) {
      return createInitialIncidentActionState(incident, index);
    }
    return (
      incidentActionStateByKey[key] ??
      createInitialIncidentActionState(incident, index)
    );
  };

  const hydrateIncidentSessionState = useCallback(
    async (
      incident: ServiceNowDashboardTicketItem,
      index: number,
      actionState: IncidentActionState,
    ) => {
      if (!actionState.chatSessionId) {
        return actionState;
      }

      let resolvedState = actionState;
      const incidentKey = getIncidentKey(incident);

      if (resolvedState.chatSessionId) {
        try {
          const sessionResponse = await getChatSessionById(
            resolvedState.chatSessionId,
          );
          const fetchedJourneyId =
            normalizeLinkedId(sessionResponse.journey_ids?.[0]) ??
            resolvedState.journeyId;
          const fetchedStepStatuses = Array.isArray(
            sessionResponse.journey_step_statuses,
          )
            ? sessionResponse.journey_step_statuses
            : null;

          const effectiveStepStatuses: JourneyStepStatusFromApi[] | null =
            fetchedStepStatuses && fetchedStepStatuses.length > 0
              ? fetchedStepStatuses
              : null;

          resolvedState = {
            ...resolvedState,
            journeyId: fetchedJourneyId,
            journeyStepStatuses:
              effectiveStepStatuses ?? resolvedState.journeyStepStatuses,
          };

          if (incidentKey) {
            setIncidentActionStateByKey((prev) => ({
              ...prev,
              [incidentKey]: {
                ...(prev[incidentKey] ??
                  createInitialIncidentActionState(incident, index)),
                ...resolvedState,
                isHydrationEnabled: true,
              },
            }));
          }
        } catch (error) {
          console.warn(
            "[AmsIncidentDashboard] Failed to fetch chat session for AMS hydration",
            error,
          );
        }
      }

      return resolvedState;
    },
    [getChatSessionById],
  );

  const activateAskAiForIncident = useCallback(
    async (
      incident: ServiceNowDashboardTicketItem,
      index: number,
      actionState: IncidentActionState,
      options?: {
        openChatPanel?: boolean;
        selectChatSession?: boolean;
        switchToAskAiTab?: boolean;
        /** Skip opening a new SSE stream subscription (e.g. when the caller already owns an active stream). */
        subscribeToStream?: boolean;
        /**
         * Skip the `/v1/chat-sessions/{id}` fetch in `hydrateIncidentSessionState`.
         * Useful when the chat session was just created (e.g. immediately after
         * the remediate stream opens) and the backend hasn't populated any
         * journey/step state for it yet, so the fetch would return nothing
         * useful. Defaults to `true` (hydrate).
         */
        hydrate?: boolean;
      },
    ) => {
      const {
        openChatPanel = true,
        selectChatSession = true,
        switchToAskAiTab = true,
        subscribeToStream = true,
        hydrate = true,
      } = options ?? {};

      setSelectedIncident(incident);
      if (switchToAskAiTab) {
        updateActiveTab("ask-ai");
      }
      if (openChatPanel) {
        showChat();
      }

      const resolvedState = hydrate
        ? await hydrateIncidentSessionState(incident, index, actionState)
        : actionState;

      const hydratedChatSessionId = resolvedState.chatSessionId;
      if (!hydratedChatSessionId) {
        return resolvedState;
      }

      if (selectChatSession) {
        onSelectChatSession?.(hydratedChatSessionId);
      }

      requestSessionHydration({
        chatSessionId: hydratedChatSessionId,
        journeyId: resolvedState.journeyId,
        projectId: null,
        journeyStepStatuses: resolvedState.journeyStepStatuses,
      });

      // Subscribe to the remediation SSE stream for real-time step updates.
      // Skip when the caller already owns an active stream (e.g. handleRemediate)
      // to prevent duplicate HITL dispatches and double event handling.
      if (!subscribeToStream) {
        return resolvedState;
      }

      const STREAM_TERMINAL_STATUSES = new Set([
        "completed",
        "failed",
        "error",
        "execution_completed",
        "execution_failed",
        "resolved",
        "success",
        "done",
      ]);
      const hydratedSteps = resolvedState.journeyStepStatuses ?? [];
      const isJourneyComplete =
        hydratedSteps.length > 0 &&
        hydratedSteps.every((s) =>
          STREAM_TERMINAL_STATUSES.has(
            String(s.status ?? "")
              .trim()
              .toLowerCase(),
          ),
        );
      if (isJourneyComplete) {
        return resolvedState;
      }

      // Abort any previous subscription before opening a new one.
      activeStreamAbortRef.current?.abort();
      const streamAbort = new AbortController();
      activeStreamAbortRef.current = streamAbort;
      const streamIncidentKey = getIncidentKey(incident);
      const streamIncidentId = incident.id;
      const streamChatId = hydratedChatSessionId;
      void subscribeRemediationStream(
        streamChatId,
        { chat_id: streamChatId },
        {
          signal: streamAbort.signal,
          onEvent: (data) => {
            let evt: {
              type?: string;
              metadata?: {
                event?: string;
                journey_id?: string;
                eventStatus?: string;
                [key: string]: unknown;
              };
              [key: string]: unknown;
            };
            try {
              evt = JSON.parse(data);
            } catch {
              return;
            }
            if (!evt || typeof evt !== "object") return;

            if (evt.type === "mcp-ui") {
              const mcpContent =
                typeof evt.content === "string" ? evt.content : "";
              if (mcpContent) {
                let parsedContent: Record<string, unknown> | null = null;
                try {
                  parsedContent = JSON.parse(mcpContent) as Record<
                    string,
                    unknown
                  >;
                } catch {
                  /* ignore */
                }
                const hasHitl =
                  (parsedContent != null && "_hitl" in parsedContent) ||
                  evt.hitl === true;
                if (hasHitl) {
                  useHitlStore.getState().setPending({
                    request_id:
                      typeof evt.request_id === "string" ? evt.request_id : "",
                    message: typeof evt.message === "string" ? evt.message : "",
                    options: Array.isArray(evt.options)
                      ? (evt.options as string[])
                      : [],
                    input_type:
                      typeof evt.input_type === "string" ? evt.input_type : "",
                    scenario:
                      typeof evt.scenario === "string" ? evt.scenario : "",
                    step_id:
                      typeof evt.step_id === "string" ? evt.step_id : null,
                    step_name:
                      typeof evt.step_name === "string" ? evt.step_name : null,
                    tool_name:
                      typeof evt.tool_name === "string" ? evt.tool_name : null,
                    workflow_id:
                      typeof evt.workflow_id === "string"
                        ? evt.workflow_id
                        : null,
                    mcpContent,
                  });
                  window.dispatchEvent(
                    new CustomEvent("hitl-mcp-message", {
                      detail: { content: mcpContent },
                    }),
                  );
                }
              }
              return;
            }

            const meta = evt.metadata;
            if (!meta) return;

            if (evt.type === "system_generated") {
              window.dispatchEvent(
                new CustomEvent("llm-system-event", {
                  detail: { ...meta, chatSessionId: streamChatId },
                }),
              );
            }

            if (evt.type === "system_generated" && meta.event) {
              const statusMap: Record<string, string> = {
                journey_run_started: "execution_started",
                journey_run_completed: "execution_completed",
                journey_run_failed: "execution_failed",
              };
              const mapped = statusMap[meta.event as string];
              if (mapped) {
                setDashboardTickets((tickets) =>
                  tickets.map((t) =>
                    t.id === streamIncidentId
                      ? { ...t, journey_status: mapped }
                      : t,
                  ),
                );
              }

              if (streamIncidentKey) {
                const stepMatch = (meta.event as string).match(
                  /step\s*[:_]?\s*(\d+)\s*[:_\- ]?\s*(started|in_progress|completed|failed|blocked)/i,
                );
                if (stepMatch) {
                  const stepNumber = parseInt(stepMatch[1], 10);
                  const rawEventType = stepMatch[2].toLowerCase();
                  const newStatus =
                    rawEventType === "completed"
                      ? "completed"
                      : rawEventType === "failed" || rawEventType === "blocked"
                        ? "failed"
                        : "in_progress";
                  const UUID_REGEX_SSE =
                    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                  const rawUuid =
                    typeof meta.step_uuid === "string"
                      ? meta.step_uuid.trim()
                      : typeof meta.step_UUID === "string"
                        ? meta.step_UUID.trim()
                        : "";
                  const stepUuid = UUID_REGEX_SSE.test(rawUuid) ? rawUuid : "";
                  const stepIdFromMeta =
                    typeof meta.step_id === "string" && meta.step_id.trim()
                      ? meta.step_id.trim()
                      : `Step: ${stepNumber}`;
                  setIncidentActionStateByKey((prev) => {
                    const existing = prev[streamIncidentKey];
                    if (!existing) return prev;
                    const currentStatuses = existing.journeyStepStatuses ?? [];
                    // Match by step_index, step_id, or step_uuid — stream events never carry
                    // step_name, so we must not create new placeholder entries here.
                    // Hydration (API / draft) is the sole source of truth for step names.
                    const idx = currentStatuses.findIndex(
                      (s) =>
                        (s.step_index != null && s.step_index === stepNumber) ||
                        (stepIdFromMeta && s.step_id === stepIdFromMeta) ||
                        (stepUuid !== "" && s.step_uuid === stepUuid),
                    );
                    const updatedStatuses: JourneyStepStatusFromApi[] =
                      idx >= 0
                        ? currentStatuses.map((s, i) =>
                            i === idx
                              ? {
                                  ...s,
                                  status: newStatus,
                                  // Upgrade step_uuid once the backend resolves it
                                  ...(stepUuid && !s.step_uuid
                                    ? { step_uuid: stepUuid }
                                    : {}),
                                }
                              : s,
                          )
                        : currentStatuses; // No match → don't add placeholder; hydration will catch up
                    return {
                      ...prev,
                      [streamIncidentKey]: {
                        ...existing,
                        journeyStepStatuses: updatedStatuses,
                      },
                    };
                  });
                }
              }
            }
          },
          onComplete: () => {
            void refreshTickets();
          },
        },
      ).catch((err: unknown) => {
        // Ignore AbortError (expected on incident switch / unmount).
        if (err instanceof Error && err.name !== "AbortError") {
          console.warn("[AmsIncidentDashboard] Remediation stream error", err);
        }
      });

      return resolvedState;
    },
    [
      hydrateIncidentSessionState,
      onSelectChatSession,
      refreshTickets,
      requestSessionHydration,
      showChat,
    ],
  );

  // Abort active stream on unmount.
  useEffect(
    () => () => {
      activeStreamAbortRef.current?.abort();
    },
    [],
  );

  const openHydratedIncidentSession = useCallback(
    async (
      incident: ServiceNowDashboardTicketItem,
      index: number,
      actionState: IncidentActionState,
    ) => {
      await activateAskAiForIncident(incident, index, actionState);
    },
    [activateAskAiForIncident],
  );

  const handleRemediate = useCallback(
    async (row: ServiceNowDashboardTicketItem, index: number) => {
      const incidentId = row.id;
      if (!incidentId || remediatingIncidents[incidentId]) return;
      const incidentKey = getIncidentKey(row);
      let remediatedChatSessionIdForFlow = normalizeLinkedId(row.chat_id);
      setRemediatingIncidents((prev) => ({ ...prev, [incidentId]: true }));
      try {
        await remediateIncident(incidentId, {
          onOpen: (meta) => {
            const remediatedChatSessionId = normalizeLinkedId(meta.chat_id);
            remediatedChatSessionIdForFlow = remediatedChatSessionId;
            setDashboardTickets((tickets) =>
              tickets.map((t) =>
                t.id === incidentId
                  ? {
                      ...t,
                      chat_id: remediatedChatSessionId ?? t.chat_id,
                      journey_id: t.journey_id ?? null,
                      journey_status: t.journey_status ?? "DRAFT",
                    }
                  : t,
              ),
            );

            if (incidentKey && remediatedChatSessionId) {
              setIncidentActionStateByKey((prev) => ({
                ...prev,
                [incidentKey]: {
                  ...(prev[incidentKey] ??
                    createInitialIncidentActionState(row, index)),
                  chatSessionId: remediatedChatSessionId,
                  isHydrationEnabled: true,
                },
              }));

              showChat();
              onSelectChatSession?.(remediatedChatSessionId);

              // Immediately open the Ask AI tab with the incident context so the
              // chat panel is visible before the journey is created. We pass
              // `hydrate: false` here because the chat session was just created
              // and has no journey / step state yet — there's nothing for
              // `GET /v1/chat-sessions/{id}` to return. The fetch happens later
              // on the `journey_created` event below, when there's real state
              // to load.
              void activateAskAiForIncident(
                row,
                index,
                {
                  ...(incidentActionStateByKey[incidentKey] ??
                    createInitialIncidentActionState(row, index)),
                  chatSessionId: remediatedChatSessionId,
                  isHydrationEnabled: true,
                },
                {
                  switchToAskAiTab: true,
                  subscribeToStream: false,
                  hydrate: false,
                },
              );

              // Notify parent so it can subscribe to the remediation SSE stream
              // and pipe events directly into the chat panel.
              onRemediationStarted?.(remediatedChatSessionId);
            }

            setRemediateToast({
              title: "Remediation started",
              message: `Journey kicked off for ${incidentId}.`,
              variant: "success",
            });
          },
          onEvent: (data) => {
            // Forward every raw event to the parent so it can pipe them into
            // the chat panel from the SAME stream, instead of opening a second
            // duplicate SSE subscription to `/remediate/stream`.
            onRemediationEvent?.(data);

            let evt: {
              type?: string;
              metadata?: {
                event?: string;
                journey_id?: string;
                eventStatus?: string;
                [key: string]: unknown;
              };
              [key: string]: unknown;
            };
            try {
              evt = JSON.parse(data);
            } catch {
              return;
            }
            if (!evt || typeof evt !== "object") return;

            // ── HITL: mcp-ui events ──────────────────────────────────────────
            if (evt.type === "mcp-ui") {
              const mcpContent =
                typeof evt.content === "string" ? evt.content : "";
              if (mcpContent) {
                let parsedContent: Record<string, unknown> | null = null;
                try {
                  parsedContent = JSON.parse(mcpContent) as Record<
                    string,
                    unknown
                  >;
                } catch {
                  /* ignore */
                }
                const hasHitl =
                  (parsedContent != null && "_hitl" in parsedContent) ||
                  evt.hitl === true;
                if (hasHitl) {
                  useHitlStore.getState().setPending({
                    request_id:
                      typeof evt.request_id === "string" ? evt.request_id : "",
                    message: typeof evt.message === "string" ? evt.message : "",
                    options: Array.isArray(evt.options)
                      ? (evt.options as string[])
                      : [],
                    input_type:
                      typeof evt.input_type === "string" ? evt.input_type : "",
                    scenario:
                      typeof evt.scenario === "string" ? evt.scenario : "",
                    step_id:
                      typeof evt.step_id === "string" ? evt.step_id : null,
                    step_name:
                      typeof evt.step_name === "string" ? evt.step_name : null,
                    tool_name:
                      typeof evt.tool_name === "string" ? evt.tool_name : null,
                    workflow_id:
                      typeof evt.workflow_id === "string"
                        ? evt.workflow_id
                        : null,
                    mcpContent,
                  });
                  window.dispatchEvent(
                    new CustomEvent("hitl-mcp-message", {
                      detail: { content: mcpContent },
                    }),
                  );
                }
              }
              return;
            }

            const meta = evt.metadata;
            if (!meta) return;

            // ── Broadcast all system_generated events as llm-system-event ───
            // This feeds StepProgressEffects so step started/completed badges
            // update in real-time on the journey diagram.
            if (evt.type === "system_generated") {
              window.dispatchEvent(
                new CustomEvent("llm-system-event", {
                  detail: {
                    ...meta,
                    chatSessionId: remediatedChatSessionIdForFlow ?? undefined,
                  },
                }),
              );
            }

            if (
              evt.type === "system_generated" &&
              meta.event === "journey_created" &&
              typeof meta.journey_id === "string"
            ) {
              const newJourneyId = meta.journey_id;
              const targetIncident = {
                ...row,
                chat_id: remediatedChatSessionIdForFlow ?? row.chat_id,
                journey_id: newJourneyId,
              };
              setDashboardTickets((tickets) =>
                tickets.map((t) =>
                  t.id === incidentId ? { ...t, journey_id: newJourneyId } : t,
                ),
              );
              if (incidentKey) {
                setIncidentActionStateByKey((prev) => {
                  const baseState =
                    prev[incidentKey] ??
                    createInitialIncidentActionState(row, index);
                  return {
                    ...prev,
                    [incidentKey]: {
                      ...baseState,
                      journeyId: newJourneyId,
                      isHydrationEnabled: true,
                    },
                  };
                });
              }
              const nextActionState = {
                ...(incidentKey
                  ? (incidentActionStateByKey[incidentKey] ??
                    createInitialIncidentActionState(row, index))
                  : createInitialIncidentActionState(row, index)),
                chatSessionId: remediatedChatSessionIdForFlow,
                journeyId: newJourneyId,
                isHydrationEnabled: true,
              };
              const autoActivationKey = incidentKey ?? incidentId;
              if (
                autoActivatedJourneyByIncidentRef.current[autoActivationKey] !==
                newJourneyId
              ) {
                autoActivatedJourneyByIncidentRef.current[autoActivationKey] =
                  newJourneyId;
                void activateAskAiForIncident(
                  targetIncident,
                  index,
                  nextActionState,
                  {
                    openChatPanel: false,
                    selectChatSession: false,
                    subscribeToStream: false,
                  },
                );
              }
              // NOTE: Intentionally do NOT clear `remediatingIncidents[id]`
              // here. We keep it true through the entire remediation run so
              // the row's action button stays as "Open" (instead of briefly
              // flipping to "Execute" between `journey_created` and
              // `journey_run_started`). The `finally` block at the end of
              // `handleRemediate` performs the final cleanup once the stream
              // actually completes.
              return;
            }

            if (
              evt.type === "system_generated" &&
              meta.event === "agent_activity" &&
              meta.eventStatus === "Awaiting Review"
            ) {
              setDashboardTickets((tickets) =>
                tickets.map((t) =>
                  t.id === incidentId
                    ? { ...t, journey_status: "APPROVED" }
                    : t,
                ),
              );
              return;
            }

            if (evt.type === "system_generated" && meta.event) {
              const statusMap: Record<string, string> = {
                journey_run_started: "execution_started",
                journey_run_completed: "execution_completed",
                journey_run_failed: "execution_failed",
              };
              const mapped = statusMap[meta.event as string];
              if (mapped) {
                setDashboardTickets((tickets) =>
                  tickets.map((t) =>
                    t.id === incidentId ? { ...t, journey_status: mapped } : t,
                  ),
                );
              }

              if (incidentKey) {
                const stepMatch = (meta.event as string).match(
                  /step\s*[:_]?\s*(\d+)\s*[:_\- ]?\s*(started|in_progress|completed|failed|blocked)/i,
                );
                if (stepMatch) {
                  const stepNumber = parseInt(stepMatch[1], 10);
                  const rawEventType = stepMatch[2].toLowerCase();
                  const newStatus =
                    rawEventType === "completed"
                      ? "completed"
                      : rawEventType === "failed" || rawEventType === "blocked"
                        ? "failed"
                        : "in_progress";
                  const UUID_REGEX_SSE2 =
                    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                  const rawUuid2 =
                    typeof meta.step_uuid === "string"
                      ? meta.step_uuid.trim()
                      : typeof meta.step_UUID === "string"
                        ? meta.step_UUID.trim()
                        : "";
                  const stepUuid = UUID_REGEX_SSE2.test(rawUuid2)
                    ? rawUuid2
                    : "";
                  const stepIdFromMeta2 =
                    typeof meta.step_id === "string" && meta.step_id.trim()
                      ? meta.step_id.trim()
                      : `Step: ${stepNumber}`;
                  setIncidentActionStateByKey((prev) => {
                    const existing = prev[incidentKey];
                    if (!existing) return prev;
                    const currentStatuses = existing.journeyStepStatuses ?? [];
                    // Match by step_index, step_id, or step_uuid — stream events never carry
                    // step_name, so we must not create new placeholder entries here.
                    // Hydration (API / draft) is the sole source of truth for step names.
                    const idx = currentStatuses.findIndex(
                      (s) =>
                        (s.step_index != null && s.step_index === stepNumber) ||
                        (stepIdFromMeta2 && s.step_id === stepIdFromMeta2) ||
                        (stepUuid !== "" && s.step_uuid === stepUuid),
                    );
                    const updatedStatuses: JourneyStepStatusFromApi[] =
                      idx >= 0
                        ? currentStatuses.map((s, i) =>
                            i === idx
                              ? {
                                  ...s,
                                  status: newStatus,
                                  // Upgrade step_uuid once the backend resolves it
                                  ...(stepUuid && !s.step_uuid
                                    ? { step_uuid: stepUuid }
                                    : {}),
                                }
                              : s,
                          )
                        : currentStatuses; // No match → don't add placeholder; hydration will catch up
                    return {
                      ...prev,
                      [incidentKey]: {
                        ...existing,
                        journeyStepStatuses: updatedStatuses,
                      },
                    };
                  });
                }
              }
            }
          },
          onComplete: () => {
            onRemediationComplete?.();
            void refreshTickets();
          },
        });
      } catch (error) {
        console.error(
          "[AmsIncidentDashboard] Remediate failed for %s",
          incidentId,
          error,
        );
        const message =
          error instanceof Error
            ? error.message
            : "Failed to start remediation";
        setRemediateToast({
          title: "Unable to start remediation",
          message,
          variant: "error",
        });
      } finally {
        setRemediatingIncidents((prev) => {
          const next = { ...prev };
          delete next[incidentId];
          return next;
        });
      }
    },
    [
      activateAskAiForIncident,
      incidentActionStateByKey,
      onRemediationStarted,
      onRemediationEvent,
      onRemediationComplete,
      onSelectChatSession,
      remediateIncident,
      remediatingIncidents,
      refreshTickets,
      requestSessionHydration,
      showChat,
    ],
  );

  const hydrateStandaloneChatSession = useCallback(
    async (chatSessionId: string) => {
      const normalizedChatSessionId = normalizeLinkedId(chatSessionId);
      if (!normalizedChatSessionId) {
        return null;
      }

      try {
        const sessionResponse = await getChatSessionById(
          normalizedChatSessionId,
        );
        const journeyId = normalizeLinkedId(sessionResponse.journey_ids?.[0]);
        const journeyStepStatuses = Array.isArray(
          sessionResponse.journey_step_statuses,
        )
          ? sessionResponse.journey_step_statuses
          : null;

        requestSessionHydration({
          chatSessionId: normalizedChatSessionId,
          journeyId,
          projectId: null,
          journeyStepStatuses,
        });

        return {
          journeyId,
          journeyStepStatuses,
        };
      } catch (error) {
        console.warn(
          "[AmsIncidentDashboard] Failed to hydrate standalone AMS chat session",
          error,
        );
        return null;
      }
    },
    [getChatSessionById, requestSessionHydration],
  );

  const handleIncidentRowClick = (
    incident: ServiceNowDashboardTicketItem,
    index: number,
  ) => {
    const actionState = getIncidentActionState(incident, index);
    if (!actionState.isHydrationEnabled) {
      return;
    }

    setIsAskAiUnlocked(true);
    void openHydratedIncidentSession(incident, index, actionState);
  };

  useEffect(() => {
    if (activeTab !== "dashboard") return;
    if (summaryRequestRef.current === getServiceNowIncidentsSummary) {
      return;
    }
    summaryRequestRef.current = getServiceNowIncidentsSummary;

    const loadSummary = async () => {
      try {
        const result = await getServiceNowIncidentsSummary();

        const byState = (result.by_state ?? []).reduce<Record<string, number>>(
          (acc, item) => {
            const key = item.state.toLowerCase().replace(/\s+/g, "");
            acc[key] = Number(item.count ?? 0);
            return acc;
          },
          {},
        );

        setSummaryTotal(Number(result.total ?? 0));
        setSummaryDeltaPct(Number(result.delta_pct_vs_last_week ?? 0));
        setSummaryByState(byState);
      } catch (error) {
        console.error(
          "[AmsIncidentDashboard] Failed to load incidents summary",
          error,
        );
      } finally {
        setIsSummaryLoading(false);
      }
    };

    void loadSummary();
  }, [activeTab, getServiceNowIncidentsSummary]);

  useEffect(() => {
    if (activeTab !== "dashboard") return;
    if (mttrRequestRef.current === getServiceNowIncidentsMttr) {
      return;
    }
    mttrRequestRef.current = getServiceNowIncidentsMttr;

    const loadMttr = async () => {
      try {
        const result = await getServiceNowIncidentsMttr(5);
        setMttrAvgHours(Number(result.avg_hours ?? 0));
        setMttrDeltaPct(result.delta_pct_vs_last_week ?? null);
        setMttrSeries(
          (result.series ?? []).map((point) => ({
            date: point.date,
            hours: Number(point.hours ?? 0),
          })),
        );
      } catch (error) {
        console.error(
          "[AmsIncidentDashboard] Failed to load incidents MTTR",
          error,
        );
      } finally {
        setIsMttrLoading(false);
      }
    };

    void loadMttr();
  }, [activeTab, getServiceNowIncidentsMttr]);

  useEffect(() => {
    if (activeTab !== "dashboard") return;
    if (priorityRequestRef.current === getServiceNowIncidentsByPriority) {
      return;
    }
    priorityRequestRef.current = getServiceNowIncidentsByPriority;

    const loadPriority = async () => {
      try {
        const result = await getServiceNowIncidentsByPriority();

        setPriorityTotal(Number(result.total ?? 0));
        setPriorityItems(
          (result.items ?? []).map((item) => ({
            label: item.priority,
            value: Number(item.count ?? 0),
            pct: Number(item.pct ?? 0),
            color: getPriorityColor(item.code, item.priority),
          })),
        );
      } catch (error) {
        console.error(
          "[AmsIncidentDashboard] Failed to load incidents by priority",
          error,
        );
      } finally {
        setIsPriorityLoading(false);
      }
    };

    void loadPriority();
  }, [activeTab, getServiceNowIncidentsByPriority]);

  useEffect(() => {
    if (ticketsRequestRef.current === refreshTickets) {
      return;
    }
    ticketsRequestRef.current = refreshTickets;
    void refreshTickets();
  }, [refreshTickets]);

  useEffect(() => {
    if (forceAskAiTab) {
      setIsAskAiUnlocked(true);
      updateActiveTab("ask-ai");
    }
  }, [forceAskAiTab, updateActiveTab]);

  useEffect(() => {
    const normalizedInitialChatSessionId =
      normalizeLinkedId(initialChatSessionId);
    if (!normalizedInitialChatSessionId || isTicketsLoading) {
      return;
    }

    if (
      handledInitialChatHydrationRef.current === normalizedInitialChatSessionId
    ) {
      return;
    }
    handledInitialChatHydrationRef.current = normalizedInitialChatSessionId;
    setIsInitialAskAiHydrationResolved(false);
    setInitialHydratedJourneyId(null);
    setInitialHydratedStepStatuses(null);

    updateActiveTab("ask-ai");

    let isCancelled = false;
    const hydrateInitialAskAiContext = async () => {
      try {
        const matchedIncidentIndex = dashboardTickets.findIndex(
          (ticket) =>
            normalizeLinkedId(ticket.chat_id) ===
            normalizedInitialChatSessionId,
        );

        if (matchedIncidentIndex >= 0) {
          const matchedIncident = dashboardTickets[matchedIncidentIndex];
          setSelectedIncident(matchedIncident);
          const actionState = getIncidentActionState(
            matchedIncident,
            matchedIncidentIndex,
          );
          setInitialHydratedJourneyId(
            actionState.journeyId ??
              normalizeLinkedId(matchedIncident.journey_id),
          );
          setInitialHydratedStepStatuses(actionState.journeyStepStatuses);
          await openHydratedIncidentSession(
            matchedIncident,
            matchedIncidentIndex,
            {
              ...actionState,
              chatSessionId: normalizedInitialChatSessionId,
              journeyId:
                actionState.journeyId ??
                normalizeLinkedId(matchedIncident.journey_id),
              isHydrationEnabled: true,
            },
          );
          return;
        }

        const hydratedContext = await hydrateStandaloneChatSession(
          normalizedInitialChatSessionId,
        );
        const hydratedJourneyId = hydratedContext?.journeyId ?? null;
        const hydratedStepStatuses =
          hydratedContext?.journeyStepStatuses ?? null;
        setInitialHydratedJourneyId(hydratedJourneyId);
        setInitialHydratedStepStatuses(hydratedStepStatuses);

        if (hydratedJourneyId) {
          const matchedByJourneyIndex = dashboardTickets.findIndex(
            (ticket) =>
              normalizeLinkedId(ticket.journey_id) === hydratedJourneyId,
          );

          if (matchedByJourneyIndex >= 0) {
            const matchedIncident = dashboardTickets[matchedByJourneyIndex];
            setSelectedIncident(matchedIncident);

            const incidentKey = getIncidentKey(matchedIncident);
            if (incidentKey) {
              setIncidentActionStateByKey((prev) => ({
                ...prev,
                [incidentKey]: {
                  ...(prev[incidentKey] ??
                    createInitialIncidentActionState(
                      matchedIncident,
                      matchedByJourneyIndex,
                    )),
                  chatSessionId: normalizedInitialChatSessionId,
                  journeyId: hydratedJourneyId,
                  journeyStepStatuses: hydratedStepStatuses,
                  isHydrationEnabled: true,
                },
              }));
            }
          }
        }
      } finally {
        if (!isCancelled) {
          setIsInitialAskAiHydrationResolved(true);
        }
      }
    };

    void hydrateInitialAskAiContext();

    return () => {
      isCancelled = true;
    };
  }, [
    dashboardTickets,
    hydrateStandaloneChatSession,
    initialChatSessionId,
    isTicketsLoading,
  ]);

  useEffect(() => {
    const normalizedInitialChatSessionId =
      normalizeLinkedId(initialChatSessionId);
    if (!normalizedInitialChatSessionId || dashboardTickets.length === 0) {
      return;
    }

    const matchedIncident =
      dashboardTickets.find(
        (ticket) =>
          normalizeLinkedId(ticket.chat_id) === normalizedInitialChatSessionId,
      ) ??
      (initialHydratedJourneyId
        ? dashboardTickets.find(
            (ticket) =>
              normalizeLinkedId(ticket.journey_id) === initialHydratedJourneyId,
          )
        : undefined);

    if (!matchedIncident) {
      return;
    }

    if (
      selectedIncident &&
      (selectedIncident.sys_id === matchedIncident.sys_id ||
        selectedIncident.id === matchedIncident.id)
    ) {
      return;
    }

    setSelectedIncident(matchedIncident);
  }, [
    dashboardTickets,
    initialChatSessionId,
    initialHydratedJourneyId,
    selectedIncident,
  ]);

  useEffect(() => {
    if (dashboardTickets.length === 0) {
      if (selectedIncident) {
        setSelectedIncident(null);
      }
      return;
    }

    const hasSelectedIncident = selectedIncident
      ? dashboardTickets.some(
          (ticket) =>
            ticket.sys_id === selectedIncident.sys_id ||
            ticket.id === selectedIncident.id,
        )
      : false;

    if (!hasSelectedIncident) {
      const shouldWaitForAmsIncidentBinding =
        forceAskAiTab && Boolean(normalizeLinkedId(initialChatSessionId));
      if (shouldWaitForAmsIncidentBinding) {
        return;
      }
      setSelectedIncident(dashboardTickets[0]);
    }
  }, [dashboardTickets, forceAskAiTab, initialChatSessionId, selectedIncident]);

  const selectedIncidentActionState = useMemo(() => {
    if (!selectedIncident) {
      return null;
    }

    const selectedIndex = dashboardTickets.findIndex(
      (ticket) =>
        ticket.sys_id === selectedIncident.sys_id ||
        ticket.id === selectedIncident.id,
    );

    if (selectedIndex < 0) {
      return null;
    }

    return getIncidentActionState(selectedIncident, selectedIndex);
  }, [dashboardTickets, selectedIncident, incidentActionStateByKey]);

  const activeAskAiChatSessionId =
    normalizeLinkedId(selectedIncidentActionState?.chatSessionId) ??
    normalizeLinkedId(initialChatSessionId);

  useEffect(() => {
    setNotificationSelectedStepId(undefined);
  }, [activeAskAiChatSessionId]);

  useEffect(() => {
    const handleGenWizardStepOutputReceived = async (event: Event) => {
      const detail = (
        event as CustomEvent<{
          chatSessionId?: string;
          journeyId?: string;
          stepId?: string;
        }>
      ).detail;

      const notifiedChatSessionId = normalizeLinkedId(detail?.chatSessionId);
      const currentChatSessionId = normalizeLinkedId(activeAskAiChatSessionId);
      const notifiedStepId = normalizeLinkedId(detail?.stepId);

      console.info(
        "[AmsIncidentDashboard] GenWizard notification chat comparison",
        {
          notificationChatSessionId: notifiedChatSessionId,
          activeChatSessionId: currentChatSessionId,
          matchesActiveChat: Boolean(
            notifiedChatSessionId &&
              currentChatSessionId &&
              notifiedChatSessionId === currentChatSessionId,
          ),
        },
      );

      if (
        !notifiedChatSessionId ||
        !currentChatSessionId ||
        notifiedChatSessionId !== currentChatSessionId ||
        !notifiedStepId
      ) {
        return;
      }

      try {
        const hydratedContext = await hydrateStandaloneChatSession(
          notifiedChatSessionId,
        );
        const hydratedJourneyId =
          hydratedContext?.journeyId ?? normalizeLinkedId(detail?.journeyId);
        const hydratedStepStatuses = hydratedContext?.journeyStepStatuses ?? null;

        if (selectedIncident) {
          const incidentKey = getIncidentKey(selectedIncident);
          const selectedIndex = dashboardTickets.findIndex(
            (ticket) =>
              ticket.sys_id === selectedIncident.sys_id ||
              ticket.id === selectedIncident.id,
          );

          if (incidentKey && selectedIndex >= 0) {
            setIncidentActionStateByKey((prev) => ({
              ...prev,
              [incidentKey]: {
                ...(prev[incidentKey] ??
                  createInitialIncidentActionState(
                    selectedIncident,
                    selectedIndex,
                  )),
                chatSessionId: notifiedChatSessionId,
                journeyId: hydratedJourneyId,
                journeyStepStatuses: hydratedStepStatuses,
                isHydrationEnabled: true,
              },
            }));
          }
        } else {
          setInitialHydratedJourneyId(hydratedJourneyId ?? null);
          setInitialHydratedStepStatuses(hydratedStepStatuses);
        }

        if (hydratedJourneyId) {
          setInitialHydratedJourneyId(hydratedJourneyId);
        }
        if (hydratedStepStatuses) {
          setInitialHydratedStepStatuses(hydratedStepStatuses);
        }

        setNotificationSelectedStepId(notifiedStepId);
      } catch (error) {
        console.warn(
          "[AmsIncidentDashboard] Failed to refresh AMS session after genwizard notification",
          error,
        );
      }
    };

    window.addEventListener(
      "genwizard-step-output-received",
      handleGenWizardStepOutputReceived,
    );
    return () =>
      window.removeEventListener(
        "genwizard-step-output-received",
        handleGenWizardStepOutputReceived,
      );
  }, [
    activeAskAiChatSessionId,
    dashboardTickets,
    hydrateStandaloneChatSession,
    initialChatSessionId,
    selectedIncident,
  ]);

  const openCount = summaryByState.open ?? 0;
  const pendingCount = summaryByState.pending ?? 0;
  const onHoldCount = summaryByState.onhold ?? 0;
  const resolvedSummaryTotal = summaryTotal ?? 0;
  const progressDenominator = Math.max(resolvedSummaryTotal, 1);
  const openWidthPct = useMemo(
    () => Math.min((openCount / progressDenominator) * 100, 100),
    [openCount, progressDenominator],
  );
  const pendingWidthPct = useMemo(
    () => Math.min((pendingCount / progressDenominator) * 100, 100),
    [pendingCount, progressDenominator],
  );
  const onHoldWidthPct = useMemo(
    () => Math.min((onHoldCount / progressDenominator) * 100, 100),
    [onHoldCount, progressDenominator],
  );
  const summaryTrendLabel = `${(summaryDeltaPct ?? 0).toFixed(1)}% vs last week`;

  const mttrValues = useMemo(() => {
    const values = mttrSeries.map((point) => Number(point.hours ?? 0));
    return values.length > 0 ? values : [0, 0, 0, 0, 0];
  }, [mttrSeries]);

  const mttrDateLabels = useMemo(() => {
    const labels = mttrSeries.map((point) => {
      if (!point.date) return "-";
      const date = new Date(point.date);
      if (Number.isNaN(date.getTime())) return point.date;
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    });
    return labels.length > 0 ? labels : ["-", "-", "-", "-", "-"];
  }, [mttrSeries]);

  const mttrChartPoints = useMemo(() => {
    const startX = 8;
    const endX = 296;
    const baselineY = 72;
    const peakY = 14;
    const len = mttrValues.length;
    const maxValue = Math.max(...mttrValues, 0);
    const denominator = maxValue <= 0 ? 1 : maxValue;
    const step = len > 1 ? (endX - startX) / (len - 1) : 0;
    return mttrValues.map((value, index) => {
      const x = startX + step * index;
      const scaled = (value / denominator) * (baselineY - peakY);
      const y = baselineY - scaled;
      return [Number(x.toFixed(2)), Number(y.toFixed(2))] as const;
    });
  }, [mttrValues]);

  const mttrLinePoints = useMemo(
    () => mttrChartPoints.map(([x, y]) => `${x},${y}`).join(" "),
    [mttrChartPoints],
  );

  const mttrAreaPath = useMemo(() => {
    if (mttrChartPoints.length === 0) return "";
    const first = mttrChartPoints[0];
    const last = mttrChartPoints[mttrChartPoints.length - 1];
    const middle = mttrChartPoints
      .slice(1)
      .map(([x, y]) => `L${x} ${y}`)
      .join(" ");
    return `M${first[0]} ${first[1]} ${middle} L${last[0]} 82 L${first[0]} 82 Z`;
  }, [mttrChartPoints]);

  const mttrDisplayValue = mttrAvgHours == null ? "-" : mttrAvgHours.toFixed(1);
  const mttrTrendLabel =
    mttrDeltaPct == null
      ? "N/A vs last week"
      : `${mttrDeltaPct.toFixed(1)}% vs last week`;
  const resolvedPriorityTotal = priorityTotal ?? 0;
  const isAskAiInitialLoading =
    forceAskAiTab &&
    (isTicketsLoading ||
      (Boolean(normalizeLinkedId(initialChatSessionId)) &&
        !isInitialAskAiHydrationResolved));

  const resolvedIncidentForAskAi =
    useMemo<ServiceNowDashboardTicketItem | null>(() => {
      if (selectedIncident) {
        return selectedIncident;
      }

      const normalizedInitialChatSessionId =
        normalizeLinkedId(initialChatSessionId);
      const hasHydratedContext =
        Boolean(normalizedInitialChatSessionId) &&
        (initialHydratedJourneyId != null ||
          (Array.isArray(initialHydratedStepStatuses) &&
            initialHydratedStepStatuses.length > 0));

      if (
        !forceAskAiTab ||
        !hasHydratedContext ||
        !normalizedInitialChatSessionId
      ) {
        return null;
      }

      return {
        id: "AMS Remediate",
        sys_id: initialHydratedJourneyId ?? normalizedInitialChatSessionId,
        summary: "",
        status: "In Progress",
        application: "ServiceNow",
        application_category: "",
        assigned_to_name: "",
        assigned_to_title: "",
        priority: "-",
        completion_pct: 0,
        last_updated: new Date().toISOString(),
        chat_id: normalizedInitialChatSessionId,
        journey_id: initialHydratedJourneyId,
        journey_status: null,
        created_by: null,
        created_by_first_name: null,
        created_by_last_name: null,
      };
    }, [
      selectedIncident,
      initialChatSessionId,
      forceAskAiTab,
      initialHydratedJourneyId,
      initialHydratedStepStatuses,
    ]);

  return (
    <section className="h-full min-h-0 w-full overflow-auto py-5">
      <div className="flex flex-col gap-5 px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[16px] font-medium leading-tight text-text-primary">
              AMS Incident management
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              A real-time incident management dashboard synced from Service Now.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border-light bg-bg-white px-4 text-sm font-medium text-text-primary mr-2"
          >
            <FaExternalLinkAlt className="text-text-secondary" />
            Open in ServiceNow
          </button>
        </div>

        <div className="flex flex-col gap-5">
        <div className="text-sm">
          <div className="flex items-center gap-6 pb-2">
            <button
              type="button"
              onClick={() => updateActiveTab("dashboard")}
              className={`relative pb-0.5 ${activeTab === "dashboard" ? "font-semibold text-text-primary" : "text-text-secondary"}`}
              aria-selected={activeTab === "dashboard"}
            >
              Dashboard
              {activeTab === "dashboard" && (
                <span
                  className="absolute left-0 right-0 top-[calc(100%+8px)] h-0.5 rounded-full bg-brand-teal z-10"
                  aria-hidden
                />
              )}
            </button>
            {(() => {
              const askAiEnabled =
                isAskAiUnlocked &&
                (Boolean(selectedIncident?.chat_id) ||
                  dashboardTickets.some((t) => Boolean(t.chat_id)));
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (askAiEnabled) updateActiveTab("ask-ai");
                  }}
                  disabled={!askAiEnabled}
                  title={
                    askAiEnabled
                      ? undefined
                      : "Remediate an incident to enable Ask AI"
                  }
                  className={`relative pb-0.5 ${
                    activeTab === "ask-ai"
                      ? "font-semibold text-text-primary"
                      : "text-text-secondary"
                  } ${askAiEnabled ? "" : "opacity-50 cursor-not-allowed"}`}
                  aria-selected={activeTab === "ask-ai"}
                >
                  Ask AI
                  {activeTab === "ask-ai" && askAiEnabled && (
                    <span
                      className="absolute left-0 right-0 top-[calc(100%+8px)] h-0.5 rounded-full bg-brand-teal z-10"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })()}
          </div>
          <div className="relative">
            <hr className="m-0 border-0 border-t border-border-light" />
          </div>
        </div>

        {activeTab === "dashboard" ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {isSummaryLoading ? (
                <article
                  className="rounded-xl border border-border-light bg-bg-white p-5"
                  aria-hidden
                >
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 w-40 rounded bg-bg-muted-alt" />
                    <div className="h-11 w-24 rounded bg-bg-muted-alt" />
                    <div className="space-y-2">
                      <div className="h-2 w-full rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[92%] rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[84%] rounded bg-bg-muted-alt" />
                    </div>
                    <div className="h-24 w-full rounded bg-bg-muted-alt" />
                  </div>
                </article>
              ) : (
                <article className="relative rounded-xl border border-border-light bg-bg-white p-5">
                  <span className="absolute right-4 top-3 text-xs text-text-secondary">
                    ↗
                  </span>
                  <p className="text-sm text-text-primary">
                    Incidents assigned to you
                  </p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <p className="text-[44px] font-bold leading-none text-text-primary">
                      {resolvedSummaryTotal}
                    </p>
                    <p className="mb-2 text-xs font-medium text-brand-teal">
                      ↗ {summaryTrendLabel}
                    </p>
                  </div>
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-[74px_1fr_24px] items-center gap-3 text-sm">
                      <span className="text-text-secondary">Open</span>
                      <div className="h-1.5 rounded-full bg-[#E9EDF2]">
                        <div
                          className="h-full rounded-full bg-brand-teal"
                          style={{ width: `${openWidthPct}%` }}
                        />
                      </div>
                      <span className="text-right font-medium text-text-secondary">
                        {openCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-[74px_1fr_24px] items-center gap-3 text-sm">
                      <span className="text-text-secondary">Pending</span>
                      <div className="h-1.5 rounded-full bg-[#E9EDF2]">
                        <div
                          className="h-full rounded-full bg-brand-teal"
                          style={{ width: `${pendingWidthPct}%` }}
                        />
                      </div>
                      <span className="text-right font-medium text-text-secondary">
                        {pendingCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-[74px_1fr_24px] items-center gap-3 text-sm">
                      <span className="text-text-secondary">On hold</span>
                      <div className="h-1.5 rounded-full bg-[#E9EDF2]">
                        <div
                          className="h-full rounded-full bg-brand-teal"
                          style={{ width: `${onHoldWidthPct}%` }}
                        />
                      </div>
                      <span className="text-right font-medium text-text-secondary">
                        {onHoldCount}
                      </span>
                    </div>
                  </div>
                </article>
              )}

              {isMttrLoading ? (
                <article
                  className="rounded-xl border border-border-light bg-bg-white p-5"
                  aria-hidden
                >
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 w-40 rounded bg-bg-muted-alt" />
                    <div className="h-11 w-24 rounded bg-bg-muted-alt" />
                    <div className="space-y-2">
                      <div className="h-2 w-full rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[92%] rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[84%] rounded bg-bg-muted-alt" />
                    </div>
                    <div className="h-24 w-full rounded bg-bg-muted-alt" />
                  </div>
                </article>
              ) : (
                <article className="relative rounded-xl border border-border-light bg-bg-white p-5">
                  <span className="absolute right-4 top-3 text-xs text-text-secondary">
                    ↗
                  </span>
                  <p className="text-sm text-text-primary">
                    Mean time to response
                  </p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <p className="text-[48px] font-bold leading-none text-text-primary">
                      {mttrDisplayValue} hrs
                    </p>
                    <p className="mb-2 text-xs font-medium text-brand-teal">
                      ↗ {mttrTrendLabel}
                    </p>
                  </div>
                  <div className="mt-3">
                    <svg
                      viewBox="0 0 320 92"
                      className="h-24 w-full"
                      aria-label="response trend"
                    >
                      <defs>
                        <linearGradient
                          id="amsTrendFill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#6FD6C9"
                            stopOpacity="0.42"
                          />
                          <stop
                            offset="100%"
                            stopColor="#6FD6C9"
                            stopOpacity="0"
                          />
                        </linearGradient>
                      </defs>
                      <path d={mttrAreaPath} fill="url(#amsTrendFill)" />
                      <polyline
                        fill="none"
                        stroke="#4ABBAD"
                        strokeWidth="2.2"
                        points={mttrLinePoints}
                      />
                      {mttrChartPoints.map(([x, y]) => (
                        <circle
                          key={`${x}-${y}`}
                          cx={x}
                          cy={y}
                          r="2.8"
                          fill="#4ABBAD"
                        />
                      ))}
                    </svg>
                    <div className="mt-1 flex justify-between text-[11px] text-text-secondary">
                      {mttrDateLabels.map((label, index) => (
                        <span key={`${label}-${index}`}>{label}</span>
                      ))}
                    </div>
                  </div>
                </article>
              )}

              {isPriorityLoading ? (
                <article
                  className="rounded-xl border border-border-light bg-bg-white p-5"
                  aria-hidden
                >
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 w-40 rounded bg-bg-muted-alt" />
                    <div className="h-11 w-24 rounded bg-bg-muted-alt" />
                    <div className="space-y-2">
                      <div className="h-2 w-full rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[92%] rounded bg-bg-muted-alt" />
                      <div className="h-2 w-[84%] rounded bg-bg-muted-alt" />
                    </div>
                    <div className="h-24 w-full rounded bg-bg-muted-alt" />
                  </div>
                </article>
              ) : (
                <article className="relative rounded-xl border border-border-light bg-bg-white p-5">
                  <span className="absolute right-4 top-3 text-xs text-text-secondary">
                    ↗
                  </span>
                  <p className="text-sm text-text-primary">
                    Tickets by priority
                  </p>
                  <div className="mt-4 flex items-start gap-5">
                    <DonutChart
                      total={resolvedPriorityTotal}
                      segments={priorityItems}
                    />
                    <ul className="mt-1 flex-1 space-y-2">
                      {priorityItems.map((segment) => (
                        <li
                          key={segment.label}
                          className="grid grid-cols-[10px_1fr_16px_44px] items-center gap-2 text-sm"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: segment.color }}
                            aria-hidden
                          />
                          <span className="text-text-secondary">
                            {segment.label}
                          </span>
                          <span className="text-right font-medium text-text-primary">
                            {segment.value}
                          </span>
                          <span className="text-right text-text-secondary">
                            {segment.pct.toFixed(1)}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              )}
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium text-text-primary">
                All tickets
              </h2>
              <div className="relative" ref={statusFilterRef}>
                <button
                  type="button"
                  onClick={() => setIsStatusFilterOpen((prev) => !prev)}
                  aria-haspopup="true"
                  aria-expanded={isStatusFilterOpen}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-light bg-bg-white px-3 py-1.5 text-sm font-medium text-text-primary"
                >
                  <CiFilter size={18} />
                  Filters
                </button>
                {isStatusFilterOpen && (
                  <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-border-light bg-bg-white shadow-lg">
                    {/* Header: "Status" title, count badge, Clear all */}
                    <div className="flex items-center justify-between border-b border-border-light px-4 py-3">
                      <div className="flex items-center gap-3">
                        <h3 className="text-base font-semibold text-text-primary">
                          Status
                        </h3>
                        <span
                          className="inline-flex items-center justify-center rounded-md border border-border-light px-2 py-0.5 text-[11px] font-medium text-text-secondary"
                          aria-label={`${selectedStatusFilters.length} filters selected`}
                        >
                          {String(selectedStatusFilters.length).padStart(
                            2,
                            "0",
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedStatusFilters([])}
                        className="text-sm font-normal text-text-secondary hover:text-text-primary"
                      >
                        Clear all
                      </button>
                    </div>

                    {/* Options list (always expanded — no accordion) */}
                    <ul className="px-4 py-3 space-y-3">
                      {STATUS_FILTER_OPTIONS.map((status) => {
                        const isChecked =
                          selectedStatusFilters.includes(status);
                        return (
                          <li key={status}>
                            <button
                              type="button"
                              onClick={() => toggleStatusFilter(status)}
                              aria-pressed={isChecked}
                              className="flex w-full items-center gap-3 text-left"
                            >
                              <span
                                className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                                style={{
                                  backgroundColor: "transparent",
                                  borderColor: isChecked
                                    ? "var(--color-primary)"
                                    : "var(--color-border-default)",
                                }}
                                aria-hidden
                              >
                                {isChecked ? (
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{
                                      backgroundColor: "var(--color-primary)",
                                    }}
                                  />
                                ) : null}
                              </span>
                              <span
                                className={`text-sm ${
                                  isChecked
                                    ? "font-medium text-text-primary"
                                    : "font-normal text-text-tertiary"
                                }`}
                              >
                                {status}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <section className="rounded-xl border border-border-light bg-bg-white">
              <div className="overflow-x-auto">
                <table className="min-w-[1320px] w-full text-left">
                  <thead className="text-[11px] text-text-primary">
                    <tr className="border-y border-border-light">
                      <th className="w-10 px-5 py-3 font-medium">
                        <span className="block h-4 w-4 rounded-[4px] border border-brand-teal" />
                      </th>
                      <th className="px-2 py-3 font-medium">ID and Summary</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Application</th>
                      <th className="px-5 py-3 font-medium">Assigned to</th>
                      <th className="px-5 py-3 font-medium">Priority</th>
                      <th className="px-5 py-3 font-medium">Completion</th>
                      <th className="px-5 py-3 font-medium">Last updated</th>
                      <th className="px-5 py-3 font-medium">Owned By</th>
                      <th className="px-5 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isTicketsLoading ? (
                      Array.from({ length: 6 }).map((_, index) => (
                        <tr
                          key={`ticket-row-skeleton-${index}`}
                          className="border-b border-border-light last:border-0"
                        >
                          <td className="px-5 py-4">
                            <div className="h-4 w-4 rounded-[4px] bg-bg-muted-alt animate-pulse" />
                          </td>
                          <td className="px-2 py-4" colSpan={9}>
                            <div className="h-4 w-full rounded bg-bg-muted-alt animate-pulse" />
                          </td>
                        </tr>
                      ))
                    ) : filteredDashboardTickets.length === 0 ? (
                      <tr>
                        <td
                          className="px-5 py-10 text-center text-sm text-text-secondary"
                          colSpan={9}
                        >
                          No tickets available.
                        </td>
                      </tr>
                    ) : (
                      filteredDashboardTickets.map((row, index) => {
                        const actionState = getIncidentActionState(row, index);
                        const isRowClickable = actionState.isHydrationEnabled;
                        const appLabel =
                          row.application.trim() ||
                          row.application_category.trim() ||
                          "-";
                        const assigneeName = row.assigned_to_name.trim();
                        const assigneeTitle =
                          row.assigned_to_title.trim() || "-";
                        const priorityLabel = row.priority.trim() || "-";
                        const { time, date } = splitLastUpdated(
                          row.last_updated,
                        );
                        const completion = Math.max(
                          0,
                          Math.min(100, Number(row.completion_pct ?? 0)),
                        );
                        // True once a remediation has been initiated for this
                        // row in this session (or already exists from a prior
                        // run). Drives BOTH the action button label ("Open"
                        // instead of "Remediate"/"Execute") AND the status
                        // pill ("In Progress" instead of "New").
                        const isRemediatingRow = Boolean(
                          remediatingIncidents[row.id],
                        );
                        const hasInitiatedRemediation =
                          Boolean(row.chat_id) &&
                          (Boolean(row.journey_id) || isRemediatingRow);
                        // ServiceNow may keep `status` as "New" even after we
                        // start a remediation. Reflect the user-facing state
                        // by showing "In Progress" once they've kicked off the
                        // run, while leaving non-"New" statuses untouched.
                        const isStatusNew =
                          (row.status ?? "").trim().toLowerCase() === "new";
                        const displayStatus =
                          hasInitiatedRemediation && isStatusNew
                            ? "In Progress"
                            : row.status || "-";

                        return (
                          <tr
                            key={row.sys_id || row.id}
                            className={`border-b border-border-light last:border-0 ${selectedIncident?.sys_id === row.sys_id ? "bg-bg-muted" : ""} ${isRowClickable ? "cursor-pointer" : "cursor-default"}`}
                            onClick={() => handleIncidentRowClick(row, index)}
                          >
                            <td className="px-5 py-4 align-top">
                              <span className="mt-1 block h-4 w-4 rounded-[4px] border border-brand-teal" />
                            </td>
                            <td className="px-2 py-4 align-top">
                              <p className="text-[13px] font-medium leading-5 text-text-secondary">
                                {row.id}
                              </p>
                              <p className="text-[13px] font-medium leading-5 text-text-primary">
                                {row.summary || "-"}
                              </p>
                            </td>
                            <td className="px-5 py-4 align-top">
                              <StatusPill status={displayStatus} />
                            </td>
                            <td className="px-5 py-4 align-top">
                              <p className="text-[13px] font-medium leading-5 text-text-primary">
                                {appLabel}
                              </p>
                              <p className="text-[11px] leading-4 text-text-secondary">
                                {row.application_category || "-"}
                              </p>
                            </td>
                            <td className="px-5 py-4 align-center">
                              <div className="flex items-center gap-2.5">
                                {assigneeName ? (
                                  <AssigneeInitials name={assigneeName} />
                                ) : (
                                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3F5F8] text-[9px] font-semibold text-text-secondary">
                                    --
                                  </span>
                                )}
                                <div>
                                  <p className="text-[13px] font-medium leading-5 text-text-primary">
                                    {assigneeName || "Unassigned"}
                                  </p>
                                  <p className="text-[11px] leading-4 text-text-secondary">
                                    {assigneeTitle}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4 align-top">
                              <p className="text-[13px] font-medium leading-5 text-text-primary">
                                {priorityLabel}
                              </p>
                            </td>
                            <td className="px-5 py-4 align-top">
                              <div className="w-[170px]">
                                <div className="mb-1.5 flex items-center justify-between text-[11px] leading-4">
                                  <span className="text-text-secondary">
                                    Completed
                                  </span>
                                  <span className="font-semibold text-text-secondary">
                                    {completion}%
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-bg-muted-alt">
                                  <div
                                    className="h-full rounded-full bg-brand-teal"
                                    style={{ width: `${completion}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4 align-top">
                              <p className="text-[13px] font-semibold leading-5 text-text-primary">
                                {time}
                              </p>
                              <p className="text-[11px] leading-4 text-text-secondary">
                                {date}
                              </p>
                            </td>
                            <td className="px-5 py-4 align-top">
                              {row.chat_id &&
                              (row.created_by_first_name ||
                                row.created_by_last_name ||
                                row.created_by) ? (
                                <div className="flex items-center gap-2">
                                  {row.created_by_first_name ||
                                  row.created_by_last_name ? (
                                    <AssigneeInitials
                                      name={`${row.created_by_first_name ?? ""} ${row.created_by_last_name ?? ""}`.trim()}
                                    />
                                  ) : null}
                                  <p className="text-[13px] font-medium leading-5 text-text-primary">
                                    {[
                                      row.created_by_first_name,
                                      row.created_by_last_name,
                                    ]
                                      .filter(Boolean)
                                      .join(" ") || row.created_by}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[13px] text-text-secondary">
                                  -
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4 align-top">
                              {(() => {
                                const baseKind = getActionKind(
                                  row,
                                  currentUserId,
                                );
                                // Journey created by a different user → no button,
                                // regardless of hasInitiatedRemediation.
                                if (baseKind === "none") return null;
                                const isRemediating = isRemediatingRow;
                                // `hasInitiatedRemediation` is computed at the
                                // row level above (also drives the status
                                // pill). Once a remediation has been initiated
                                // — either kicked off this session or from a
                                // prior/in-flight run — the action becomes
                                // "Open" instead of "Remediate" / "Execute".
                                const kind: ActionButtonKind =
                                  hasInitiatedRemediation ? "view" : baseKind;
                                const label =
                                  kind === "remediate"
                                    ? isRemediating
                                      ? "Starting…"
                                      : "Remediate"
                                    : kind === "execute"
                                      ? "Execute"
                                      : "Open";
                                const disabled =
                                  kind === "remediate"
                                    ? isRemediating
                                    : !row.chat_id;
                                const onClick =
                                  kind === "remediate"
                                    ? () => handleRemediate(row, index)
                                    : kind === "execute"
                                      ? () => {
                                          void handleExecute(
                                            row,
                                            index,
                                            actionState,
                                          );
                                        }
                                      : () => {
                                          void openHydratedIncidentSession(
                                            row,
                                            index,
                                            actionState,
                                          );
                                        };
                                return (
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setIsAskAiUnlocked(true);
                                      onClick();
                                    }}
                                    disabled={disabled}
                                    className="inline-flex items-center rounded-md border border-brand-teal px-3 py-1.5 text-[12px] font-semibold text-brand-teal transition-colors hover:bg-[#E7F8F5] disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {label}
                                  </button>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border-light px-5 py-3">
                  <span className="text-sm text-text-secondary">
                    {totalTickets === 0
                      ? "No results"
                      : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, totalTickets)} of ${totalTickets}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-border-light text-sm text-text-secondary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      ‹
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((page) => {
                        if (totalPages <= 7) return true;
                        if (page === 1 || page === totalPages) return true;
                        return Math.abs(page - currentPage) <= 2;
                      })
                      .reduce<(number | "…")[]>((acc, page, i, arr) => {
                        if (
                          i > 0 &&
                          typeof arr[i - 1] === "number" &&
                          (arr[i - 1] as number) + 1 < page
                        ) {
                          acc.push("…");
                        }
                        acc.push(page);
                        return acc;
                      }, [])
                      .map((item, i) =>
                        item === "…" ? (
                          <span
                            key={`ellipsis-${i}`}
                            className="px-1 text-sm text-text-tertiary"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setCurrentPage(item as number)}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded border text-sm transition-colors ${
                              currentPage === item
                                ? "border-[var(--color-primary)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] font-medium text-[var(--color-primary)]"
                                : "border-border-light text-text-secondary hover:bg-bg-muted"
                            }`}
                          >
                            {item}
                          </button>
                        ),
                      )}
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={currentPage === totalPages}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-border-light text-sm text-text-secondary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Next page"
                    >
                      ›
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : (
          <section className="min-h-[420px]">
            {isAskAiInitialLoading ? (
              <div className="flex min-h-[420px] items-center justify-center px-6 text-sm text-text-secondary">
                Loading incident context for Ask AI...
              </div>
            ) : resolvedIncidentForAskAi ? (
              <div className="h-full min-h-[420px]">
                {/* Ticket details banner */}
                <div className="flex items-center gap-4 border-b border-border-light pl-0 pr-5 py-4">
                  <button
                    type="button"
                    onClick={() => updateActiveTab("dashboard")}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border-light text-sm text-text-secondary transition-colors hover:bg-bg-muted"
                    aria-label="Back to dashboard"
                  >
                    ←
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-body-md-large font-semibold leading-snug text-text-primary">
                      {resolvedIncidentForAskAi.summary || resolvedIncidentForAskAi.id}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0 text-body-sm text-text-secondary">
                      <span>{getTicketType(resolvedIncidentForAskAi.id)}</span>
                      {resolvedIncidentForAskAi.id && (
                        <>
                          <span aria-hidden className="text-border-default">•</span>
                          <span>{resolvedIncidentForAskAi.id}</span>
                        </>
                      )}
                      {resolvedIncidentForAskAi.last_updated && (
                        <>
                          <span aria-hidden className="text-border-default">•</span>
                          <span>{formatTicketDate(resolvedIncidentForAskAi.last_updated)}</span>
                        </>
                      )}
                      {(() => {
                        const ownerName = [
                          resolvedIncidentForAskAi.created_by_first_name,
                          resolvedIncidentForAskAi.created_by_last_name,
                        ]
                          .filter(Boolean)
                          .join(" ") ||
                          resolvedIncidentForAskAi.created_by ||
                          resolvedIncidentForAskAi.assigned_to_name ||
                          null;
                        return ownerName ? (
                          <>
                            <span aria-hidden className="text-border-default">•</span>
                            <span>Owner {ownerName}</span>
                          </>
                        ) : null;
                      })()}
                    </p>
                  </div>
                </div>
                <AmsAskAiStepOnlyPreview
                  incident={resolvedIncidentForAskAi}
                  stepStatuses={
                    selectedIncidentActionState?.journeyStepStatuses ??
                    initialHydratedStepStatuses ??
                    undefined
                  }
                  journeyId={
                    selectedIncidentActionState?.journeyId ??
                    initialHydratedJourneyId ??
                    undefined
                  }
                  initialSelectedStepId={
                    notificationSelectedStepId ?? initialStepId
                  }
                />
              </div>
            ) : (
              <div className="flex min-h-[420px] items-center justify-center px-6 text-sm text-text-secondary">
                Select an incident from Dashboard to load Preview in Ask AI.
              </div>
            )}
          </section>
        )}
        </div>
      </div>
      {remediateToast && (
        <Toast
          title={remediateToast.title}
          message={remediateToast.message}
          variant={remediateToast.variant}
          onClose={() => setRemediateToast(null)}
        />
      )}
    </section>
  );
};
