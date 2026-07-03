export type DeliverablesHost = "none" | "journey-tab" | "canvas-overlay";

export function deriveDeliverablesHost(ctx: {
  journeyRunStarted: boolean;
  contentPanelOnly: boolean;
  previewPublishedCodeSource: string | null;
}): DeliverablesHost {
  if (!ctx.journeyRunStarted) {
    return "none";
  }

  if (ctx.contentPanelOnly && !ctx.previewPublishedCodeSource) {
    return "canvas-overlay";
  }

  return "journey-tab";
}
