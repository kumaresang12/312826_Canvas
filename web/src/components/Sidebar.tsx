import { Toast, Typography } from "@reinvention-ai/canvas-core";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { MdKeyboardDoubleArrowLeft, MdKeyboardDoubleArrowRight } from "react-icons/md";
import { IoAlertCircleOutline } from "react-icons/io5";

import {
  addtoFavoriteChat,
  type ListProjectItem,
  useCreateChatSession,
  useDeleteChatSession,
  useDeleteProject,
  useGetArchiveProjects,
  useGetChatSessionById,
  useGetFavorites,
  useLeaveStepCollaborator,
  useListChatSessions,
  useRenameChatSession,
  useUpdateProject,
  type ChatSessionData,
} from "../api/session-api";
import { useAuth } from "../auth/hooks/useAuth";
import { useProjects } from "../contexts/ProjectsContext";
import { useProjectDeleteConfirmation } from "../hooks/useProjectDeleteConfirmation";
import { useProjectRestore } from "../hooks/useProjectRestore";
import chatIcon from "../icons/chat.svg";
import folderCheckIcon from "../icons/folder-check.svg";
import folderPlusIcon from "../icons/folder-plus.svg";
import recentChatIcon from "../icons/message-circle-01.svg";
import startNewChatIcon from "../icons/message-plus.svg";
import projectsIcon from "../icons/projectsIcon.svg";
import bookmarkIcon from "../icons/bookmarkIcon.svg";
import agentNavIcon from "../icons/bot.svg";
import controlPlaneIcon from "../icons/sliders.svg";
import { ROUTE_PATHS } from "../router/paths";
import {
  openAmsRemediateChatInPlayground,
  openNewDraftTabInPlayground,
  openOverviewDashboardInPlayground,
  openSidebarChatInPlayground,
} from "../playground";
import ProjectDeleteConfirmationDialog from "./ProjectDeleteConfirmationDialog";
import { useTabContentStore } from "../stores/useTabContentStore";
import { useConversationTitleByChatStore } from "../stores/conversationTitleByChatStore";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import { useFavoritesStore } from "../stores/useFavoritesStore";
import { useNotificationStore } from "../stores/notificationStore";
import { img } from "../utils/assets";
import { syncDeletionSuccess } from "../utils/deletionWorkflow";
import { getRoleByEmail } from "../utils/userRoles";
import ClampedText from "./ClampedText";
import AppTooltip from "./AppTooltip"

const AVATAR_IMAGE = img("user_avatar.svg");
const ELLIPSE_BORDER_IMAGE = img("user-ellipse.svg");

interface SidebarProps {
  onToggle?: (collapsed: boolean) => void;
  onUserMenuToggle?: (
    event: React.MouseEvent,
    position: { x: number; y: number },
  ) => void;
  isUserMenuOpen?: boolean;
  disableScroll?: boolean;
}

type SidebarToastState = {
  id: string;
  title: string;
  message?: string;
  variant: "success" | "error" | "info";
} | null;

const getCssVarPx = (name: string, fallback: number) => {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  if (!value) return fallback;
  if (value.endsWith("rem")) {
    const rootFontSize =
      parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return parseFloat(value) * rootFontSize;
  }
  if (value.endsWith("px")) return parseFloat(value);
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const CHAT_MENU_PAD = 8;
const CHAT_MENU_GAP = 4;
const SIDEBAR_STATUS_TEXT_CLASS =
  "px-[var(--spacing-xs)] py-[var(--spacing-2xs)] text-[14px] leading-[20px] break-words";
const SIDEBAR_ITEM_TEXT_CLASS =
  "text-[var(--color-text-secondary)] dark:text-[var(--color-text-primary)]";
const SIDEBAR_SECTION_ITEM_TEXT_CLASS = "text-[var(--color-text-secondary)]";
const SIDEBAR_INTERACTIVE_SELECTOR = [
  "button",
  "a",
  "input",
  "textarea",
  "select",
  '[role="button"]',
  '[role="menuitem"]',
  '[contenteditable="true"]',
].join(",");

type ChatRenameSource = "project" | "recent";

type SidebarContextMenuState =
  | {
      kind: "chat";
      chatId: string;
      chatTitle: string;
      source: ChatRenameSource;
      anchor: DOMRect;
      left: number;
      top: number;
    }
  | {
      kind: "project";
      projectId: string;
      projectName: string;
      anchor: DOMRect;
      left: number;
      top: number;
    };

type ArchivedProjectContextMenuState = {
  projectId: string;
  projectName: string;
  anchor: DOMRect;
  left: number;
  top: number;
};

function MoreHorizontalIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="3" cy="8" r="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="13" cy="8" r="1.5" />
    </svg>
  );
}

function clampChatMenuToViewport(menu: HTMLElement, anchor: DOMRect) {
  let left = anchor.left;
  let top = anchor.bottom + CHAT_MENU_GAP;
  const { offsetWidth: mw, offsetHeight: mh } = menu;
  const vpW = window.innerWidth;
  const vpH = window.innerHeight;

  if (top + mh > vpH - CHAT_MENU_PAD) {
    top = Math.max(CHAT_MENU_PAD, anchor.top - mh - CHAT_MENU_GAP);
  }
  if (left + mw > vpW - CHAT_MENU_PAD) {
    left = vpW - mw - CHAT_MENU_PAD;
  }
  if (left < CHAT_MENU_PAD) left = CHAT_MENU_PAD;
  if (top + mh > vpH - CHAT_MENU_PAD) {
    top = Math.max(CHAT_MENU_PAD, vpH - mh - CHAT_MENU_PAD);
  }
  return { left, top };
}

