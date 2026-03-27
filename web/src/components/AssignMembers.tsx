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
import { useCreateWorklistTask } from "../api/session-api";

/* ── types ── */
type MemberRole =
  | "Owner"
  | "Editor"
  | "Reviewer"
  | "Step Owner"
  | "Step Executor";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  due_date?: string;
  [key: string]: unknown;
}

/* ── constants ── */
const AVAILABLE_USERS = [
  { id: "u1", name: "Diana Jackob", email: "dianajackob@email.com" },
  { id: "u2", name: "Martin Diana", email: "martindiana@email.com" },
  { id: "u3", name: "Rachel Lynn", email: "rachel.lynn@email.com" },
  { id: "u4", name: "Kaylynn Saris", email: "kaylynn.saris@email.com" },
  { id: "u5", name: "Jeremy Zucker", email: "jeremyzucker@email.com" },
];

const ROLE_OPTIONS: DropdownOption[] = [
  { id: "owner", label: "Owner", value: "Owner" },
  { id: "editor", label: "Editor", value: "Editor" },
  { id: "reviewer", label: "Reviewer", value: "Reviewer" },
  { id: "step-owner", label: "Step Owner", value: "Step Owner" },
  { id: "step-executor", label: "Step Executor", value: "Step Executor" },
];

const AVATAR_COLORS: Record<string, string> = {
  u1: "bg-purple-600",
  u2: "bg-teal-500",
  u3: "bg-pink-500",
  u4: "bg-amber-500",
  u5: "bg-blue-500",
};

const getInitial = (name: string) =>
  name.trim() ? name.trim()[0].toUpperCase() : "";

/* ── component ── */
interface AssignMembersProps {
  onMembersChange?: (members: Member[]) => void;
  taskMeta?: Record<string, any>;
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
  const inputId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);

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
        role: "Editor" as MemberRole,
      },
    ];
  });

  const teamMembers = members;

  const buildPayload = (meta: Record<string, any>) => ({
    project_id: meta.project_id ?? meta.projectId ?? "",
    project_name: meta.project_name ?? meta.projectName ?? "",
    journey_id: meta.journey_id ?? meta.journeyId ?? "",
    phase: meta.phase ?? {},
    step_id: meta.step_id ?? meta.stepId ?? "",
    chat_id: meta.chat_id ?? meta.chatId ?? "",
    step_name: meta.step_name ?? meta.stepName ?? "",
    task_type: meta.task_type ?? meta.taskType ?? "Review",
    due_date: meta.due_date ?? meta.dueDate ?? "",
    assignees: members.map((m) => ({
      user_id: m.id,
      role: m.role,
      status: "active",
      message: "",
      completed: "",
      completed_at: "",
      due_date: m.due_date ?? meta.due_date ?? "",
    })),
  });

  const handleSave = useCallback(async () => {
    if (!taskMeta) {
      console.warn("[AssignMembers] taskMeta not provided; skipping save");
      return;
    }
    const payload = buildPayload(taskMeta);
    try {
      await createWorklistTask(payload);
      onSaveSuccess?.();
    } catch (err) {
      // eslint-disable-next-line no-console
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
    const available = AVAILABLE_USERS.filter((u) => !memberIds.has(u.id));
    const term = query.trim().toLowerCase();
    if (!term) return available;
    return available.filter(
      (u) =>
        u.name.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term),
    );
  }, [query, members]);

  /* toggle selection in search dropdown */
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  /* add selected users */
  const handleAdd = useCallback(() => {
    const toAdd: Member[] = AVAILABLE_USERS.filter((u) =>
      selectedIds.includes(u.id),
    ).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: "Editor" as MemberRole,
    }));
    setMembers((prev) => {
      const updated = [...prev, ...toAdd];
      onMembersChange?.(updated);
      return updated;
    });
    setSelectedIds([]);
    setQuery("");
    setShowDropdown(false);
  }, [selectedIds, onMembersChange]);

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

  const getAvatarColor = (id: string) => AVATAR_COLORS[id] ?? "bg-gray-400";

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
                      options={ROLE_OPTIONS.filter((r) => r.value !== "Owner")}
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
