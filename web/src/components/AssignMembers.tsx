import { Dropdown, type DropdownOption } from "@reinvention-ai/canvas-core";
import type { FC } from "react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { FiCheck, FiSearch, FiTrash2, FiCalendar, FiAlertCircle } from "react-icons/fi";

import { useAuth } from "../auth/hooks/useAuth";
import {
  useCreateWorklistTask,
  useGetChatSessionById,
  useListUsers,
  useListWorklistAssignees,
} from "../api/session-api";
import { useCanvasSessionStore } from "@/stores";

/* ── types ── */
type MemberRole = "Review" | "Approve" | "Provide Input";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  due_date?: string;
  [key: string]: unknown;
}

/* ── constants ── */
const ROLE_OPTIONS: DropdownOption[] = [
  { id: "review", label: "Review", value: "Review" },
  { id: "approve", label: "Approve", value: "Approve" },
  { id: "provide-input", label: "Provide Input", value: "Provide Input" },
];

const AVATAR_COLOR_CYCLE = [
  "bg-purple-600",
  "bg-teal-500",
  "bg-pink-500",
  "bg-amber-500",
  "bg-blue-500",
  "bg-green-600",
  "bg-indigo-500",
  "bg-rose-500",
];

const getInitial = (name: string) =>
  name?.trim() ? name?.trim()[0].toUpperCase() : "";

/* ── component ── */
interface AssignMembersProps {
  onMembersChange?: (members: Member[]) => void;
  taskMeta?: Record<string, unknown>;
  onSaveSuccess?: () => void;
  onRegisterSave?: (saveFn: () => Promise<void>) => void;
}