const Sidebar: React.FC<SidebarProps> = ({
  onToggle,
  onUserMenuToggle,
  isUserMenuOpen,
  disableScroll = false,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [activeItem, setActiveItem] = useState("NewChat");
  const [isRecentChatsOpen, setIsRecentChatsOpen] = useState(true);
  const [isAmsRemediateChatsOpen, setIsAmsRemediateChatsOpen] = useState(true);
  const [isCollabChatsOpen, setIsCollabChatsOpen] = useState(true);
  const [isSharedChatsOpen, setIsSharedChatsOpen] = useState(true);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [recentChats, setRecentChats] = useState<ChatSessionData[]>([]);
  const visibleAmsRemediateChats = recentChats.filter(
    (chat) =>
      chat.created_from === "servicenow_remediate" &&
      chat.type !== "collab-chat",
  );
  const visibleCollabChats = recentChats.filter(
    (chat) =>
      chat.created_from !== "worklist" && chat.type === "collab-chat",
  );
  const visibleSharedChats = recentChats.filter(
    (chat) => chat.type === "shared",
  );
  const visibleRecentChats = recentChats.filter(
    (chat) =>
      chat.created_from !== "worklist" &&
      chat.created_from !== "journey_template_save" &&
      chat.created_from !== "servicenow_remediate" &&
      chat.type !== "collab-chat" &&
      chat.type !== "shared",
  );
  const [archivedProjects, setArchivedProjects] = useState<ListProjectItem[]>([]);
  const [isLoadingRecentChats, setIsLoadingRecentChats] = useState(false);
  const [isLoadingArchivedProjects, setIsLoadingArchivedProjects] =
    useState(false);
  const [recentChatsError, setRecentChatsError] = useState<string | null>(null);
  const [archivedProjectsError, setArchivedProjectsError] = useState<string | null>(null);
  const [sidebarContextMenu, setSidebarContextMenu] =
    useState<SidebarContextMenuState | null>(null);
  const [archivedProjectContextMenu, setArchivedProjectContextMenu] =
    useState<ArchivedProjectContextMenuState | null>(null);
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});
  const [isAddingFavorite, setIsAddingFavorite] = useState(false);
  const [sidebarToast, setSidebarToast] = useState<SidebarToastState>(null);
  const [projectRename, setProjectRename] = useState<{
    projectId: string;
    draft: string;
    originalName: string;
  } | null>(null);
  const [chatRename, setChatRename] = useState<{
    chatId: string;
    draft: string;
    originalTitle: string;
    source: ChatRenameSource;
  } | null>(null);
  const [chatDeleteTarget, setChatDeleteTarget] = useState<{
    chatId: string;
    chatTitle?: string | null;
  } | null>(null);
  const [isLeavingCollabChat, setIsLeavingCollabChat] = useState(false);
  const [isDeletingChat, setIsDeletingChat] = useState(false);
  const projectRenameRef = useRef(projectRename);
  const projectRenameInputRef = useRef<HTMLInputElement>(null);
  const projectRenameSaveLock = useRef(false);
  const skipProjectRenameBlurRef = useRef(false);
  const chatRenameRef = useRef(chatRename);
  const chatRenameInputRef = useRef<HTMLInputElement>(null);
  const chatRenameSaveLock = useRef(false);
  const skipChatRenameBlurRef = useRef(false);
  const archivedProjectMenuRef = useRef<HTMLDivElement>(null);
  projectRenameRef.current = projectRename;
  chatRenameRef.current = chatRename;
  const [isCreatingProjectSession, setIsCreatingProjectSession] =
    useState(false);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const {
    projects,
    refreshProjects,
    removeProject,
    updateProjectName,
    createdByMeProjectIds,
    editableProjectIds,
  } = useProjects();
  const { user } = useAuth();
  const createChatSession = useCreateChatSession();
  const getArchiveProjects = useGetArchiveProjects();
  const listChatSessions = useListChatSessions();
  const getChatSessionById = useGetChatSessionById();
  const renameChatSession = useRenameChatSession();
  const sessionListRefreshTrigger = useTabContentStore(
    (state) => state.sessionListRefreshTrigger,
  );
  const markProjectUpdated = useEntitySyncStore(
    (state) => state.markProjectUpdated,
  );
  const markChatUpdated = useEntitySyncStore((state) => state.markChatUpdated);
  const lastProjectUpdate = useEntitySyncStore(
    (state) => state.lastProjectUpdate,
  );
  const lastChatUpdate = useEntitySyncStore((state) => state.lastChatUpdate);
  const addChatToFavorite = addtoFavoriteChat();
  const getFavorites = useGetFavorites();
  const favoritedProjectIds = useFavoritesStore((s) => s.favoritedProjectIds);
  const favoritedChatSessionIds = useFavoritesStore(
    (s) => s.favoritedChatSessionIds,
  );
  const setInviteResponseToast = useNotificationStore(
    (s) => s.setInviteResponseToast,
  );
  const deleteChatSession = useDeleteChatSession();
  const leaveStepCollaborator = useLeaveStepCollaborator();
  const archiveProject = useDeleteProject();
  const putUpdateProject = useUpdateProject();
  const {
    isRestoringProject: isRestoringArchivedProject,
    restoreProjectById,
  } = useProjectRestore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const sidebarRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  const applyChatTitleToRecentChats = useCallback(
    (chatId: string, title: string) => {
      setRecentChats((prev) =>
        prev.map((chat) =>
          chat.chat_id === chatId ? { ...chat, title } : chat,
        ),
      );
    },
    [],
  );

  const showToast = useCallback(
    (toast: Omit<NonNullable<SidebarToastState>, "id">) => {
      setSidebarToast({
        ...toast,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
    },
    [],
  );

  const refreshArchivedProjects = useCallback(async () => {
    if (!user) {
      setArchivedProjects([]);
      setArchivedProjectsError(null);
      return;
    }

    try {
      setIsLoadingArchivedProjects(true);
      setArchivedProjectsError(null);
      const response = await getArchiveProjects();
      setArchivedProjects(response || []);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to load archived projects";
      setArchivedProjectsError(message);
    } finally {
      setIsLoadingArchivedProjects(false);
    }
  }, [getArchiveProjects, user]);

  const performProjectArchive = useCallback(
    async ({ projectId, projectName }: { projectId: string; projectName?: string | null }) => {
      try {
        await archiveProject(projectId);
        syncDeletionSuccess({
          entityType: "project",
          entityId: projectId,
          onProjectRemoved: removeProject,
        });
        setRecentChats((prev) =>
          prev.filter((chat) => chat.project_id !== projectId),
        );
        refreshProjects();
        await refreshArchivedProjects();
        const isOnPlayground =
          pathname === ROUTE_PATHS.PLAYGROUND ||
          pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
        const currentState =
          (location.state as
            | {
                projectId?: string;
                project_id?: string;
                isReadOnly?: boolean;
              }
            | null) ?? null;
        const currentProjectId = currentState?.projectId ?? currentState?.project_id;
        if (isOnPlayground && currentProjectId === projectId && !currentState?.isReadOnly) {
          navigate(pathname, {
            replace: true,
            state: {
              ...(currentState ?? {}),
              isReadOnly: true,
            },
          });
        }
        const displayProjectName = projectName?.trim() || "Untitled";
        showToast({
          title: `${displayProjectName} project moved to archive.`,
          variant: "info",
        });
      } catch (err) {
        console.error("Failed to archive project", err);
        const detail =
          err instanceof Error && err.message.trim() !== ""
            ? err.message
            : "Something went wrong. Please try again.";
        showToast({
          title: "Couldn’t archive project",
          message: detail,
          variant: "error",
        });
        throw err;
      }
    },
    [
      archiveProject,
      location.state,
      navigate,
      pathname,
      refreshArchivedProjects,
      refreshProjects,
      removeProject,
      showToast,
    ],
  );

  const {
    deleteTarget: projectDeleteTarget,
    isDeleteDialogOpen: isProjectDeleteDialogOpen,
    isDeleting: isDeletingProject,
    requestDeleteConfirmation: requestProjectArchiveConfirmation,
    closeDeleteConfirmation: closeProjectDeleteConfirmation,
    confirmDelete: confirmProjectDelete,
  } = useProjectDeleteConfirmation(performProjectArchive);

  const requestChatDeleteConfirmation = useCallback(
    (target: { chatId: string; chatTitle?: string | null }) => {
      if (isDeletingChat) return;
      setChatDeleteTarget(target);
    },
    [isDeletingChat],
  );

  const closeChatDeleteConfirmation = useCallback(() => {
    if (isDeletingChat) return;
    setChatDeleteTarget(null);
  }, [isDeletingChat]);

  const confirmChatDelete = useCallback(async () => {
    if (!chatDeleteTarget || isDeletingChat) return;

    setIsDeletingChat(true);
    try {
      await deleteChatSession(chatDeleteTarget.chatId);
      syncDeletionSuccess({
        entityType: "chat_session",
        entityId: chatDeleteTarget.chatId,
      });
      setRecentChats((prev) =>
        prev.filter((chat) => chat.chat_id !== chatDeleteTarget.chatId),
      );
      setChatDeleteTarget(null);

      setInviteResponseToast({
        title: "Chat deleted successfully",
        message: "The selected chat has been removed.",
        variant: "success",
      });

      const currentState =
        (location.state as
          | {
              sessionId?: string;
            }
          | null) ?? null;
      const pathSessionId = useCanvasSessionStore.getState().chatId ?? undefined;
      const activeSessionId = currentState?.sessionId ?? pathSessionId;

      // Remove from persisted tabs store (keeps storage consistent when Canvas
      // is not mounted; when mounted, Canvas re-syncs this from docTabs anyway).
      useCanvasSessionStore.getState().removePersistedTab(`chat:${chatDeleteTarget.chatId}`);

      // Canvas is the single source of truth for tab removal + fallback selection.
      // It listens for this event, removes the tab, switches to the previous tab,
      // or navigates home when it was the last tab. The Sidebar must NOT navigate
      // here — doing so races with Canvas and causes an infinite update loop.
      window.dispatchEvent(
        new CustomEvent("canvas-chat-session-deleted", {
          detail: { chatSessionId: chatDeleteTarget.chatId },
        }),
      );

      // Safety net: if the deleted chat is the active route session but Canvas is
      // NOT mounted to handle it (e.g. an unexpected state), fall back to home.
      const isCanvasMounted = pathname === ROUTE_PATHS.PLAYGROUND;
      if (activeSessionId === chatDeleteTarget.chatId && !isCanvasMounted) {
        navigate(ROUTE_PATHS.HOME, { replace: true });
      }
    } catch (err) {
      console.error("Failed to delete chat", err);
      const detail =
        err instanceof Error && err.message.trim() !== ""
          ? err.message
          : "Something went wrong. Please try again.";
      setInviteResponseToast({
        title: "Couldn’t delete chat",
        message: detail,
        variant: "error",
      });
    } finally {
      setIsDeletingChat(false);
    }
  }, [
    chatDeleteTarget,
    deleteChatSession,
    isDeletingChat,
    location.state,
    navigate,
    pathname,
    setInviteResponseToast,
  ]);

  const finalizeProjectRename = useCallback(async () => {
    const current = projectRenameRef.current;
    if (!current) return;
    if (projectRenameSaveLock.current) return;

    const trimmed = current.draft.trim();
    const original = current.originalName.trim();

    if (!trimmed) {
      setProjectRename(null);
      return;
    }
    if (trimmed === original) {
      setProjectRename(null);
      return;
    }

    projectRenameSaveLock.current = true;
    try {
      await putUpdateProject(current.projectId, { project_name: trimmed });
      updateProjectName(current.projectId, trimmed);
      markProjectUpdated({
        projectId: current.projectId,
        project_name: trimmed,
        previous_project_name: original || undefined,
        kind: "renamed",
      });
      setProjectRename(null);
      showToast({
        title: "Project renamed successfully",
        variant: "success",
      });
    } catch (err) {
      console.error("[Sidebar] Failed to rename project", err);
      refreshProjects();
      const detail =
        err instanceof Error && err.message.trim() !== ""
          ? err.message
          : "Something went wrong. Please try again.";
      showToast({
        title: "Couldn’t rename project",
        message: detail,
        variant: "error",
      });
    } finally {
      projectRenameSaveLock.current = false;
    }
  }, [
    putUpdateProject,
    updateProjectName,
    refreshProjects,
    showToast,
    markProjectUpdated,
  ]);

  const finalizeChatRename = useCallback(async () => {
    const current = chatRenameRef.current;
    if (!current) return;
    if (chatRenameSaveLock.current) return;

    const trimmed = current.draft.trim();
    const original = current.originalTitle.trim();

    if (!trimmed) {
      setChatRename(null);
      return;
    }
    if (trimmed === original) {
      setChatRename(null);
      return;
    }

    chatRenameSaveLock.current = true;
    try {
      await renameChatSession(current.chatId, { title: trimmed });
      applyChatTitleToRecentChats(current.chatId, trimmed);
      useConversationTitleByChatStore
        .getState()
        .setTitleForChat(current.chatId, trimmed);
      markChatUpdated({
        chatId: current.chatId,
        title: trimmed,
        previous_title: original || undefined,
        kind: "renamed",
      });
      setChatRename(null);
      showToast({
        title: "Chat renamed successfully",
        variant: "success",
      });
    } catch (err) {
      console.error("[Sidebar] Failed to rename chat", err);
      const detail =
        err instanceof Error && err.message.trim() !== ""
          ? err.message
          : "Something went wrong. Please try again.";
      showToast({
        title: "Couldn’t rename chat",
        message: detail,
        variant: "error",
      });
    } finally {
      chatRenameSaveLock.current = false;
    }
  }, [
    applyChatTitleToRecentChats,
    markChatUpdated,
    renameChatSession,
    showToast,
  ]);

  useLayoutEffect(() => {
    if (!projectRename) return;
    const el = projectRenameInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [projectRename?.projectId]);

  useLayoutEffect(() => {
    if (!chatRename) return;
    const el = chatRenameInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [chatRename?.chatId, chatRename?.source]);

  useEffect(() => {
    if (pathname === ROUTE_PATHS.HOME) {
      setActiveItem("NewChat");
      return;
    }
    if (pathname === ROUTE_PATHS.SUPPORT || pathname.endsWith("/support")) {
      setActiveItem("");
      return;
    }
    if (pathname === ROUTE_PATHS.PROMPT_LIBRARY) {
      setActiveItem("");
      return;
    }
    if (
      pathname === ROUTE_PATHS.MARKETPLACE ||
      pathname.endsWith("/marketplace")
    ) {
      setActiveItem("Marketplace");
      return;
    }
    if (pathname.endsWith("/collections")) {
      setActiveItem("Collection");
      return;
    }
    if (pathname.endsWith("/projects") || /\/projects\/[^/]+/.test(pathname)) {
      setActiveItem("Projects");
      return;
    }
    if (pathname.endsWith("/dashboard")) {
      setActiveItem("Dashboard");
      return;
    }
    if (pathname.endsWith("/ams-incidents")) {
      setActiveItem("AmsDashboard");
      return;
    }
    if (pathname === ROUTE_PATHS.WORKLIST || pathname.endsWith("/worklist")) {
      setActiveItem("Worklist");
    }
    if (pathname === ROUTE_PATHS.FAVORITES || pathname.endsWith("/favorites")) {
      setActiveItem("Favorites");
    }
  }, [pathname]);

  const menuItems = [
    { id: "NewChat", label: "New chat", iconSrc: img("star.svg") },
    { id: "Dashboard", label: "Dashboard", iconSrc: img("home.svg") },
    // { id: "Worklist", label: "Worklist", iconSrc: img("clipboard.svg") },
    // { id: 'Reinvent', label: 'Reinvent', iconSrc: img('lightbulb.svg') },
    // { id: 'Discover', label: 'Discover', iconSrc: img('compass.svg') },
    // { id: 'AI Build', label: 'AI Build', iconSrc: img('code-circle.svg') },
    { id: "Marketplace", label: "Marketplace", iconSrc: img("grid.svg") },
    { id: "Projects", label: "Projects", iconSrc: projectsIcon },
    { id: "Agents", label: "Agents", iconSrc: agentNavIcon },
    { id: "Favorites", label: "Favorites", iconSrc: bookmarkIcon },
    { id: "ControlPlane", label: "Control Plane", iconSrc: controlPlaneIcon },
    //  { id: 'Collection', label: 'Collection', iconSrc: img('menu-collection.svg') },
  ];

  const handleToggle = () => {
    const newCollapsedState = !isCollapsed;
    setIsCollapsed(newCollapsedState);
    onToggle?.(newCollapsedState);
  };

  const handleCollapsedRailClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isCollapsed) {
        return;
      }

      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      if (target.closest(SIDEBAR_INTERACTIVE_SELECTOR)) {
        return;
      }

      handleToggle();
    },
    [isCollapsed],
  );

  const handleRecentProjectsToggle = () => {
    setIsProjectsOpen(!isProjectsOpen);
  };

  const handleOpenProject = (projectId: string) => {
    navigate(`${ROUTE_PATHS.HOME}/projects/${projectId}`);
  };

  const handleOpenArchivedProject = (projectId: string) => {
    navigate(`${ROUTE_PATHS.HOME}${ROUTE_PATHS.ARCHIVE}/${projectId}`, {
      state: {
        ...(location.state as Record<string, unknown> | null),
        isReadOnly: true,
        projectId,
        project_id: projectId,
      },
    });
  };

  const handleRecentChatsToggle = () => {
    setIsRecentChatsOpen((prev) => !prev);
  };

  const handleAmsRemediateChatsToggle = () => {
    setIsAmsRemediateChatsOpen((prev) => !prev);
  };

  const handleCollabChatsToggle = () => {
    setIsCollabChatsOpen((prev) => !prev);
  };

  const handleSharedChatsToggle = () => {
    setIsSharedChatsOpen((prev) => !prev);
  };

  const isCanvasShellRoute =
    pathname === ROUTE_PATHS.PLAYGROUND ||
    pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

  const openChatFromSidebar = useCallback(
    (chat: ChatSessionData & { chat_id: string }) => {
      const normalizedConversationTitle =
        typeof chat.title === "string" && chat.title.trim().length > 0
          ? chat.title.trim()
          : undefined;

      const entryScenario =
        chat.type === "collab-chat"
          ? "collab-chat"
          : chat.project_id
            ? "project-nested-chat"
            : "recent-chat";

      openSidebarChatInPlayground(navigate, {
        chatId: chat.chat_id,
        conversationTitle: normalizedConversationTitle,
        journeyIds: chat.journey_ids ?? [],
        projectId: chat.project_id ?? undefined,
        chatType: chat.type,
        entryScenario,
        isOnPlayground: isCanvasShellRoute,
        existingState: location.state as Record<string, unknown> | null,
      });
    },
    [isCanvasShellRoute, location.state, navigate],
  );

  const openAmsRemediateChat = useCallback(
    (chat: ChatSessionData & { chat_id: string }) => {
      const normalizedConversationTitle =
        typeof chat.title === "string" && chat.title.trim().length > 0
          ? chat.title.trim()
          : undefined;

      openAmsRemediateChatInPlayground(navigate, {
        chatId: chat.chat_id,
        conversationTitle: normalizedConversationTitle,
        isOnPlayground: isCanvasShellRoute,
      });
    },
    [isCanvasShellRoute, navigate],
  );

  const handleArchiveToggle = () => {
    setIsArchiveOpen((prev) => !prev);
  };

  const openArchivedProjectContextMenuFromButton = (
    event: React.MouseEvent<HTMLButtonElement>,
    project: { project_id: string; project_name: string },
  ) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setArchivedProjectContextMenu((prev) => {
      if (prev?.projectId === project.project_id) {
        return null;
      }
      return {
        projectId: project.project_id,
        projectName: project.project_name,
        anchor: rect,
        left: rect.left,
        top: rect.bottom + CHAT_MENU_GAP,
      };
    });
  };

  const handleArchivedProjectRestore = useCallback(
    async (projectId: string, projectName: string) => {
      if (isRestoringArchivedProject) return;
      try {
        const restored = await restoreProjectById({
          projectId,
          projectName,
        });
        if (!restored) return;
        setArchivedProjectContextMenu(null);
        await refreshArchivedProjects();
        refreshProjects();
        const isOnPlayground =
          pathname === ROUTE_PATHS.PLAYGROUND ||
          pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
        const currentState =
          (location.state as
            | {
                projectId?: string;
                project_id?: string;
                isReadOnly?: boolean;
              }
            | null) ?? null;
        const currentProjectId = currentState?.projectId ?? currentState?.project_id;
        if (isOnPlayground && currentProjectId === projectId && currentState?.isReadOnly) {
          navigate(pathname, {
            replace: true,
            state: {
              ...(currentState ?? {}),
              isReadOnly: false,
            },
          });
        }
        const displayProjectName = projectName.trim() || "Untitled";
        showToast({
          title: `${displayProjectName} project restored successfully.`,
          variant: "success",
        });
      } catch (error) {
        const detail =
          error instanceof Error && error.message.trim() !== ""
            ? error.message
            : "Something went wrong. Please try again.";
        showToast({
          title: "Couldn’t restore project",
          message: detail,
          variant: "error",
        });
      }
    },
    [
      isRestoringArchivedProject,
      location.state,
      restoreProjectById,
      refreshArchivedProjects,
      refreshProjects,
      navigate,
      pathname,
      showToast,
    ],
  );

  const handleOpenProjectPanel = async (projectId?: string) => {
    if (isCreatingProjectSession) {
      return;
    }

    // If opening an existing project, navigate to its detail page — no new session needed.
    if (projectId) {
      handleOpenProject(projectId);
      return;
    }

    // Creating a new project: create a fresh session and open project config panel.
    setIsCreatingProjectSession(true);
    try {
      const created = await createChatSession(undefined);
      const chatId = created.chat_id;

      if (!chatId) {
        throw new Error("Chat session id missing in create response");
      }

      navigate(ROUTE_PATHS.PLAYGROUND, {
        replace: true,
        state: {
          sessionId: chatId,
          chatInitiator: "journey-page",
          openProjectConfiguration: true,
          projectConfigMode: "save",
          initialMessage: "Hello",
          projectCreationTriggeredBy: "sidebar_create_project",
        },
      });
    } catch (error) {
      console.error(
        "[Sidebar] Failed to open project panel from sidebar:",
        error,
      );
    } finally {
      setIsCreatingProjectSession(false);
    }
  };

  const handleMenuItemClick = (itemId: string) => {
    // if (isCollapsed) {
    //   setIsCollapsed(false);
    //   onToggle?.(false);
    // }

    setActiveItem(itemId);

    if (itemId === "NewChat") {
      if (isCanvasShellRoute) {
        // On playground — create a draft tab (same as the + button) without navigating away.
        window.dispatchEvent(new CustomEvent("new-draft-chat-tab"));
      } else if (location.pathname !== ROUTE_PATHS.HOME) {
        navigate(ROUTE_PATHS.HOME);
      }
      return;
    }

    if (itemId === "Marketplace") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-marketplace", {
            detail: { tabId: `marketplace-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/marketplace`);
      }
    }

    if (itemId === "Collection") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-collections", {
            detail: { tabId: `collections-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/collections`);
      }
    }

    if (itemId === "Projects") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-projects", {
            detail: { tabId: `projects-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/projects`);
      }
    }

    if (itemId === "Dashboard") {
      openOverviewDashboardInPlayground(navigate, {
        isOnPlayground:
          location.pathname === ROUTE_PATHS.PLAYGROUND ||
          location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`),
        existingState: location.state as Record<string, unknown> | null,
      });
    }

    if (itemId === "Worklist") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-worklist", {
            detail: { tabId: `worklist-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/worklist`);
      }
    }

    if (itemId === "AmsDashboard") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-ams-dashboard", {
            detail: { tabId: `ams-dashboard-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/ams-incidents`);
      }
    }

    if (itemId === "Agents") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-agents", {
            detail: { tabId: `agents-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/agents`);
      }
    }

    if (itemId === "ControlPlane") {
      navigate(`${ROUTE_PATHS.HOME}/control-plane`);
    }

    if (itemId === "Favorites") {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent("open-favorites", {
            detail: { tabId: `favorites-${Date.now()}` },
          }),
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/favorites`);
      }
    }
  };

  useEffect(() => {
    let isMounted = true;

    if (isCollapsed) {
      return () => {
        isMounted = false;
      };
    }

    const loadRecentChats = async () => {
      try {
        setIsLoadingRecentChats(true);
        setRecentChatsError(null);
        const sessions = await listChatSessions();
        if (!isMounted) return;
        setRecentChats(sessions || []);
      } catch (error) {
        if (!isMounted) return;
        const message =
          error instanceof Error
            ? error.message
            : "Failed to load recent chats";
        setRecentChatsError(message);
      } finally {
        if (isMounted) {
          setIsLoadingRecentChats(false);
        }
      }
    };

    loadRecentChats();
    void refreshArchivedProjects();
    refreshProjects();

    return () => {
      isMounted = false;
    };
  }, [isCollapsed, listChatSessions, refreshArchivedProjects, refreshProjects]);

  // Refresh recent sessions when execution completes (triggered by TabContentStore)
  useEffect(() => {
    if (isCollapsed || sessionListRefreshTrigger === 0) return;

    const refreshSessions = async () => {
      try {
        const sessions = await listChatSessions();
        setRecentChats(sessions || []);
      } catch (error) {
        console.error(
          "Failed to refresh recent sessions after execution:",
          error,
        );
      }
    };

    refreshSessions();
  }, [sessionListRefreshTrigger, isCollapsed, listChatSessions]);

  // Collapse sidebar when base route changes (e.g. /home -> /playground/...); do not close on outside click
  const prevBaseRouteRef = useRef<string | null>(null);
  useEffect(() => {
    const baseRoute = pathname.split("/").filter(Boolean)[0] ?? "";
    const prev = prevBaseRouteRef.current;
    prevBaseRouteRef.current = baseRoute;
    if (prev !== null && prev !== baseRoute) {
      setIsCollapsed(true);
      onToggle?.(true);
    }
  }, [pathname, onToggle]);

  // Expand the matching project row when navigating to that project (shows nested chats).
  useEffect(() => {
    const m = pathname.match(/\/projects\/([^/]+)/);
    const id = m?.[1];
    if (!id) return;
    setExpandedProjectIds((prev) =>
      prev[id] ? prev : { ...prev, [id]: true },
    );
  }, [pathname]);

  // Sync external project archive/delete updates (e.g. from ProjectDetailPage or ProjectsPage) into the sidebar.
  useEffect(() => {
    if (!lastProjectUpdate) return;
    if (
      lastProjectUpdate.kind !== "archived"
    )
      return;
    removeProject(lastProjectUpdate.projectId);
    setRecentChats((prev) =>
      prev.filter((chat) => chat.project_id !== lastProjectUpdate.projectId),
    );
    void refreshArchivedProjects();
  }, [lastProjectUpdate, refreshArchivedProjects, removeProject]);

  useEffect(() => {
    if (!lastProjectUpdate) return;
    if (lastProjectUpdate.kind !== "updated") return;
    void refreshArchivedProjects();
    refreshProjects();
  }, [lastProjectUpdate, refreshArchivedProjects, refreshProjects]);

  useEffect(() => {
    if (!lastProjectUpdate) return;
    const isOnPlayground =
      pathname === ROUTE_PATHS.PLAYGROUND ||
      pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
    if (!isOnPlayground) return;

    const currentState =
      (location.state as
        | {
            projectId?: string;
            project_id?: string;
            isReadOnly?: boolean;
          }
        | null) ?? null;
    const currentProjectId = currentState?.projectId ?? currentState?.project_id;
    if (!currentProjectId || currentProjectId !== lastProjectUpdate.projectId) return;

    if (lastProjectUpdate.kind === "archived" && !currentState?.isReadOnly) {
      navigate(pathname, {
        replace: true,
        state: {
          ...(currentState ?? {}),
          isReadOnly: true,
        },
      });
      return;
    }

    if (lastProjectUpdate.kind === "updated" && currentState?.isReadOnly) {
      navigate(pathname, {
        replace: true,
        state: {
          ...(currentState ?? {}),
          isReadOnly: false,
        },
      });
    }
  }, [lastProjectUpdate, location.state, navigate, pathname]);

  useEffect(() => {
    if (!lastChatUpdate) return;
    if (lastChatUpdate.kind === "deleted") {
      setRecentChats((prev) =>
        prev.filter((chat) => chat.chat_id !== lastChatUpdate.chatId),
      );
      return;
    }
    if (lastChatUpdate.kind === "renamed") {
      applyChatTitleToRecentChats(lastChatUpdate.chatId, lastChatUpdate.title);
      useConversationTitleByChatStore
        .getState()
        .setTitleForChat(lastChatUpdate.chatId, lastChatUpdate.title);
    }
  }, [applyChatTitleToRecentChats, lastChatUpdate]);

  const sidebarContextMenuKey =
    sidebarContextMenu == null
      ? null
      : sidebarContextMenu.kind === "chat"
        ? `chat:${sidebarContextMenu.chatId}`
        : `project:${sidebarContextMenu.projectId}`;

  const archivedProjectContextMenuKey =
    archivedProjectContextMenu == null
      ? null
      : `archived-project:${archivedProjectContextMenu.projectId}`;

  useLayoutEffect(() => {
    if (!sidebarContextMenu || !contextMenuRef.current) return;
    setSidebarContextMenu((prev) => {
      if (!prev || !contextMenuRef.current) return prev;
      const { left, top } = clampChatMenuToViewport(
        contextMenuRef.current,
        prev.anchor,
      );
      if (prev.left === left && prev.top === top) return prev;
      return { ...prev, left, top };
    });
  }, [sidebarContextMenuKey]);

  useLayoutEffect(() => {
    if (!archivedProjectContextMenu || !archivedProjectMenuRef.current) return;
    setArchivedProjectContextMenu((prev) => {
      if (!prev || !archivedProjectMenuRef.current) return prev;
      const { left, top } = clampChatMenuToViewport(
        archivedProjectMenuRef.current,
        prev.anchor,
      );
      if (prev.left === left && prev.top === top) return prev;
      return { ...prev, left, top };
    });
  }, [archivedProjectContextMenuKey]);

  const refreshFavoritedIds = useCallback(async () => {
    try {
      const items = await getFavorites();
      useFavoritesStore.getState().hydrate(items);
    } catch {
      /* keep previous sets */
    }
  }, [getFavorites]);

  useEffect(() => {
    if (!user) {
      useFavoritesStore.getState().hydrate([]);
      return;
    }
    void refreshFavoritedIds();
  }, [user, refreshFavoritedIds]);

  const contextTargetAlreadyFavorited =
    sidebarContextMenu != null &&
    (sidebarContextMenu.kind === "project"
      ? favoritedProjectIds.has(sidebarContextMenu.projectId)
      : favoritedChatSessionIds.has(sidebarContextMenu.chatId));

  // Archive is owner-only: disable for projects the current user did not create.
  const isContextMenuProjectOwner =
    sidebarContextMenu?.kind !== "project" ||
    createdByMeProjectIds.has(sidebarContextMenu.projectId);

  // Rename requires `project.metadata.edit` (owner OR editor). Members must
  // see the row disabled. Mirrors OPA `role_permissions` in
  // 312826_OPA/opa/policies/authz/v1/access/canvas_project.rego — keeping the UI
  // in sync avoids a 403 round-trip after the user clicks through.
  const isContextMenuProjectEditable =
    sidebarContextMenu?.kind !== "project" ||
    editableProjectIds.has(sidebarContextMenu.projectId);

  const isContextMenuCollabChat =
    sidebarContextMenu?.kind === "chat" &&
    visibleCollabChats.some(
      (chat) => chat.chat_id === sidebarContextMenu.chatId,
    );

  // Restore is owner-only: check team_members role for archived projects.
  const isArchivedContextMenuProjectOwner = (() => {
    if (!archivedProjectContextMenu) return true;
    const project = archivedProjects.find(
      (p) => p.project_id === archivedProjectContextMenu.projectId,
    );
    return (
      project?.team_members?.some(
        (m) =>
          m.id === user?.id &&
          typeof m.role === 'string' &&
          m.role.trim().toLowerCase() === 'owner',
      ) ?? false
    );
  })();

  useEffect(() => {
    if (!sidebarContextMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setSidebarContextMenu(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [sidebarContextMenuKey]);

  useEffect(() => {
    if (!archivedProjectContextMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        archivedProjectMenuRef.current &&
        !archivedProjectMenuRef.current.contains(event.target as Node)
      ) {
        setArchivedProjectContextMenu(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [archivedProjectContextMenuKey]);

  const handleUserProfileClick = (event: React.MouseEvent) => {
    if (onUserMenuToggle) {
      const rect = event.currentTarget.getBoundingClientRect();
      const menuWidth = getCssVarPx(
        "--size-user-menu-card-width",
        getCssVarPx("--size-user-menu-width", 192),
      );
      const menuGap = getCssVarPx("--size-user-menu-gap", 10);
      const menuOffsetY = getCssVarPx("--size-user-menu-offset-y", 150);
      const position = {
        x: isCollapsed ? rect.right + menuGap : rect.right - menuWidth,
        y: rect.top - menuOffsetY,
      };
      onUserMenuToggle(event, position);
    }
  };

  const handleAddFavorite = async () => {
    if (
      !sidebarContextMenu ||
      isAddingFavorite ||
      contextTargetAlreadyFavorited
    )
      return;

    try {
      setIsAddingFavorite(true);
      if (sidebarContextMenu.kind === "chat") {
        const chatId = sidebarContextMenu.chatId;
        const chat = recentChats.find((item) => item.chat_id === chatId);
        await addChatToFavorite({
          entity_type: "chat_session",
          chat_session_id: chatId,
          project_id: chat?.project_id ?? null,
          flag: true,
        });
        const chatTitle = chat?.title?.trim() || "Untitled";
        showToast({
          title: `Chat Session: ${chatTitle} added to favorites.`,
          variant: "success",
        });
      } else {
        await addChatToFavorite({
          entity_type: "project",
          project_id: sidebarContextMenu.projectId,
          flag: true,
        });
        const name = sidebarContextMenu.projectName.trim() || "Untitled";
        showToast({
          title: `Project: ${name} added to favorites.`,
          variant: "success",
        });
      }
      useFavoritesStore
        .getState()
        .toggle(
          sidebarContextMenu.kind === "chat" ? "chat_session" : "project",
          sidebarContextMenu.kind === "chat"
            ? sidebarContextMenu.chatId
            : sidebarContextMenu.projectId,
          true,
        );
    } catch (error) {
      console.error("Failed to add favorite", error);
      const detail =
        error instanceof Error && error.message.trim() !== ""
          ? error.message
          : "Something went wrong. Please try again.";
      showToast({
        title:
          sidebarContextMenu.kind === "chat"
            ? "Couldn’t add chat to favorites"
            : "Couldn’t add project to favorites",
        message: detail,
        variant: "error",
      });
    } finally {
      setIsAddingFavorite(false);
      setSidebarContextMenu(null);
    }
  };

  const handleCreateNewProjectChat = useCallback(() => {
    if (!sidebarContextMenu || sidebarContextMenu.kind !== 'project' || isCreatingProjectSession) {
      return;
    }

    const { projectId } = sidebarContextMenu;
    setSidebarContextMenu(null);
    openNewDraftTabInPlayground(navigate, {
      projectId,
      isOnPlayground: isCanvasShellRoute,
      existingState: location.state as Record<string, unknown> | null,
    });
  }, [
    isCanvasShellRoute,
    isCreatingProjectSession,
    navigate,
    sidebarContextMenu,
  ]);

  const handleLeaveCollabChat = useCallback(async () => {
    if (
      !sidebarContextMenu ||
      sidebarContextMenu.kind !== "chat" ||
      isLeavingCollabChat
    ) {
      return;
    }

    const chatId = sidebarContextMenu.chatId;
    const chat = recentChats.find((item) => item.chat_id === chatId);
    if (!chat || chat.type !== "collab-chat") {
      setSidebarContextMenu(null);
      return;
    }

    const resolveLeaveTarget = (
      collaboration: ChatSessionData["collaboration"],
    ) =>
      (collaboration ?? []).find(
        (entry) => entry.collab_id?.trim() && entry.step_id?.trim(),
      );

    let leaveTarget = resolveLeaveTarget(chat.collaboration);

    setIsLeavingCollabChat(true);
    try {
      if (!leaveTarget?.step_id || !leaveTarget.collab_id) {
        const chatDetails = await getChatSessionById(chatId);
        leaveTarget = resolveLeaveTarget(chatDetails.collaboration);
      }

      if (!leaveTarget?.step_id || !leaveTarget.collab_id) {
        showToast({
          title: "Couldn't leave collaboration",
          message: "Collaboration details are missing for this chat.",
          variant: "error",
        });
        setSidebarContextMenu(null);
        return;
      }

      const response = await leaveStepCollaborator(
        leaveTarget.step_id,
        leaveTarget.collab_id,
      );

      setRecentChats((prev) =>
        prev.filter((item) => item.chat_id !== chatId),
      );
      setSidebarContextMenu(null);

      showToast({
        title: "Left collaboration",
        message:
          response.message?.trim() || "You have left this collab chat.",
        variant: "success",
      });

      const currentState =
        (location.state as
          | {
              sessionId?: string;
            }
          | null) ?? null;
      const pathSessionId = useCanvasSessionStore.getState().chatId ?? undefined;
      const activeSessionId = currentState?.sessionId ?? pathSessionId;

      useCanvasSessionStore.getState().removePersistedTab(`chat:${chatId}`);

      window.dispatchEvent(
        new CustomEvent("canvas-chat-session-deleted", {
          detail: { chatSessionId: chatId },
        }),
      );

      const isCanvasMounted = pathname === ROUTE_PATHS.PLAYGROUND;
      if (activeSessionId === chatId && !isCanvasMounted) {
        navigate(ROUTE_PATHS.HOME, { replace: true });
      }
    } catch (error) {
      console.error("Failed to leave collab chat", error);
      const detail =
        error instanceof Error && error.message.trim() !== ""
          ? error.message
          : "Something went wrong. Please try again.";
      showToast({
        title: "Couldn't leave collaboration",
        message: detail,
        variant: "error",
      });
    } finally {
      setIsLeavingCollabChat(false);
    }
  }, [
    getChatSessionById,
    isLeavingCollabChat,
    leaveStepCollaborator,
    location.state,
    navigate,
    pathname,
    recentChats,
    sidebarContextMenu,
    showToast,
  ]);

  const toggleProjectExpanded = (projectId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  const openSidebarContextMenuFromButton = (
    e: React.MouseEvent<HTMLButtonElement>,
    next:
      | {
          kind: "chat";
          chatId: string;
          chatTitle: string;
          source: ChatRenameSource;
        }
      | { kind: "project"; projectId: string; projectName: string },
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const anchor = {
      anchor: rect,
      left: rect.left,
      top: rect.bottom + CHAT_MENU_GAP,
    };
    const full: SidebarContextMenuState =
      next.kind === "chat"
        ? {
            kind: "chat",
            chatId: next.chatId,
            chatTitle: next.chatTitle,
            source: next.source,
            ...anchor,
          }
        : {
            kind: "project",
            projectId: next.projectId,
            projectName: next.projectName,
            ...anchor,
          };

    setSidebarContextMenu((prev) => {
      if (
        prev?.kind === "chat" &&
        next.kind === "chat" &&
        prev.chatId === next.chatId
      ) {
        return null;
      }
      if (
        prev?.kind === "project" &&
        next.kind === "project" &&
        prev.projectId === next.projectId
      ) {
        return null;
      }
      return full;
    });
  };

  const contentScrollClasses = disableScroll
    ? "overflow-hidden"
    : "overflow-y-auto overflow-x-visible [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:var(--color-border-default)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--color-border-default)] [&::-webkit-scrollbar-thumb]:rounded-full";

  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  const [showTopScrollFade, setShowTopScrollFade] = useState(false);
  const [showBottomScrollFade, setShowBottomScrollFade] = useState(false);

  const updateSidebarScrollFades = useCallback(() => {
    const container = sidebarScrollRef.current;
    if (!container || isCollapsed || disableScroll) {
      setShowTopScrollFade(false);
      setShowBottomScrollFade(false);
      return;
    }

    const { scrollTop, scrollHeight, clientHeight } = container;
    const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
    const epsilon = 1;

    setShowTopScrollFade(scrollTop > epsilon);
    setShowBottomScrollFade(maxScrollTop - scrollTop > epsilon);
  }, [disableScroll, isCollapsed]);

  useEffect(() => {
    const container = sidebarScrollRef.current;
    updateSidebarScrollFades();

    if (!container || isCollapsed || disableScroll) {
      return;
    }

    const handleScroll = () => {
      updateSidebarScrollFades();
    };

    container.addEventListener("scroll", handleScroll, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        updateSidebarScrollFades();
      });
      resizeObserver.observe(container);

      const contentElement = container.firstElementChild;
      if (contentElement instanceof HTMLElement) {
        resizeObserver.observe(contentElement);
      }
    }

    return () => {
      container.removeEventListener("scroll", handleScroll);
      resizeObserver?.disconnect();
    };
  }, [disableScroll, isCollapsed, updateSidebarScrollFades]);

  const sidebarSectionHeaderClass =
    "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[8px] px-0 py-[var(--spacing-xs)] bg-transparent border-none text-left cursor-pointer transition-colors duration-[var(--transition-base)] hover:text-[var(--color-text-primary)]";

  return (
    <div
      ref={sidebarRef}
      data-testid="sidebar-container"
      data-collapsed={isCollapsed}
      className={`
        sidebar-container group overflow-visible h-full min-h-0
        flex flex-col relative font-sans text-[var(--color-text-secondary)] box-border
        col-[1] row-[2] self-stretch
        transition-[width,box-shadow] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)]
        ${
          isCollapsed
            ? "w-[var(--size-sidebar-collapsed)] border-r border-b border-[var(--color-border-light)] rounded-r-lg"
            : "w-[var(--size-sidebar-expanded)] border-r border-b border-[var(--color-border-light)] rounded-r-lg"
        }
      `}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-r-lg bg-bg-default opacity-50 backdrop-blur-md"
      />

      {/* Main Content */}
      <div
        className={`relative z-10 flex-1 flex flex-col min-h-0 h-full w-full pt-[var(--spacing-md)] px-[var(--spacing-sm)] pb-[var(--spacing-md)] ${
          isCollapsed ? "cursor-pointer" : "cursor-default"
        }`}
        onClick={handleCollapsedRailClick}
      >
        {/* Top collapse button moved beside user profile section. */}

        <button
          className={`
            collapse-toggle absolute left-1/2 bottom-[calc(var(--size-avatar-outer)+var(--spacing-xl))] -translate-x-1/2
            w-[var(--size-sidebar-collapse)] h-[var(--size-sidebar-collapse)]
            bg-transparent border-none shadow-none rounded-full
            flex items-center justify-center cursor-pointer overflow-visible
            text-[var(--color-icon-default)] z-20
            transition-[color,opacity,transform] duration-[250ms] ease-out
            hover:bg-transparent hover:shadow-none hover:text-[var(--color-text-primary)]
            ${
              isCollapsed
                ? "opacity-100 pointer-events-auto translate-y-0 scale-100"
                : "opacity-0 pointer-events-none translate-y-1 scale-95"
            }
          `}
          onClick={handleToggle}
          aria-label="Expand sidebar"
          tabIndex={isCollapsed ? 0 : -1}
        >
          <span className="group/expand relative flex items-center justify-center overflow-visible">
            <MdKeyboardDoubleArrowRight aria-hidden className="w-[var(--size-sidebar-collapse-icon)] h-[var(--size-sidebar-collapse-icon)]" />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-[10px] py-[6px] text-[12px] font-medium leading-[1.3] whitespace-nowrap text-[var(--color-text-primary)] opacity-0 invisible shadow-[0_4px_6px_-1px_rgb(0_0_0_/_0.1),0_2px_4px_-2px_rgb(0_0_0_/_0.1)] transition-[opacity,visibility] duration-[var(--transition-base)] group-hover/expand:opacity-100 group-hover/expand:visible">
              Expand
            </span>
          </span>
        </button>

        {/* Fixed menu items - not scrollable */}
        <div
          className={`
            flex-shrink-0 flex flex-col w-full gap-[var(--spacing-sm)]
            overflow-visible
          `}
        >
          {menuItems.map((item) => (
            <React.Fragment key={item.id}>
              <button
                type="button"
                role="menuitem"
                tabIndex={0}
                aria-current={activeItem === item.id ? "page" : undefined}
                data-active={activeItem === item.id}
                className={`
                  group/top-nav sidebar-nav-item grid grid-cols-[var(--size-sidebar-icon-bg)_minmax(0,1fr)] gap-x-[var(--spacing-sm)] gap-y-0 items-center rounded-[var(--radius-md)] cursor-pointer
                  transition-colors duration-[var(--transition-base)] bg-transparent border-none text-left outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-border-focus)]
                  min-h-[var(--size-sidebar-item-collapsed)] py-0 px-[var(--size-sidebar-nav-inline-padding)] justify-start
                  ${activeItem === item.id ? "bg-transparent" : "hover:bg-[var(--color-bg-muted)]"}
                `}
                onClick={() => handleMenuItemClick(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleMenuItemClick(item.id);
                  }
                }}
              >
                <div
                  className={`
                    flex items-center justify-center w-[var(--size-sidebar-icon-bg)] h-[var(--size-sidebar-icon-bg)] flex-shrink-0 p-[var(--spacing-2xs)]
                    transition-colors duration-[var(--transition-base)] text-[var(--size-sidebar-icon-font)]
                    ${
                      activeItem === item.id
                        ? "rounded-full sidebar-gradient-badge text-[var(--color-text-inverse)]"
                        : "text-[var(--color-icon-default)]"
                    }
                  `}
                >
                  <img
                    src={item.iconSrc}
                    alt=""
                    className="sidebar-nav-item__icon svg-icon justify-self-center w-[14px] h-[14px]"
                    style={
                      activeItem === item.id
                        ? { filter: "brightness(0) invert(1)" }
                        : undefined
                    }
                  />
                </div>
                <span
                  className={`sidebar-nav-item__label
                    min-w-0 text-[14px] whitespace-nowrap overflow-hidden transition-[max-width,opacity,transform] duration-[var(--transition-base)] ease-in-out
                    ${
                      activeItem === item.id
                        ? "font-medium text-[var(--color-text-primary)]"
                        : `font-normal ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/top-nav:text-[var(--color-text-primary)]`
                    }
                    ${isCollapsed ? "max-w-0 opacity-0 -translate-x-1" : "max-w-[12rem] opacity-100 translate-x-0"}
                  `}
                >
                  {item.label}
                </span>
                {isCollapsed && (
                  <span className="sidebar-nav-item__tooltip app-uniform-tooltip app-uniform-tooltip--nowrap">{item.label}</span>
                )}
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* Scrollable content - Projects & Recent Chats */}
        <div
          className={`
            relative flex-1 flex flex-col w-full min-h-0 px-[var(--size-sidebar-nav-inline-padding)]
          `}
        >
          <div
            ref={sidebarScrollRef}
            className={`
              flex-1 flex flex-col w-full min-h-0
              ${isCollapsed ? "overflow-hidden" : contentScrollClasses}
            `}
          >
            <div
              className={`flex flex-col w-full transition-[max-height,opacity,transform] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCollapsed
                  ? "opacity-0 pointer-events-none max-h-0 overflow-hidden select-none translate-y-1"
                  : "opacity-100 flex-1 min-h-0 max-h-[2000px] translate-y-0"
              }`}
            >
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleRecentProjectsToggle}
                  aria-label="Toggle recent projects"
                  aria-expanded={isProjectsOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    Projects
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isProjectsOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isProjectsOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-5)]">
                    {/* Create Project action */}
                    <button
                      type="button"
                      className="group/create-project grid grid-cols-[16px_minmax(0,1fr)] items-center gap-x-[8px] px-0 py-[var(--spacing-2xs)] min-h-[22px] w-full rounded-[var(--radius-md)] cursor-pointer border-none bg-transparent text-left transition-colors duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => {
                        void handleOpenProjectPanel();
                      }}
                      disabled={isCreatingProjectSession}
                    >
                      <img src={folderPlusIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/create-project:text-[var(--color-text-primary)] truncate`}>
                        {isCreatingProjectSession
                          ? "Opening panel..."
                          : "Create Project"}
                      </span>
                    </button>
                    {/* Project list (expandable when chats exist for that project) */}
                    <div className="flex flex-col gap-[var(--spacing-10)]">                      
                      {projects.map((project) => {
                        const projectChats = recentChats.filter(
                          (c): c is ChatSessionData & { chat_id: string } =>
                            Boolean(c.chat_id) &&
                            c.project_id === project.project_id &&
                            c.created_from !== "journey_template_save",
                        );
                        const isExpanded =
                          expandedProjectIds[project.project_id] ?? false;
                        const projectMenuOpen =
                          sidebarContextMenu?.kind === "project" &&
                          sidebarContextMenu.projectId === project.project_id;

                        return (
                          <div
                            key={project.project_id}
                            className="flex flex-col"
                          >
                            <div className="group/project-item relative flex items-center gap-[var(--spacing-2xs)] w-full rounded-[var(--radius-md)] px-0 py-[var(--spacing-2xs)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]">
                              <div className="grid grid-cols-[16px_minmax(0,1fr)] items-center gap-x-[8px] flex-1 min-w-0">
                                  <img src={folderCheckIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                {projectRename?.projectId ===
                                project.project_id ? (
                                  <input
                                    ref={projectRenameInputRef}
                                    type="text"
                                    className="sidebar-project-rename-input text-left"
                                    value={projectRename.draft}
                                    onChange={(e) =>
                                      setProjectRename((prev) =>
                                        prev &&
                                        prev.projectId === project.project_id
                                          ? { ...prev, draft: e.target.value }
                                          : prev,
                                      )
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void finalizeProjectRename();
                                      } else if (e.key === "Escape") {
                                        e.preventDefault();
                                        skipProjectRenameBlurRef.current = true;
                                        setProjectRename(null);
                                      }
                                    }}
                                    onBlur={() => {
                                      if (skipProjectRenameBlurRef.current) {
                                        skipProjectRenameBlurRef.current = false;
                                        return;
                                      }
                                      void finalizeProjectRename();
                                    }}
                                    aria-label="Project name"
                                    disabled={isCreatingProjectSession}
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    className={`font-normal text-[14px] leading-[20px] flex-1 min-w-0 text-left bg-transparent border-none cursor-pointer ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/project-item:text-[var(--color-text-primary)] truncate disabled:cursor-not-allowed disabled:opacity-60`}
                                    onClick={() =>
                                      handleOpenProject(project.project_id)
                                    }
                                    disabled={isCreatingProjectSession}
                                  >
                                    {project.project_name}
                                  </button>
                                )}
                              </div>
                              {projectChats.length > 0 && (
                                <button
                                  type="button"
                                  className="flex-shrink-0 flex items-center justify-center w-[22px] h-[22px] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)]"
                                  aria-label={
                                    isExpanded
                                      ? "Collapse project chats"
                                      : "Expand project chats"
                                  }
                                  aria-expanded={isExpanded}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleProjectExpanded(project.project_id);
                                  }}
                                >
                                    <svg
                                      className={`svg-icon text-[var(--color-icon-default)] !w-[16px] !h-[16px] transition-transform duration-[var(--transition-base)] ${
                                      isExpanded ? "rotate-180" : ""
                                    }`}
                                    viewBox="0 0 20 20"
                                    width={14}
                                    height={14}
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="M5 7.5L10 12.5L15 7.5"
                                      stroke="currentColor"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </button>
                              )}
                              <button
                                type="button"
                                className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                  projectMenuOpen
                                    ? "opacity-100"
                                    : "opacity-0 group-hover/project-item:opacity-100"
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSidebarContextMenuFromButton(e, {
                                    kind: "project",
                                    projectId: project.project_id,
                                    projectName: project.project_name,
                                  });
                                }}
                                aria-label="Project options"
                              >
                                <MoreHorizontalIcon />
                              </button>
                            </div>
                            {isExpanded && projectChats.length > 0 && (
                              <div className="mt-[var(--spacing-2xs)] ml-[10px] pl-[var(--spacing-md)] border-l border-[var(--color-border-light)] flex flex-col gap-[var(--spacing-2xs)]">
                                {projectChats.map((chat) => {
                                  const nestedMenuOpen =
                                    sidebarContextMenu?.kind === "chat" &&
                                    sidebarContextMenu.chatId === chat.chat_id;
                                  return (
                                    <div
                                      key={chat.chat_id}
                                      className="group/nested-chat relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-[8px] w-full rounded-[var(--radius-md)] px-0 py-[var(--spacing-2xs)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]"
                                    >
                                      <img src={chatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                      <button
                                        type="button"
                                        className={`min-w-0 text-left bg-transparent border-none cursor-pointer ${
                                          chatRename?.chatId === chat.chat_id &&
                                          chatRename.source === "project"
                                            ? "flex items-center py-0"
                                            : "py-[var(--spacing-6)]"
                                        }`}
                                        onClick={() => {
                                          if (!chat.chat_id) return;
                                          openChatFromSidebar(chat);
                                        }}
                                      >
                                        {chatRename?.chatId === chat.chat_id &&
                                        chatRename.source === "project" ? (
                                          <input
                                            ref={chatRenameInputRef}
                                            type="text"
                                            className="sidebar-project-rename-input text-left"
                                            value={chatRename.draft}
                                            onChange={(event) => {
                                              const value = event.target.value;
                                              setChatRename((prev) =>
                                                prev
                                                  ? { ...prev, draft: value }
                                                  : prev,
                                              );
                                            }}
                                            onKeyDown={(event) => {
                                              if (event.key === "Enter") {
                                                event.preventDefault();
                                                void finalizeChatRename();
                                              } else if (
                                                event.key === "Escape"
                                              ) {
                                                event.preventDefault();
                                                skipChatRenameBlurRef.current = true;
                                                setChatRename(null);
                                              }
                                            }}
                                            onBlur={() => {
                                              if (
                                                skipChatRenameBlurRef.current
                                              ) {
                                                skipChatRenameBlurRef.current = false;
                                                return;
                                              }
                                              void finalizeChatRename();
                                            }}
                                            aria-label="Chat name"
                                          />
                                        ) : (
                                          <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/nested-chat:text-[var(--color-text-primary)] block overflow-hidden text-ellipsis whitespace-nowrap`}>
                                            {chat.title || "Untitled"}
                                          </span>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                          nestedMenuOpen
                                            ? "opacity-100"
                                            : "opacity-0 group-hover/nested-chat:opacity-100"
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openSidebarContextMenuFromButton(e, {
                                            kind: "chat",
                                            chatId: chat.chat_id,
                                            chatTitle: chat.title ?? "",
                                            source: "project",
                                          });
                                        }}
                                        aria-label="More options"
                                      >
                                        <MoreHorizontalIcon />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleRecentChatsToggle}
                  aria-label="Toggle recent chats"
                  aria-expanded={isRecentChatsOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    Recent Chats
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isRecentChatsOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isRecentChatsOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-5)]">
                    <button
                      type="button"
                      className="group/start-chat grid grid-cols-[16px_minmax(0,1fr)] items-center gap-x-[8px] px-0 py-[var(--spacing-2xs)] min-h-[22px] w-full rounded-[var(--radius-md)] cursor-pointer border-none bg-transparent text-left transition-colors duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)]"
                      onClick={() => {
                        if (isCanvasShellRoute) {
                          // On playground — create a draft tab (same as the + button).
                          window.dispatchEvent(new CustomEvent("new-draft-chat-tab"));
                        } else if (location.pathname !== ROUTE_PATHS.HOME) {
                          navigate(ROUTE_PATHS.HOME);
                        }
                        setActiveItem("NewChat");
                      }}
                    >
                      <img src={startNewChatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/start-chat:text-[var(--color-text-primary)] truncate`}>
                        Start new chat
                      </span>
                    </button>
                    {isLoadingRecentChats && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        Loading...
                      </Typography>
                    )}
                    {!isLoadingRecentChats && recentChatsError && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-danger)]`}
                        as="div"
                      >
                        {recentChatsError}
                      </Typography>
                    )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleRecentChats.length === 0 && (
                        <div className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-xs)] text-[var(--color-text-tertiary)]">
                          <IoAlertCircleOutline
                            className="w-[16px] h-[16px] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[14px] font-normal leading-[20px]">
                            No recent chats
                          </span>
                        </div>
                      )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleRecentChats.length > 0 && (
                        <div className="flex flex-col gap-[var(--spacing-5)]">
                          {visibleRecentChats
                            .filter(
                              (
                                chat,
                              ): chat is ChatSessionData & {
                                chat_id: string;
                              } => Boolean(chat.chat_id),
                            )
                            .map((chat) => (
                              <div
                                key={chat.chat_id}
                                className="group/chat-item relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-[8px] w-full rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]"
                              >
                                <img src={recentChatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                <button
                                  type="button"
                                  className={`min-w-0 text-left bg-transparent border-none cursor-pointer ${
                                    chatRename?.chatId === chat.chat_id &&
                                    chatRename.source === "recent"
                                      ? "flex items-center py-0"
                                      : "py-[var(--spacing-6)]"
                                  }`}
                                  onClick={() => {
                                    if (!chat.chat_id) return;
                                    openChatFromSidebar(chat);
                                  }}
                                >
                                  {chatRename?.chatId === chat.chat_id &&
                                  chatRename.source === "recent" ? (
                                    <input
                                      ref={chatRenameInputRef}
                                      type="text"
                                      className="sidebar-project-rename-input text-left"
                                      value={chatRename.draft}
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setChatRename((prev) =>
                                          prev
                                            ? { ...prev, draft: value }
                                            : prev,
                                        );
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                          event.preventDefault();
                                          void finalizeChatRename();
                                        } else if (event.key === "Escape") {
                                          event.preventDefault();
                                          skipChatRenameBlurRef.current = true;
                                          setChatRename(null);
                                        }
                                      }}
                                      onBlur={() => {
                                        if (skipChatRenameBlurRef.current) {
                                          skipChatRenameBlurRef.current = false;
                                          return;
                                        }
                                        void finalizeChatRename();
                                      }}
                                      aria-label="Chat name"
                                    />
                                  ) : (
                                    <AppTooltip
                                      content={chat.title || "Untitled"}
                                      wrapperClassName="block min-w-0"
                                    >
                                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/chat-item:text-[var(--color-text-primary)] block overflow-hidden text-ellipsis whitespace-nowrap`}>
                                        {chat.title || "Untitled"}
                                      </span>
                                    </AppTooltip>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                    sidebarContextMenu?.kind === "chat" &&
                                    sidebarContextMenu.chatId === chat.chat_id
                                      ? "opacity-100"
                                      : "opacity-0 group-hover/chat-item:opacity-100"
                                  }`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSidebarContextMenuFromButton(e, {
                                      kind: "chat",
                                      chatId: chat.chat_id,
                                      chatTitle: chat.title ?? "",
                                      source: "recent",
                                    });
                                  }}
                                  aria-label="More options"
                                >
                                  <MoreHorizontalIcon />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* ServiceNow Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleAmsRemediateChatsToggle}
                  aria-label="Toggle ServiceNow chats"
                  aria-expanded={isAmsRemediateChatsOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    ServiceNow Chats
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isAmsRemediateChatsOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isAmsRemediateChatsOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-5)]">
                    {isLoadingRecentChats && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        Loading...
                      </Typography>
                    )}
                    {!isLoadingRecentChats && recentChatsError && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-danger)]`}
                        as="div"
                      >
                        {recentChatsError}
                      </Typography>
                    )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleAmsRemediateChats.length === 0 && (
                        <div className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-xs)] text-[var(--color-text-tertiary)]">
                          <IoAlertCircleOutline
                            className="w-[16px] h-[16px] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[14px] font-normal leading-[20px]">
                            No ServiceNow chats
                          </span>
                        </div>
                      )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleAmsRemediateChats.length > 0 && (
                        <div className="flex flex-col gap-[var(--spacing-5)]">
                          {visibleAmsRemediateChats
                            .filter(
                              (
                                chat,
                              ): chat is ChatSessionData & {
                                chat_id: string;
                              } => Boolean(chat.chat_id),
                            )
                            .map((chat) => (
                              <div
                                key={chat.chat_id}
                                className="group/chat-item relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-[8px] w-full rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]"
                              >
                                <img src={recentChatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                <button
                                  type="button"
                                  className={`min-w-0 text-left bg-transparent border-none cursor-pointer ${
                                    chatRename?.chatId === chat.chat_id &&
                                    chatRename.source === "recent"
                                      ? "flex items-center py-0"
                                      : "py-[var(--spacing-6)]"
                                  }`}
                                  onClick={() => {
                                    if (!chat.chat_id) return;
                                    openAmsRemediateChat(chat);
                                  }}
                                >
                                  {chatRename?.chatId === chat.chat_id &&
                                  chatRename.source === "recent" ? (
                                    <input
                                      ref={chatRenameInputRef}
                                      type="text"
                                      className="sidebar-project-rename-input text-left"
                                      value={chatRename.draft}
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setChatRename((prev) =>
                                          prev
                                            ? { ...prev, draft: value }
                                            : prev,
                                        );
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                          event.preventDefault();
                                          void finalizeChatRename();
                                        } else if (event.key === "Escape") {
                                          event.preventDefault();
                                          skipChatRenameBlurRef.current = true;
                                          setChatRename(null);
                                        }
                                      }}
                                      onBlur={() => {
                                        if (skipChatRenameBlurRef.current) {
                                          skipChatRenameBlurRef.current = false;
                                          return;
                                        }
                                        void finalizeChatRename();
                                      }}
                                      aria-label="Chat name"
                                    />
                                  ) : (
                                    <AppTooltip
                                      content={chat.title || "Untitled"}
                                      wrapperClassName="block min-w-0"
                                    >
                                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/chat-item:text-[var(--color-text-primary)] block overflow-hidden text-ellipsis whitespace-nowrap`}>
                                        {chat.title || "Untitled"}
                                      </span>
                                    </AppTooltip>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                    sidebarContextMenu?.kind === "chat" &&
                                    sidebarContextMenu.chatId === chat.chat_id
                                      ? "opacity-100"
                                      : "opacity-0 group-hover/chat-item:opacity-100"
                                  }`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSidebarContextMenuFromButton(e, {
                                      kind: "chat",
                                      chatId: chat.chat_id,
                                      chatTitle: chat.title ?? "",
                                      source: "recent",
                                    });
                                  }}
                                  aria-label="More options"
                                >
                                  <MoreHorizontalIcon />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Collab Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleCollabChatsToggle}
                  aria-label="Toggle collab chats"
                  aria-expanded={isCollabChatsOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    Collab Chats
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isCollabChatsOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isCollabChatsOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-5)]">
                    {isLoadingRecentChats && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        Loading...
                      </Typography>
                    )}
                    {!isLoadingRecentChats && recentChatsError && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-danger)]`}
                        as="div"
                      >
                        {recentChatsError}
                      </Typography>
                    )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleCollabChats.length === 0 && (
                        <div className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-xs)] text-[var(--color-text-tertiary)]">
                          <IoAlertCircleOutline
                            className="w-[16px] h-[16px] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[14px] font-normal leading-[20px]">
                            No collab chats
                          </span>
                        </div>
                      )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleCollabChats.length > 0 && (
                        <div className="flex flex-col gap-[var(--spacing-5)]">
                          {visibleCollabChats
                            .filter(
                              (
                                chat,
                              ): chat is ChatSessionData & {
                                chat_id: string;
                              } => Boolean(chat.chat_id),
                            )
                            .map((chat) => (
                              <div
                                key={chat.chat_id}
                                className="group/chat-item relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-[8px] w-full rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]"
                              >
                                <img src={recentChatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                <button
                                  type="button"
                                  className={`min-w-0 text-left bg-transparent border-none cursor-pointer ${
                                    chatRename?.chatId === chat.chat_id &&
                                    chatRename.source === "recent"
                                      ? "flex items-center py-0"
                                      : "py-[var(--spacing-6)]"
                                  }`}
                                  onClick={() => {
                                    if (!chat.chat_id) return;
                                    openChatFromSidebar(chat);
                                  }}
                                >
                                  {chatRename?.chatId === chat.chat_id &&
                                  chatRename.source === "recent" ? (
                                    <input
                                      ref={chatRenameInputRef}
                                      type="text"
                                      className="sidebar-project-rename-input text-left"
                                      value={chatRename.draft}
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setChatRename((prev) =>
                                          prev
                                            ? { ...prev, draft: value }
                                            : prev,
                                        );
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                          event.preventDefault();
                                          void finalizeChatRename();
                                        } else if (event.key === "Escape") {
                                          event.preventDefault();
                                          skipChatRenameBlurRef.current = true;
                                          setChatRename(null);
                                        }
                                      }}
                                      onBlur={() => {
                                        if (skipChatRenameBlurRef.current) {
                                          skipChatRenameBlurRef.current = false;
                                          return;
                                        }
                                        void finalizeChatRename();
                                      }}
                                      aria-label="Chat name"
                                    />
                                  ) : (
                                    <AppTooltip
                                      content={chat.title || "Untitled"}
                                      wrapperClassName="block min-w-0"
                                    >
                                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/chat-item:text-[var(--color-text-primary)] block overflow-hidden text-ellipsis whitespace-nowrap`}>
                                        {chat.title || "Untitled"}
                                      </span>
                                    </AppTooltip>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                    sidebarContextMenu?.kind === "chat" &&
                                    sidebarContextMenu.chatId === chat.chat_id
                                      ? "opacity-100"
                                      : "opacity-0 group-hover/chat-item:opacity-100"
                                  }`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSidebarContextMenuFromButton(e, {
                                      kind: "chat",
                                      chatId: chat.chat_id,
                                      chatTitle: chat.title ?? "",
                                      source: "recent",
                                    });
                                  }}
                                  aria-label="More options"
                                >
                                  <MoreHorizontalIcon />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Shared Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleSharedChatsToggle}
                  aria-label="Toggle shared chats"
                  aria-expanded={isSharedChatsOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    Shared Chats
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isSharedChatsOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isSharedChatsOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col gap-[var(--spacing-5)]">
                    {isLoadingRecentChats && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        Loading...
                      </Typography>
                    )}
                    {!isLoadingRecentChats && recentChatsError && (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-danger)]`}
                        as="div"
                      >
                        {recentChatsError}
                      </Typography>
                    )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleSharedChats.length === 0 && (
                        <div className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-xs)] text-[var(--color-text-tertiary)]">
                          <IoAlertCircleOutline
                            className="w-[16px] h-[16px] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[14px] font-normal leading-[20px]">
                            No shared chats
                          </span>
                        </div>
                      )}
                    {!isLoadingRecentChats &&
                      !recentChatsError &&
                      visibleSharedChats.length > 0 && (
                        <div className="flex flex-col gap-[var(--spacing-5)]">
                          {visibleSharedChats
                            .filter(
                              (chat): chat is ChatSessionData & { chat_id: string } =>
                                Boolean(chat.chat_id),
                            )
                            .map((chat) => (
                              <div
                                key={chat.chat_id}
                                className="group/chat-item relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-[8px] w-full rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)]"
                              >
                                <img src={recentChatIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                                <button
                                  type="button"
                                  className={`min-w-0 text-left bg-transparent border-none cursor-pointer ${
                                    chatRename?.chatId === chat.chat_id &&
                                    chatRename.source === "recent"
                                      ? "flex items-center py-0"
                                      : "py-[var(--spacing-6)]"
                                  }`}
                                  onClick={() => {
                                    if (!chat.chat_id) return;
                                    openChatFromSidebar(chat);
                                  }}
                                >
                                  {chatRename?.chatId === chat.chat_id &&
                                  chatRename.source === "recent" ? (
                                    <input
                                      ref={chatRenameInputRef}
                                      type="text"
                                      className="sidebar-project-rename-input text-left"
                                      value={chatRename.draft}
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setChatRename((prev) =>
                                          prev
                                            ? { ...prev, draft: value }
                                            : prev,
                                        );
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                          event.preventDefault();
                                          void finalizeChatRename();
                                        } else if (event.key === "Escape") {
                                          event.preventDefault();
                                          skipChatRenameBlurRef.current = true;
                                          setChatRename(null);
                                        }
                                      }}
                                      onBlur={() => {
                                        if (skipChatRenameBlurRef.current) {
                                          skipChatRenameBlurRef.current = false;
                                          return;
                                        }
                                        void finalizeChatRename();
                                      }}
                                      aria-label="Chat name"
                                    />
                                  ) : (
                                    <AppTooltip
                                      content={chat.title || "Untitled"}
                                      wrapperClassName="block min-w-0"
                                    >
                                      <span className={`font-normal text-[14px] leading-[20px] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS} group-hover/chat-item:text-[var(--color-text-primary)] block overflow-hidden text-ellipsis whitespace-nowrap`}>
                                        {chat.title || "Untitled"}
                                      </span>
                                    </AppTooltip>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className={`flex-shrink-0 p-[var(--spacing-6)] rounded-[var(--radius-sm)] bg-transparent border-none cursor-pointer text-[var(--color-icon-default)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-opacity duration-[var(--transition-base)] ${
                                    sidebarContextMenu?.kind === "chat" &&
                                    sidebarContextMenu.chatId === chat.chat_id
                                      ? "opacity-100"
                                      : "opacity-0 group-hover/chat-item:opacity-100"
                                  }`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSidebarContextMenuFromButton(e, {
                                      kind: "chat",
                                      chatId: chat.chat_id,
                                      chatTitle: chat.title ?? "",
                                      source: "recent",
                                    });
                                  }}
                                  aria-label="More options"
                                >
                                  <MoreHorizontalIcon />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Archive Accordion */}
              <div className="mt-[var(--spacing-xs)] px-[var(--size-sidebar-nav-inline-padding)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className={sidebarSectionHeaderClass}
                  onClick={handleArchiveToggle}
                  aria-label="Toggle archive"
                  aria-expanded={isArchiveOpen}
                >
                  <span className={`min-w-0 font-normal text-[14px] leading-[1.25rem] ${SIDEBAR_SECTION_ITEM_TEXT_CLASS}`}>
                    Archive
                  </span>
                  <svg
                    className={`svg-icon shrink-0 text-[var(--color-icon-default)] transition-transform duration-[var(--transition-base)] !w-[16px] !h-[16px] ${
                      isArchiveOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isArchiveOpen && (
                  <div className="mt-[var(--spacing-xs)] flex flex-col py-[var(--spacing-2xs)]">
                    {isLoadingArchivedProjects ? (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        Loading archived items...
                      </Typography>
                    ) : archivedProjectsError ? (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        {archivedProjectsError}
                      </Typography>
                    ) : archivedProjects.length === 0 ? (
                      <Typography
                        variant="caption"
                        className={`${SIDEBAR_STATUS_TEXT_CLASS} text-[var(--color-text-tertiary)]`}
                        as="div"
                      >
                        No archived items
                      </Typography>
                    ) : (
                      archivedProjects.map((project) => (
                        <div
                          key={project.project_id}
                          className="group/archived-project relative"
                        >
                          <button
                            type="button"
                            className="grid w-full grid-cols-[16px_minmax(0,1fr)] items-center gap-x-[8px] rounded-[var(--radius-md)] px-0 py-[var(--spacing-2xs)] pr-8 text-left transition-colors duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)]"
                            onClick={() => handleOpenArchivedProject(project.project_id)}
                          >
                            <img src={folderCheckIcon} alt="" className="sidebar-icon-16 flex-shrink-0" />
                            <span className={`block min-w-0 truncate text-[14px] leading-[20px] ${SIDEBAR_ITEM_TEXT_CLASS}`}>
                              {project.project_name}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={`absolute right-[var(--spacing-sm)] top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] p-[var(--spacing-6)] text-[var(--color-icon-default)] transition-opacity duration-[var(--transition-base)] hover:bg-[var(--color-bg-hover-light)] hover:text-[var(--color-text-primary)] ${
                              archivedProjectContextMenu?.projectId === project.project_id
                                ? "opacity-100"
                                : "opacity-0 group-hover/archived-project:opacity-100"
                            }`}
                            onClick={(event) =>
                              openArchivedProjectContextMenuFromButton(event, project)
                            }
                            aria-label="Archived project options"
                          >
                            <MoreHorizontalIcon />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {!isCollapsed && !disableScroll && (
            <>
              <div
                aria-hidden
                className={`
                  pointer-events-none absolute left-[var(--size-sidebar-nav-inline-padding)] right-[var(--size-sidebar-nav-inline-padding)] top-0 z-10 h-[30px]
                  bg-gradient-to-b from-[var(--color-bg-default)] to-transparent
                  transition-opacity duration-[var(--transition-base)]
                  ${showTopScrollFade ? "opacity-100" : "opacity-0"}
                `}
              />
              <div
                aria-hidden
                className={`
                  pointer-events-none absolute left-[var(--size-sidebar-nav-inline-padding)] right-[var(--size-sidebar-nav-inline-padding)] bottom-0 z-10 h-[30px]
                  bg-gradient-to-t from-[var(--color-bg-default)] to-transparent
                  transition-opacity duration-[var(--transition-base)]
                  ${showBottomScrollFade ? "opacity-100" : "opacity-0"}
                `}
              />
            </>
          )}
        </div>

        <div
          className="relative mt-auto px-[var(--spacing-sm)] py-[var(--spacing-xs)] flex items-center gap-[var(--spacing-2xs)]"
        >
          <button
            type="button"
            className="flex-1 flex justify-start bg-transparent border-none text-left cursor-pointer"
            onClick={handleUserProfileClick}
            aria-label="User profile"
            aria-expanded={isUserMenuOpen}
          >
            <div
              className="user_avatar flex w-full items-center gap-[var(--spacing-sm)] rounded-[var(--radius-md)] py-[var(--spacing-xs)] px-0 transition-colors duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)]"
            >
              <div
                className="relative flex-shrink-0 w-[var(--size-sidebar-icon-bg)] h-[var(--size-sidebar-icon-bg)]"
              >
                <div
                  className="relative w-full h-full rounded-full border border-transparent box-border flex items-center justify-center"
                  style={{
                    backgroundImage:
                      "linear-gradient(var(--color-bg-default), var(--color-bg-default)), linear-gradient(rgb(183, 168, 249), rgb(255, 210, 212))",
                    backgroundOrigin: "padding-box, border-box",
                    backgroundClip: "padding-box, border-box",
                  }}
                >
                  <div
                    className="rounded-full flex items-center justify-center overflow-hidden"
                    style={{
                      width: "calc(100% - 0.375rem)",
                      height: "calc(100% - 0.375rem)",
                    }}
                  >
                    <img
                      src={AVATAR_IMAGE}
                      alt="User"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <img
                    src={ELLIPSE_BORDER_IMAGE}
                    aria-hidden
                    className="absolute w-full h-full object-contain rounded-full pointer-events-none"
                  />
                </div>
                <div
                  className="absolute w-[var(--size-sidebar-status)] h-[var(--size-sidebar-status)] bg-[var(--color-success)] border-[var(--size-sidebar-status-border)] border-[color:var(--color-bg-canvas)] rounded-full z-10"
                  style={{ top: "7px", right: 0 }}
                />
              </div>
              <div
                className={`
                  flex flex-col transition-opacity duration-[var(--transition-base)]
                  ${isCollapsed ? "opacity-0 w-0 hidden" : "opacity-100"}
                `}
              >
                <Typography
                  variant="body-sm"
                  className="!text-[12px] !font-medium !text-[var(--color-text-primary)] whitespace-nowrap leading-[1rem]"
                  as="div"
                >
                  {user?.name || "Matthew Hogger"}
                </Typography>
                <ClampedText
                  text={getRoleByEmail(user?.email)}
                  className="!text-[10px] !font-normal text-[color:var(--color-text-tertiary)] leading-[1.3]"
                  lines={2}
                />
              </div>
            </div>
          </button>
          <button
            className={`
              collapse-toggle
              w-[var(--size-sidebar-collapse)] h-[var(--size-sidebar-collapse)]
              shrink-0
              bg-transparent border-none shadow-none rounded-full
              flex items-center justify-center cursor-pointer overflow-visible
              text-[var(--color-icon-default)]
              transition-[color,opacity,transform] duration-[250ms] ease-out
              hover:bg-transparent hover:shadow-none hover:text-[var(--color-text-primary)]
              ${
                isCollapsed
                  ? "opacity-0 pointer-events-none scale-95"
                  : "opacity-100 pointer-events-auto scale-100"
              }
            `}
            onClick={handleToggle}
            aria-label="Collapse sidebar"
            tabIndex={isCollapsed ? -1 : 0}
          >
            <span className="group/collapse relative flex items-center justify-center overflow-visible">
              <MdKeyboardDoubleArrowLeft aria-hidden className="w-[var(--size-sidebar-collapse-icon)] h-[var(--size-sidebar-collapse-icon)]" />
              <span className="pointer-events-none absolute right-[calc(100%+10px)] top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-[10px] py-[6px] text-[12px] font-medium leading-[1.3] whitespace-nowrap text-[var(--color-text-primary)] opacity-0 invisible shadow-[0_4px_6px_-1px_rgb(0_0_0_/_0.1),0_2px_4px_-2px_rgb(0_0_0_/_0.1)] transition-[opacity,visibility] duration-[var(--transition-base)] group-hover/collapse:opacity-100 group-hover/collapse:visible">
                Collapse
              </span>
            </span>
          </button>
        </div>
      </div>

      {sidebarContextMenu &&
        createPortal(
          <div
            ref={contextMenuRef}
            className="sidebar-context-menu fixed z-popover"
            style={{
              left: sidebarContextMenu.left,
              top: sidebarContextMenu.top,
              width: 160,
            }}
          >
            {sidebarContextMenu.kind === 'project' && (
              <button
                type="button"
                className="sidebar-context-menu__item"
                onClick={handleCreateNewProjectChat}
                disabled={isCreatingProjectSession}
              >
                {isCreatingProjectSession ? 'Creating...' : 'Create New Chat'}
              </button>
            )}
            <button
              type="button"
              className="sidebar-context-menu__item"
              onClick={handleAddFavorite}
              disabled={isAddingFavorite || contextTargetAlreadyFavorited}
            >
              {isAddingFavorite ? "Adding..." : "Add to Favorites"}
            </button>
            {(
              [
                {
                  label: "Rename",
                  disabled:
                    sidebarContextMenu.kind === "project" &&
                    !isContextMenuProjectEditable,
                  muted:
                    sidebarContextMenu.kind === "project" &&
                    !isContextMenuProjectEditable,
                },
                { label: "Share", muted: true, disabled: true },
                ...(isContextMenuCollabChat
                  ? [
                      {
                        label: "Leave",
                        disabled: isLeavingCollabChat,
                      },
                    ]
                  : []),
                {
                  label: sidebarContextMenu.kind === "project" ? "Archive" : "Delete",
                  disabled: sidebarContextMenu.kind === "project" && !isContextMenuProjectOwner,
                  muted: sidebarContextMenu.kind === "project" && !isContextMenuProjectOwner,
                },
              ] as {
                label: string;
                muted?: boolean;
                disabled?: boolean;
              }[]
            ).map(({ label, muted, disabled }) => (
              <button
                key={label}
                type="button"
                className={
                  muted
                    ? "sidebar-context-menu__item sidebar-context-menu__item--muted"
                    : "sidebar-context-menu__item"
                }
                disabled={disabled}
                onClick={() => {
                  if (
                    label === "Rename" &&
                    sidebarContextMenu.kind === "chat"
                  ) {
                    const { chatId, chatTitle, source } = sidebarContextMenu;
                    setSidebarContextMenu(null);
                    setChatRename({
                      chatId,
                      draft: chatTitle,
                      originalTitle: chatTitle,
                      source,
                    });
                    return;
                  }
                  if (
                    label === "Rename" &&
                    sidebarContextMenu.kind === "project"
                  ) {
                    if (!isContextMenuProjectEditable) {
                      // Defense in depth — the row is also `disabled`, but
                      // bail explicitly so a stale click can't sneak past.
                      return;
                    }
                    const { projectId, projectName } = sidebarContextMenu;
                    setSidebarContextMenu(null);
                    setProjectRename({
                      projectId,
                      draft: projectName,
                      originalName: projectName,
                    });
                    return;
                  }
                  if (
                    label === "Archive" &&
                    sidebarContextMenu.kind === "project"
                  ) {
                    const { projectId, projectName } = sidebarContextMenu;
                    setSidebarContextMenu(null);
                    requestProjectArchiveConfirmation({
                      projectId,
                      projectName,
                    });
                    return;
                  }
                  if (
                    label === "Delete" &&
                    sidebarContextMenu.kind === "chat"
                  ) {
                    const { chatId, chatTitle } = sidebarContextMenu;
                    setSidebarContextMenu(null);
                    requestChatDeleteConfirmation({ chatId, chatTitle });
                    return;
                  }
                  if (
                    label === "Leave" &&
                    sidebarContextMenu.kind === "chat"
                  ) {
                    void handleLeaveCollabChat();
                    return;
                  }
                  setSidebarContextMenu(null);
                }}
              >
                {label === "Leave" && isLeavingCollabChat ? "Leaving..." : label}
              </button>
            ))}
          </div>,
          document.body,
        )}

      {archivedProjectContextMenu &&
        createPortal(
          <div
            ref={archivedProjectMenuRef}
            className="sidebar-context-menu fixed z-popover"
            style={{
              left: archivedProjectContextMenu.left,
              top: archivedProjectContextMenu.top,
              width: 160,
            }}
          >
            <button
              type="button"
              className="sidebar-context-menu__item"
              onClick={() =>
                void handleArchivedProjectRestore(
                  archivedProjectContextMenu.projectId,
                  archivedProjectContextMenu.projectName,
                )
              }
              disabled={isRestoringArchivedProject || !isArchivedContextMenuProjectOwner}
            >
              {isRestoringArchivedProject ? "Restoring..." : "Restore"}
            </button>
          </div>,
          document.body,
        )}

      {sidebarToast && (
        <Toast
          key={sidebarToast.id}
          title={sidebarToast.title}
          message={sidebarToast.message}
          variant={sidebarToast.variant}
          onClose={() => setSidebarToast(null)}
        />
      )}

      <ProjectDeleteConfirmationDialog
        isOpen={isProjectDeleteDialogOpen}
        projectName={projectDeleteTarget?.projectName}
        isDeleting={isDeletingProject}
        onCancel={closeProjectDeleteConfirmation}
        promptTitle="Archive project?"
        promptDescription="It is in a shared state, and associated steps and tasks will also be affected. This action can be undone later."
        onConfirm={() => {
          void confirmProjectDelete();
        }}
      />

      <ProjectDeleteConfirmationDialog
        isOpen={chatDeleteTarget != null}
        projectName={chatDeleteTarget?.chatTitle}
        isDeleting={isDeletingChat}
        onCancel={closeChatDeleteConfirmation}
        onConfirm={() => {
          void confirmChatDelete();
        }}
      />
    </div>
  );
};

export default Sidebar;
