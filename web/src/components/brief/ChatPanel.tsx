import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LuChevronDown,
  LuPaperclip,
  LuPanelLeftOpen,
  LuSend,
  LuLink,
} from 'react-icons/lu';

import type { AgentInfo, ChatMessage } from './types';

interface AgentRowProps {
  agent: AgentInfo;
}

function AgentRow({ agent }: AgentRowProps) {
  const isDone = agent.status === 'done';
  return (
    <div className="flex items-center gap-2.5 py-1.5">
      <div
        className={`w-6 h-6 rounded-full ${agent.color} flex items-center justify-center text-[10px] font-semibold text-ink-700 flex-shrink-0`}
      >
        {isDone ? '✓' : agent.letter}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[11px] font-medium ${isDone ? 'text-ink-400 line-through' : 'text-ink-700'}`}>
            {agent.name}
          </span>
          <span className="text-[10px] text-ink-400 whitespace-nowrap">{agent.detail}</span>
        </div>
        <div className="h-1 bg-ink-100 rounded-full overflow-hidden mt-1">
          <div
            className={`h-full rounded-full transition-all duration-700 ${isDone ? 'bg-emerald-400' : 'bg-ink-700'}`}
            style={{ width: `${agent.progress}%` }}
          />
        </div>
      </div>
      <LuChevronDown size={12} className="text-ink-300 flex-shrink-0" />
    </div>
  );
}

// Single frozen timestamp shared across all rendered messages — matches the
// Figma frame which shows one wall-clock per "session" rather than per-line.
function formatTimestamp(d: Date): string {
  const day = d.getDate();
  const month = d.toLocaleString('en-GB', { month: 'short' });
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}:${mm}`;
}

interface ChatPanelProps {
  prompt: string;
  messages: ChatMessage[];
  inputPlaceholder?: string;
  onSubmit?: (text: string) => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Show a context chip above the input (e.g. "Audience Strategy") — RIAI-4684 */
  contextLabel?: string;
  /** Show a loading spinner in the input area while AI is streaming — RIAI-4684 */
  isLoading?: boolean;
}

export default function ChatPanel({
  prompt,
  messages,
  inputPlaceholder,
  onSubmit,
  collapsed,
  onToggleCollapsed,
  contextLabel,
  isLoading,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const sessionTimestamp = useMemo(() => formatTimestamp(new Date()), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function send() {
    const text = draft.trim();
    if (!text || !onSubmit) return;
    onSubmit(text);
    setDraft('');
  }

  if (collapsed) {
    return (
      <button
        onClick={onToggleCollapsed}
        className="absolute left-3 top-3 z-30 w-7 h-7 rounded-md flex items-center justify-center text-ink-400 hover:text-ink-900 hover:bg-ink-100/60 transition"
        title="Open chat"
      >
        <LuPanelLeftOpen size={14} strokeWidth={1.5} />
      </button>
    );
  }

  return (
    <div className="w-[400px] flex-shrink-0 bg-cream-50 border-r border-ink-100 flex flex-col overflow-hidden">
      <div className="px-5 pt-5 pb-2">
        <span className="text-xs font-medium text-ink-900">Chat</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4">
        <div className="flex flex-col justify-end min-h-full gap-4">
        <div>
          <div className="flex justify-end">
            <div className="bg-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%] shadow-sm break-words whitespace-pre-wrap">
              {prompt}
            </div>
          </div>
          <div className="text-[10px] text-ink-400 text-right mt-1">{sessionTimestamp}</div>
        </div>

        {messages.map((m, i) => {
          // "Brief generated." renders as a centered divider, not a bubble.
          if (m.from !== 'user' && m.text === 'Brief generated.') {
            return (
              <div key={i} className="flex items-center gap-2 py-2 fade-up">
                <div className="flex-1 h-px bg-ink-100" />
                <span className="text-[10px] text-ink-400">Brief generated.</span>
                <div className="flex-1 h-px bg-ink-100" />
              </div>
            );
          }

          return m.from === 'user' ? (
            <div key={i} className="fade-up">
              <div className="flex justify-end">
                <div className="bg-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%] shadow-sm break-words whitespace-pre-wrap">
                  {m.text}
                </div>
              </div>
              <div className="text-[10px] text-ink-400 text-right mt-1">{sessionTimestamp}</div>
            </div>
          ) : (
            <div key={i} className="fade-up">
              <div className="flex gap-2">
                <span className="text-ink-900 text-base leading-none pt-0.5 flex-shrink-0 font-medium">✦</span>
                <div className="flex-1 text-xs text-ink-700 leading-relaxed">
                  <div>{m.text}</div>
                  {m.action &&
                    (() => {
                      const isDone = m.action.done === true;
                      const hasHandler = typeof m.action.onClick === 'function';
                      const variant = isDone ? 'done' : hasHandler ? 'active' : 'pending';
                      return (
                        <button
                          onClick={m.action.onClick}
                          disabled={!hasHandler || isDone}
                          className={
                            variant === 'done'
                              ? 'mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-transparent border border-ink-200/60 rounded-full text-[11px] text-ink-300 cursor-default'
                              : variant === 'active'
                                ? 'mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-ink-200 hover:bg-cream-50 hover:border-ink-300 rounded-full text-[11px] text-ink-900 font-medium transition cursor-pointer'
                                : 'mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-ink-200/80 rounded-full text-[11px] text-ink-500 cursor-default'
                          }
                        >
                          {m.action.icon && (
                            <span
                              className={
                                variant === 'done'
                                  ? 'text-ink-300'
                                  : variant === 'pending'
                                    ? 'text-ink-400'
                                    : 'text-emerald-500'
                              }
                            >
                              {m.action.icon}
                            </span>
                          )}
                          {m.action.label}
                        </button>
                      );
                    })()}
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.actions.map((a, ai) => (
                        <button
                          key={ai}
                          type="button"
                          onClick={a.onClick}
                          className="px-3.5 py-1.5 bg-white border border-ink-200 hover:bg-cream-50 hover:border-ink-300 rounded-full text-[11px] text-ink-900 font-medium transition cursor-pointer"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {m.referenceCard && (
                    <div className="mt-2 w-32 h-20 bg-cream-50 border border-ink-100 rounded-xl flex items-center justify-center">
                      <button className="inline-flex items-center gap-1 px-3 py-1.5 bg-ink-900 text-white rounded-full text-[11px]">
                        View <LuLink size={10} />
                      </button>
                    </div>
                  )}
                  {m.agentTask && m.agentTask.length > 0 && (
                    <div className="mt-2 bg-white border border-ink-200 rounded-xl px-3 py-2.5">
                      <div className="flex items-center justify-between pb-2 border-b border-ink-100">
                        <span className="text-[11px] font-medium text-ink-900">
                          {m.agentTask.filter(a => a.status !== 'queued').length} Agent{m.agentTask.filter(a => a.status !== 'queued').length !== 1 ? 's' : ''} running
                        </span>
                        <span className="text-[10px] text-ink-400">
                          {m.agentTask.every(a => a.status === 'done') ? 'done' : 'working…'}
                        </span>
                      </div>
                      <div className="py-1">
                        {m.agentTask
                          .filter(a => a.status !== 'queued')
                          .map(a => <AgentRow key={a.id} agent={a} />)}
                      </div>
                      <div className="flex justify-end pt-1.5 border-t border-ink-100">
                        <button className="px-3 py-1 bg-cream-50 border border-ink-200 rounded-full text-[10px] text-ink-700 hover:bg-ink-100 transition">
                          Pause
                        </button>
                      </div>
                    </div>
                  )}
                  {m.kpiChip && (
                    <div className="mt-2 inline-flex flex-col bg-cream-50 border border-ink-100 rounded-xl px-3 py-2">
                      <span className="text-[10px] text-ink-400">{m.kpiChip.label}</span>
                      <span className="text-xs font-medium text-ink-900">{m.kpiChip.value}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="text-[10px] text-ink-400 mt-1 ml-5">{sessionTimestamp}</div>
            </div>
          );
        })}
        </div>
      </div>

      <div className="px-5 py-4">
        {/* Context chip — shows which section the chat is scoped to (RIAI-4684) */}
        {contextLabel && (
          <div className="flex items-center gap-1 mb-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ink-100 text-[11px] text-ink-600">
              Context: {contextLabel}
              <button
                type="button"
                className="ml-0.5 text-ink-400 hover:text-ink-700"
                onClick={() => {/* dismiss handled by parent via activeSection */}}
              >✕</button>
            </span>
          </div>
        )}
        {/* Loading indicator while AI is streaming (RIAI-4684) */}
        {isLoading && (
          <div className="flex items-center gap-1.5 mb-2 text-[11px] text-ink-400">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-ink-400 animate-bounce [animation-delay:0ms]" />
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-ink-400 animate-bounce [animation-delay:150ms]" />
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-ink-400 animate-bounce [animation-delay:300ms]" />
            <span>AI is thinking…</span>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-white rounded-full border border-ink-100 focus-within:border-ink-300 transition shadow-sm"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={inputPlaceholder || 'Type here...'}
            disabled={!onSubmit}
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-ink-400 disabled:cursor-not-allowed"
          />
          <LuPaperclip size={12} className="text-ink-400" />
          <button
            type="submit"
            disabled={!onSubmit || !draft.trim()}
            className="text-ink-700 hover:text-ink-900 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <LuSend size={12} strokeWidth={1.75} />
          </button>
        </form>
      </div>
    </div>
  );
}
