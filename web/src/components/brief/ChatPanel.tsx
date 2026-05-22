import { useEffect, useRef, useState } from 'react';
import {
  LuChevronDown,
  LuPaperclip,
  LuPanelLeftClose,
  LuPanelLeftOpen,
  LuPlus,
  LuSend,
  LuSparkles,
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

interface ChatPanelProps {
  prompt: string;
  messages: ChatMessage[];
  inputPlaceholder?: string;
  onSubmit?: (text: string) => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export default function ChatPanel({
  prompt,
  messages,
  inputPlaceholder,
  onSubmit,
  collapsed,
  onToggleCollapsed,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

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
    <div className="w-[360px] flex-shrink-0 bg-white rounded-2xl border border-ink-200 m-4 mr-2 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100">
        <div className="flex gap-4 text-xs">
          <button className="font-medium text-ink-900 border-b-2 border-ink-900 pb-1">Chat</button>
          <button className="text-ink-400 hover:text-ink-700 pb-1">Outline</button>
        </div>
        <button onClick={onToggleCollapsed} className="text-ink-400 hover:text-ink-700" title="Collapse chat">
          <LuPanelLeftClose size={14} strokeWidth={1.5} />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        <div className="flex justify-end">
          <div className="bg-cream-100 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%]">
            {prompt}
          </div>
        </div>
        <div className="flex justify-end -mt-3">
          <div className="w-5 h-5 rounded-full bg-ink-100 flex items-center justify-center text-[9px] text-ink-500 font-medium">
            S
          </div>
        </div>

        {messages.map((m, i) =>
          m.from === 'user' ? (
            <div key={i} className="fade-up">
              <div className="flex justify-end">
                <div className="bg-cream-100 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-ink-900 max-w-[85%]">
                  {m.text}
                </div>
              </div>
              <div className="flex justify-end mt-1">
                <div className="w-5 h-5 rounded-full bg-ink-100 flex items-center justify-center text-[9px] text-ink-500 font-medium">
                  S
                </div>
              </div>
            </div>
          ) : (
            <div key={i} className="flex gap-2 fade-up">
              <div className="w-5 h-5 rounded-full bg-ink-900 flex items-center justify-center flex-shrink-0 mt-0.5">
                <LuSparkles size={10} className="text-white" />
              </div>
              <div className="flex-1 text-xs text-ink-700 leading-relaxed pt-0.5">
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
          ),
        )}
      </div>

      <div className="px-4 py-3 border-t border-ink-100">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2 px-3 py-2 bg-cream-50 rounded-full border border-ink-100 focus-within:border-ink-300 transition"
        >
          <LuPlus size={14} className="text-ink-400" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={inputPlaceholder || 'Type your prompt'}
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
