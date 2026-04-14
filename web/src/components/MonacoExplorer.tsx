import React, { useEffect, useMemo, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  MdFolder,
  MdFolderOpen,
  MdInsertDriveFile,
  MdKeyboardArrowDown,
  MdKeyboardArrowRight,
} from 'react-icons/md';

import type { UseCanvasReturn } from '../hooks/use-canvas';
import {
  buildLocalFolderTree,
  buildLocalFolderTreeFromDirectoryHandle,
  collectTopLevelDirectoryPaths,
  type LocalFolderTreeNode,
} from '../utils/localFolderTree';
import { useTheme } from '@/theme';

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
  canvas?: UseCanvasReturn;
  className?: string;
  showStats?: boolean;
  onClose?: () => void;
}

type OpenFileTab = {
  path: string;
  name: string;
  language: string;
  content: string;
  savedContent: string;
  file: File;
  handle?: FileSystemFileHandle;
  isDirty: boolean;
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
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} folder ${node.name}`}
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
            <div className="px-2 py-1 text-xs text-[var(--color-text-secondary)]">Loading folder contents...</div>
          </div>
        ) : null}

        {isExpanded && node.children && node.children.length > 0 ? (
          <div className="ml-4 border-l border-[var(--color-border-default)] pl-2" role="group" aria-label={`Contents of ${node.name}`}>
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
    <button
      type="button"
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-[var(--color-bg-muted)] ${isActive ? 'bg-[var(--color-bg-muted)] text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)]'}`}
      style={{ paddingLeft: `${depth * 14 + 26}px` }}
      title={node.path}
      onClick={() => onOpenFile(node)}
    >
      <MdInsertDriveFile className="h-4 w-4 shrink-0 text-sky-500" aria-hidden />
      <span className="truncate">{node.name}</span>
    </button>
  );
};

interface OpenTabBarProps {
  openFiles: OpenFileTab[];
  activePath: string | null;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
}

