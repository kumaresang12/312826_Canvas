/**
 * ChatStreamPanel — minimal event-log "chat" surface for the L1 spike.
 *
 * Marcelo's full Chat Panel (Figma 829:92148 → "Chat Panel") has user/agent
 * bubbles, a Chat Brief Status component, context chips, and an input field
 * with attachments. L1 just needs to prove the event stream is consumable —
 * so this is intentionally an event log, not a chat. The hand-rolled
 * components/brief/ChatPanel.tsx on the feat/RIAI-4425 branch is the real
 * one; this is a thin smoke-test surface.
 */

import type { AGUIEventLogEntry } from './types';

interface ChatStreamPanelProps {
  events: AGUIEventLogEntry[];
  isRunning: boolean;
  onSubmit: (prompt: string) => void;
}

const TYPE_COLOR: Record<string, string> = {
  RUN_STARTED: 'text-sky-600 bg-sky-50',
  STATE_SNAPSHOT: 'text-violet-700 bg-violet-50',
  STATE_DELTA: 'text-success-text bg-success-light',
  RUN_FINISHED: 'text-text-secondary bg-bg-muted',
  RUN_ERROR: 'text-danger-text bg-danger-light',
};

export function ChatStreamPanel({ events, isRunning, onSubmit }: ChatStreamPanelProps) {
  let pendingPrompt = 'Sustainability spring campaign across UK';

  const handleSend = () => {
    if (!pendingPrompt.trim() || isRunning) return;
    onSubmit(pendingPrompt.trim());
  };

  return (
    <aside className="flex flex-col h-full bg-bg-muted/40 border-r border-border-default">
      <header className="px-4 py-3 border-b border-border-default flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-text-caption font-semibold">
            AG-UI preview
          </div>
          <h2 className="text-sm font-semibold text-text-primary">Chat</h2>
        </div>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full ${
            isRunning ? 'bg-warning-light text-warning-text' : 'bg-bg-muted-alt text-text-secondary'
          }`}
        >
          {isRunning ? 'streaming' : 'idle'}
        </span>
      </header>

      <ol className="flex-1 overflow-y-auto p-3 space-y-2">
        {events.length === 0 && (
          <li className="text-[12px] text-text-caption text-center py-8">
            No events yet — send a prompt to start the run.
          </li>
        )}
        {events.map((e) => (
          <li key={e.id} className="flex items-start gap-2">
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0 ${
                TYPE_COLOR[e.type] ?? 'bg-bg-muted text-text-secondary'
              }`}
            >
              {e.type.replace('RUN_', '').replace('STATE_', '').toLowerCase()}
            </span>
            <span className="text-[12px] text-text-secondary leading-snug">{e.summary}</span>
          </li>
        ))}
      </ol>

      <form
        className="p-3 border-t border-border-default flex gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          handleSend();
        }}
      >
        <input
          type="text"
          defaultValue={pendingPrompt}
          onChange={(ev) => {
            pendingPrompt = ev.target.value;
          }}
          disabled={isRunning}
          className="flex-1 text-[13px] px-3 py-2 rounded-lg border border-border-default-alt bg-bg-white focus:outline-none focus:ring-2 focus:ring-border-focus disabled:opacity-50"
          placeholder="Describe the brief…"
        />
        <button
          type="submit"
          disabled={isRunning}
          className="text-[12px] font-medium px-3 py-2 rounded-lg bg-primary text-text-inverse hover:bg-primary-hover disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </aside>
  );
}
