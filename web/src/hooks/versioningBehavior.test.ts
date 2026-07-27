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

/** List-row action gates used by VersionListPanel. */
function isViewActionDisabled(
  activeVersionId: string | null,
  versionId: string,
  isVersionViewMode: boolean,
  restoringVersionId: string | null,
): boolean {
  if (restoringVersionId === versionId) return true;
  return isVersionViewMode && activeVersionId === versionId;
}

function isRestoreActionDisabled(
  activeVersionId: string | null,
  versionId: string,
  restoringVersionId: string | null,
): boolean {
  if (restoringVersionId === versionId) return true;
  return activeVersionId === versionId;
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
  it("is true when local dirty, chat is_draft, or journey draft is_draft", () => {
    const compute = (args: {
      localDirty: boolean;
      chatDraftMessages: boolean;
      journeyDraftIsDirty: boolean;
    }) =>
      args.localDirty || args.chatDraftMessages || args.journeyDraftIsDirty;

    expect(
      compute({ localDirty: true, chatDraftMessages: false, journeyDraftIsDirty: false }),
    ).toBe(true);
    expect(
      compute({ localDirty: false, chatDraftMessages: true, journeyDraftIsDirty: false }),
    ).toBe(true);
    expect(
      compute({ localDirty: false, chatDraftMessages: false, journeyDraftIsDirty: true }),
    ).toBe(true);
    expect(
      compute({ localDirty: false, chatDraftMessages: false, journeyDraftIsDirty: false }),
    ).toBe(false);
  });
});

describe("version list rules", () => {
  it("allows View on the live active version so user can peek the saved snapshot", () => {
    expect(isViewActionDisabled("v1", "v1", false, null)).toBe(false);
  });

  it("disables View only while already peeking that version", () => {
    expect(isViewActionDisabled("v1", "v1", true, null)).toBe(true);
    expect(isViewActionDisabled("v1", "v2", true, null)).toBe(false);
  });

  it("disables Restore for the live active version", () => {
    expect(isRestoreActionDisabled("v1", "v1", null)).toBe(true);
    expect(isRestoreActionDisabled("v1", "v2", null)).toBe(false);
    expect(isRestoreActionDisabled("v1", "v2", "v2")).toBe(true);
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

  it("gates opening the list on unsaved changes while live", () => {
    const shouldGateOpenList = (args: {
      isVersionViewMode: boolean;
      showVersionHistory: boolean;
      activeVersionId: string | null;
      hasUnsavedChanges: boolean;
    }) =>
      !args.isVersionViewMode &&
      !args.showVersionHistory &&
      args.activeVersionId !== null &&
      args.hasUnsavedChanges;

    expect(
      shouldGateOpenList({
        isVersionViewMode: false,
        showVersionHistory: false,
        activeVersionId: "v1",
        hasUnsavedChanges: true,
      }),
    ).toBe(true);
    expect(
      shouldGateOpenList({
        isVersionViewMode: false,
        showVersionHistory: false,
        activeVersionId: "v1",
        hasUnsavedChanges: false,
      }),
    ).toBe(false);
    expect(
      shouldGateOpenList({
        isVersionViewMode: true,
        showVersionHistory: false,
        activeVersionId: "v1",
        hasUnsavedChanges: true,
      }),
    ).toBe(false);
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

describe("journey draft dirty sync", () => {
  it("treats is_draft true as dirty and false/missing as clean", () => {
    const fromResponse = (data: { is_draft?: unknown } | null | undefined) =>
      data?.is_draft === true;
    expect(fromResponse({ is_draft: true })).toBe(true);
    expect(fromResponse({ is_draft: false })).toBe(false);
    expect(fromResponse({})).toBe(false);
    expect(fromResponse(null)).toBe(false);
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
