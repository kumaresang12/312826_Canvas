import type { VisualizationApiResponse } from '../api/session-api';

/**
 * Resolve markdown text from a visualization API response.
 *
 * Matches the original FullScreenMarkdownPreview extraction order and fallbacks.
 * The only intentional behavior change: when a user save clears the deliverable,
 * both `data.visualization_output` and `data.content` are empty strings — in that
 * case we honor the empty value instead of falling back to legacy `raw_output`.
 */
export function getMarkdownFromVisualizationResponse(
  response: VisualizationApiResponse | null | undefined,
): string {
  if (!response || typeof response !== 'object') return '';

  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;

  const fromData =
    (data?.visualization_output as string) ??
    (data?.markdown as string) ??
    (data?.content as string) ??
    (data?.output as string);
  if (typeof fromData === 'string' && fromData.length > 0) return fromData;

  if (
    typeof fromData === 'string' &&
    fromData.length === 0 &&
    data &&
    typeof data.visualization_output === 'string' &&
    typeof data.content === 'string' &&
    data.visualization_output === data.content
  ) {
    return fromData;
  }

  const result = raw?.result as Record<string, unknown> | undefined;
  const fromRaw =
    (raw?.visualization_output as string) ??
    (raw?.markdown as string) ??
    (raw?.content as string) ??
    (raw?.output as string) ??
    (raw?.step_output as string) ??
    (result?.output as string);
  if (typeof fromRaw === 'string' && fromRaw.length > 0) return fromRaw;

  const fromRoot =
    (response as Record<string, unknown>)?.visualization_output ??
    (response as Record<string, unknown>)?.markdown ??
    (response as Record<string, unknown>)?.content;
  if (typeof fromRoot === 'string' && fromRoot.length > 0) return fromRoot;

  return '';
}
