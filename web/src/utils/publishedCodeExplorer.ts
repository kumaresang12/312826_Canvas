import { IGNORED_DIRS, IGNORED_FILES, type LocalFolderTreeNode, type LocalFolderTreeResult } from './localFolderTree';

export interface PublishedCodeTreeFileRecord {
  path: string;
  language: string | null;
  type: 'folder' | 'file';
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

const shouldIgnorePublishedCodePath = (segments: string[]): boolean =>
  segments.some((segment, index) =>
    index < segments.length - 1 ? IGNORED_DIRS.has(segment) : IGNORED_FILES.has(segment)
  );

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

  const rootFolder = normalizedFiles.find((file) => file.type === 'folder') ?? normalizedFiles[0];
  const rootPath = rootFolder ? rootFolder.path.replace(/\/+$/, '') : '';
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
    if (segments.length === 0 || shouldIgnorePublishedCodePath(segments)) {
      continue;
    }

    let currentNodes = nodes;
    let currentPath = '';

    segments.forEach((segment, index) => {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const isLeaf = index === segments.length - 1;

      if (isLeaf && record.type === 'file') {
        currentNodes.push({
          type: 'file',
          name: segment,
          path: currentPath,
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
          children: [],
        };
        currentNodes.push(directoryNode);
      }
      if (!directoryNode.children) {
        directoryNode.children = [];
      }
      currentNodes = directoryNode.children;
    });
  }

  return {
    rootName,
    nodes: sortPublishedCodeTreeNodes(nodes),
    fileCount,
  };
};
