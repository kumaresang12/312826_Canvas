import { DiffEditor } from "@monaco-editor/react";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import { getAccessToken } from "../auth/authUtils";
import { API_BASE_URL } from "../api/session-api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DiffCommitFile = {
  sha?: string;
  filename: string;
  status: string;
  patch?: string | null;
  previous_filename?: string | null;
  raw_url?: string;
};

type DiffCommitResponse = {
  sha: string;
  html_url: string;
  files: DiffCommitFile[];
};

type DiffSidebarFile = {
  filename: string;
  status: string;
  previous_filename?: string | null;
  baseRawUrl?: string;
  headRawUrl?: string;
};

type DiffTreeNode = {
  name: string;
  fullPath: string;
  isFile: boolean;
  file?: DiffSidebarFile;
  children: DiffTreeNode[];
};

type BranchCommitShasResponse = {
  branch: string;
  current_commit_sha: string;
  previous_commit_sha: string | null;
};

type DiffContentResponse = {
  type: string;
  path: string;
  content?: string | null;
  encoding?: string | null;
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface CommitDiffViewerProps {
  /** GitHub repository owner (user or organisation). */
  repoOwner: string;
  /** GitHub repository name. */
  repoName: string;
  /** Branch name used to resolve the latest two commit SHAs. */
  branchName: string;
  /** When true, automatically loads the diff on mount. Defaults to true. */
  autoLoad?: boolean;
}

const CommitDiffViewer: React.FC<CommitDiffViewerProps> = ({
  repoOwner,
  repoName,
  branchName,
  autoLoad = true,
}) => {
  const [diffOriginalContent, setDiffOriginalContent] = useState<string | null>(
    null,
  );
  const [diffModifiedContent, setDiffModifiedContent] = useState<string | null>(
    null,
  );
  const [diffFiles, setDiffFiles] = useState<DiffSidebarFile[]>([]);
  const [selectedDiffFilename, setSelectedDiffFilename] = useState<
    string | null
  >(null);
  const [isComparingCommits, setIsComparingCommits] = useState(false);
  const [isLoadingDiffFile, setIsLoadingDiffFile] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [branchCommitShas, setBranchCommitShas] =
    useState<BranchCommitShasResponse | null>(null);
  const [expandedFolderPaths, setExpandedFolderPaths] = useState<Set<string>>(
    new Set(),
  );

  // -------------------------------------------------------------------------
  // File tree
  // -------------------------------------------------------------------------

  const diffFileTree = useMemo<DiffTreeNode[]>(() => {
    const root: DiffTreeNode[] = [];

    const findOrCreateFolder = (
      nodes: DiffTreeNode[],
      name: string,
      fullPath: string,
    ): DiffTreeNode => {
      const existing = nodes.find((n) => !n.isFile && n.name === name);
      if (existing) return existing;
      const created: DiffTreeNode = {
        name,
        fullPath,
        isFile: false,
        children: [],
      };
      nodes.push(created);
      return created;
    };

    [...diffFiles]
      .sort((a, b) => a.filename.localeCompare(b.filename))
      .forEach((file) => {
        const segments = file.filename.split("/").filter(Boolean);
        if (segments.length === 0) return;

        let currentNodes = root;
        let currentPath = "";

        segments.forEach((segment, index) => {
          currentPath = currentPath ? `${currentPath}/${segment}` : segment;
          const isLeaf = index === segments.length - 1;

          if (isLeaf) {
            currentNodes.push({
              name: segment,
              fullPath: file.filename,
              isFile: true,
              file,
              children: [],
            });
            return;
          }

          const folder = findOrCreateFolder(currentNodes, segment, currentPath);
          currentNodes = folder.children;
        });
      });

    return root;
  }, [diffFiles]);

  const allFolderPaths = useMemo(() => {
    const paths: string[] = [];
    const walk = (nodes: DiffTreeNode[]) => {
      nodes.forEach((node) => {
        if (!node.isFile) {
          paths.push(node.fullPath);
          walk(node.children);
        }
      });
    };
    walk(diffFileTree);
    return paths;
  }, [diffFileTree]);

  useEffect(() => {
    setExpandedFolderPaths(new Set(allFolderPaths));
  }, [allFolderPaths]);

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  const getDiffStatusBadge = useCallback((status: string) => {
    const s = status.toLowerCase();
    if (s === "added") return { label: "A", color: "#22c55e" };
    if (s === "removed") return { label: "D", color: "#ef4444" };
    if (s === "renamed") return { label: "R", color: "#a855f7" };
    return { label: "M", color: "#eab308" };
  }, []);

  const toggleDiffFolder = useCallback((folderPath: string) => {
    setExpandedFolderPaths((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }, []);

  const fetchContentAtRef = useCallback(
    async (path: string, ref: string): Promise<string | null> => {
      const accessToken = getAccessToken();
      const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/contents/${path
        .split("/")
        .map((s) => encodeURIComponent(s))
        .join("/")}?ref=${encodeURIComponent(ref)}`;

      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Accept: "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: "include",
      });

      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error(
          `Failed to fetch file content: HTTP ${response.status}`,
        );

      const data = (await response.json()) as DiffContentResponse;
      return data.type === "file" ? (data.content ?? "") : null;
    },
    [],
  );

  // -------------------------------------------------------------------------
  // File selection
  // -------------------------------------------------------------------------

  const handleSelectDiffFile = useCallback(
    async (filename: string, filesOverride?: DiffSidebarFile[]) => {
      const fileList = filesOverride ?? diffFiles;
      const fileInfo = fileList.find((f) => f.filename === filename);
      if (!fileInfo) return;

      setSelectedDiffFilename(filename);
      setDiffError(null);
      setDiffOriginalContent(null);
      setDiffModifiedContent(null);
      setIsLoadingDiffFile(true);

      try {
        if (!branchCommitShas) return;

        const basePath = fileInfo.previous_filename ?? fileInfo.filename;
        const headPath = fileInfo.filename;

        const [baseContent, headContent] = await Promise.all([
          branchCommitShas.previous_commit_sha
            ? fetchContentAtRef(basePath, branchCommitShas.previous_commit_sha)
            : Promise.resolve(null),
          fetchContentAtRef(headPath, branchCommitShas.current_commit_sha),
        ]);

        setDiffOriginalContent(
          baseContent ??
            `// Base: ${basePath}\n// File not present in this commit.`,
        );
        setDiffModifiedContent(
          headContent ??
            `// Head: ${headPath}\n// File not present in this commit.`,
        );
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : "Failed to load file diff.",
        );
      } finally {
        setIsLoadingDiffFile(false);
      }
    },
    [branchCommitShas, diffFiles, fetchContentAtRef],
  );

  // -------------------------------------------------------------------------
  // Compare commits
  // -------------------------------------------------------------------------

  const handleCompareCommits = useCallback(
    async (commitShas: BranchCommitShasResponse) => {
      setIsComparingCommits(true);
      setDiffError(null);
      setDiffFiles([]);
      setSelectedDiffFilename(null);
      setDiffOriginalContent(null);
      setDiffModifiedContent(null);

      try {
        if (!commitShas.previous_commit_sha) {
          setDiffError(
            "Previous commit SHA not available (may be the first commit).",
          );
          return;
        }

        const makeCommitEndpoint = (sha: string) =>
          `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/commits/${encodeURIComponent(sha)}`;

        const [baseResponse, headResponse] = await Promise.all([
          fetch(makeCommitEndpoint(commitShas.previous_commit_sha), {
            method: "GET",
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${await getAccessToken()}`,
            },
          }),
          fetch(makeCommitEndpoint(commitShas.current_commit_sha), {
            method: "GET",
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${await getAccessToken()}`,
            },
          }),
        ]);

        if (!baseResponse.ok)
          throw new Error(
            `Failed to fetch base commit: HTTP ${baseResponse.status}`,
          );
        if (!headResponse.ok)
          throw new Error(
            `Failed to fetch head commit: HTTP ${headResponse.status}`,
          );

        const baseData = (await baseResponse.json()) as DiffCommitResponse;
        const headData = (await headResponse.json()) as DiffCommitResponse;

        const baseFilesMap = new Map(
          baseData.files.map((f) => [f.filename, f]),
        );
        const headFilesMap = new Map(
          headData.files.map((f) => [f.filename, f]),
        );
        const allFilenames = new Set([
          ...baseData.files.map((f) => f.filename),
          ...headData.files.map((f) => f.filename),
        ]);

        const mergedFiles: DiffSidebarFile[] = [];
        for (const filename of allFilenames) {
          const base = baseFilesMap.get(filename);
          const head = headFilesMap.get(filename);
          if (base && head) {
            mergedFiles.push({
              filename,
              status: head.status || "modified",
              previous_filename: head.previous_filename,
              baseRawUrl: base.raw_url,
              headRawUrl: head.raw_url,
            });
          } else if (!base && head) {
            mergedFiles.push({
              filename,
              status: "added",
              previous_filename: head.previous_filename,
              headRawUrl: head.raw_url,
            });
          } else if (base && !head) {
            mergedFiles.push({
              filename,
              status: "removed",
              previous_filename: base.previous_filename,
              baseRawUrl: base.raw_url,
            });
          }
        }

        if (mergedFiles.length === 0) {
          setDiffError("No changed files found between the selected commits.");
          return;
        }

        setDiffFiles(mergedFiles);
        await handleSelectDiffFile(mergedFiles[0].filename, mergedFiles);
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : "Failed to load commit diff.",
        );
      } finally {
        setIsComparingCommits(false);
      }
    },
    [handleSelectDiffFile],
  );

  // -------------------------------------------------------------------------
  // Branch SHAs + auto-load
  // -------------------------------------------------------------------------

  const fetchBranchCommitShas =
    useCallback(async (): Promise<BranchCommitShasResponse> => {
      const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/branches/commit-shas?branch=${encodeURIComponent(branchName)}`;

      const response = await fetch(endpoint, {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "include",
      });

      if (!response.ok) {
        let message = `Failed to fetch commit SHAs: HTTP ${response.status}`;
        try {
          const err = (await response.json()) as {
            detail?: string;
            message?: string;
          };
          message = err.detail ?? err.message ?? message;
        } catch {
          /* keep default */
        }
        throw new Error(message);
      }

      const data = (await response.json()) as BranchCommitShasResponse;
      setBranchCommitShas(data);
      return data;
    }, []);

  const handleLoad = useCallback(async () => {
    setDiffError(null);
    try {
      const commitShas = await fetchBranchCommitShas();
      await handleCompareCommits(commitShas);
    } catch (err) {
      setDiffError(
        err instanceof Error ? err.message : "Failed to load diff details.",
      );
    }
  }, [fetchBranchCommitShas, handleCompareCommits]);

  useEffect(() => {
    if (autoLoad) void handleLoad();
  }, [autoLoad, handleLoad]);

  // -------------------------------------------------------------------------
  // Tree renderer
  // -------------------------------------------------------------------------

  const renderTree = (nodes: DiffTreeNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      if (!node.isFile) {
        const isExpanded = expandedFolderPaths.has(node.fullPath);
        return (
          <li key={node.fullPath}>
            <button
              type="button"
              className="w-full text-left py-1.5 pr-3 text-xs hover:bg-[var(--color-bg-subtle)] transition-colors"
              style={{
                paddingLeft: `${8 + depth * 14}px`,
                color: "var(--color-text-muted)",
              }}
              onClick={() => toggleDiffFolder(node.fullPath)}
            >
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-3 text-center text-[10px]">
                  {isExpanded ? "▾" : "▸"}
                </span>
                <span className="inline-block w-3 text-center">📁</span>
                <span className="truncate font-medium">{node.name}</span>
              </div>
            </button>
            {isExpanded && node.children.length > 0 && (
              <ul>{renderTree(node.children, depth + 1)}</ul>
            )}
          </li>
        );
      }

      const file = node.file;
      if (!file) return null;

      const isSelected = selectedDiffFilename === file.filename;
      const statusBadge = getDiffStatusBadge(file.status);

      return (
        <li key={node.fullPath}>
          <button
            type="button"
            className="w-full text-left py-1.5 pr-2 text-xs border-l-2 transition-colors"
            style={{
              paddingLeft: `${22 + depth * 14}px`,
              borderLeftColor: isSelected ? "#46AFB8" : "transparent",
              backgroundColor: isSelected
                ? "rgba(70, 175, 184, 0.08)"
                : "transparent",
              color: "var(--color-text-default)",
            }}
            onClick={() => void handleSelectDiffFile(file.filename)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-block w-3 text-center text-[10px]">
                📄
              </span>
              <span className="truncate flex-1">{node.name}</span>
              <span
                className="text-[10px] font-semibold"
                style={{ color: statusBadge.color }}
              >
                {statusBadge.label}
              </span>
            </div>
          </button>
        </li>
      );
    });

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div
      className="flex-1 overflow-hidden relative flex flex-col"
      style={{ minHeight: 0 }}
    >
      {/* Branch commit SHAs info bar */}
      {branchCommitShas && (
        <div className="shrink-0 px-4 py-2 text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-subtle)] border-b border-[var(--color-border-default)]">
          <span className="font-medium">Branch:</span> {branchCommitShas.branch}
          {" · "}
          <span className="font-medium">Current:</span>{" "}
          {branchCommitShas.current_commit_sha}
          {" · "}
          <span className="font-medium">Previous:</span>{" "}
          {branchCommitShas.previous_commit_sha ?? "N/A"}
        </div>
      )}

      {/* Error banner */}
      {diffError && (
        <div className="shrink-0 px-4 py-2 text-xs text-red-600 bg-red-50 border-b border-red-200">
          {diffError}
        </div>
      )}

      {/* File tree + Monaco diff */}
      <div className="flex-1 flex overflow-hidden" style={{ minHeight: 0 }}>
        {/* Left: source-tree sidebar */}
        <div className="w-72 shrink-0 border-r border-[var(--color-border-default)] bg-[var(--color-bg-white)] overflow-auto">
          {diffFileTree.length > 0 ? (
            <ul className="py-1">{renderTree(diffFileTree, 0)}</ul>
          ) : (
            <div className="h-full flex items-center justify-center px-4 text-center text-xs text-[var(--color-text-muted)]">
              Changed files will appear here after comparing commits.
            </div>
          )}
        </div>

        {/* Right: diff editor */}
        <div className="flex-1" style={{ minHeight: 0 }}>
          {diffOriginalContent !== null && diffModifiedContent !== null ? (
            <DiffEditor
              height="100%"
              language="typescript"
              original={diffOriginalContent}
              modified={diffModifiedContent}
              options={{
                readOnly: true,
                renderSideBySide: true,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                fontSize: 13,
                wordWrap: "on",
              }}
            />
          ) : isLoadingDiffFile || isComparingCommits ? (
            <div className="h-full flex items-center justify-center text-sm text-[var(--color-text-muted)]">
              Loading diff…
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[var(--color-text-muted)]">
              <svg
                width="40"
                height="40"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span className="text-sm">No diff loaded.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommitDiffViewer;
