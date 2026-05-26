import { EllipseLoader } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LuChevronDown,
  LuPaperclip,
  LuPanelLeftOpen,
  LuSend,
  LuLink,
  LuX,
} from 'react-icons/lu';

import type { AgentInfo, ChatMessage } from './types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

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

// ─── Agent progress row ───────────────────────────────────────────────────────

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

// ─── Props ────────────────────────────────────────────────────────────────────

interface ChatPanelProps {
  prompt: string;
  messages: ChatMessage[];
  inputPlaceholder?: string;
  onSubmit?: (text: string) => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Shows EllipseLoader typing indicator while AI is streaming (RIAI-4684) */
  isLoading?: boolean;
  /** Section name shown in the dismissible context chip (RIAI-4685) */
  contextLabel?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ChatPanel({
  prompt,
  messages,
  inputPlaceholder,
  onSubmit,
  collapsed,
  onToggleCollapsed,
  isLoading = false,
  contextLabel,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [chipDismissed, setChipDismissed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sessionTimestamp = useMemo(() => formatTimestamp(new Date()), []);

  // Reset chip visibility when context section changes (RIAI-4685 AC5)
  useEffect(() => { setChipDismissed(false); }, [contextLabel]);

  // Auto-scroll when messages arrive or loading state changes
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, isLoading]);

  function send() {
    const text = draft.trim();
    if (!text || !onSubmit) return;
    onSubmit(text);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }

  // ── Collapsed state ─────────────────────────────────────────────────────────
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

  // ── Full chat panel ─────────────────────────────────────────────────────────
  return (
    <div className="w-[400px] flex-shrink-0 bg-cream-50 border-r border-ink-100 flex flex-col overflow-hidden">
      <div className="px-5 pt-5 pb-2">
        <span className="text-xs font-medium text-ink-900">Chat</span>
      </div>

      {/* ── Message list ── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">
        {/* Initial user prompt bubble */}
        <div>
          <div className="flex justify-end">
            <div className="bg-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%] shadow-sm">
              {prompt}
            </div>
          </div>
          <div className="text-[10px] text-ink-400 text-right mt-1">{sessionTimestamp}</div>
        </div>

        {messages.map((m, i) => {
          // System label renders as centred divider (e.g. "Brief generated.")
          if (m.system || (m.from !== 'user' && m.text === 'Brief generated.')) {
            return (
              <div key={i} className="flex items-center gap-2 py-2 fade-up">
                <div className="flex-1 h-px bg-ink-100" />
                <span className="text-[10px] text-ink-400">{m.text}</span>
                <div className="flex-1 h-px bg-ink-100" />
              </div>
            );
          }

          return m.from === 'user' ? (
            <div key={i} className="fade-up">
              <div className="flex justify-end">
                <div className="bg-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%] shadow-sm">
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

                  {/* Action button */}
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

                  {/* Multi-action buttons */}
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

                  {/* Reference card */}
                  {m.referenceCard && (
                    <div className="mt-2 w-32 h-20 bg-cream-50 border border-ink-100 rounded-xl flex items-center justify-center">
                      <button className="inline-flex items-center gap-1 px-3 py-1.5 bg-ink-900 text-white rounded-full text-[11px]">
                        View <LuLink size={10} />
                      </button>
                    </div>
                  )}

                  {/* Agent progress widget */}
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

                  {/* KPI chip */}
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

        {/* Typing indicator — shown while SSE stream is in flight (RIAI-4684) */}
        {isLoading && (
          <div className="flex gap-2 fade-up">
            <span className="text-ink-900 text-base leading-none pt-0.5 flex-shrink-0 font-medium">✦</span>
            <div className="flex-1 min-w-0 pt-1">
              <EllipseLoader />
            </div>
          </div>
        )}
      </div>

      {/* ── Section context chip (RIAI-4685) ── */}
      {contextLabel && !chipDismissed && (
        <div className="px-5 pt-2 flex-shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-ink-200 rounded-full text-[11px] text-ink-700 shadow-sm">
            <span>Context: {contextLabel}</span>
            <button
              onClick={() => setChipDismissed(true)}
              className="text-ink-400 hover:text-ink-900 transition"
              aria-label="Dismiss context"
            >
              <LuX size={11} />
            </button>
          </div>
        </div>
      )}

      {/* ── Input bar ── */}
      <div className="px-5 py-4 flex-shrink-0">
        <div className="flex items-center gap-2 px-4 py-2.5 bg-white rounded-full border border-ink-100 focus-within:border-ink-300 transition shadow-sm">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              const el = e.target;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            disabled={!onSubmit || isLoading}
            placeholder={inputPlaceholder || 'Type here...'}
            rows={1}
            className="flex-1 resize-none bg-transparent text-xs text-ink-900 placeholder:text-ink-400 outline-none leading-relaxed overflow-y-auto disabled:cursor-not-allowed disabled:opacity-50"
          />
          <LuPaperclip size={12} className="text-ink-400 flex-shrink-0" />
          <button
            onClick={send}
            disabled={!onSubmit || !draft.trim() || isLoading}
            className="text-ink-700 hover:text-ink-900 disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
            aria-label="Send message"
          >
            <LuSend size={12} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
