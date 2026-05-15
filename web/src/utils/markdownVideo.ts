import { getRenderableVideoSource } from "../mcp/components/McpVideoRenderer";

export type MarkdownNode = {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: {
    href?: unknown;
  };
  children?: MarkdownNode[];
};

export const getTextContent = (nodes: MarkdownNode[] | undefined): string => {
  if (!nodes || nodes.length === 0) return "";

  return nodes
    .map((child) => {
      if (typeof child.value === "string") return child.value;
      return getTextContent(child.children);
    })
    .join("");
};

export const getNodeTextContent = (node: MarkdownNode | undefined): string => {
  if (!node) return "";
  if (typeof node.value === "string") return node.value;
  return getTextContent(node.children);
};

const getMeaningfulChildren = (
  node: MarkdownNode | undefined,
): MarkdownNode[] => {
  if (!node?.children?.length) return [];

  return node.children.filter((child) => {
    if (child.type !== "text") return true;
    return (child.value ?? "").trim().length > 0;
  });
};

const getStandaloneVideoLinkNode = (
  node: MarkdownNode | undefined,
): MarkdownNode | null => {
  const meaningfulChildren = getMeaningfulChildren(node);

  if (meaningfulChildren.length !== 1) {
    return null;
  }

  const child = meaningfulChildren[0];
  if (child.tagName === "a") {
    return child;
  }

  if (child.tagName === "p") {
    return getStandaloneVideoLinkNode(child);
  }

  return null;
};

export const getStandaloneVideoItem = (node: MarkdownNode | undefined) => {
  const linkNode = getStandaloneVideoLinkNode(node);
  if (!linkNode) return null;

  const href =
    typeof linkNode.properties?.href === "string"
      ? linkNode.properties.href
      : null;

  if (linkNode.tagName !== "a" || !href || !getRenderableVideoSource(href)) {
    return null;
  }

  const heading = getTextContent(linkNode.children).trim();
  return {
    url: href,
    heading: heading && heading !== href ? heading : undefined,
  };
};
