import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BiBuoy } from "react-icons/bi";
import { Link, useLocation } from "react-router-dom";

import { API_BASE_URL, authFetch } from "../api/auth-fetch";
import { fetchMyAccess } from "../api/rbac-api";
import { getConfig } from "../config/runtime";
import { useRbacStore } from "../stores/rbacStore";
import { useTheme } from "../contexts/ThemeProvider";
import { ROUTE_PATHS } from "../router/paths";
import { useCanvasSessionStore, clearCanvasTabPersistence } from "../stores/canvasSessionStore";
import { useNotificationStore } from "../stores/notificationStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { img } from "../utils/assets";
interface HeaderProps {
  isFixed?: boolean;
  className?: string;
  /** When false, logo is hidden (e.g. when sidebar is expanded and shows its own logo). */
  showLogo?: boolean;
  /** When false, right-side action icons (search, theme, notifications) are hidden (e.g. on login screen). */
  showRightActions?: boolean;
}

interface TenantMenuItem {
  id: string;
  label: string;
  section: "tenant" | "workspace";
}

interface WorkspacesMyResponse {
  workspaces?: Array<{
    id?: string;
    name?: string;
    workspace_type?: string;
  }>;
}

const MENU_WIDTH = 280;
const MENU_OFFSET = 8;
const VIEWPORT_PADDING = 8;
const CP_API_BASE_URL = getConfig("VITE_CP_API_BASE_URL").trim().replace(/\/$/, "");
let cachedWorkspaceMenuItems: TenantMenuItem[] | null = null;
let workspaceMenuItemsRequest: Promise<TenantMenuItem[]> | null = null;
let workspaceFetchAttempts = 0;
const MAX_WORKSPACE_FETCH_ATTEMPTS = 1;

function getWorkspacesMyUrl(): string {
  if (!CP_API_BASE_URL) {
    throw new Error("Missing VITE_CP_API_BASE_URL for /v1/workspaces/my");
  }
  if (CP_API_BASE_URL.endsWith("/v1/workspaces/my")) {
    return CP_API_BASE_URL;
  }
  return `${CP_API_BASE_URL}/v1/workspaces/my`;
}

function normalizeWorkspaceMenuItems(payload: WorkspacesMyResponse): TenantMenuItem[] {
  const workspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];

  const normalized = workspaces
    .map((workspace) => {
      const name = typeof workspace.name === "string" ? workspace.name.trim() : "";
      const id = typeof workspace.id === "string" ? workspace.id.trim() : "";
      const workspaceType =
        typeof workspace.workspace_type === "string"
          ? workspace.workspace_type.trim().toLowerCase()
          : "";

      if (!name || !id) return null;
      if (workspaceType !== "tenant" && workspaceType !== "workspace") return null;

      return {
        id,
        label: name,
        section: workspaceType,
      } as TenantMenuItem;
    })
    .filter((item): item is TenantMenuItem => item !== null);

  return normalized;
}

