import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  MdFolder,
  MdFolderOpen,
  MdInsertDriveFile,
  MdKeyboardArrowDown,
  MdKeyboardArrowRight,
} from 'react-icons/md';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

loader.config({ monaco });

import type { UseCanvasReturn } from '../hooks/use-canvas';
import {
  buildLocalFolderTree,
  buildShallowLocalFolderTreeFromDirectoryHandle,
  collectTopLevelDirectoryPaths,
  type LocalFolderTreeNode,
} from '../utils/localFolderTree';
import { normalizePublishedCodePath } from '../utils/publishedCodeExplorer';
import {
  fetchPublishedCodeFileContent,
  fetchPublishedCodeTree,
  type PublishedCodeSource,
} from '../api/session-api';
import AppTooltip from './AppTooltip';
import MermaidDiagram from './markdown/MermaidDiagram';
import { useTheme } from '@/theme';
import { splitMarkdownByMermaid } from '../utils/mermaidMarkdown';

const getMonacoLanguage = (fileName: string): string => {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.d.ts') || lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.json') || lower.endsWith('.jsonc')) return 'json';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.scss') || lower.endsWith('.sass')) return 'scss';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.xml')) return 'xml';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'shell';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.json5')) return 'json';
  return 'plaintext';
};

interface MonacoExplorerProps {
  _canvas?: UseCanvasReturn;
  className?: string;
  onClose?: () => void;
  sessionKey?: string;
  source?: 'local' | 'published';
  publishedFolderPath?: string;
  publishedSource?: PublishedCodeSource;
  publishedRepoId?: string;
  publishedRef?: string;
  /** step_id used by the backend to resolve PAT for GitHub repos */
  publishedStepId?: string;
  publishedHeaderTitle?: string;
  publishedHeaderSubtitle?: string;
}

type OpenFileTab = {
  path: string;
  name: string;
  language: string;
  content: string;
  savedContent: string;
  file?: File;
  handle?: FileSystemFileHandle;
  isDirty: boolean;
};

type ExplorerSessionSnapshot = {
  folderName: string;
  folderTree: LocalFolderTreeNode[];
  expandedPaths: Set<string>;
  loadingDirectoryPath: string | null;
  fileCount: number;
  openFiles: Record<string, OpenFileTab>;
  activePath: string | null;
  isLoadingTree: boolean;
  isLoadingFile: boolean;
  statusText: string;
};

const explorerSessionSnapshots = new Map<string, ExplorerSessionSnapshot>();

const getExplorerSessionKey = (
  sessionKey: string | undefined,
  source: 'local' | 'published'
  ,
  publishedSource?: PublishedCodeSource,
  publishedResourceId?: string,
  publishedRef?: string,
): string | undefined => {
  if (!sessionKey) return undefined;
  return [sessionKey, source, publishedSource ?? '', publishedResourceId ?? '', publishedRef ?? ''].join(':');
};

interface TreeNodeViewProps {
  node: LocalFolderTreeNode;
  expandedPaths: Set<string>;
  activePath: string | null;
  loadingDirectoryPath: string | null;
  onToggleDirectory: (path: string) => void;
  onOpenFile: (node: LocalFolderTreeNode) => void;
  depth?: number;
}

