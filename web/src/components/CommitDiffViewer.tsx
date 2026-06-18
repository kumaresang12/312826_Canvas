import { DiffEditor } from "@monaco-editor/react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MdFolder,
  MdFolderOpen,
  MdInsertDriveFile,
  MdKeyboardArrowDown,
  MdKeyboardArrowRight,
} from "react-icons/md";

import { API_BASE_URL, authFetch } from "../api/auth-fetch";
import { useTheme } from "../contexts/ThemeProvider";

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

type CompareRefs = {
  current_commit_sha: string;
  previous_commit_sha: string | null;
};

type DiffContentResponse = {
  type: string;
  path: string;
  content?: string | null;
  encoding?: string | null;
};

const BRANCH_SHA_CACHE = new Map<string, BranchCommitShasResponse>();
const CONTENT_CACHE = new Map<string, string | null>();
const CONTENT_REQUEST_CACHE = new Map<string, Promise<string | null>>();

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface CommitDiffViewerProps {
  /** GitHub repository owner (user or organisation). */
  repoOwner: string;
  /** GitHub repository name. */
  repoName: string;
  /** Branch name used to resolve the latest commit SHA. */
  branchName: string;
  /** Optional PR base branch name used for branch-to-branch compare. */
  baseBranchName?: string;
  /** Optional changed files from visualization output_data.commits. */
  compareFiles?: Array<{ filename: string; status?: string }>;
  /** Optional step UUID used by backend to resolve step-scoped PAT. */
  stepId?: string;
  /** Optional journey UUID used by backend to resolve project-scoped PAT. */
  journeyId?: string;
  /** When true, automatically loads the diff on mount. Defaults to true. */
  autoLoad?: boolean;
}