const AssignMembers: FC<AssignMembersProps> = ({
  onMembersChange,
  taskMeta,
  onSaveSuccess,
  onRegisterSave,
}) => {
  const { user: currentUser } = useAuth();
  const createWorklistTask = useCreateWorklistTask();
  const getChatSessionById = useGetChatSessionById();
  const listUsers = useListUsers();
  const listWorklistAssignees = useListWorklistAssignees();
  const inputId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const journeyId = useCanvasSessionStore(
    (s) => s.journeyId ?? s.journeyIds?.[0] ?? null,
  );
  const chatId = useCanvasSessionStore((s) => s.chatId);
  const storedProjectId = useCanvasSessionStore((s) => s.projectId);
  const storedProjectName = useCanvasSessionStore((s) => s.projectName);
  const cachedUsers = useCanvasSessionStore((s) => s.cachedUsers);
  const cachedAssignees = useCanvasSessionStore((s) => s.cachedAssignees);
  const [availableUsers, setAvailableUsers] = useState<
    { id: string; name: string; email: string }[]
  >([]);
  const [query, setQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showNoProjectModal, setShowNoProjectModal] = useState(false);
  const [members, setMembers] = useState<Member[]>(() => {
    const name = currentUser?.name ?? "Jeremy Zucker";
    const email = currentUser?.email ?? "jeremyzucker@email.com";
    return [
      {
        id: currentUser?.id ?? "me",
        name,
        email,
        role: "Review" as MemberRole,
      },
    ];
  });

  const teamMembers = members;

  /* derive phase_id and step_id from taskMeta for the assignees API */
  const phaseId = useMemo(() => {
    if (!taskMeta) return null;
    const phase = taskMeta.phase as { phase_id?: string } | undefined;
    return (
      phase?.phase_id ??
      (taskMeta.phase_id as string | undefined) ??
      (taskMeta.phaseId as string | undefined) ??
      null
    );
  }, [taskMeta]);

  const stepId = useMemo(() => {
    if (!taskMeta) return null;
    return (
      (taskMeta.step_id as string | undefined) ??
      (taskMeta.stepId as string | undefined) ??
      null
    );
  }, [taskMeta]);

  const stepName = useMemo(() => {
    if (!taskMeta) return null;
    return (
      (taskMeta.step_name as string | undefined) ??
      (taskMeta.stepName as string | undefined) ??
      null
    );
  }, [taskMeta]);

  /* Track previous stepId+stepName to detect changes and force a fresh fetch */
  const prevStepRef = useRef<{ stepId: string | null; stepName: string | null }>({
    stepId: null,
    stepName: null,
  });

  /* If journeyId is not in the store yet, fetch it from the chat session API */
  useEffect(() => {
    if (journeyId || !chatId) return;

    getChatSessionById(chatId)
      .then((session) => {
        const ids = session.journey_ids ?? [];
        const primary = ids[0] ?? null;
        useCanvasSessionStore.getState().setSessionIds({
          journeyId: primary,
          journeyIds: ids,
        });
      })
      .catch((err) => {
        console.error('[AssignMembers] failed to fetch journeyId from chat session:', err);
      });
  }, [journeyId, chatId, getChatSessionById]);

  /* Load users from cache or fetch once per session */
  useEffect(() => {
    if (cachedUsers.length > 0) {
      setAvailableUsers(
        cachedUsers.map((u) => ({ id: u.user_id, name: u.name, email: u.email })),
      );
      return;
    }
    listUsers()
      .then((users) => {
        useCanvasSessionStore.getState().setCachedUsers(users);
        setAvailableUsers(
          users.map((u) => ({ id: u.user_id, name: u.name, email: u.email })),
        );
      })
      .catch((err) => {
        console.error('[AssignMembers] failed to load users', err);
      });
  }, [cachedUsers, listUsers]);

  /* Load assignees from cache on mount; always re-fetch when step_id or step_name changes */
  useEffect(() => {
    if (!phaseId || !stepId) return;

    const stepChanged =
      prevStepRef.current.stepId !== stepId ||
      prevStepRef.current.stepName !== stepName;

    prevStepRef.current = { stepId, stepName };

    const cached = cachedAssignees[stepId];
    const resolvedUsers = cachedUsers.length > 0 ? cachedUsers : [];

    const applyAssignees = (assignees: typeof cached) => {
      if (!assignees) return;
      const userMap = new Map(resolvedUsers.map((u) => [u.user_id, u]));
      const seen = new Set<string>();
      const deduped = assignees.filter((a) => {
        if (seen.has(a.user_id)) return false;
        seen.add(a.user_id);
        return true;
      });
      setMembers(
        deduped.map((a) => {
          const u = userMap.get(a.user_id);
          return {
            id: a.user_id,
            name: u?.name ?? a.name ?? a.user_id,
            email: u?.email ?? a.email ?? "",
            role: (a.task_type as MemberRole) ?? "Review",
            due_date: a.due_date,
          };
        }),
      );
    };

    if (cached && !stepChanged) {
      applyAssignees(cached);
      return;
    }

    listWorklistAssignees(phaseId, stepId)
      .then((assignees) => {
        useCanvasSessionStore.getState().setCachedAssignees(stepId, assignees);
        applyAssignees(assignees);
      })
      .catch((err) => {
        console.error('[AssignMembers] failed to load assignees', err);
      });
  }, [cachedAssignees, cachedUsers, phaseId, stepId, stepName, listWorklistAssignees]);

  // Normalize any date/datetime string to a full ISO 8601 datetime at end-of-day UTC.
  // If input is YYYY-MM-DD, returns YYYY-MM-DDT23:59:59.000Z. Falls back to today EOD.
  const toEndOfDayISO = (input?: string): string => {
    if (!input) {
      const d = new Date();
      return new Date(
        Date.UTC(
          d.getUTCFullYear(),
          d.getUTCMonth(),
          d.getUTCDate(),
          23,
          59,
          59,
        ),
      ).toISOString();
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
      const [y, mo, day] = input.split("-").map(Number);
      return new Date(Date.UTC(y, mo - 1, day, 23, 59, 59)).toISOString();
    }
    const parsed = new Date(input);
    return isNaN(parsed.getTime())
      ? toEndOfDayISO(undefined)
      : parsed.toISOString();
  };

  const buildPayload = (meta: Record<string, unknown>, activeMembers: Member[]) => {
    const rawDue =
      (meta.due_date ??
      meta.dueDate ??
      activeMembers.find((m) => m.due_date)?.due_date) as string | undefined;
    const computedDueDate = toEndOfDayISO(rawDue);
    const metaPhase = meta.phase as { phase_id?: string; phase_name?: string } | undefined;

    return {
      project_id: (meta.project_id ?? meta.projectId ?? storedProjectId ?? "") as string,
      project_name: (meta.project_name ?? meta.projectName ?? storedProjectName ?? "") as string,
      journey_id: (journeyId ?? meta.journey_id ?? meta.journeyId ?? "") as string,
      phase: {
        phase_id: (metaPhase?.phase_id ?? meta.phase_id ?? meta.phaseId ?? "") as string,
        phase_name: (metaPhase?.phase_name ?? meta.phase_name ?? meta.phaseName ?? "") as string,
      },
      step_id: (meta.step_id ?? meta.stepId ?? "") as string,
      chat_id: (meta.chat_id ?? meta.chatId ?? "") as string,
      step_name: (meta.step_name ?? meta.stepName ?? "") as string,
      task_type: (meta.task_type ?? meta.taskType ?? "task") as string,
      due_date: computedDueDate,
      assignees: activeMembers.map((m) => ({
        user_id: m.id,
        role: m.role,
        status: "active",
        message: "",
        completed: "false",
        completed_at: "",
      })),
    };
  };

  const handleSave = useCallback(async () => {
    const resolvedProjectId =
      taskMeta?.project_id ?? taskMeta?.projectId ?? storedProjectId;
    const resolvedProjectName =
      taskMeta?.project_name ?? taskMeta?.projectName ?? storedProjectName;

    if (!resolvedProjectId || !resolvedProjectName) {
      setShowNoProjectModal(true);
      return;
    }

    if (!taskMeta) {
      console.warn("[AssignMembers] taskMeta not provided; skipping save");
      return;
    }
    const payload = buildPayload(taskMeta, members);
    try {
      await createWorklistTask(payload);
      onSaveSuccess?.();
    } catch (err) {
      console.error("[AssignMembers] save error", err);
    }
  }, [taskMeta, members, onSaveSuccess, createWorklistTask]);

  useEffect(() => {
    onRegisterSave?.(handleSave);
    return () => {
      // unregister: set to noop
      onRegisterSave?.(async () => {});
    };
  }, [handleSave, onRegisterSave]);
  /* filtered search results */
  const filteredUsers = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.id));
    const available = availableUsers.filter((u) => !memberIds.has(u.id));
    const term = query.trim().toLowerCase();
    if (!term) return available;
    return available.filter(
      (u) =>
        u.name.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term),
    );
  }, [query, members, availableUsers]);

  /* toggle selection in search dropdown */
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  /* add selected users */
  const handleAdd = useCallback(() => {
    const toAdd: Member[] = availableUsers
      .filter((u) => selectedIds.includes(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: "Review" as MemberRole,
      }));
    setMembers((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const uniqueToAdd = toAdd.filter((m) => !existingIds.has(m.id));
      const updated = [...prev, ...uniqueToAdd];
      onMembersChange?.(updated);
      return updated;
    });
    setSelectedIds([]);
    setQuery("");
    setShowDropdown(false);
  }, [selectedIds, onMembersChange, availableUsers]);

  /* cancel search */
  const handleCancel = () => {
    setSelectedIds([]);
    setQuery("");
    setShowDropdown(false);
  };

  /* role change */
  const handleRoleChange = (memberId: string, newRole: MemberRole) => {
    setMembers((prev) => {
      const updated = prev.map((m) =>
        m.id === memberId ? { ...m, role: newRole } : m,
      );
      onMembersChange?.(updated);
      return updated;
    });
  };

  /* remove member */
  const handleRemove = (memberId: string) => {
    setMembers((prev) => {
      const updated = prev.filter((m) => m.id !== memberId);
      onMembersChange?.(updated);
      return updated;
    });
  };

  /* close dropdown on outside click */
  useEffect(() => {
    if (!showDropdown) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDropdown(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [showDropdown]);

  const getAvatarColor = (id: string) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = id.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLOR_CYCLE[Math.abs(hash) % AVATAR_COLOR_CYCLE.length];
  };

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg bg-[var(--color-bg-white)] font-sans">
      {/* No-project warning modal */}
      {showNoProjectModal &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
            <div className="relative w-full max-w-sm rounded-2xl bg-white px-8 py-8 shadow-xl text-center">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowNoProjectModal(false)}
                className="absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border border-[#e1e6ea] text-[#75787a] hover:bg-[#f3f4f6] transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
              </button>

              <div className="mb-4 flex justify-center">
                <FiAlertCircle className="h-10 w-10 text-[#f59e0b]" />
              </div>

              <h2 className="mb-2 text-[17px] font-semibold text-[#1b203c]">
                No Project Found
              </h2>
              <p className="text-sm leading-relaxed text-[#75787a]">
                You need to create a project before assigning team
                members. Please create a project first and then come back to
                assign tasks.
              </p>

              <button
                type="button"
                onClick={() => setShowNoProjectModal(false)}
                className="mt-6 w-full rounded-lg bg-[#1b203c] py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                Close
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Header */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {/* ── Heading */}
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[color:var(--color-text-primary)]">
            Team Members ({teamMembers.length})
          </h3>
        </div>

        {/* ── Search / Add Members ── */}
        <div ref={dropdownRef} className="relative flex flex-col gap-1.5 mb-6">
          <label
            htmlFor={inputId}
            className="text-xs font-medium text-[color:var(--color-text-primary)]"
          >
            Add Members
          </label>
          <div className="relative">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--color-text-tertiary)]" />
            <input
              id={inputId}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim() !== "") setShowDropdown(true);
              }}
              onFocus={() => {
                if (query.trim() !== "" || filteredUsers.length > 0)
                  setShowDropdown(true);
              }}
              placeholder="Search by name or email"
              className="h-10 w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] pl-9 pr-3 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
            />
          </div>

          {/* Dropdown */}
          {showDropdown && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-lg overflow-hidden">
              <div className="flex max-h-48 flex-col gap-1 overflow-y-auto p-2">
                {filteredUsers.length === 0 ? (
                  <div className="py-3 text-center text-sm text-[color:var(--color-text-secondary)]">
                    No users found
                  </div>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelected = selectedIds.includes(user.id);
                    return (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => toggleSelection(user.id)}
                        className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors ${
                          isSelected
                            ? "border border-[var(--color-border-default)] bg-[var(--color-bg-muted)]"
                            : "border border-transparent bg-transparent hover:bg-[var(--color-bg-hover)]"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <div
                            className={`flex h-7 w-7 items-center justify-center rounded-full text-white text-xs font-medium ${getAvatarColor(user.id)}`}
                          >
                            {getInitial(user.name)}
                          </div>
                          <span className="text-sm text-[color:var(--color-text-primary)]">
                            {user.name},{" "}
                            <span className="font-normal text-[color:var(--color-text-secondary)]">
                              {user.email}
                            </span>
                          </span>
                        </span>
                        {isSelected && (
                          <FiCheck className="h-4 w-4 text-[var(--color-primary)]" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
              {/* Actions */}
              <div className="flex justify-end gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 py-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-3 py-1 text-sm text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={selectedIds.length === 0}
                  className="rounded bg-[var(--color-primary)] px-4 py-1 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Team Members list ── */}
        {teamMembers.length > 0 && (
          <div className="flex flex-col gap-2">
            {/* removed duplicate heading; heading shown above */}

            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white text-sm font-medium ${getAvatarColor(member.id)}`}
                  >
                    {getInitial(member.name)}
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-sm font-semibold text-[color:var(--color-text-primary)] truncate">
                      {member.name}
                    </span>
                    <span className="text-xs text-[color:var(--color-text-secondary)] truncate">
                      {member.email}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="min-w-[110px]">
                    <Dropdown
                      options={ROLE_OPTIONS}
                      size="sm"
                      value={member.role}
                      onChange={(value) =>
                        handleRoleChange(member.id, value as MemberRole)
                      }
                      className="w-full"
                      placeholder="Select Role"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Remove due date for ${member.name}`}
                      onClick={() => {
                        const updated = members.map((m) =>
                          m.id === member.id
                            ? { ...m, due_date: undefined }
                            : m,
                        );
                        setMembers(updated);
                        onMembersChange?.(updated);
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#1b203c]"
                    >
                      <FiCalendar className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(member.id)}
                    aria-label={`Remove ${member.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#75787a] transition-colors hover:bg-[#f3f4f6] hover:text-[#dc2626]"
                  >
                    <FiTrash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssignMembers;
