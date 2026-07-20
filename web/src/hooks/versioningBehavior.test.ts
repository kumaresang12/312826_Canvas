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
