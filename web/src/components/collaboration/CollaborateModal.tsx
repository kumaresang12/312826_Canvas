import { Dropdown, type DropdownOption } from "@reinvention-ai/canvas-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BsCheck } from "react-icons/bs";
import { FiChevronDown, FiChevronUp, FiClock, FiUser, FiX } from "react-icons/fi";
import { LuFileText, LuUsers } from "react-icons/lu";

import { useInviteStepCollaborators, useCanEditVisualization, useRevokeStepCollaborator } from "../../api/session-api";
import { useAuth } from "../../auth/hooks/useAuth";
import { useNotificationStore } from "../../stores/notificationStore";

type CollaborateTab = "invite" | "manage";

type AccessRole = "reviewer" | "editor" | "full_access";

type ManageStatus = "accepted" | "pending" | "declined" | "invited";

type InviteUser = {
  userId: string;
  name: string;
  email: string;
  initials: string;
  avatarBg: string;
};

type InviteRowSettings = {
  accessRole: AccessRole;
  shareChat: boolean;
  noteEnabled: boolean;
};

type ManageAccessUser = {
  id: string;
  collabId?: string;
  name: string;
  email: string;
  initials: string;
  avatarBg: string;
  status: ManageStatus;
  accessRole: AccessRole;
  invitedAgo?: string;
  inviteNote?: string;
};

export type CollaborateModalCollaborator = {
  collab_id?: string;
  user_id?: string;
  user_name?: string;
  name?: string;
  email?: string;
  collab_role?: string;
  collab_status?: string;
};

export interface CollaborateModalProps {
  isOpen: boolean;
  onClose: () => void;
  contentTitle?: string;
  stepId?: string;
  collaborators?: CollaborateModalCollaborator[];
  onCopyLink?: () => void;
  onInviteSent?: () => void;
}

const ACCESS_OPTIONS: DropdownOption[] = [
  { id: "access-reviewer", value: "reviewer", label: "Reviewer" },
  { id: "access-editor", value: "editor", label: "Editor" },
  { id: "access-full-access", value: "full_access", label: "Full Access" },
];

const AVATAR_BACKGROUNDS = [
  "bg-sky-300",
  "bg-pink-300",
  "bg-purple-300",
  "bg-teal-300",
  "bg-amber-300",
];

const STATUS_META: Record<
  ManageStatus,
  { dotClass: string; label: string }
> = {
  accepted: { dotClass: "bg-green-500", label: "Accepted" },
  pending: { dotClass: "bg-amber-400", label: "Pending" },
  invited: { dotClass: "bg-amber-400", label: "Pending" },
  declined: { dotClass: "bg-red-400", label: "Declined" },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last =
    parts.length > 1
      ? (parts[parts.length - 1]?.[0] ?? "")
      : (parts[0]?.[1] ?? "");
  return `${first}${last}`.toUpperCase();
}

function mapCollabStatus(status: string | undefined): ManageStatus {
  const normalized = (status ?? "").trim().toLowerCase();
  if (normalized === "accepted") return "accepted";
  if (normalized === "declined") return "declined";
  if (normalized === "invited") return "pending";
  return "pending";
}

function mapCollabRole(role: string | undefined): AccessRole {
  const normalized = (role ?? "").trim().toLowerCase();
  if (normalized === "full_access" || normalized === "full access") {
    return "full_access";
  }
  if (normalized === "editor") return "editor";
  return "reviewer";
}

function defaultSettings(): InviteRowSettings {
  return {
    accessRole: "reviewer",
    shareChat: true,
    noteEnabled: true,
  };
}

function mapCanEditCollaboratorToInviteUser(
  collab: CollaborateModalCollaborator,
  index: number,
): InviteUser | null {
  const userId = collab.user_id?.trim();
  if (!userId) return null;

  const name =
    collab.user_name?.trim() ||
    collab.name?.trim() ||
    userId;

  return {
    userId,
    name,
    email: collab.email?.trim() ?? "",
    initials: getInitials(name),
    avatarBg:
      AVATAR_BACKGROUNDS[index % AVATAR_BACKGROUNDS.length] ?? "bg-sky-300",
  };
}