async function fetchWorkspaceMenuItemsOnce(): Promise<TenantMenuItem[]> {
  if (cachedWorkspaceMenuItems) {
    return cachedWorkspaceMenuItems;
  }

  if (workspaceFetchAttempts >= MAX_WORKSPACE_FETCH_ATTEMPTS) {
    return [];
  }

  if (workspaceMenuItemsRequest) {
    return workspaceMenuItemsRequest;
  }

  workspaceMenuItemsRequest = (async () => {
    workspaceFetchAttempts += 1;
    const response = await authFetch(getWorkspacesMyUrl(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        // Prevent authFetch from triggering a full-page SSO redirect on 401/403
        "X-Skip-Sso-Redirect": "1",
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch workspaces: ${response.status}`);
    }

    const payload = (await response.json()) as WorkspacesMyResponse;
    const normalizedItems = normalizeWorkspaceMenuItems(payload);
    cachedWorkspaceMenuItems = normalizedItems;
    return cachedWorkspaceMenuItems;
  })();

  try {
    return await workspaceMenuItemsRequest;
  } finally {
    workspaceMenuItemsRequest = null;
  }
}

const Header: React.FC<HeaderProps> = ({
  isFixed = true,
  className,
  showLogo = true,
  showRightActions = true,
}) => {
  const { mode, setMode } = useTheme();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const togglePanel = useNotificationStore((s) => s.togglePanel);
  const location = useLocation();
  const [tenantMenuItems, setTenantMenuItems] = useState<TenantMenuItem[]>([]);
  const [isTenantMenuOpen, setIsTenantMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const tenantButtonRef = useRef<HTMLButtonElement>(null);
  const tenantMenuRef = useRef<HTMLDivElement>(null);

  const {
    setAccess: setRbacAccess,
    clearAccess: clearRbacAccess,
    setLoading: setRbacLoading,
    selectedWorkspaceId,
    setSelectedWorkspaceId,
  } = useRbacStore();

  const selectedTenant = useMemo(
    () => tenantMenuItems.find((item) => item.id === selectedWorkspaceId) ?? tenantMenuItems[0] ?? null,
    [selectedWorkspaceId, tenantMenuItems]
  );

  const handleToggleTheme = () => {
    setMode(mode === "dark" ? "light" : "dark");
  };

  const handleLogoClick = () => {
    const isOnPlayground = location.pathname === ROUTE_PATHS.PLAYGROUND;
    if (isOnPlayground) {
      useTabContentStore.getState().clearAll();
      useCanvasSessionStore.getState().clearSession();
      clearCanvasTabPersistence();
      useStepProgressStore.getState().resetProgress();
    }
  };

  const updateMenuPosition = () => {
    const triggerEl = tenantButtonRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const left = Math.max(
      VIEWPORT_PADDING,
      Math.min(
        rect.right - MENU_WIDTH,
        window.innerWidth - MENU_WIDTH - VIEWPORT_PADDING
      )
    );
    const top = rect.bottom + MENU_OFFSET;
    setMenuPosition({ top, left });
  };

  const handleTenantMenuToggle = () => {
    if (!isTenantMenuOpen) {
      updateMenuPosition();
      setIsTenantMenuOpen(true);
      return;
    }
    setIsTenantMenuOpen(false);
  };

  const { setAccess: setRbacAccess, clearAccess: clearRbacAccess, setLoading: setRbacLoading } =
    useRbacStore();

  const handleMenuItemSelect = (id: string) => {
    setSelectedWorkspaceId(id);
    setIsTenantMenuOpen(false);
  };

  useEffect(() => {
    let isActive = true;

    const loadWorkspaces = async () => {
      // Step 1: verify the session is valid via /v1/auth/me before fetching workspaces
      try {
        const meResponse = await authFetch(`${API_BASE_URL}/v1/auth/me`, {
          method: "GET",
          headers: { Accept: "application/json" },
        });
        if (!meResponse.ok) {
          console.warn("[Header] /v1/auth/me check failed, skipping workspace fetch");
          return;
        }
      } catch (error) {
        console.warn("[Header] /v1/auth/me check error, skipping workspace fetch", error);
        return;
      }

      // Step 2: fetch workspaces — attempted at most once (MAX_WORKSPACE_FETCH_ATTEMPTS = 1)
      try {
        const normalizedItems = await fetchWorkspaceMenuItemsOnce();
        if (!isActive) return;

        setTenantMenuItems(normalizedItems);
        setSelectedWorkspaceId((() => {
          const prev = selectedWorkspaceId;
          if (normalizedItems.length === 0) return null;
          if (normalizedItems.some((item) => item.id === prev)) return prev;
          const firstTenant = normalizedItems.find((item) => item.section === "tenant");
          return (firstTenant ?? normalizedItems[0]).id;
        })());
      } catch (error) {
        console.warn("[Header] Failed to load /v1/workspaces/my", error);
      }
    };

    void loadWorkspaces();

    return () => {
      isActive = false;
    };
  }, []);

  // Fetch my-access whenever the active workspace changes to keep RBAC scopes fresh.
  useEffect(() => {
    if (!selectedWorkspaceId) {
      clearRbacAccess();
      return;
    }

    let cancelled = false;

    const loadAccess = async () => {
      setRbacLoading(true);
      try {
        const access = await fetchMyAccess(selectedWorkspaceId);
        if (cancelled) return;
        setRbacAccess({
          workspaceId: selectedWorkspaceId,
          userRoles: access.user_roles ?? [],
          constructScopes: access.scopes?.construct ?? [],
        });
      } catch (error) {
        if (cancelled) return;
        console.warn("[Header] Failed to load my-access for workspace", selectedWorkspaceId, error);
        // Fail-closed: clear scopes so UI defaults to no-permission state.
        setRbacAccess({
          workspaceId: selectedWorkspaceId,
          userRoles: [],
          constructScopes: [],
        });
      }
    };

    void loadAccess();

    return () => {
      cancelled = true;
    };
  }, [selectedWorkspaceId, setRbacAccess, clearRbacAccess, setRbacLoading]);

  useEffect(() => {
    if (!isTenantMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (tenantButtonRef.current?.contains(target)) return;
      if (tenantMenuRef.current?.contains(target)) return;
      setIsTenantMenuOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsTenantMenuOpen(false);
        tenantButtonRef.current?.focus();
      }
    };

    const handleReposition = () => updateMenuPosition();

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isTenantMenuOpen]);

  const baseClassName = isFixed
    ? "fixed top-0 left-0 right-0 z-50 w-full bg-transparent"
    : "app-header w-full bg-transparent";
  const mergedClassName = [baseClassName, className].filter(Boolean).join(" ");

  const containerClassName = isFixed
    ? "flex items-center justify-between h-[var(--size-header-height)] px-spacing-xl w-full"
    : "flex items-center justify-between h-[var(--size-header-height)] w-full";
  const actionButtonClassName =
    "h-[var(--size-header-action-button)] w-[var(--size-header-action-button)] text-[var(--color-icon-default)] hover:text-accent-teal rounded-full flex items-center justify-center transition-colors duration-200";

  return (
    <nav className={mergedClassName} aria-label="Primary navigation">
      <div className={containerClassName}>
        {showLogo ? (
          <Link
            to={ROUTE_PATHS.HOME}
            className="flex items-center"
            onClick={handleLogoClick}
          >
            <img
              src={
                mode === "dark"
                  ? img("re-ai-full-logo-dark.svg")
                  : img("re-ai-full-logo.svg")
              }
              alt="REINVENTION.AI"
              className="h-[var(--size-header-logo)] w-auto"
            />
          </Link>
        ) : (
          <div className="flex-1" aria-hidden />
        )}

        {showRightActions && (
          <div className="flex items-center gap-[var(--spacing-md)]">
            <Link
              to={`${ROUTE_PATHS.HOME}${ROUTE_PATHS.SUPPORT}`}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#74777a] hover:text-teal-500 transition-colors"
              aria-label="Support"
            >
              <BiBuoy className="w-4 h-4" aria-hidden="true" />
              <span>Support</span>
            </Link>
            <button
              ref={tenantButtonRef}
              type="button"
              aria-label="Select tenant and workspace"
              aria-haspopup="menu"
              aria-expanded={isTenantMenuOpen}
              className="inline-flex items-center gap-1.5 h-8 rounded-[8px] border border-[rgb(225,230,234)] bg-background/70 hover:bg-muted/60 px-2.5 text-[13px] font-medium text-foreground transition-colors duration-150 ease-in-out"
              onClick={handleTenantMenuToggle}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: "rgb(33, 196, 93)" }}
                aria-hidden="true"
              />
              <span className="truncate max-w-[220px]">{selectedTenant?.label ?? "Select workspace"}</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5 text-[#74777a]"
                width={24}
                height={24}
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Toggle dark mode"
              aria-pressed={mode === "dark"}
              className={actionButtonClassName}
              onClick={handleToggleTheme}
            >
              <img
                src={mode === "dark" ? img("sun.svg") : img("moon.svg")}
                alt=""
                aria-hidden="true"
                className="svg-icon"
                width={20}
                height={20}
              />
            </button>
            <button
              type="button"
              aria-label="Notifications"
              className={`${actionButtonClassName} relative`}
              onClick={togglePanel}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="svg-icon"
                width={20}
                height={20}
                aria-hidden="true"
              >
                <path
                  d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M13.73 21a2 2 0 0 1-3.46 0"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {unreadCount > 0 && (
                <span
                  className="absolute top-0 right-0 w-2 h-2 rounded-full bg-[var(--color-success)]"
                  aria-label={`${unreadCount} unread notifications`}
                />
              )}
            </button>
          </div>
        )}
      </div>
      {isTenantMenuOpen &&
        createPortal(
          <div
            ref={tenantMenuRef}
            role="menu"
            aria-orientation="vertical"
            className="z-50 overflow-hidden rounded-[8px] border border-[rgb(225,230,234)] bg-white p-1.5 text-popover-foreground shadow-md min-w-[280px]"
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
            }}
          >
            {tenantMenuItems.some((item) => item.section === "tenant") && (
              <>
                <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-[#74777a] font-medium">
                  Tenant
                </div>
                {tenantMenuItems.filter((item) => item.section === "tenant").map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className="relative flex w-full cursor-default select-none items-center rounded-lg px-3 py-2 outline-none transition-colors focus:bg-muted focus:text-foreground text-[13px]"
                    onClick={() => handleMenuItemSelect(item.id)}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full mr-2"
                      style={{ background: "rgb(33, 196, 93)" }}
                      aria-hidden="true"
                    />
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {selectedWorkspaceId === item.id && (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5 text-foreground"
                        width={24}
                        height={24}
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                ))}
              </>
            )}
            {tenantMenuItems.some((item) => item.section === "tenant") &&
             tenantMenuItems.some((item) => item.section === "workspace") && (
              <div role="separator" aria-orientation="horizontal" className="-mx-1 my-1 h-px bg-[#f3f5f7]" />
            )}
            {tenantMenuItems.some((item) => item.section === "workspace") && (
              <>
                <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-[#74777a] font-medium">
                  Workspace
                </div>
                {tenantMenuItems.filter((item) => item.section === "workspace").map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className="relative flex w-full cursor-default select-none items-center rounded-lg px-3 py-2 outline-none transition-colors focus:bg-muted focus:text-foreground text-[13px]"
                    onClick={() => handleMenuItemSelect(item.id)}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full mr-2"
                      style={{ background: "rgb(33, 196, 93)" }}
                      aria-hidden="true"
                    />
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {selectedWorkspaceId === item.id && (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5 text-foreground"
                        width={24}
                        height={24}
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                ))}
              </>
            )}
          </div>,
          document.body
        )}
    </nav>
  );
};

export default Header;
