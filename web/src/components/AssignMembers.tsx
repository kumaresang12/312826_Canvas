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
import { FiCheck, FiSearch, FiTrash2, FiCalendar } from "react-icons/fi";

import { useAuth } from "../auth/hooks/useAuth";
import {
  useCreateWorklistTask,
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
  const listUsers = useListUsers();
  const listWorklistAssignees = useListWorklistAssignees();
  const inputId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const journeyId = useCanvasSessionStore(
    (s) => s.journeyId ?? s.journeyIds?.[0] ?? null,
  );
  const [availableUsers, setAvailableUsers] = useState<
    { id: string; name: string; email: string }[]
  >([]);
  const [query, setQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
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

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [users, assignees] = await Promise.all([
          listUsers(),
          phaseId && stepId
            ? listWorklistAssignees(phaseId, stepId)
            : Promise.resolve([]),
        ]);

        setAvailableUsers(
          users.map((u) => ({ id: u.user_id, name: u.name, email: u.email })),
        );

        if (assignees.length > 0) {
          const userMap = new Map(
            users.map((u) => [u.user_id, u]),
          );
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
        }
      } catch (err) {
        console.error("[AssignMembers] failed to load data", err);
      }
    };
    fetchData();
  }, [phaseId, stepId, listUsers, listWorklistAssignees]);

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
      meta.due_date ??
      meta.dueDate ??
      activeMembers.find((m) => m.due_date)?.due_date;
    const computedDueDate = toEndOfDayISO(rawDue);

    return {
      project_id: meta.project_id ?? meta.projectId ?? "",
      project_name: meta.project_name ?? meta.projectName ?? "",
      journey_id: journeyId ?? meta.journey_id ?? meta.journeyId ?? "",
      phase: {
        phase_id: meta.phase?.phase_id ?? meta.phase_id ?? meta.phaseId ?? "",
        phase_name:
          meta.phase?.phase_name ?? meta.phase_name ?? meta.phaseName ?? "",
      },
      step_id: meta.step_id ?? meta.stepId ?? "",
      chat_id: meta.chat_id ?? meta.chatId ?? "",
      step_name: meta.step_name ?? meta.stepName ?? "",
      due_date: computedDueDate,
      assignees: activeMembers.map((m) => ({
        user_id: m.id,
        task_type: m.role,
        status: "active",
        due_date: toEndOfDayISO(m.due_date ?? rawDue),
        message: "",
        completed: false,
        completed_at: null,
      })),
    };
  };

  const handleSave = useCallback(async () => {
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
