export interface LocalFolderTreeNode {
  type: 'directory' | 'file';
  name: string;
  path: string;
  children?: LocalFolderTreeNode[];
  file?: File;
  handle?: FileSystemFileHandle;
  directoryHandle?: FileSystemDirectoryHandle;
}

export interface LocalFolderTreeResult {
  rootName: string;
  nodes: LocalFolderTreeNode[];
  fileCount: number;
}

export const IGNORED_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', 'build']);
export const IGNORED_FILES = new Set(['.DS_Store']);

const getRelativePath = (file: File): string => {
  const relativePath = file.webkitRelativePath?.trim();
  if (relativePath) return relativePath.replace(/\\/g, '/');
  return file.name;
};

const ensureDirectoryNode = (
  nodes: LocalFolderTreeNode[],
  name: string,
  path: string
): LocalFolderTreeNode => {
  const existing = nodes.find((node) => node.type === 'directory' && node.name === name);
  if (existing) return existing;

  const created: LocalFolderTreeNode = {
    type: 'directory',
    name,
    path,
    children: [],
  };
  nodes.push(created);
  return created;
};

const sortTreeNodes = (nodes: LocalFolderTreeNode[]): LocalFolderTreeNode[] => {
  const sorted = [...nodes].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'directory' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return sorted.map((node) =>
    node.type === 'directory' && node.children
      ? { ...node, children: sortTreeNodes(node.children) }
      : node
  );
};

export const buildLocalFolderTree = (files: ArrayLike<File> | File[]): LocalFolderTreeResult => {
  const fileList = Array.from(files);

  if (fileList.length === 0) {
    return { rootName: 'Selected folder', nodes: [], fileCount: 0 };
  }

  const firstPath = getRelativePath(fileList[0]);
  const rootName = firstPath.split('/').filter(Boolean)[0] || 'Selected folder';
  const rootNodes: LocalFolderTreeNode[] = [];

  for (const file of fileList) {
    const relativePath = getRelativePath(file);
    const segments = relativePath.split('/').filter(Boolean);
    if (segments.length === 0) continue;
    if (segments.some((segment, index) => (index < segments.length - 1 ? IGNORED_DIRS.has(segment) : IGNORED_FILES.has(segment)))) {
      continue;
    }

    let currentNodes = rootNodes;
    let currentPath = '';

    segments.forEach((segment, index) => {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const isLeaf = index === segments.length - 1;

      if (isLeaf) {
        currentNodes.push({
          type: 'file',
          name: segment,
          path: currentPath,
          file,
        });
        return;
      }

      const directoryNode = ensureDirectoryNode(currentNodes, segment, currentPath);
      if (!directoryNode.children) {
        directoryNode.children = [];
      }
      currentNodes = directoryNode.children;
    });
  }

  return {
    rootName,
    nodes: sortTreeNodes(rootNodes),
    fileCount: fileList.length,
  };
};

export const buildLocalFolderTreeFromDirectoryHandle = async (
  dirHandle: FileSystemDirectoryHandle,
  currentPath = ''
): Promise<LocalFolderTreeResult> => {
  const children: LocalFolderTreeNode[] = [];
  let fileCount = 0;

  const directoryEntries = dirHandle as unknown as {
    entries: () => AsyncIterable<[string, FileSystemHandle]>;
  };

  for await (const [, handle] of directoryEntries.entries()) {
    const name = handle.name;
    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name)) continue;
      const directoryHandle = handle as FileSystemDirectoryHandle;
      const fullPath = currentPath ? `${currentPath}/${name}` : name;
      const subtree = await buildLocalFolderTreeFromDirectoryHandle(directoryHandle, fullPath);
      fileCount += subtree.fileCount;
      children.push({
        type: 'directory',
        name,
        path: fullPath,
        directoryHandle,
        children: subtree.nodes,
      });
    } else {
      if (IGNORED_FILES.has(name)) continue;
      const fileHandle = handle as FileSystemFileHandle;
      const fullPath = currentPath ? `${currentPath}/${name}` : name;
      fileCount += 1;
      children.push({
        type: 'file',
        name,
        path: fullPath,
        handle: fileHandle,
      });
    }
  }

  children.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return {
    rootName: currentPath.split('/').filter(Boolean)[0] || dirHandle.name || 'Selected folder',
    nodes: children,
    fileCount,
  };
};

export const buildShallowLocalFolderTreeFromDirectoryHandle = async (
  dirHandle: FileSystemDirectoryHandle,
  currentPath = ''
): Promise<LocalFolderTreeResult> => {
  const children: LocalFolderTreeNode[] = [];
  let fileCount = 0;

  const directoryEntries = dirHandle as unknown as {
    entries: () => AsyncIterable<[string, FileSystemHandle]>;
  };

  for await (const [, handle] of directoryEntries.entries()) {
    const name = handle.name;
    const fullPath = currentPath ? `${currentPath}/${name}` : name;

    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name)) continue;
      children.push({
        type: 'directory',
        name,
        path: fullPath,
        directoryHandle: handle as FileSystemDirectoryHandle,
      });
    } else {
      if (IGNORED_FILES.has(name)) continue;
      fileCount += 1;
      children.push({
        type: 'file',
        name,
        path: fullPath,
        handle: handle as FileSystemFileHandle,
      });
    }
  }

  children.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return {
    rootName: currentPath.split('/').filter(Boolean)[0] || dirHandle.name || 'Selected folder',
    nodes: children,
    fileCount,
  };
};

export const collectDirectoryPaths = (nodes: LocalFolderTreeNode[]): Set<string> => {
  const paths = new Set<string>();

  const walk = (items: LocalFolderTreeNode[]): void => {
    for (const item of items) {
      if (item.type === 'directory') {
        paths.add(item.path);
        if (item.children) {
          walk(item.children);
        }
      }
    }
  };

  walk(nodes);
  return paths;
};

export const collectTopLevelDirectoryPaths = (nodes: LocalFolderTreeNode[]): Set<string> =>
  new Set(nodes.filter((node) => node.type === 'directory').map((node) => node.path));
