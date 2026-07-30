import './AskAiCanvas.css';
import type { FC } from 'react';
import type { StreamFrame } from './wrapper/streamFrame';
import { ASK_AI_WRAPPERS, type AskAiKindRenderer } from './wrapper/registry';

export {
  routeAskAiSurface,
  isAskAiCanvasKind,
  ASK_AI_CANVAS_UI_KINDS,
} from './ask-ai/routeAskAiStream';
export type { AskAiSurface, AskAiStreamInput } from './ask-ai/routeAskAiStream';

/** Stitches streamed mcp-ui frames by looking up each `uiKind` in the wrapper map. */
export const AskAiCanvas: FC<{
  frames: StreamFrame[];
  title?: string | null;
  status?: string | null;
  /** Host-only kinds (e.g. videoRenderer). */
  extras?: Partial<Record<string, AskAiKindRenderer>>;
}> = ({ frames, title, status, extras }) => {
  const list = Array.isArray(frames) ? frames : [];
  const hasMarkdownFrame = list.some((f) => f.uiKind === 'mdRenderer');

  if (list.length === 0) {
    return (
      <div className="ask-ai-canvas ask-ai-canvas--empty">
        {status ? `${status}…` : 'Waiting for Ask AI content…'}
      </div>
    );
  }

  return (
    <div className="ask-ai-canvas">
      <article className="ask-ai-canvas__compose" data-ask-ai-composition="root">
        {title && !hasMarkdownFrame ? (
          <header className="ask-ai-canvas__header">
            <p className="ask-ai-canvas__eyebrow">Ask AI</p>
            <h2 className="ask-ai-canvas__title">{title}</h2>
          </header>
        ) : null}
        {list.map((frame, index) => {
          const kind = typeof frame.uiKind === 'string' ? frame.uiKind : '';
          const Component = kind ? (extras?.[kind] ?? ASK_AI_WRAPPERS[kind]) : null;
          if (!Component) return null;
          return (
            <div
              key={`${kind}-${index}`}
              className="ask-ai-canvas__block"
              data-ask-ai-kind={kind}
            >
              <Component frame={frame} />
            </div>
          );
        })}
      </article>
    </div>
  );
};

export default AskAiCanvas;
