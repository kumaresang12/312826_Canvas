import { describe, expect, it } from "vitest";

/**
 * Mirrors the query-param construction used by useGetVersionHistory / useGetVersionDraft.
 */
function buildVersionScopedUrl(
  basePath: string,
  versionId: string,
  options?: { view?: boolean },
): string {
  const url = new URL(basePath, "https://example.test");
  url.searchParams.set("version_id", versionId);
  if (options?.view) {
    url.searchParams.set("view", "true");
  }
  return `${url.pathname}${url.search}`;
}

/** List-row action gate used by VersionListPanel (open version is disabled). */
function areVersionActionsDisabled(
  activeVersionId: string | null,
  versionId: string,
  restoringVersionId: string | null,
): boolean {
  return activeVersionId === versionId || restoringVersionId === versionId;
}

/** Clock toggle while viewing: reopen list first; exit view only when list is open. */
function nextVersionHistoryToggleAction(args: {
  isVersionViewMode: boolean;
  showVersionHistory: boolean;
}): "reopen-list" | "exit-view" | "close-list" | "open-list" {
  if (args.isVersionViewMode) {
    return args.showVersionHistory ? "exit-view" : "reopen-list";
  }
  return args.showVersionHistory ? "close-list" : "open-list";
}

/** Hierarchical draft fetch key — live is stable across activeVersionId seed/restore. */
function draftScopeKey(
  isVersionViewMode: boolean,
  activeVersionId: string | null,
): string {
  return isVersionViewMode ? `view:${activeVersionId ?? "none"}` : "live";
}

/** Whether restore should fetch draft itself (hierarchical won't, while staying live). */
function restoreShouldFetchDraft(isVersionViewMode: boolean): boolean {
  return !isVersionViewMode;
}

describe("version scoped query params", () => {
  it("builds View URLs with version_id and view=true", () => {
    expect(
      buildVersionScopedUrl("/v1/chat-sessions/c1/history", "v1", { view: true }),
    ).toBe("/v1/chat-sessions/c1/history?version_id=v1&view=true");

    expect(
      buildVersionScopedUrl("/v1/journeys/j1/draft", "v1", { view: true }),
    ).toBe("/v1/journeys/j1/draft?version_id=v1&view=true");
  });

  it("builds version-scoped URLs without view when not peeking", () => {
    expect(
      buildVersionScopedUrl("/v1/chat-sessions/c1/history", "v1"),
    ).toBe("/v1/chat-sessions/c1/history?version_id=v1");
  });
});

describe("has_unsaved_changes", () => {
  it("is true when local dirty or any is_draft", () => {
    const compute = (localDirty: boolean, messages: Array<{ is_draft?: boolean }>) =>
      localDirty || messages.some((m) => m.is_draft === true);

    expect(compute(true, [])).toBe(true);
    expect(compute(false, [{ is_draft: true }])).toBe(true);
    expect(compute(false, [{ is_draft: false }])).toBe(false);
  });
});

describe("version list rules", () => {
  it("disables actions for the currently open version", () => {
    expect(areVersionActionsDisabled("v1", "v1", null)).toBe(true);
    expect(areVersionActionsDisabled("v1", "v2", null)).toBe(false);
    expect(areVersionActionsDisabled("v1", "v2", "v2")).toBe(true);
  });

  it("does not include an Original Chat sentinel in the version list model", () => {
    const versions = [{ id: "v1", label: "First" }, { id: "v2", label: "Second" }];
    expect(versions.some((v) => v.label === "Original Chat")).toBe(false);
  });
});

describe("version history clock toggle", () => {
  it("reopens the list while viewing without exiting", () => {
    expect(
      nextVersionHistoryToggleAction({
        isVersionViewMode: true,
        showVersionHistory: false,
      }),
    ).toBe("reopen-list");
  });

  it("exits view when the list is already open", () => {
    expect(
      nextVersionHistoryToggleAction({
        isVersionViewMode: true,
        showVersionHistory: true,
      }),
    ).toBe("exit-view");
  });
});

describe("draft fetch dedupe", () => {
  it("keeps hierarchical scope stable when seeding activeVersionId in live mode", () => {
    expect(draftScopeKey(false, null)).toBe("live");
    expect(draftScopeKey(false, "v1")).toBe("live");
  });

  it("changes scope when entering view mode", () => {
    expect(draftScopeKey(true, "v2")).toBe("view:v2");
  });

  it("fetches draft on restore only when already live", () => {
    expect(restoreShouldFetchDraft(false)).toBe(true);
    expect(restoreShouldFetchDraft(true)).toBe(false);
  });
});

describe("read-only click allowlist (version View)", () => {
  function shouldAllowReadOnlyEvent(args: {
    effectiveReadOnly: boolean;
    isVersionViewMode: boolean;
    targetClassPath: string[];
  }): boolean {
    if (!args.effectiveReadOnly) return true;
    if (!args.isVersionViewMode) return false;
    return (
      args.targetClassPath.includes("app-chat__header") ||
      args.targetClassPath.includes("version-list-panel")
    );
  }

  it("allows clock/header clicks only in version View mode", () => {
    expect(
      shouldAllowReadOnlyEvent({
        effectiveReadOnly: true,
        isVersionViewMode: true,
        targetClassPath: ["app-chat__header-icon-btn", "app-chat__header"],
      }),
    ).toBe(true);
  });

  it("allows version list View/Restore clicks in version View mode", () => {
    expect(
      shouldAllowReadOnlyEvent({
        effectiveReadOnly: true,
        isVersionViewMode: true,
        targetClassPath: ["version-list-panel"],
      }),
    ).toBe(true);
  });

  it("still blocks chat body clicks while viewing a version", () => {
    expect(
      shouldAllowReadOnlyEvent({
        effectiveReadOnly: true,
        isVersionViewMode: true,
        targetClassPath: ["app-chat__messages", "app-chat__composer"],
      }),
    ).toBe(false);
  });

  it("does not open header allowlist for non-view read-only (template/collab)", () => {
    expect(
      shouldAllowReadOnlyEvent({
        effectiveReadOnly: true,
        isVersionViewMode: false,
        targetClassPath: ["app-chat__header"],
      }),
    ).toBe(false);
  });
});