const CommitDiffViewer: React.FC<CommitDiffViewerProps> = ({
  repoOwner,
  repoName,
  branchName,
  baseBranchName,
  compareFiles,
  stepId,
  journeyId,
  autoLoad = true,
}) => {
  const { t } = useTranslation('pages');
  const { mode } = useTheme();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [resolvedHeightPx, setResolvedHeightPx] = useState<number | null>(null);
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
  const compareFilesSignature = JSON.stringify(
    (compareFiles ?? []).map((item) => ({
      filename: String(item.filename || "").trim(),
      status: String(item.status || "modified").trim() || "modified",
    })),
  );
  const normalizedCompareFiles = useMemo(
    () => JSON.parse(compareFilesSignature) as DiffSidebarFile[],
    [compareFilesSignature],
  );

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
      const contentCacheKey = `${repoOwner}/${repoName}:${ref}:${path}`;
      if (CONTENT_CACHE.has(contentCacheKey)) {
        return CONTENT_CACHE.get(contentCacheKey) ?? null;
      }
      if (CONTENT_REQUEST_CACHE.has(contentCacheKey)) {
        return (
          CONTENT_REQUEST_CACHE.get(contentCacheKey) ?? Promise.resolve(null)
        );
      }

      const params = new URLSearchParams({ ref: ref });
      if (stepId && stepId.trim().length > 0) {
        params.set("step_id", stepId.trim());
      }
      if (journeyId && journeyId.trim().length > 0) {
        params.set("journey_id", journeyId.trim());
      }

      const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/contents/${path
        .split("/")
        .map((s) => encodeURIComponent(s))
        .join("/")}?${params.toString()}`;

      const request = (async (): Promise<string | null> => {
        const response = await authFetch(endpoint, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        });

        if (response.status === 404) {
          CONTENT_CACHE.set(contentCacheKey, null);
          return null;
        }
        if (!response.ok)
          throw new Error(
            `Failed to fetch file content: HTTP ${response.status}`,
          );

        const data = (await response.json()) as DiffContentResponse;
        const resolved = data.type === "file" ? (data.content ?? "") : null;
        CONTENT_CACHE.set(contentCacheKey, resolved);
        return resolved;
      })();

      CONTENT_REQUEST_CACHE.set(contentCacheKey, request);
      try {
        return await request;
      } finally {
        CONTENT_REQUEST_CACHE.delete(contentCacheKey);
      }
    },
    [repoOwner, repoName, stepId, journeyId],
  );

  const buildCombinedDiffDocuments = useCallback(
    async (
      files: DiffSidebarFile[],
      commitShas: CompareRefs,
    ): Promise<{ original: string; modified: string }> => {
      const blocks = await Promise.all(
        files.map(async (file) => {
          const normalizedStatus = file.status.toLowerCase();
          const isAdded = normalizedStatus === "added";
          const isRemoved =
            normalizedStatus === "removed" || normalizedStatus === "deleted";
          const basePath = file.previous_filename ?? file.filename;
          const headPath = file.filename;

          const [baseContent, headContent] = await Promise.all([
            commitShas.previous_commit_sha && !isAdded
              ? fetchContentAtRef(basePath, commitShas.previous_commit_sha)
              : Promise.resolve(null),
            isRemoved
              ? Promise.resolve(null)
              : fetchContentAtRef(headPath, commitShas.current_commit_sha),
          ]);

          return {
            filename: file.filename,
            original: isAdded
              ? ""
              : (baseContent ??
                `// Base: ${basePath}\n// File not present in this ref.`),
            modified: isRemoved
              ? ""
              : (headContent ??
                `// Head: ${headPath}\n// File not present in this ref.`),
          };
        }),
      );

      const original = blocks
        .map((b) => `// ----- ${b.filename} -----\n${b.original}`)
        .join("\n\n");
      const modified = blocks
        .map((b) => `// ----- ${b.filename} -----\n${b.modified}`)
        .join("\n\n");

      return { original, modified };
    },
    [fetchContentAtRef],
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

        const normalizedStatus = fileInfo.status.toLowerCase();
        const isAdded = normalizedStatus === "added";
        const isRemoved =
          normalizedStatus === "removed" || normalizedStatus === "deleted";
        const basePath = fileInfo.previous_filename ?? fileInfo.filename;
        const headPath = fileInfo.filename;

        const [baseContent, headContent] = await Promise.all([
          branchCommitShas.previous_commit_sha && !isAdded
            ? fetchContentAtRef(basePath, branchCommitShas.previous_commit_sha)
            : Promise.resolve(null),
          isRemoved
            ? Promise.resolve(null)
            : fetchContentAtRef(headPath, branchCommitShas.current_commit_sha),
        ]);

        setDiffOriginalContent(
          isAdded
            ? ""
            : (baseContent ??
                `// Base: ${basePath}\n// File not present in this commit.`),
        );
        setDiffModifiedContent(
          isRemoved
            ? ""
            : (headContent ??
                `// Head: ${headPath}\n// File not present in this commit.`),
        );
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : t('commitDiff?.loadFileDiffFailed'),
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
    async (commitShas: CompareRefs) => {
      setIsComparingCommits(true);
      setDiffError(null);
      setDiffFiles([]);
      setSelectedDiffFilename(null);
      setDiffOriginalContent(null);
      setDiffModifiedContent(null);

      try {
        if (!commitShas.previous_commit_sha) {
          setDiffError(t('commitDiff?.baseShaUnavailable'));
          return;
        }

        const hasVisualizationCompareFiles = normalizedCompareFiles.length > 0;

        if (hasVisualizationCompareFiles) {
          const mergedFiles: DiffSidebarFile[] = normalizedCompareFiles.filter(
            (item) => item.filename.length > 0,
          );

          if (mergedFiles.length === 0) {
            setDiffError(t('commitDiff?.noPrFiles'));
            return;
          }

          setDiffFiles(mergedFiles);
          setSelectedDiffFilename(null);
          setIsLoadingDiffFile(true);

          try {
            const combined = await buildCombinedDiffDocuments(
              mergedFiles,
              commitShas,
            );
            setDiffOriginalContent(combined.original);
            setDiffModifiedContent(combined.modified);
          } finally {
            setIsLoadingDiffFile(false);
          }
          return;
        }

        const makeCommitEndpoint = (sha: string) =>
          `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/commits/${encodeURIComponent(sha)}${(() => {
            const params = new URLSearchParams();
            if (stepId && stepId.trim().length > 0) {
              params.set("step_id", stepId.trim());
            }
            if (journeyId && journeyId.trim().length > 0) {
              params.set("journey_id", journeyId.trim());
            }
            const qs = params.toString();
            return qs ? `?${qs}` : "";
          })()}`;

        const authHeaders: Record<string, string> = {
          Accept: "application/json",
        };

        const [baseResponse, headResponse] = await Promise.all([
          authFetch(makeCommitEndpoint(commitShas.previous_commit_sha), {
            method: "GET",
            headers: authHeaders,
          }),
          authFetch(makeCommitEndpoint(commitShas.current_commit_sha), {
            method: "GET",
            headers: authHeaders,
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
          setDiffError(t('commitDiff?.noChangedFiles'));
          return;
        }

        setDiffFiles(mergedFiles);
        await handleSelectDiffFile(mergedFiles[0].filename, mergedFiles);
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : t('commitDiff?.loadCommitDiffFailed'),
        );
      } finally {
        setIsComparingCommits(false);
      }
    },
    [
      buildCombinedDiffDocuments,
      handleSelectDiffFile,
      journeyId,
      normalizedCompareFiles,
      repoName,
      repoOwner,
      stepId,
    ],
  );

  // -------------------------------------------------------------------------
  // Branch SHAs + auto-load
  // -------------------------------------------------------------------------

  const fetchBranchCommitShas = useCallback(
    async (branch: string): Promise<BranchCommitShasResponse> => {
      const branchCacheKey = `${repoOwner}/${repoName}:${branch}:${stepId ?? ""}:${journeyId ?? ""}`;
      if (BRANCH_SHA_CACHE.has(branchCacheKey)) {
        return BRANCH_SHA_CACHE.get(branchCacheKey) as BranchCommitShasResponse;
      }

      const params = new URLSearchParams({ branch });
      if (stepId && stepId.trim().length > 0) {
        params.set("step_id", stepId.trim());
      }
      if (journeyId && journeyId.trim().length > 0) {
        params.set("journey_id", journeyId.trim());
      }
      const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}/branches/commit-shas?${params.toString()}`;

      const response = await authFetch(endpoint, {
        method: "GET",
        headers: { Accept: "application/json" },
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
      BRANCH_SHA_CACHE.set(branchCacheKey, data);
      return data;
    },
    [journeyId, repoName, repoOwner, stepId],
  );

  const handleCompareCommitsRef = React.useRef(handleCompareCommits);
  useEffect(() => {
    handleCompareCommitsRef.current = handleCompareCommits;
  });

  const handleLoad = useCallback(async () => {
    setDiffError(null);
    try {
      const head = await fetchBranchCommitShas(branchName);
      const baseBranch = baseBranchName?.trim();
      const compareRefs: CompareRefs = {
        current_commit_sha: head.current_commit_sha,
        previous_commit_sha: head.previous_commit_sha,
      };

      if (
        baseBranch &&
        baseBranch.length > 0 &&
        baseBranch.toLowerCase() !== branchName.trim().toLowerCase()
      ) {
        const base = await fetchBranchCommitShas(baseBranch);
        compareRefs.previous_commit_sha = base.current_commit_sha;
      }

      setBranchCommitShas({
        branch: branchName,
        current_commit_sha: compareRefs.current_commit_sha,
        previous_commit_sha: compareRefs.previous_commit_sha,
      });

      await handleCompareCommitsRef.current(compareRefs);
    } catch (err) {
      setDiffError(
        err instanceof Error ? err.message : t('commitDiff?.loadDiffDetailsFailed'),
      );
    }
  }, [baseBranchName, branchName, fetchBranchCommitShas]);

  useEffect(() => {
    if (autoLoad) void handleLoad();
  }, [autoLoad, handleLoad]);

  useEffect(() => {
    const updateResolvedHeight = () => {
      if (!containerRef.current) return;
      const parent = containerRef.current.parentElement;
      const parentHeight = parent?.clientHeight ?? 0;

      // In embedded/minimized mode, lock to the parent box to avoid editor/container mismatch.
      if (parentHeight > 0) {
        setResolvedHeightPx(parentHeight);
        return;
      }

      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight =
        window.visualViewport?.height ?? document.documentElement.clientHeight;
      const available = Math.max(0, Math.floor(viewportHeight - rect.top));
      setResolvedHeightPx(available);
    };

    updateResolvedHeight();
    window.addEventListener("resize", updateResolvedHeight);

    let observer: ResizeObserver | null = null;
    if (
      typeof ResizeObserver !== "undefined" &&
      containerRef.current?.parentElement
    ) {
      observer = new ResizeObserver(() => updateResolvedHeight());
      observer.observe(containerRef.current.parentElement);
    }

    return () => {
      window.removeEventListener("resize", updateResolvedHeight);
      observer?.disconnect();
    };
  }, []);

  // -------------------------------------------------------------------------
  // Tree renderer
  // -------------------------------------------------------------------------

  const renderTree = (nodes: DiffTreeNode[]): React.ReactNode =>
    nodes.map((node) => {
      if (!node.isFile) {
        const isExpanded = expandedFolderPaths.has(node.fullPath);
        return (
          <li key={node.fullPath}>
            <button
              type="button"
              className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
              onClick={() => toggleDiffFolder(node.fullPath)}
            >
              {isExpanded ? (
                <MdKeyboardArrowDown
                  className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
                  aria-hidden
                />
              ) : (
                <MdKeyboardArrowRight
                  className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
                  aria-hidden
                />
              )}
              {isExpanded ? (
                <MdFolderOpen
                  className="h-4 w-4 shrink-0 text-amber-500"
                  aria-hidden
                />
              ) : (
                <MdFolder
                  className="h-4 w-4 shrink-0 text-amber-500"
                  aria-hidden
                />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>
            {isExpanded && node.children.length > 0 && (
              <div className="ml-4 border-l border-[var(--color-border-default)] pl-1">
                <ul>{renderTree(node.children)}</ul>
              </div>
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
            className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-sm transition-colors hover:bg-[var(--color-bg-muted)] ${
              isSelected
                ? "bg-[var(--color-bg-muted)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-secondary)]"
            }`}
            style={{
              boxShadow: isSelected ? "inset 2px 0 0 #46AFB8" : "none",
            }}
            onClick={() => void handleSelectDiffFile(file.filename)}
          >
            <MdInsertDriveFile
              className="h-4 w-4 shrink-0 text-sky-500"
              aria-hidden
            />
            <span className="truncate flex-1 text-xs">{node.name}</span>
            <span
              className="text-[10px] font-semibold shrink-0"
              style={{ color: statusBadge.color }}
            >
              {statusBadge.label}
            </span>
          </button>
        </li>
      );
    });

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div
      ref={containerRef}
      className="h-full overflow-hidden relative flex flex-col"
      style={{
        minHeight: 0,
        height: resolvedHeightPx ? `${resolvedHeightPx}px` : "100%",
      }}
    >
      {/* Error banner */}
      {diffError && (
        <div className="shrink-0 px-4 py-2 text-xs text-red-600 bg-red-50 border-b border-red-200">
          {diffError}
        </div>
      )}

      {/* File tree + Monaco diff */}
      <div
        className="flex-1 h-full overflow-x-auto overflow-y-hidden"
        style={{ minHeight: 0 }}
      >
        <div
          className="flex h-full min-w-[640px] items-stretch"
          style={{ minHeight: 0 }}
        >
          {/* Left: source-tree sidebar */}
          <div className="h-full w-[clamp(140px,20vw,240px)] min-w-[140px] shrink-0 border-r border-[var(--color-border-default)] bg-[var(--color-bg-white)] overflow-auto">
            {diffFileTree.length > 0 ? (
              <ul className="py-1 px-1">{renderTree(diffFileTree)}</ul>
            ) : (
              <div className="h-full flex items-center justify-center px-4 text-center text-xs text-[var(--color-text-muted)]">
                {t('commitDiff?.changedFilesPlaceholder')}
              </div>
            )}
          </div>

          {/* Right: diff editor */}
          <div className="h-full min-w-[420px] flex-1" style={{ minHeight: 0 }}>
            {diffOriginalContent !== null && diffModifiedContent !== null ? (
              <DiffEditor
                height="100%"
                language="plaintext"
                theme={mode === "dark" ? "vs-dark" : "vs"}
                original={diffOriginalContent}
                modified={diffModifiedContent}
                options={{
                  readOnly: true,
                  renderSideBySide: true,
                  renderSideBySideInlineBreakpoint: 0,
                  useInlineViewWhenSpaceIsLimited: false,
                  automaticLayout: true,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  fontSize: 13,
                  wordWrap: "on",
                }}
              />
            ) : isLoadingDiffFile || isComparingCommits ? (
              <div className="h-full flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                {t('commitDiff?.loadingDiff')}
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
                <span className="text-sm">{t('commitDiff?.noDiffLoaded')}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CommitDiffViewer;