const OpenTabBar: React.FC<OpenTabBarProps> = ({ openFiles, activePath, onSelectTab, onCloseTab }) => {
  if (openFiles.length === 0) {
    return (
      <div className="flex items-center border-b border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
        No file open
      </div>
    );
  }

  return (
    <div className="flex items-center overflow-x-auto border-b border-[var(--color-border-default)] bg-[var(--color-bg-muted)]" role="tablist" aria-label="Open files">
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
              <span className="text-emerald-400" aria-label="Unsaved changes">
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
              aria-label={`Close ${file.name}`}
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

const verifyDirectoryPermission = async (handle: FileSystemDirectoryHandle): Promise<boolean> => {
  const typedHandle = handle as FileSystemDirectoryHandle & {
    queryPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  };

  const readOptions = { mode: 'read' as const };
  if ((await typedHandle.queryPermission?.(readOptions)) === 'granted') return true;
  if ((await typedHandle.requestPermission?.(readOptions)) === 'granted') return true;
  return false;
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
  canvas,
  className = '',
  showStats = true,
  onClose,
}) => {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const canUseDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
  const directoryHandleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const [hasDirectoryHandle, setHasDirectoryHandle] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderTree, setFolderTree] = useState<LocalFolderTreeNode[]>([]);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [loadingDirectoryPath, setLoadingDirectoryPath] = useState<string | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [openFiles, setOpenFiles] = useState<Record<string, OpenFileTab>>({});
  const [activePath, setActivePath] = useState<string | null>(null);
  const [isLoadingTree, setIsLoadingTree] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [statusText, setStatusText] = useState('Choose a folder to begin');

  const hasFolder = folderTree.length > 0;
  const activeFile = activePath ? openFiles[activePath] : null;
  const openFileTabs = useMemo(() => Object.values(openFiles), [openFiles]);
  const { mode } = useTheme();

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  const handleOpenFolder = async () => {
    if (canUseDirectoryPicker) {
      await openFolderWithDirectoryPicker();
      return;
    }
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.click();
  };

  const loadDirectoryTree = async (dirHandle: FileSystemDirectoryHandle, options?: { preserveOpenFiles?: boolean }) => {
    setIsLoadingTree(true);
    setStatusText('Loading folder structure...');
    try {
      const tree = await buildLocalFolderTreeFromDirectoryHandle(dirHandle);
      directoryHandleRef.current = dirHandle;
      setHasDirectoryHandle(true);
      setFolderName(tree.rootName);
      setFolderTree(tree.nodes);
      setExpandedPaths(collectTopLevelDirectoryPaths(tree.nodes));
      setFileCount(tree.fileCount);
      if (!options?.preserveOpenFiles) {
        setOpenFiles({});
        setActivePath(null);
      }
      setStatusText(`Opened ${tree.rootName}`);
    } finally {
      setIsLoadingTree(false);
    }
  };

  const openFolderWithDirectoryPicker = async () => {
    if (!canUseDirectoryPicker) return;
    const pickerWindow = window as unknown as {
      showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
    };
    const handle = await pickerWindow.showDirectoryPicker();
    const permitted = await verifyDirectoryPermission(handle);
    if (!permitted) {
      setStatusText('Permission denied for selected folder');
      return;
    }
    directoryHandleRef.current = handle;
    await loadDirectoryTree(handle);
  };

  const loadChildrenForDirectory = async (directoryNode: LocalFolderTreeNode) => {
    if (directoryNode.type !== 'directory' || !directoryNode.directoryHandle || directoryNode.children) {
      return;
    }

    setLoadingDirectoryPath(directoryNode.path);
    setStatusText(`Loading ${directoryNode.name}...`);
    try {
      const subtree = await buildLocalFolderTreeFromDirectoryHandle(
        directoryNode.directoryHandle,
        directoryNode.path
      );

      setFolderTree((current) =>
        replaceTreeNode(current, directoryNode.path, (node) => ({
          ...node,
          children: subtree.nodes,
        }))
      );
      setStatusText(`Loaded ${directoryNode.name}`);
    } catch (error) {
      console.error('Failed to load folder subtree', error);
      setStatusText(`Unable to load ${directoryNode.name}`);
    } finally {
      setLoadingDirectoryPath(null);
    }
  };

  const saveActiveFile = async () => {
    if (!activeFile || !activeFile.handle) return;
    const fileHandle = activeFile.handle as FileSystemFileHandle & {
      queryPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
      requestPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
      createWritable: () => Promise<FileSystemWritableFileStream>;
    };
    const permitted = await verifyFilePermission(fileHandle);
    if (!permitted) {
      setStatusText(`Permission denied for ${activeFile.name}`);
      return;
    }
    const writable = await fileHandle.createWritable();
    await writable.write(activeFile.content);
    await writable.close();
    setOpenFiles((prev) => ({
      ...prev,
      [activeFile.path]: {
        ...prev[activeFile.path],
        savedContent: activeFile.content,
        isDirty: false,
      },
    }));
    setStatusText(`Saved ${activeFile.name}`);
  };

  const openFile = async (node: LocalFolderTreeNode) => {
    if (node.type !== 'file' || (!node.file && !node.handle)) return;

    const existing = openFiles[node.path];
    if (existing) {
      setActivePath(node.path);
      return;
    }

    setIsLoadingFile(true);
    setStatusText(`Opening ${node.name}...`);
    try {
      if (node.handle) {
        const permitted = await verifyFilePermission(node.handle);
        if (!permitted) {
          setStatusText(`Permission denied for ${node.name}`);
          return;
        }
      }
      const file = node.handle ? await node.handle.getFile() : node.file!;
      const content = await file.text();
      const nextTab: OpenFileTab = {
        path: node.path,
        name: node.name,
        language: getMonacoLanguage(node.name),
        content,
        savedContent: content,
        file,
        handle: node.handle,
        isDirty: false,
      };

      setOpenFiles((prev) => ({ ...prev, [node.path]: nextTab }));
      setActivePath(node.path);
      setStatusText(`Opened ${node.name}`);
    } catch (error) {
      console.error('Failed to open file', error);
      setStatusText(`Unable to open ${node.name}`);
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleFolderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const tree = buildLocalFolderTree(files);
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

  const stats = useMemo(
    () => [
      { label: 'Engine', value: canvas ? 'Ready' : '—' },
      { label: 'Nodes', value: canvas?.nodes.length ?? 0 },
      { label: 'Files', value: fileCount },
    ],
    [canvas, fileCount]
  );

  return (
    <div className={`flex h-full min-h-0 overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-bg-canvas shadow-sm ${className}`.trim()}>
      <input ref={folderInputRef} type="file" multiple className="hidden" onChange={handleFolderChange} />

      <div className="flex h-full min-h-0 w-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">Monaco folder explorer</h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {statusText}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] px-3 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]"
              >
                Close
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleOpenFolder()}
              className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <MdFolderOpen className="h-4 w-4" aria-hidden />
              Open local folder
            </button>
            <button
              type="button"
              onClick={() => void saveActiveFile()}
              disabled={!activeFile?.handle || !activeFile?.isDirty || isLoadingFile}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] px-3 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[320px] min-w-[280px] max-w-[380px] shrink-0 flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-default)]">
            <div className="border-b border-[var(--color-border-default)] px-4 py-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">Explorer</div>
              <div className="mt-1 truncate text-sm font-medium text-[var(--color-text-primary)]">
                {hasFolder ? folderName : 'No folder selected'}
              </div>
              <div className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {hasFolder ? `${fileCount} file${fileCount === 1 ? '' : 's'}` : 'Choose a folder to continue'}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-2">
              {isLoadingTree ? (
                <div className="rounded-lg border border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-muted)] p-4 text-sm text-[var(--color-text-secondary)]">
                  Loading folder structure...
                </div>
              ) : !hasFolder ? (
                <div className="rounded-lg border border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-muted)] p-4 text-sm text-[var(--color-text-secondary)]">
                  Use the button above to open a local folder and render the full project structure here.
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

              {showStats ? null : null}
            </div>
          </aside>

          <section className="min-w-0 flex-1 bg-[var(--color-bg-muted)]/30">
            <div className="flex h-full min-h-0 flex-col">
              <OpenTabBar
                openFiles={openFileTabs}
                activePath={activePath}
                onSelectTab={setActivePath}
                onCloseTab={closeTab}
              />

              {!activeFile ? (
                <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[var(--color-text-secondary)]">
                  <div>
                    <div className="text-base font-medium text-[var(--color-text-primary)]">Open a file to edit it in Monaco</div>
                    <p className="mt-2 text-sm">Select any file from the tree to load it into the editor.</p>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="truncate">{activeFile.path}</span>
                    <span>{activeFile.language}</span>
                  </div>
                  <div className="relative min-h-0 flex-1">
                    {isLoadingFile ? (
                      <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg-default)]/80 text-[var(--color-text-primary)]">
                        Opening file...
                      </div>
                    ) : null}
                    <Editor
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
                      }}
                    />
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
