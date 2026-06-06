export const mermaidRegex = /```mermaid\s*([\s\S]*?)```/g;
const backendMermaidHeaderRegex = /^(\s*)(?:-\s+)?\*\*Mermaid:\*\*\s*(.*)$/;

export type MarkdownSegment =
  | { type: 'markdown'; content: string }
  | { type: 'mermaid'; content: string };

function normalizeBackendMermaidSections(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const normalized: string[] = [];

  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const headerMatch = backendMermaidHeaderRegex.exec(line);

    if (!headerMatch) {
      normalized.push(line);
      i += 1;
      continue;
    }

    const baseIndentLength = headerMatch[1].length;
    const firstLine = headerMatch[2]?.trimEnd() ?? '';
    const chartLines: string[] = [];

    if (firstLine.trim().length > 0) {
      chartLines.push(firstLine.trim());
    }

    i += 1;
    while (i < lines.length) {
      const nextLine = lines[i];
      const nextTrimmed = nextLine.trim();

      if (!nextTrimmed) {
        chartLines.push('');
        i += 1;
        continue;
      }

      const nextIndentLength = nextLine.match(/^\s*/)?.[0].length ?? 0;
      if (nextIndentLength <= baseIndentLength) {
        break;
      }

      chartLines.push(nextLine.trimEnd());
      i += 1;
    }

    while (chartLines.length > 0 && chartLines[chartLines.length - 1] === '') {
      chartLines.pop();
    }

    if (chartLines.length === 0) {
      normalized.push(line);
      continue;
    }

    normalized.push('```mermaid');
    normalized.push(...chartLines);
    normalized.push('```');
  }

  return normalized.join('\n');
}

export function splitMarkdownByMermaid(markdown: string): MarkdownSegment[] {
  const content = typeof markdown === 'string' ? markdown : '';
  if (!content) {
    return [];
  }

  const normalizedContent = normalizeBackendMermaidSections(content);

  mermaidRegex.lastIndex = 0;

  const segments: MarkdownSegment[] = [];
  let lastIndex = 0;
  let match = mermaidRegex.exec(normalizedContent);

  while (match) {
    const [fullMatch, mermaidBlock = ''] = match;
    const startIndex = match.index;

    if (startIndex > lastIndex) {
      const markdownBefore = normalizedContent.slice(lastIndex, startIndex);
      if (markdownBefore.length > 0) {
        segments.push({ type: 'markdown', content: markdownBefore });
      }
    }

    segments.push({ type: 'mermaid', content: mermaidBlock.trim() });
    lastIndex = startIndex + fullMatch.length;
    match = mermaidRegex.exec(normalizedContent);
  }

  if (lastIndex < normalizedContent.length) {
    segments.push({ type: 'markdown', content: normalizedContent.slice(lastIndex) });
  }

  return segments;
}