function isUninvitedCollaborator(collab: CollaborateModalCollaborator): boolean {
  return String(collab.collab_status ?? "").trim().toLowerCase() === "uninvited";
}

function mapCollaboratorsToManageUsers(
  collaborators: CollaborateModalCollaborator[],
): ManageAccessUser[] {
  return collaborators
    .filter((collab) => {
      const status = String(collab.collab_status ?? "").toLowerCase();
      return status && status !== "uninvited" && status !== "revoked";
    })
    .map((collab, index) => {
      const name =
        collab.user_name || collab.name || collab.user_id || "Collaborator";
      return {
        id: collab.user_id ?? name,
        collabId: collab.collab_id?.trim() || undefined,
        name,
        email: collab.email ?? "",
        initials: getInitials(name),
        avatarBg: AVATAR_BACKGROUNDS[index % AVATAR_BACKGROUNDS.length] ?? "bg-sky-300",
        status: mapCollabStatus(collab.collab_status),
        accessRole: mapCollabRole(collab.collab_role),
      };
    });
}

export function CollaborateModal({
  isOpen,
  onClose,
  contentTitle = "Construct",
  stepId,
  onCopyLink,
  onInviteSent,
}: CollaborateModalProps) {
  const { user: currentUser } = useAuth();
  const inviteStepCollaborators = useInviteStepCollaborators();
  const canEditVisualization = useCanEditVisualization();
  const revokeStepCollaborator = useRevokeStepCollaborator();
  const setInviteResponseToast = useNotificationStore(
    (s) => s.setInviteResponseToast,
  );

  const [activeTab, setActiveTab] = useState<CollaborateTab>("invite");
  const [searchQuery, setSearchQuery] = useState("");
  const [availableUsers, setAvailableUsers] = useState<InviteUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [inviteUserIds, setInviteUserIds] = useState<string[] | null>(null);
  const [rowSettings, setRowSettings] = useState<
    Record<string, InviteRowSettings>
  >({});
  const [isSending, setIsSending] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const [manageUsers, setManageUsers] = useState<ManageAccessUser[]>([]);
  const [expandedManageUserId, setExpandedManageUserId] = useState<string | null>(
    null,
  );
  const [userRemovedToast, setUserRemovedToast] = useState(false);
  const [removingManageUserId, setRemovingManageUserId] = useState<string | null>(
    null,
  );
  const [userRemovedMessage, setUserRemovedMessage] = useState(
    "User Removed",
  );
  const loadedCanEditStepIdRef = useRef<string | null>(null);

  const applyCollaboratorsResponse = useCallback(
    (allCollaborators: CollaborateModalCollaborator[]) => {
      const inviteCollaborators = allCollaborators.filter(
        (collab) =>
          isUninvitedCollaborator(collab) &&
          collab.user_id?.trim() &&
          collab.user_id !== currentUser?.id,
      );

      const transformed = inviteCollaborators
        .map((collab, index) => mapCanEditCollaboratorToInviteUser(collab, index))
        .filter((user): user is InviteUser => user !== null);

      setAvailableUsers(transformed);
      setInviteUserIds(transformed.map((user) => user.userId));
      setRowSettings(
        Object.fromEntries(
          transformed.map((user) => [user.userId, defaultSettings()]),
        ),
      );

      const manageCollaborators = allCollaborators.filter(
        (collab) => !isUninvitedCollaborator(collab),
      );
      const fromCollaborators =
        mapCollaboratorsToManageUsers(manageCollaborators);
      setManageUsers(fromCollaborators);
    },
    [currentUser?.id],
  );

  const reloadCollaborators = useCallback(async () => {
    if (!stepId) {
      return;
    }

    setIsLoadingUsers(true);
    try {
      const response = await canEditVisualization(stepId);
      const allCollaborators = Array.isArray(response.collaborators)
        ? response.collaborators
        : [];
      applyCollaboratorsResponse(allCollaborators);
    } catch (error) {
      console.error("[CollaborateModal] Failed to load collaborators:", error);
      setAvailableUsers([]);
      setInviteUserIds(null);
      setRowSettings({});
      setManageUsers([]);
    } finally {
      setIsLoadingUsers(false);
    }
  }, [applyCollaboratorsResponse, canEditVisualization, stepId]);

  const currentUserName = currentUser?.name?.trim() || "You";
  const currentUserEmail = currentUser?.email?.trim() || "";
  const currentUserInitials = getInitials(currentUserName);

  const usersById = useMemo(() => {
    const map = new Map<string, InviteUser>();
    for (const user of availableUsers) {
      map.set(user.userId, user);
    }
    return map;
  }, [availableUsers]);

  const visibleInviteUsers = useMemo(() => {
    if (inviteUserIds === null) return [];

    const query = searchQuery.trim().toLowerCase();
    return inviteUserIds
      .map((id) => usersById.get(id))
      .filter((user): user is InviteUser => {
        if (!user) return false;
        if (!query) return true;
        return (
          user.name.toLowerCase().includes(query) ||
          user.email.toLowerCase().includes(query)
        );
      });
  }, [inviteUserIds, searchQuery, usersById]);

  const manageAccessBadgeCount = manageUsers.length;

  const resetState = useCallback(() => {
    setActiveTab("invite");
    setSearchQuery("");
    setInviteUserIds(null);
    setRowSettings({});
    setInviteSent(false);
    setManageUsers([]);
    setExpandedManageUserId(null);
    setUserRemovedToast(false);
    setRemovingManageUserId(null);
    setUserRemovedMessage("User Removed");
  }, []);

  useEffect(() => {
    if (!isOpen) {
      loadedCanEditStepIdRef.current = null;
      return;
    }

    if (!stepId) {
      setAvailableUsers([]);
      setInviteUserIds(null);
      setRowSettings({});
      setManageUsers([]);
      return;
    }

    if (loadedCanEditStepIdRef.current === stepId) {
      return;
    }

    loadedCanEditStepIdRef.current = stepId;

    let cancelled = false;

    const loadCollaborators = async () => {
      setIsLoadingUsers(true);
      try {
        const response = await canEditVisualization(stepId);
        if (cancelled) return;

        const allCollaborators = Array.isArray(response.collaborators)
          ? response.collaborators
          : [];
        applyCollaboratorsResponse(allCollaborators);
      } catch (error) {
        console.error("[CollaborateModal] Failed to load collaborators:", error);
        if (!cancelled) {
          setAvailableUsers([]);
          setInviteUserIds(null);
          setRowSettings({});
          setManageUsers([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingUsers(false);
        }
      }
    };

    void loadCollaborators();

    return () => {
      cancelled = true;
    };
  }, [
    applyCollaboratorsResponse,
    canEditVisualization,
    currentUser?.id,
    isOpen,
    stepId,
  ]);

  useEffect(() => {
    if (!isOpen) {
      resetState();
    }
  }, [isOpen, resetState]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!userRemovedToast) return;
    const timer = window.setTimeout(() => setUserRemovedToast(false), 3000);
    return () => window.clearTimeout(timer);
  }, [userRemovedToast]);

  const updateRowSettings = (
    userId: string,
    patch: Partial<InviteRowSettings>,
  ) => {
    setRowSettings((prev) => ({
      ...prev,
      [userId]: {
        ...(prev[userId] ?? defaultSettings()),
        ...patch,
      },
    }));
  };

  const removeInviteUser = (userId: string) => {
    setInviteUserIds((prev) => (prev ?? []).filter((id) => id !== userId));
  };

  const updateManageUserRole = (userId: string, accessRole: AccessRole) => {
    setManageUsers((prev) =>
      prev.map((user) =>
        user.id === userId ? { ...user, accessRole } : user,
      ),
    );
  };

  const removeManageUser = useCallback(
    async (user: ManageAccessUser) => {
      if (!stepId || !user.collabId || removingManageUserId) {
        if (!user.collabId) {
          setInviteResponseToast({
            title: "Couldn't remove collaborator",
            message: "Collaboration details are missing for this user.",
            variant: "error",
          });
        }
        return;
      }

      setRemovingManageUserId(user.id);
      try {
        const response = await revokeStepCollaborator(stepId, user.collabId);
        setExpandedManageUserId((current) =>
          current === user.id ? null : current,
        );
        setUserRemovedMessage(
          response.message?.trim() || "Collaborator access revoked.",
        );
        setUserRemovedToast(true);
        onInviteSent?.();
        await reloadCollaborators();
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Failed to remove collaborator";
        setInviteResponseToast({
          title: "Couldn't remove collaborator",
          message: errorMessage,
          variant: "error",
        });
      } finally {
        setRemovingManageUserId(null);
      }
    },
    [
      onInviteSent,
      reloadCollaborators,
      removingManageUserId,
      revokeStepCollaborator,
      setInviteResponseToast,
      stepId,
    ],
  );

  const toggleManageRowExpanded = (userId: string) => {
    setExpandedManageUserId((current) =>
      current === userId ? null : userId,
    );
  };

  const handleSendInvite = async () => {
    if (visibleInviteUsers.length === 0) return;

    try {
      setIsSending(true);

      if (stepId) {
        const inviteResponse = await inviteStepCollaborators(
          stepId,
          visibleInviteUsers.map((user) => ({
            user_id: user.userId,
            collab_role:
              rowSettings[user.userId]?.accessRole ?? defaultSettings().accessRole,
          })),
        );

        const collabIdByUserId = new Map(
          inviteResponse.invitees.map((result) => [
            result.user_id,
            result.collab_id?.trim() || undefined,
          ]),
        );

        const invitedUsers: ManageAccessUser[] = visibleInviteUsers.map(
          (user, index) => ({
            id: user.userId,
            collabId: collabIdByUserId.get(user.userId),
            name: user.name,
            email: user.email,
            initials: user.initials,
            avatarBg:
              user.avatarBg ??
              AVATAR_BACKGROUNDS[index % AVATAR_BACKGROUNDS.length] ??
              "bg-sky-300",
            status: "pending" as const,
            accessRole:
              rowSettings[user.userId]?.accessRole ?? defaultSettings().accessRole,
            invitedAgo: "Just now",
            inviteNote: rowSettings[user.userId]?.noteEnabled
              ? "Read-only access — please leave comments only. No edits needed from your end."
              : undefined,
          }),
        );

        setManageUsers((prev) => {
          const existingIds = new Set(prev.map((manageUser) => manageUser.id));
          const merged = [
            ...prev,
            ...invitedUsers.filter((manageUser) => !existingIds.has(manageUser.id)),
          ];
          return merged.length > 0 ? merged : invitedUsers;
        });

        const invitedIds = new Set(invitedUsers.map((manageUser) => manageUser.id));
        setInviteUserIds((prev) =>
          (prev ?? []).filter((id) => !invitedIds.has(id)),
        );
        setAvailableUsers((prev) =>
          prev.filter((manageUser) => !invitedIds.has(manageUser.userId)),
        );

        setInviteSent(true);
        onInviteSent?.();
        return;
      }

      const invitedUsers: ManageAccessUser[] = visibleInviteUsers.map(
        (user, index) => ({
          id: user.userId,
          name: user.name,
          email: user.email,
          initials: user.initials,
          avatarBg:
            user.avatarBg ??
            AVATAR_BACKGROUNDS[index % AVATAR_BACKGROUNDS.length] ??
            "bg-sky-300",
          status: "pending" as const,
          accessRole:
            rowSettings[user.userId]?.accessRole ?? defaultSettings().accessRole,
          invitedAgo: "Just now",
          inviteNote: rowSettings[user.userId]?.noteEnabled
            ? "Read-only access — please leave comments only. No edits needed from your end."
            : undefined,
        }),
      );

      setManageUsers((prev) => {
        const existingIds = new Set(prev.map((user) => user.id));
        const merged = [
          ...prev,
          ...invitedUsers.filter((user) => !existingIds.has(user.id)),
        ];
        return merged.length > 0 ? merged : invitedUsers;
      });

      const invitedIds = new Set(invitedUsers.map((user) => user.id));
      setInviteUserIds((prev) =>
        (prev ?? []).filter((id) => !invitedIds.has(id)),
      );
      setAvailableUsers((prev) =>
        prev.filter((user) => !invitedIds.has(user.userId)),
      );

      setInviteSent(true);
      onInviteSent?.();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to send invitations";
      setInviteResponseToast({
        title: errorMessage,
        message: "",
        variant: "error",
      });
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/45 p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="relative flex h-[640px] w-[675px] max-h-[calc(100vh-48px)] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-lg bg-white font-['Inter',sans-serif] shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="collaborate-modal-title"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-[#46adb4]" aria-hidden>
              <LuUsers size={15} />
            </span>
            <h2
              id="collaborate-modal-title"
              className="text-sm font-semibold leading-[18px] text-[#1d163d]"
            >
              Collaborate
            </h2>
          </div>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close"
            onClick={onClose}
          >
            <FiX size={16} />
          </button>
        </header>

        <section className="mx-5 mt-3 grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2.5 rounded-lg bg-slate-50 px-3 py-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#d4a574] text-[11px] font-semibold text-white"
            aria-hidden
          >
            {currentUserInitials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-4 text-[#1d163d]">
              {currentUserName} <span className="font-medium text-gray-500">(you)</span>
            </p>
            {currentUserEmail ? (
              <p className="text-[11px] leading-[14px] text-gray-400">
                {currentUserEmail}
              </p>
            ) : null}
          </div>
          <p className="whitespace-nowrap text-[11px] leading-[14px] text-gray-400">
            Owner <span className="mx-1 text-gray-300">|</span> {contentTitle}
          </p>
        </section>

        <div className="flex shrink-0 gap-5 border-b border-gray-200 px-5 pt-3" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "invite"}
            className={`relative pb-2.5 text-xs font-medium leading-4 ${
              activeTab === "invite"
                ? "font-semibold text-[#1d163d] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#46adb4]"
                : "text-gray-400"
            }`}
            onClick={() => setActiveTab("invite")}
          >
            Invite
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "manage"}
            className={`relative inline-flex items-center gap-2 pb-2.5 text-xs font-medium leading-4 ${
              activeTab === "manage"
                ? "font-semibold text-[#1d163d] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#46adb4]"
                : "text-gray-400"
            }`}
            onClick={() => setActiveTab("manage")}
          >
            <span>Manage Access</span>
            {manageAccessBadgeCount > 0 ? (
              <span className="inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-full border border-gray-200 bg-gray-50 px-1.5 text-[10px] font-medium leading-3 text-gray-500">
                {String(manageAccessBadgeCount).padStart(2, "0")}
              </span>
            ) : null}
          </button>
        </div>

        {activeTab === "invite" ? (
          <div className="min-h-0 flex-1 overflow-auto px-5 pt-3.5">
            <label
              className="mb-1.5 block text-[11px] font-medium leading-[14px] text-gray-400"
              htmlFor="collaborate-add-users"
            >
              Add Users
            </label>
            <input
              id="collaborate-add-users"
              type="text"
              className="h-9 w-full rounded-md border border-gray-200 px-3 text-xs leading-4 text-[#1d163d] placeholder:text-gray-400 focus:border-[#46adb4] focus:outline-none focus:ring-2 focus:ring-[#46adb4]/15"
              placeholder="Search by name or email address ..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              disabled={isLoadingUsers || isSending}
            />

            <div className="mt-3.5">
              <div className="grid grid-cols-[minmax(160px,1.6fr)_118px_52px_72px_24px] items-center gap-2 px-0.5 pb-2 text-[11px] font-medium leading-[14px] text-gray-400">
                <span className="pr-8">Users</span>
                <span>Access</span>
                <span>Note</span>
                <span>Share Chat</span>
                <span aria-hidden />
              </div>

              {isLoadingUsers ? (
                <div className="py-6 text-center text-xs text-gray-400">
                  Loading collaborators...
                </div>
              ) : !stepId ? (
                <div className="py-6 text-center text-xs text-gray-400">
                  No step selected for collaboration.
                </div>
              ) : visibleInviteUsers.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-400">
                  No users match your search.
                </div>
              ) : (
                visibleInviteUsers.map((user) => {
                  const settings = rowSettings[user.userId] ?? defaultSettings();
                  return (
                    <div
                      key={user.userId}
                      className="grid grid-cols-[minmax(160px,1.6fr)_118px_52px_72px_24px] items-center gap-2 border-t border-gray-100 px-0.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5 pr-8">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white ${user.avatarBg}`}
                          aria-hidden
                        >
                          {user.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold leading-4 text-[#1d163d]">
                            {user.name}
                          </p>
                          <p className="truncate text-[11px] leading-[14px] text-gray-400">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-0">
                        <Dropdown
                          options={ACCESS_OPTIONS}
                          value={settings.accessRole}
                          onChange={(value) =>
                            updateRowSettings(user.userId, {
                              accessRole: value as AccessRole,
                            })
                          }
                          disabled={isSending}
                          className="w-full [&_[role=combobox]]:!h-8 [&_[role=combobox]]:!min-h-8 [&_[role=combobox]]:!rounded-md [&_[role=combobox]]:!border-gray-200 [&_[role=combobox]]:!text-xs"
                        />
                      </div>

                      <div>
                        <button
                          type="button"
                          className={`relative flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-400 ${
                            settings.noteEnabled ? "text-gray-600" : ""
                          }`}
                          aria-label="Toggle note"
                          aria-pressed={settings.noteEnabled}
                          onClick={() =>
                            updateRowSettings(user.userId, {
                              noteEnabled: !settings.noteEnabled,
                            })
                          }
                          disabled={isSending}
                        >
                          <LuFileText size={14} />
                          {settings.noteEnabled ? (
                            <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-[#46adb4] text-white">
                              <BsCheck size={8} />
                            </span>
                          ) : null}
                        </button>
                      </div>

                      <div>
                        <button
                          type="button"
                          className={`relative h-5 w-9 rounded-full transition-colors ${
                            settings.shareChat ? "bg-[#46adb4]" : "bg-gray-200"
                          }`}
                          role="switch"
                          aria-checked={settings.shareChat}
                          aria-label={`Share chat with ${user.name}`}
                          onClick={() =>
                            updateRowSettings(user.userId, {
                              shareChat: !settings.shareChat,
                            })
                          }
                          disabled={isSending}
                        >
                          <span
                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                              settings.shareChat ? "left-[18px]" : "left-0.5"
                            }`}
                          />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="flex h-6 w-6 items-center justify-center rounded text-gray-300 hover:text-gray-500"
                        aria-label={`Remove ${user.name}`}
                        onClick={() => removeInviteUser(user.userId)}
                        disabled={isSending}
                      >
                        <FiX size={12} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto px-5 pt-1">
            {manageUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">
                No collaborators yet.
              </div>
            ) : (
              manageUsers.map((user) => {
                const statusMeta = STATUS_META[user.status];
                const isExpanded = expandedManageUserId === user.id;
                const canExpand =
                  user.status === "pending" || user.status === "invited";

                return (
                  <div key={user.id} className="border-b border-gray-100">
                    <div className="grid grid-cols-[minmax(180px,1.4fr)_auto_118px_24px] items-center gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white ${user.avatarBg}`}
                          aria-hidden
                        >
                          {user.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold leading-4 text-[#1d163d]">
                            {user.name}
                          </p>
                          <p className="truncate text-[11px] leading-[14px] text-gray-400">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                          aria-hidden
                        />
                        <span className="text-[11px] leading-[14px] text-gray-400">
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <Dropdown
                          options={ACCESS_OPTIONS}
                          value={user.accessRole}
                          onChange={(value) =>
                            updateManageUserRole(user.id, value as AccessRole)
                          }
                          className="w-full [&_[role=combobox]]:!h-8 [&_[role=combobox]]:!min-h-8 [&_[role=combobox]]:!rounded-md [&_[role=combobox]]:!border-gray-200 [&_[role=combobox]]:!text-xs"
                        />
                      </div>

                      <button
                        type="button"
                        className="flex h-6 w-6 items-center justify-center text-gray-400 hover:text-gray-600"
                        aria-label={isExpanded ? "Collapse details" : "Expand details"}
                        onClick={() => {
                          if (canExpand) {
                            toggleManageRowExpanded(user.id);
                          }
                        }}
                      >
                        {isExpanded ? (
                          <FiChevronUp size={14} />
                        ) : (
                          <FiChevronDown size={14} />
                        )}
                      </button>
                    </div>

                    {isExpanded && canExpand ? (
                      <div className="mb-3 rounded-lg bg-slate-50 px-4 py-3">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5 text-[11px] leading-[14px] text-gray-400">
                            <FiClock size={12} />
                            <span>Invited {user.invitedAgo ?? "recently"}</span>
                          </div>
                          <button
                            type="button"
                            className="h-7 rounded-md border border-[#46adb4] px-3 text-[11px] font-medium leading-[14px] text-[#46adb4] hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={
                              !user.collabId ||
                              !stepId ||
                              removingManageUserId === user.id
                            }
                            onClick={() => {
                              void removeManageUser(user);
                            }}
                          >
                            {removingManageUserId === user.id
                              ? "Removing..."
                              : "Remove"}
                          </button>
                        </div>
                        {user.inviteNote ? (
                          <div>
                            <p className="text-[11px] leading-[14px] text-gray-400">
                              Note sent with invite
                            </p>
                            <p className="mt-1 text-xs font-semibold leading-4 text-[#1d163d]">
                              {user.inviteNote}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "invite" ? (
          <footer className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-gray-200 px-5 py-3.5">
            <button
              type="button"
              className="justify-self-start rounded-md border border-gray-200 bg-white px-4 py-2 text-xs font-medium leading-4 text-[#1d163d] hover:bg-gray-50 disabled:opacity-55"
              onClick={onCopyLink}
              disabled={isSending}
            >
              Copy Link
            </button>

            {inviteSent ? (
              <div
                className="inline-flex h-[34px] items-center gap-1.5 justify-self-center rounded-full bg-gray-100 px-3.5 text-xs font-medium leading-4 text-gray-500"
                role="status"
                aria-live="polite"
              >
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#46adb4] text-white">
                  <BsCheck size={12} />
                </span>
                Invite Sent!
              </div>
            ) : (
              <span className="justify-self-center" aria-hidden />
            )}

            <button
              type="button"
              className="justify-self-end rounded-md bg-[#46adb4] px-4 py-2 text-xs font-medium leading-4 text-white hover:bg-[#3f9da4] disabled:opacity-55"
              onClick={() => void handleSendInvite()}
              disabled={
                isSending || isLoadingUsers || visibleInviteUsers.length === 0
              }
            >
              {isSending ? "Sending..." : "Send Invite"}
            </button>
          </footer>
        ) : null}

        {userRemovedToast ? (
          <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 -translate-x-1/2">
            <div
              className="inline-flex h-9 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-xs font-medium leading-4 text-gray-500 shadow-sm"
              role="status"
              aria-live="polite"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-violet-100 text-violet-500">
                <FiUser size={12} />
              </span>
              {userRemovedMessage}
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
