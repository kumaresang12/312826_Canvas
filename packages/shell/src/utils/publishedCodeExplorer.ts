import type { LocalFolderTreeNode, LocalFolderTreeResult } from './localFolderTree';

export interface PublishedCodeTreeFileRecord {
  path: string;
  language: string | null;
  type: 'folder' | 'file' | 'tree' | 'blob';
}

export interface PublishedCodeTreeResponse {
  files: PublishedCodeTreeFileRecord[];
}

export interface PublishedCodeFileContentResponse {
  path: string;
  content: string;
  language: string | null;
}

const stripSurroundingQuotes = (value: string): string => {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
};

export const normalizePublishedCodePath = (value: string): string => stripSurroundingQuotes(value).replace(/\\/g, '/');

const isPublishedCodeFolder = (type: PublishedCodeTreeFileRecord['type']): boolean =>
  type === 'folder' || type === 'tree';

const isPublishedCodeFile = (type: PublishedCodeTreeFileRecord['type']): boolean =>
  type === 'file' || type === 'blob';

const sortPublishedCodeTreeNodes = (nodes: LocalFolderTreeNode[]): LocalFolderTreeNode[] =>
  [...nodes]
    .sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'directory' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    })
    .map((node) =>
      node.type === 'directory' && node.children
        ? { ...node, children: sortPublishedCodeTreeNodes(node.children) }
        : node
    );

export const buildPublishedCodeTree = (files: PublishedCodeTreeFileRecord[]): LocalFolderTreeResult => {
  const normalizedFiles = files
    .map((file) => ({
      ...file,
      path: normalizePublishedCodePath(file.path),
    }))
    .filter((file) => Boolean(file.path));

  const rootFolder = normalizedFiles.find((file) => isPublishedCodeFolder(file.type)) ?? normalizedFiles[0];
  const rootPath = rootFolder && isPublishedCodeFolder(rootFolder.type) ? rootFolder.path.replace(/\/+$/, '') : '';
  const rootName = rootPath.split('/').filter(Boolean).slice(-1)[0] || 'Published code';
  const nodes: LocalFolderTreeNode[] = [];
  let fileCount = 0;

  for (const record of normalizedFiles) {
    const relativePath = rootPath
      ? record.path === rootPath
        ? ''
        : record.path.startsWith(`${rootPath}/`)
          ? record.path.slice(rootPath.length + 1)
          : record.path.replace(/^\/+/, '')
      : record.path.replace(/^\/+/, '');

    if (!relativePath) continue;

    const segments = relativePath.split('/').filter(Boolean);
    if (segments.length === 0) {
      continue;
    }

    const sourceSegments = record.path.split('/').filter(Boolean);
    const sourceOffset = Math.max(0, sourceSegments.length - segments.length);

    let currentNodes = nodes;
    let currentPath = '';

    segments.forEach((segment, index) => {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const publishedPath = `/${sourceSegments.slice(0, sourceOffset + index + 1).join('/')}`;
      const isLeaf = index === segments.length - 1;

      if (isLeaf && isPublishedCodeFile(record.type)) {
        currentNodes.push({
          type: 'file',
          name: segment,
          path: currentPath,
          publishedPath,
        });
        fileCount += 1;
        return;
      }

      let directoryNode = currentNodes.find(
        (node) => node.type === 'directory' && node.name === segment
      );
      if (!directoryNode) {
        directoryNode = {
          type: 'directory',
          name: segment,
          path: currentPath,
          publishedPath,
          children: [],
        };
        currentNodes.push(directoryNode);
      }
      if (!directoryNode.children) {
        directoryNode.children = [];
      }
      directoryNode.publishedPath = publishedPath;
      currentNodes = directoryNode.children;
    });
  }

  return {
    rootName,
    nodes: sortPublishedCodeTreeNodes(nodes),
    fileCount,
  };
};

export const wrapPublishedCodeTreeUnderTopLevelDirectory = (
  tree: LocalFolderTreeResult,
): LocalFolderTreeResult => {
  if (tree.nodes.length === 0) {
    return tree;
  }

  const rootIndex = tree.nodes.findIndex((node) => node.type === 'directory');
  if (rootIndex < 0) {
    return tree;
  }

  const rootNode = tree.nodes[rootIndex];
  const wrappedChildren = [
    ...(rootNode.children ?? []),
    ...tree.nodes.filter((_, index) => index !== rootIndex),
  ];

  return {
    rootName: rootNode.name,
    fileCount: tree.fileCount,
    nodes: [
      {
        ...rootNode,
        path: rootNode.name,
        children: wrappedChildren,
      },
    ],
  };
};
