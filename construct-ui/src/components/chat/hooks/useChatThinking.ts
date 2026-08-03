import { useCallback, useEffect, useRef, useState } from 'react';

interface UseChatThinkingOptions {
  chatSessionId?: string;
  activeStreams?: number;
}

interface UseChatThinkingReturn {
  isThinking: boolean;
  isDocExportThinking: boolean;
  thinkingText: string;
  isPaused: boolean;
}

/**
 * Drives the thinking/loading indicator from three event channels:
 *
 * 1. `assistant-thinking-start/stop` — tool invocations (generate_ppt, word).
 * 2. `llm-system-event` with `event=agent_activity` — journey execution steps.
 * 3. `llm-system-event` with `journey_run_paused/resumed/completed/failed`.
 *
 * Falls back to `activeStreams > 0` for simple stream-based thinking.
 */
export function useChatThinking({
  chatSessionId,
  activeStreams = 0,
}: UseChatThinkingOptions): UseChatThinkingReturn {
  const [isThinkingFromTools, setIsThinkingFromTools] = useState(false);
  const [isDocExportThinking, setIsDocExportThinking] = useState(false);
  const [thinkingText, setThinkingText] = useState('Thinking…');
  const [isPaused, setIsPaused] = useState(false);
  const lastExecutingLabelRef = useRef('Thinking…');

  const isChatActive = useCallback(
    (detail: { chatSessionId?: string }) =>
      !detail.chatSessionId || detail.chatSessionId === chatSessionId,
    [chatSessionId],
  );

  // assistant-thinking-start / stop
  useEffect(() => {
    const onStart = (e: Event) => {
      const detail = (e as CustomEvent<{ chatSessionId?: string; toolName?: string }>).detail;
      if (!isChatActive(detail)) return;
      const isDocExport =
        detail.toolName === 'generate_ppt' || detail.toolName === 'generate_word';
      setIsThinkingFromTools(true);
      setIsDocExportThinking(isDocExport);
      if (!isDocExport) setThinkingText('Thinking…');
    };
    const onStop = (e: Event) => {
      const detail = (e as CustomEvent<{ chatSessionId?: string }>).detail;
      if (!isChatActive(detail)) return;
      setIsThinkingFromTools(false);
      setIsDocExportThinking(false);
    };

    window.addEventListener('assistant-thinking-start', onStart);
    window.addEventListener('assistant-thinking-stop', onStop);
    return () => {
      window.removeEventListener('assistant-thinking-start', onStart);
      window.removeEventListener('assistant-thinking-stop', onStop);
    };
  }, [isChatActive]);

  // llm-system-event
  useEffect(() => {
    const onSystemEvent = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!isChatActive(detail as { chatSessionId?: string })) return;

      const evtType = detail.event as string | undefined;

      if (evtType === 'agent_activity') {
        const status = detail.eventStatus as string | undefined;
        const msg = detail.message as string | undefined;
        if (status === 'thinking' || !status) {
          const label = msg ? `Executing: ${msg}` : 'Executing…';
          lastExecutingLabelRef.current = label;
          setThinkingText(label);
          setIsPaused(false);
        }
      }

      if (evtType === 'journey_run_paused') {
        setIsPaused(true);
        setThinkingText('Paused — waiting for input…');
      }
      if (evtType === 'journey_run_resumed') {
        setIsPaused(false);
        setThinkingText(lastExecutingLabelRef.current);
      }
      if (evtType === 'journey_run_completed' || evtType === 'journey_run_failed') {
        setIsPaused(false);
        setThinkingText('Thinking…');
        lastExecutingLabelRef.current = 'Thinking…';
      }
    };

    window.addEventListener('llm-system-event', onSystemEvent);
    return () => window.removeEventListener('llm-system-event', onSystemEvent);
  }, [isChatActive]);

  const isThinking = isThinkingFromTools || activeStreams > 0;

  return { isThinking, isDocExportThinking, thinkingText, isPaused };
}
