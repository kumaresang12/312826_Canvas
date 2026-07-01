import type {
  VisualizationApiResponse,
  VisualizationListApiResponse,
} from "../api/session-api";
import { getMarkdownFromVisualizationResponse } from "../utils/getMarkdownFromVisualizationResponse";
import { normalizeVisualizationType } from "./normalizeVisualizationType";

export type VisualizationProfile = "journey" | "ams" | "markdown" | "html";

export type ResolvedStepVisualization = {
  primary: VisualizationApiResponse | null;
  markdown: VisualizationApiResponse | null;
  sourceCode: VisualizationApiResponse | null;
  appUrl: VisualizationApiResponse | null;
  html: VisualizationApiResponse | null;
  mcpTicketDetails: VisualizationApiResponse | null;
  hasContent: boolean;
};

function findByType(
  vizList: VisualizationApiResponse[],
  type: string,
): VisualizationApiResponse | null {
  return (
    vizList.find(
      (v) => normalizeVisualizationType(v?.visualization_type) === type,
    ) ?? null
  );
}

function findAppUrlOrHtml(
  vizList: VisualizationApiResponse[],
): VisualizationApiResponse | null {
  return (
    vizList.find((v) => {
      const t = normalizeVisualizationType(v?.visualization_type);
      return t === "app-url" || t === "html";
    }) ?? null
  );
}

function hasRenderableContent(
  viz: VisualizationApiResponse | null,
  profile: VisualizationProfile,
): boolean {
  if (!viz) return false;

  const type = normalizeVisualizationType(viz.visualization_type);
  if (type === "amsticketdetails") {
    return true;
  }

  if (profile === "html") {
    return getHtmlFromVisualizationResponse(viz) != null;
  }

  const content = getMarkdownFromVisualizationResponse(viz);
  return content.trim().length > 0;
}

/** Extract HTML from visualization API response (data or raw_output). */
export function getHtmlFromVisualizationResponse(
  response: VisualizationApiResponse | null | undefined,
): string | null {
  if (!response || typeof response !== "object") {
    return null;
  }
  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;

  const fromData =
    (data?.visualization_output as string) ??
    (data?.html as string) ??
    (data?.content as string) ??
    (data?.output as string);
  if (typeof fromData === "string" && fromData.length > 0) {
    return fromData;
  }

  const result = raw?.result as Record<string, unknown> | undefined;
  const fromRaw =
    (raw?.visualization_output as string) ??
    (raw?.html as string) ??
    (raw?.content as string) ??
    (raw?.output as string) ??
    (raw?.step_output as string) ??
    (result?.output as string);
  if (typeof fromRaw === "string" && fromRaw.length > 0) {
    return fromRaw;
  }

  const fromRoot =
    (response as Record<string, unknown>)?.visualization_output ??
    (response as Record<string, unknown>)?.html ??
    (response as Record<string, unknown>)?.content;
  if (typeof fromRoot === "string" && fromRoot.length > 0) {
    return fromRoot;
  }

  return null;
}

export function resolveStepVisualization(
  list: VisualizationListApiResponse,
  profile: VisualizationProfile,
): ResolvedStepVisualization {
  const vizList = list.visualizations ?? [];

  const markdown = findByType(vizList, "markdown");
  const sourceCode = findByType(vizList, "source-code");
  const appUrl = findByType(vizList, "app-url");
  const htmlViz =
    findByType(vizList, "html") ?? findAppUrlOrHtml(vizList);
  const mcpTicketDetails = findByType(vizList, "amsticketdetails");
  const otherViz = findAppUrlOrHtml(vizList);

  let primary: VisualizationApiResponse | null = null;

  if (profile === "ams") {
    const fallbackViz = vizList.length > 0 ? vizList[0] : null;
    primary =
      mcpTicketDetails ??
      markdown ??
      sourceCode ??
      otherViz ??
      fallbackViz;
  } else if (profile === "html") {
    primary = htmlViz ?? findByType(vizList, "html") ?? markdown;
  } else if (profile === "markdown") {
    primary = markdown ?? htmlViz;
  } else {
    // journey profile: reverse-eng shows markdown; forward-eng shows source-code/app-url
    if (markdown && sourceCode) {
      primary = markdown;
    } else {
      primary = sourceCode ?? otherViz ?? markdown;
    }
  }

  const hasContent =
    hasRenderableContent(primary, profile) ||
    (profile === "journey" &&
      markdown != null &&
      sourceCode != null &&
      hasRenderableContent(markdown, profile));

  return {
    primary,
    markdown,
    sourceCode,
    appUrl: appUrl ?? (normalizeVisualizationType(htmlViz?.visualization_type) === "app-url" ? htmlViz : null),
    html: htmlViz,
    mcpTicketDetails,
    hasContent,
  };
}

export function isVisualizationNotFoundMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return (
    normalized.includes("visualizations not found") ||
    normalized.includes("not found for the given step_id") ||
    normalized.includes("no markdown visualization") ||
    normalized.includes("no html visualization")
  );
}