const TreeNodeView: React.FC<TreeNodeViewProps> = ({
  node,
  expandedPaths,
  activePath,
  loadingDirectoryPath,
  onToggleDirectory,
  onOpenFile,
  depth = 0,
}) => {
  const { t } = useTranslation('status');
  if (node.type === 'directory') {
    const isExpanded = expandedPaths.has(node.path);
    const isLoading = loadingDirectoryPath === node.path;
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            if (!isLoading) onToggleDirectory(node.path);
          }}
          disabled={isLoading}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] disabled:cursor-wait disabled:opacity-90"
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          aria-expanded={isExpanded}
          aria-busy={isLoading}
          aria-label={isExpanded ? t('explorer?.collapseFolderAria', { name: node.name }) : t('explorer?.expandFolderAria', { name: node.name })}
        >
          {isExpanded ? (
            <MdKeyboardArrowDown className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" aria-hidden />
          ) : (
            <MdKeyboardArrowRight className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" aria-hidden />
          )}
          {isExpanded ? (
            <MdFolderOpen className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          ) : (
            <MdFolder className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          )}
          <span className="truncate">{node.name}</span>
        </button>

        {isExpanded && isLoading && !node.children ? (
          <div className="ml-4 border-l border-[var(--color-border-default)] pl-2">
            <div className="px-2 py-1 text-xs text-[var(--color-text-secondary)]">{t('explorer?.loadingFolderContents')}</div>
          </div>
        ) : null}

        {isExpanded && node.children && node.children.length > 0 ? (
          <div className="ml-4 border-l border-[var(--color-border-default)] pl-2" role="group" aria-label={t('explorer?.contentsOfFolder', { name: node.name })}>
            {node.children.map((child) => (
              <TreeNodeView
                key={child.path}
                node={child}
                expandedPaths={expandedPaths}
                activePath={activePath}
                loadingDirectoryPath={loadingDirectoryPath}
                onToggleDirectory={onToggleDirectory}
                onOpenFile={onOpenFile}
                depth={depth + 1}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const isActive = activePath === node.path;

  return (
    <AppTooltip content={node.path} multiline wrapperClassName="block w-full">
      <button
        type="button"
        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-[var(--color-bg-muted)] ${isActive ? 'bg-[var(--color-bg-muted)] text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)]'}`}
        style={{ paddingLeft: `${depth * 14 + 26}px` }}
        onClick={() => onOpenFile(node)}
      >
        <MdInsertDriveFile className="h-4 w-4 shrink-0 text-sky-500" aria-hidden />
        <span className="truncate">{node.name}</span>
      </button>
    </AppTooltip>
  );
};

interface OpenTabBarProps {
  openFiles: OpenFileTab[];
  activePath: string | null;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}

const OpenTabBar: React.FC<OpenTabBarProps> = ({ openFiles, activePath, onSelectTab, onCloseTab, t }) => {
  if (openFiles.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center overflow-x-auto border-b border-[var(--color-border-default)] bg-[var(--color-bg-muted)]" role="tablist" aria-label={t('explorer?.openFilesAria')}>
      {openFiles.map((file) => {
        const isActive = file.path === activePath;
        return (
          <div
            key={file.path}
            role="tab"
            aria-selected={isActive}
            tabIndex={0}
            onClick={() => onSelectTab(file.path)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTab(file.path);
              }
            }}
            className={`group flex shrink-0 items-center gap-2 border-r border-[var(--color-border-default)] px-4 py-3 text-sm ${isActive ? 'bg-[var(--color-bg-default)] text-[var(--color-text-primary)]' : 'bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
          >
            <span className="max-w-[220px] truncate">{file.name}</span>
            {file.isDirty && (
              <span className="text-emerald-400" aria-label={t('explorer?.unsavedChangesAria')}>
                •
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(file.path);
              }}
              className="rounded px-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-default)] hover:text-[var(--color-text-primary)]"
              aria-label={t('explorer?.closeTabAria', { name: file.name })}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
};

const replaceTreeNode = (
  nodes: LocalFolderTreeNode[],
  targetPath: string,
  updater: (node: LocalFolderTreeNode) => LocalFolderTreeNode
): LocalFolderTreeNode[] =>
  nodes.map((node) => {
    if (node.path === targetPath) {
      return updater(node);
    }

    if (node.type === 'directory' && node.children) {
      return {
        ...node,
        children: replaceTreeNode(node.children, targetPath, updater),
      };
    }

    return node;
  });

const findTreeNode = (nodes: LocalFolderTreeNode[], targetPath: string): LocalFolderTreeNode | null => {
  for (const node of nodes) {
    if (node.path === targetPath) return node;
    if (node.type === 'directory' && node.children) {
      const found = findTreeNode(node.children, targetPath);
      if (found) return found;
    }
  }

  return null;
};

const verifyFilePermission = async (handle: FileSystemFileHandle): Promise<boolean> => {
  const typedHandle = handle as FileSystemFileHandle & {
    queryPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  };

  const readOptions = { mode: 'read' as const };
  if ((await typedHandle.queryPermission?.(readOptions)) === 'granted') return true;
  if ((await typedHandle.requestPermission?.(readOptions)) === 'granted') return true;
  return false;
};

const MonacoExplorer: React.FC<MonacoExplorerProps> = ({
  _canvas,
  className = '',
  onClose,
  sessionKey,
  source = 'local',
  publishedFolderPath,
  publishedSource = 'minio',
  publishedRepoId,
  publishedRef,
  publishedStepId,
  publishedHeaderTitle,
  publishedHeaderSubtitle,
}) => {
  const { t } = useTranslation('status');
  const folderInputRef = useRef<HTMLInputElement>(null);
  const explorerSource = source;
  const publishedResourceId =
    publishedSource === 'gitlab' || publishedSource === 'github'
      ? publishedRepoId
      : publishedFolderPath;
  const sessionStorageKey = getExplorerSessionKey(
    sessionKey,
    explorerSource,
    publishedSource,
    publishedResourceId,
    publishedRef,
  );
  const snapshot = sessionStorageKey ? explorerSessionSnapshots.get(sessionStorageKey) : undefined;
  const shouldRestoreSnapshot = Boolean(
    snapshot &&
      snapshot.folderTree.length > 0 &&
      !snapshot.isLoadingTree &&
      !snapshot.isLoadingFile
  );
  const [folderName, setFolderName] = useState(shouldRestoreSnapshot ? snapshot?.folderName ?? '' : '');
  const [folderTree, setFolderTree] = useState<LocalFolderTreeNode[]>(shouldRestoreSnapshot ? snapshot?.folderTree ?? [] : []);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(shouldRestoreSnapshot ? snapshot?.expandedPaths ?? new Set() : new Set());
  const [loadingDirectoryPath, setLoadingDirectoryPath] = useState<string | null>(shouldRestoreSnapshot ? snapshot?.loadingDirectoryPath ?? null : null);
  const [fileCount, setFileCount] = useState(shouldRestoreSnapshot ? snapshot?.fileCount ?? 0 : 0);
  const [openFiles, setOpenFiles] = useState<Record<string, OpenFileTab>>(shouldRestoreSnapshot ? snapshot?.openFiles ?? {} : {});
  const [activePath, setActivePath] = useState<string | null>(shouldRestoreSnapshot ? snapshot?.activePath ?? null : null);
  const [isLoadingTree, setIsLoadingTree] = useState(shouldRestoreSnapshot ? snapshot?.isLoadingTree ?? false : false);
  const [isLoadingFile, setIsLoadingFile] = useState(shouldRestoreSnapshot ? snapshot?.isLoadingFile ?? false : false);
  const [statusText, setStatusText] = useState(shouldRestoreSnapshot ? snapshot?.statusText ?? t('explorer?.chooseFolderToBegin') : t('explorer?.chooseFolderToBegin'));
  const [previewModeByPath, setPreviewModeByPath] = useState<Record<string, boolean>>({});

  // Resizable file explorer sidebar
  const SIDEBAR_MIN_WIDTH = 200;
  const SIDEBAR_MAX_WIDTH = 600;
  const SIDEBAR_DEFAULT_WIDTH = 320;
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const isDraggingSidebarRef = useRef(false);
  const sidebarDragStartXRef = useRef(0);
  const sidebarDragStartWidthRef = useRef(SIDEBAR_DEFAULT_WIDTH);

  const handleSidebarDragStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    isDraggingSidebarRef.current = true;
    sidebarDragStartXRef.current = e.clientX;
    sidebarDragStartWidthRef.current = sidebarWidth;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [sidebarWidth]);

  const handleSidebarDragMove = useCallback((e: React.PointerEvent) => {
    if (!isDraggingSidebarRef.current) return;
    const delta = e.clientX - sidebarDragStartXRef.current;
    const newWidth = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, sidebarDragStartWidthRef.current + delta));
    setSidebarWidth(newWidth);
  }, []);

  const handleSidebarDragEnd = useCallback((e: React.PointerEvent) => {
    if (!isDraggingSidebarRef.current) return;
    isDraggingSidebarRef.current = false;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  }, []);

  const hasFolder = folderTree.length > 0;
  const activeFile = activePath ? openFiles[activePath] : null;
  const openFileTabs = useMemo(() => Object.values(openFiles), [openFiles]);
  const { mode } = useTheme();
  const previewHeadingColor = mode === 'dark' ? '#e5e7eb' : 'var(--color-text-primary)';
  const previewBodyColor = mode === 'dark' ? '#cbd5e1' : 'var(--color-text-secondary)';
  const isMarkdownFile = activeFile?.language === 'markdown';
    const markdownSegments = useMemo(
      () => splitMarkdownByMermaid(activeFile?.content ?? ''),
      [activeFile?.content]
    );
  const isPreviewMode = activePath ? previewModeByPath[activePath] ?? false : false;

  const handleEditorBeforeMount = () => {
    // Monaco is configured via loader.config({ monaco }) at module scope.
  };

  useEffect(() => {
    if (!sessionStorageKey) return;
    explorerSessionSnapshots.set(sessionStorageKey, {
      folderName,
      folderTree,
      expandedPaths,
      loadingDirectoryPath,
      fileCount,
      openFiles,
      activePath,
      isLoadingTree,
      isLoadingFile,
      statusText,
    });
  }, [
    sessionStorageKey,
    folderName,
    folderTree,
    expandedPaths,
    loadingDirectoryPath,
    fileCount,
    openFiles,
    activePath,
    isLoadingTree,
    isLoadingFile,
    statusText,
  ]);

  useEffect(() => {
    if (!sessionStorageKey) return;

    const sessionSnapshot = explorerSessionSnapshots.get(sessionStorageKey);
    const canRestoreSnapshot =
      sessionSnapshot !== undefined &&
      (explorerSource === 'local' ||
        (sessionSnapshot.folderTree.length > 0 && !sessionSnapshot.isLoadingTree && !sessionSnapshot.isLoadingFile));

    if (canRestoreSnapshot) {
      setFolderName(sessionSnapshot.folderName);
      setFolderTree(sessionSnapshot.folderTree);
      setExpandedPaths(sessionSnapshot.expandedPaths);
      setLoadingDirectoryPath(sessionSnapshot.loadingDirectoryPath);
      setFileCount(sessionSnapshot.fileCount);
      setOpenFiles(sessionSnapshot.openFiles);
      setActivePath(sessionSnapshot.activePath);
      setIsLoadingTree(sessionSnapshot.isLoadingTree);
      setIsLoadingFile(sessionSnapshot.isLoadingFile);
      setStatusText(sessionSnapshot.statusText);
      return;
    }

    if (explorerSource === 'published') {
      let cancelled = false;

      const loadPublishedCode = async () => {
        if (publishedSource === 'minio' && !publishedFolderPath) {
          setIsLoadingTree(false);
          setStatusText(t('explorer?.publishedFolderUnavailable'));
          return;
        }
        if (publishedSource === 'gitlab' && (!publishedRepoId || !publishedRef)) {
          setIsLoadingTree(false);
          setStatusText(t('explorer?.publishedRepoUnavailable'));
          return;
        }
        if (publishedSource === 'github' && (!publishedRepoId || !publishedRef || !publishedStepId)) {
          setIsLoadingTree(false);
          setStatusText(t('explorer?.publishedRepoUnavailable'));
          return;
        }
        setIsLoadingTree(true);
        setStatusText(t('loading?.publishedCode'));
        try {
          const tree = await fetchPublishedCodeTree(
            publishedSource === 'github'
              ? { source: 'github', repoId: publishedRepoId, ref: publishedRef, stepId: publishedStepId }
              : publishedSource === 'gitlab'
                ? { source: 'gitlab', repoId: publishedRepoId, ref: publishedRef, stepId: publishedStepId }
                : { source: 'minio', folderPath: publishedFolderPath }
          );
          if (cancelled) return;

          setFolderName(tree.rootName);
          setFolderTree(tree.nodes);
          setExpandedPaths(collectTopLevelDirectoryPaths(tree.nodes));
          setLoadingDirectoryPath(null);
          setFileCount(tree.fileCount);
          setOpenFiles({});
          setActivePath(null);
          setStatusText(t('explorer?.openedPublishedPreview'));
        } catch (error) {
          console.error('[MonacoExplorer] loadPublishedCode failed', error);
          setStatusText(error instanceof Error ? error.message : t('explorer?.unableToLoadPublishedCode'));
        } finally {
          if (!cancelled) {
            setIsLoadingTree(false);
          }
        }
      };

      void loadPublishedCode();

      return () => {
        cancelled = true;
      };
    }

    setFolderName('');
    setFolderTree([]);
    setExpandedPaths(new Set());
    setLoadingDirectoryPath(null);
    setFileCount(0);
    setOpenFiles({});
    setActivePath(null);
    setIsLoadingTree(false);
    setIsLoadingFile(false);
    setStatusText(t('explorer?.chooseFolderToBegin'));
  }, [explorerSource, publishedFolderPath, publishedRepoId, publishedRef, publishedSource, publishedStepId, sessionStorageKey]);

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  const handleOpenFolder = async () => {
    if (explorerSource !== 'local') return;
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.click();
  };

  const _loadDirectoryTree = async (_dirHandle: FileSystemDirectoryHandle, options?: { preserveOpenFiles?: boolean }) => {
    console.log('[MonacoExplorer] loadDirectoryTree start', {
      folderName: _dirHandle.name,
      currentPath: '',
      preserveOpenFiles: options?.preserveOpenFiles === true,
    });
    setIsLoadingTree(true);
    setStatusText(t('loading?.folderStructure'));
    try {
      const tree = await buildShallowLocalFolderTreeFromDirectoryHandle(_dirHandle);
      console.log('[MonacoExplorer] loadDirectoryTree result', {
        rootName: tree.rootName,
        nodeCount: tree.nodes.length,
        fileCount: tree.fileCount,
      });
      setFolderName(tree.rootName);
      setFolderTree(tree.nodes);
      setExpandedPaths(new Set());
      setFileCount(tree.fileCount);
      if (!options?.preserveOpenFiles) {
        setOpenFiles({});
        setActivePath(null);
      }
      setStatusText(`Opened ${tree.rootName}`);
      console.log('[MonacoExplorer] loadDirectoryTree complete', {
        rootName: tree.rootName,
        nodeCount: tree.nodes.length,
      });
    } catch (error) {
      console.error('[MonacoExplorer] loadDirectoryTree failed', error);
      setStatusText(t('explorer?.unableToLoadFolderStructure'));
    } finally {
      setIsLoadingTree(false);
    }
  };

  const loadChildrenForDirectory = async (directoryNode: LocalFolderTreeNode) => {
    if (directoryNode.type !== 'directory' || !directoryNode.directoryHandle || directoryNode.children) {
      return;
    }

    console.log('[MonacoExplorer] loadChildrenForDirectory start', {
      path: directoryNode.path,
      name: directoryNode.name,
    });
    setLoadingDirectoryPath(directoryNode.path);
    setStatusText(t('loading?.directory', { name: directoryNode.name }));
    try {
      const subtree = await buildShallowLocalFolderTreeFromDirectoryHandle(directoryNode.directoryHandle, directoryNode.path);
      console.log('[MonacoExplorer] loadChildrenForDirectory result', {
        path: directoryNode.path,
        nodeCount: subtree.nodes.length,
        fileCount: subtree.fileCount,
      });

      setFolderTree((current) =>
        replaceTreeNode(current, directoryNode.path, (node) => ({
          ...node,
          children: subtree.nodes,
        }))
      );
      setStatusText(t('explorer?.loadedDirectory', { name: directoryNode.name }));
    } catch (error) {
      console.error('[MonacoExplorer] loadChildrenForDirectory failed', error);
      setStatusText(t('explorer?.unableToLoadDirectory', { name: directoryNode.name }));
    } finally {
      setLoadingDirectoryPath(null);
    }
  };

  const openFile = async (node: LocalFolderTreeNode) => {
    if (node.type !== 'file') return;

    const existing = openFiles[node.path];
    if (existing) {
      setActivePath(node.path);
      return;
    }

    setIsLoadingFile(true);
      setStatusText(t('explorer?.openingFile', { name: node.name }));
    try {
      if (explorerSource === 'local' && node.handle) {
        const permitted = await verifyFilePermission(node.handle);
        if (!permitted) {
          setStatusText(t('explorer?.permissionDenied', { name: node.name }));
          return;
        }
      }
      const file =
        explorerSource === 'published' ? undefined : node.handle ? await node.handle.getFile() : node.file!;
      const publishedFilePath = normalizePublishedCodePath(
        node.publishedPath ?? (publishedFolderPath ? `${publishedFolderPath}/${node.path}` : node.path)
      ).replace(/^\/+/, '');
      const publishedFile = explorerSource === 'published'
        ? await fetchPublishedCodeFileContent(
            publishedSource === 'github'
              ? {
                  source: 'github',
                  filePath: publishedFilePath,
                  repoId: publishedRepoId,
                  ref: publishedRef,
                  stepId: publishedStepId,
                }
              : publishedSource === 'gitlab'
                ? {
                    source: 'gitlab',
                    filePath: publishedFilePath,
                    repoId: publishedRepoId,
                    ref: publishedRef,
                    stepId: publishedStepId,
                  }
                : {
                    source: 'minio',
                    filePath: normalizePublishedCodePath(
                      node.publishedPath ?? (publishedFolderPath ? `${publishedFolderPath}/${node.path}` : node.path)
                    ),
                  }
          )
        : null;
      const content = explorerSource === 'published' ? publishedFile?.content ?? '' : await file!.text();
      const nextTab: OpenFileTab = {
        path: node.path,
        name: node.name,
        language:
          explorerSource === 'published' && publishedFile?.language
            ? publishedFile.language
            : getMonacoLanguage(node.name),
        content,
        savedContent: content,
        file,
        handle: explorerSource === 'published' ? undefined : node.handle,
        isDirty: false,
      };

      setOpenFiles((prev) => ({ ...prev, [node.path]: nextTab }));
      setActivePath(node.path);
      setStatusText(t('explorer?.openedFile', { name: node.name }));
    } catch (error) {
      console.error('Failed to open file', error);
      setStatusText(t('explorer?.unableToOpenFile', { name: node.name }));
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleFolderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    console.log('[MonacoExplorer] handleFolderChange start', {
      fileCount: files.length,
      samplePaths: files.slice(0, 5).map((file) => file.webkitRelativePath || file.name),
    });

    const tree = buildLocalFolderTree(files);
    console.log('[MonacoExplorer] handleFolderChange result', {
      rootName: tree.rootName,
      nodeCount: tree.nodes.length,
      fileCount: tree.fileCount,
    });
    setFolderName(tree.rootName);
    setFolderTree(tree.nodes);
    setExpandedPaths(collectTopLevelDirectoryPaths(tree.nodes));
    setFileCount(tree.fileCount);
    setOpenFiles({});
    setActivePath(null);
    setStatusText(`Opened ${tree.rootName}`);
    event.target.value = '';
  };

  const toggleDirectory = (path: string) => {
    const target = findTreeNode(folderTree, path);

    if (target?.type === 'directory' && !expandedPaths.has(path) && target.directoryHandle && !target.children) {
      setExpandedPaths((prev) => new Set(prev).add(path));
      void loadChildrenForDirectory(target);
      return;
    }

    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const closeTab = (path: string) => {
    setOpenFiles((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    setActivePath((current) => {
      if (current !== path) return current;
      const remaining = openFileTabs.filter((tab) => tab.path !== path);
      return remaining.length > 0 ? remaining[remaining.length - 1].path : null;
    });
  };

  const handleContentChange = (value: string | undefined) => {
    if (!activePath) return;
    setOpenFiles((prev) => {
      const active = prev[activePath];
      if (!active) return prev;
      const nextValue = value ?? '';
      return {
        ...prev,
        [activePath]: {
          ...active,
          content: nextValue,
          isDirty: nextValue !== active.savedContent,
        },
      };
    });
  };

  return (
    <div className={`flex h-full min-h-0 overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-bg-canvas shadow-sm ${className}`.trim()}>
      <input ref={folderInputRef} type="file" multiple className="hidden" onChange={handleFolderChange} />

      <div className="flex h-full min-h-0 w-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {explorerSource === 'published'
                ? publishedHeaderTitle || folderName || 'Published code'
                : t('explorer?.title')}
            </h3>
            {explorerSource === 'published' && publishedHeaderTitle ? (
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {publishedHeaderSubtitle || folderName}
              </p>
            ) : hasFolder ? (
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {folderName} • {fileCount} file{fileCount === 1 ? '' : 's'}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] px-3 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]"
              >
                {t('explorer?.close')}
              </button>
            ) : null}
          </div>
        </div>

        <div className="border-b border-[var(--color-border-default)] px-4 py-2 text-xs text-[var(--color-text-secondary)]">
          {statusText}
        </div>

        <div className="flex min-h-0 flex-1">
          <aside
            className="flex shrink-0 flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-default)]"
            style={{ width: sidebarWidth, minWidth: SIDEBAR_MIN_WIDTH, maxWidth: SIDEBAR_MAX_WIDTH }}
          >
            <div className="min-h-0 flex-1 overflow-auto p-2">
              {isLoadingTree ? (
                <div className="rounded-lg border border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-muted)] p-4 text-sm text-[var(--color-text-secondary)]">
                  {explorerSource === 'published'
                    ? t('loading?.publishedCode')
                    : t('loading?.folderStructure')}
                </div>
              ) : !hasFolder ? (
                <div className="rounded-lg border border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-muted)] p-4 text-sm text-[var(--color-text-secondary)]">
                  {explorerSource === 'published' ? (
                    <p>{t('explorer?.publishedTreeLoading')}</p>
                  ) : (
                    <>
                      <p>{t('explorer?.openLocalFolderPrompt')}</p>
                      <button
                        type="button"
                        onClick={() => void handleOpenFolder()}
                        className="mt-3 inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                      >
                        <MdFolderOpen className="h-4 w-4" aria-hidden />
                        {t('explorer?.openLocalFolder')}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {folderTree.map((node) => (
                    <TreeNodeView
                      key={node.path}
                      node={node}
                      expandedPaths={expandedPaths}
                      activePath={activePath}
                      loadingDirectoryPath={loadingDirectoryPath}
                      onToggleDirectory={toggleDirectory}
                      onOpenFile={(fileNode) => void openFile(fileNode)}
                    />
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Drag handle to resize file explorer sidebar */}
          <div
            role="separator"
            aria-label="Resize file explorer"
            tabIndex={0}
            onPointerDown={handleSidebarDragStart}
            onPointerMove={handleSidebarDragMove}
            onPointerUp={handleSidebarDragEnd}
            onPointerCancel={handleSidebarDragEnd}
            className="flex w-1.5 cursor-col-resize items-center justify-center touch-none hover:bg-[var(--color-border-default)] active:bg-[var(--color-border-active,var(--color-border-default))] transition-colors"
          />

          <section className="min-w-0 flex-1 bg-[var(--color-bg-muted)]/30">
            <div className="flex h-full min-h-0 flex-col">
              <OpenTabBar
                openFiles={openFileTabs}
                activePath={activePath}
                onSelectTab={setActivePath}
                onCloseTab={closeTab}
                t={t}
              />

              {!activeFile ? (
                <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[var(--color-text-secondary)]">
                  <div>
                    <div className="text-base font-medium text-[var(--color-text-primary)]">{t('explorer?.openFileToViewTitle')}</div>
                    <p className="mt-2 text-sm">{t('explorer?.openFileToViewSubtitle')}</p>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="truncate">{activeFile.path}</span>
                    {isMarkdownFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewModeByPath((prev) => ({
                            ...prev,
                            [activePath!]: !prev[activePath!],
                          }));
                        }}
                        className={`rounded-md border border-[var(--color-border-default)] px-2 py-1 text-xs hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] ${isPreviewMode ? 'bg-[var(--color-bg-muted)] text-[var(--color-text-primary)]' : ''}`}
                      >
                        {isPreviewMode ? t('explorer?.markdownTab') : t('explorer?.previewTab')}
                      </button>
                    )}
                  </div>
                  <div className="relative min-h-0 flex-1 overflow-auto">
                    {isLoadingFile ? (
                      <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg-default)]/80 text-[var(--color-text-primary)]">
                        {t('explorer?.openingFileGeneric')}
                      </div>
                    ) : null}
                    {isPreviewMode && isMarkdownFile ? (
                      <div className="markdown-body h-full overflow-auto bg-[var(--color-bg-default)] p-6 text-[var(--color-text-primary)]">
                        {markdownSegments.map((segment, index) => {
                          if (segment.type === 'mermaid') {
                            return (
                              <MermaidDiagram
                                key={`mermaid-${index}`}
                                chart={segment.content}
                                theme={mode === 'dark' ? 'dark' : 'default'}
                              />
                            );
                          }

                          return (
                            <ReactMarkdown
                              key={`markdown-${index}`}
                              remarkPlugins={[remarkGfm]}
                              rehypePlugins={[rehypeRaw, rehypeHighlight, rehypeSanitize]}
                              components={{
                                h1: ({ children }) => (
                                  <h1
                                    className="text-xl font-semibold mb-3"
                                    style={{ color: previewHeadingColor }}
                                  >
                                    {children}
                                  </h1>
                                ),
                                h2: ({ children }) => (
                                  <h2
                                    className="text-lg font-semibold mt-6 mb-2"
                                    style={{ color: previewHeadingColor }}
                                  >
                                    {children}
                                  </h2>
                                ),
                                h3: ({ children }) => (
                                  <h3
                                    className="text-base font-semibold mt-4 mb-2"
                                    style={{ color: previewHeadingColor }}
                                  >
                                    {children}
                                  </h3>
                                ),
                                h4: ({ children }) => (
                                  <h4
                                    className="text-sm font-semibold mt-3 mb-1"
                                    style={{ color: previewHeadingColor }}
                                  >
                                    {children}
                                  </h4>
                                ),
                                p: ({ children }) => (
                                  <p className="leading-7 mb-3" style={{ color: previewBodyColor }}>
                                    {children}
                                  </p>
                                ),
                                li: ({ children }) => (
                                  <li className="leading-7" style={{ color: previewBodyColor }}>
                                    {children}
                                  </li>
                                ),
                                strong: ({ children }) => (
                                  <strong className="font-semibold" style={{ color: previewHeadingColor }}>
                                    {children}
                                  </strong>
                                ),
                              }}
                            >
                              {segment.content}
                            </ReactMarkdown>
                          );
                        })}
                      </div>
                    ) : (
                      <Editor
                        key={activeFile.path}
                        beforeMount={handleEditorBeforeMount}
                        path={activeFile.path}
                        height="100%"
                        theme={mode === 'dark' ? 'vs-dark' : 'vs'}
                        language={activeFile.language}
                        value={activeFile.content}
                        onChange={handleContentChange}
                        options={{
                          minimap: { enabled: true },
                          fontSize: 14,
                          wordWrap: 'off',
                          automaticLayout: true,
                          tabSize: 2,
                          smoothScrolling: true,
                          scrollBeyondLastLine: false,
                          readOnly: explorerSource === 'published',
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default MonacoExplorer;

