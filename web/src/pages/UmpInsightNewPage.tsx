import { useEffect, useRef, useState } from 'react';
import {
  LuBell,
  LuMenu,
  LuPaperclip,
  LuSend,
  LuSparkles,
  LuTag,
  LuX,
} from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import {
  clarifyInsight,
  type InsightClarifyMessage,
  UmpApiError,
  UmpSessionExpiredError,
} from '../api/ump-api';

// Marketing Insights intake → research-plan flow — RIAI-6535 / RIAI-5801. This
// is the first MI surface, built to the finalizing Figma. Later MI pages (the
// full Insight working surface / refine — RIAI-6104) build on top of this.
//
// Two phases live on this page:
//   1. 'intake'       — "Start your insight" hero + prompt entry. Typing
//                        surfaces a template-suggestion pill; clicking it
//                        applies the template as a removable chip.
//   2. 'conversation' — after send: the prompt echoed as a message, then a
//                        LIVE clarify loop (RIAI-5801) — the entry-tier
//                        interviewer asks one clarifying question at a time
//                        and, once the intent is sharp, returns a
//                        research-ready restatement and enables
//                        "Generate Research Plan".
//
// RIAI-5801 scope / FR-05 Cost Guardrail: the clarify loop is the *cheap*
// entry tier — POST /v1/insights:clarify, one LLM turn, NO web search / Canon.
// It is stateless: the full conversation is replayed on each call (the
// RIAI-6102 session store is not yet built). The expensive Tavily/Canon
// enrichment + research-plan generation are gated behind the confirmed Plan
// (RIAI-6104) — "Generate Research Plan" is a TODO handoff to that surface.

// Breadcrumb is static for the scaffold to match the Figma frame. Once project
// context is wired (RIAI-6103/6238) the trailing crumb becomes the live
// project/campaign name.
const BREADCRUMB = ['Being', 'Marketing Insights', 'Spring Campaign 2026'];

// The suggested research template. Real classification comes from the MI
// backend (RIAI-6102); the scaffold always suggests Competitive Intelligence
// to match the Figma flow.
const SUGGESTED_TEMPLATE = 'Competitive Intelligence brief';

type Phase = 'intake' | 'conversation';

function TopBar() {
  return (
    <header className="flex items-center justify-between h-14 px-6 border-b border-ink-100 bg-white">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px]">
        {BREADCRUMB.map((crumb, i) => {
          const isLast = i === BREADCRUMB.length - 1;
          return (
            <span key={crumb} className="flex items-center gap-2">
              {i > 0 && <span className="text-ink-300">/</span>}
              <span className={isLast ? 'font-semibold text-ink-900' : 'text-ink-500'}>
                {crumb}
              </span>
            </span>
          );
        })}
      </nav>
      <div className="flex items-center gap-4 text-ink-500">
        <button type="button" aria-label="Notifications" className="hover:text-ink-900 transition">
          <LuBell size={18} strokeWidth={1.5} />
        </button>
        <button type="button" aria-label="Menu" className="hover:text-ink-900 transition">
          <LuMenu size={18} strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
}

// Applied-template chip — "Competitive Intelligence brief ✕". Removable in the
// intake phase; read-only echo in the conversation phase.
function TemplateChip({ label, onRemove }: { label: string; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border border-indigo-100 rounded-full text-[13px] font-medium text-indigo-700">
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className="text-indigo-400 hover:text-indigo-700 transition"
        >
          <LuX size={13} strokeWidth={2} />
        </button>
      )}
    </span>
  );
}

export default function UmpInsightNewPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('intake');
  const [prompt, setPrompt] = useState('');
  const [templateApplied, setTemplateApplied] = useState(false);
  // Captured at send time so the conversation phase echoes what was submitted.
  const [submittedTemplate, setSubmittedTemplate] = useState<string | null>(null);
  // Conversation-phase follow-up answer input.
  const [refinePrompt, setRefinePrompt] = useState('');

  // Live clarify-loop state (RIAI-5801). `messages` is the full stateless
  // exchange replayed to the backend on every turn; `refinedIntent`/`done`
  // come back from the interviewer; `isClarifying` gates the input + spinner.
  const [messages, setMessages] = useState<InsightClarifyMessage[]>([]);
  const [isClarifying, setIsClarifying] = useState(false);
  const [refinedIntent, setRefinedIntent] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [clarifyError, setClarifyError] = useState<string | null>(null);

  // Auto-scroll the conversation to the newest turn.
  const endRef = useRef<HTMLDivElement>(null);

  // Suggestion pill shows once there's a prompt and the template hasn't been
  // applied yet; applying swaps it for the removable chip.
  const showSuggestion = prompt.trim().length > 0 && !templateApplied;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      // Esc backs out of the conversation to intake first, then off the page.
      if (phase === 'conversation') setPhase('intake');
      else navigate(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, phase]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isClarifying]);

  // Run one clarify turn: optimistically append the user's message, POST the
  // whole conversation, then append the interviewer's reply. Stateless — we own
  // the history client-side (RIAI-6102 session store not built yet).
  //
  // `priorMessages` is the conversation before this turn; `restoreDraft` runs
  // on failure to give the user back what they typed (the optimistic turn is
  // rolled back too, so a retry re-sends cleanly).
  async function runClarify(
    priorMessages: InsightClarifyMessage[],
    userText: string,
    restoreDraft: () => void,
  ) {
    const nextMessages: InsightClarifyMessage[] = [
      ...priorMessages,
      { role: 'user', content: userText },
    ];
    setMessages(nextMessages);
    setIsClarifying(true);
    setClarifyError(null);
    try {
      const result = await clarifyInsight(nextMessages);
      setMessages([...nextMessages, { role: 'assistant', content: result.message }]);
      setRefinedIntent(result.refinedIntent);
      setDone(result.done);
    } catch (err) {
      // Session expired → umpFetch already kicked off the SSO redirect; the page
      // is navigating away, so surfacing an error banner would be misleading.
      if (err instanceof UmpSessionExpiredError) return;
      // Roll back the optimistic turn and hand the draft back so nothing is lost.
      setMessages(priorMessages);
      restoreDraft();
      const detail = err instanceof UmpApiError ? err.detail : undefined;
      setClarifyError(detail ?? 'Couldn’t reach the interviewer. Try sending that again.');
    } finally {
      setIsClarifying(false);
    }
  }

  function handleSubmit() {
    const text = prompt.trim();
    if (!text) return;
    setSubmittedTemplate(templateApplied ? SUGGESTED_TEMPLATE : null);
    setPhase('conversation');
    // On failure, drop back to intake with the prompt text still in the box.
    void runClarify([], text, () => setPhase('intake'));
  }

  function handleSendAnswer() {
    const text = refinePrompt.trim();
    if (!text || isClarifying || done) return;
    setRefinePrompt('');
    void runClarify(messages, text, () => setRefinePrompt(text));
  }

  // ── Conversation phase ──────────────────────────────────────────────────
  if (phase === 'conversation') {
    return (
      <div
        className="min-h-screen flex flex-col bg-ink-50"
        style={{ fontFamily: 'Inter, sans-serif' }}
      >
        <TopBar />

        <main className="flex-1 flex flex-col overflow-y-auto">
          <div className="w-full max-w-3xl mx-auto flex-1 px-6 py-8 flex flex-col gap-6">
            {messages.map((m, i) =>
              m.role === 'user' ? (
                // User message + avatar (template chip echoed under the first one)
                <div key={i} className="flex flex-col items-end gap-2">
                  <div className="flex items-start gap-3">
                    <div className="max-w-md bg-white border border-ink-100 rounded-2xl px-4 py-3 text-[14px] text-ink-900 shadow-sm whitespace-pre-wrap">
                      {m.content}
                    </div>
                    <span className="shrink-0 w-7 h-7 rounded-full bg-ink-100 flex items-center justify-center text-[11px] font-medium text-ink-700">
                      S
                    </span>
                  </div>
                  {i === 0 && submittedTemplate && (
                    <div className="mr-10">
                      <TemplateChip label={submittedTemplate} />
                    </div>
                  )}
                </div>
              ) : (
                // Assistant clarifying question / closing line
                <div key={i} className="flex items-start gap-3">
                  <span className="shrink-0 mt-0.5 text-ink-900">
                    <LuSparkles size={16} strokeWidth={1.75} />
                  </span>
                  <p className="text-[14px] text-ink-700 whitespace-pre-wrap">{m.content}</p>
                </div>
              ),
            )}

            {/* Thinking indicator while the interviewer turn is in flight */}
            {isClarifying && (
              <div className="flex items-center gap-3">
                <span className="shrink-0 text-ink-900">
                  <LuSparkles size={16} strokeWidth={1.75} />
                </span>
                <span className="flex gap-1" aria-label="Thinking">
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-300 animate-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-300 animate-pulse [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-300 animate-pulse [animation-delay:300ms]" />
                </span>
              </div>
            )}

            {clarifyError && (
              <p role="alert" className="text-[13px] text-rose-600 pl-7">
                {clarifyError}
              </p>
            )}

            {/* Research-ready intent + handoff once the interviewer is done */}
            {done && refinedIntent && (
              <div className="flex flex-col gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-indigo-500">
                  Research-ready intent
                </p>
                <p className="text-[14px] text-ink-900">{refinedIntent}</p>
                <button
                  type="button"
                  onClick={() => {
                    // TODO(RIAI-6104): hand the refined intent to the Working
                    // Surface, where Plan generation + Tavily/Canon enrichment
                    // run behind the confirmed-Plan gate (FR-05).
                  }}
                  className="self-start px-5 py-2.5 bg-ink-900 text-white rounded-full text-[13px] font-medium hover:bg-ink-800 transition"
                >
                  Generate Research Plan
                </button>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Bottom bar — answer the interviewer's question */}
          <div className="sticky bottom-0 w-full bg-ink-50 px-6 pb-8 pt-2">
            <div className="w-full max-w-3xl mx-auto flex items-center gap-3">
              <div className="flex-1 bg-white rounded-2xl border border-ink-200 shadow-sm flex items-center gap-2 px-5 py-2.5">
                <input
                  value={refinePrompt}
                  onChange={(e) => setRefinePrompt(e.target.value)}
                  onKeyDown={(e) => {
                    // Single-line <input>: Enter always sends (Shift+Enter can't
                    // produce a newline here, so no special-casing it).
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendAnswer();
                    }
                  }}
                  disabled={isClarifying || done}
                  placeholder={done ? 'Intent captured' : 'Type your answer…'}
                  className="flex-1 text-sm text-ink-900 placeholder:text-ink-400 bg-transparent outline-none py-2 disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  className="text-ink-400 hover:text-ink-700 transition p-1"
                  aria-label="Attach file"
                >
                  <LuPaperclip size={16} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={handleSendAnswer}
                  disabled={!refinePrompt.trim() || isClarifying || done}
                  className="text-ink-900 hover:text-ink-700 disabled:text-ink-300 disabled:cursor-not-allowed transition p-1"
                  aria-label="Send"
                >
                  <LuSend size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ── Intake phase ────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen flex flex-col bg-ink-50"
      style={{ fontFamily: 'Inter, sans-serif' }}
    >
      <TopBar />

      <main className="flex-1 flex flex-col px-6">
        {/* Hero — vertically centered. */}
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <h1 className="text-[40px] leading-[1.15] font-semibold text-ink-900 tracking-tight">
            Start your insight
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-500">
            Tell us what type of research you are looking to do and why. The more
            specific the more refined we can be gathering market insights.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-ink-200 rounded-full text-[13px] text-ink-700 hover:bg-ink-50 hover:border-ink-300 transition"
            >
              <LuTag size={14} strokeWidth={1.5} />
              Browse Research Templates
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-ink-200 rounded-full text-[13px] text-ink-700 hover:bg-ink-50 hover:border-ink-300 transition"
            >
              <LuPaperclip size={14} strokeWidth={1.5} />
              Attach evidence
            </button>
          </div>
        </div>

        {/* Bottom — template-suggestion pill / applied chip + prompt input. */}
        <div className="w-full max-w-2xl mx-auto pb-10 flex flex-col items-center gap-3">
          {showSuggestion && (
            <button
              type="button"
              onClick={() => setTemplateApplied(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-full text-[13px] text-indigo-700 hover:bg-indigo-100 transition"
            >
              <LuSparkles size={14} strokeWidth={1.5} />
              This sounds like a {SUGGESTED_TEMPLATE} - apply the template
            </button>
          )}
          {templateApplied && (
            <div className="self-start">
              <TemplateChip
                label={SUGGESTED_TEMPLATE}
                onRemove={() => setTemplateApplied(false)}
              />
            </div>
          )}

          <div className="w-full bg-white rounded-2xl border border-ink-200 shadow-sm flex items-center gap-2 px-5 py-2.5">
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Describe the research you want to run…"
              className="flex-1 text-sm text-ink-900 placeholder:text-ink-300 bg-transparent outline-none py-2"
              autoFocus
            />
            <button
              type="button"
              className="text-ink-400 hover:text-ink-700 transition p-1"
              aria-label="Attach file"
            >
              <LuPaperclip size={16} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!prompt.trim()}
              className="text-ink-900 hover:text-ink-700 disabled:text-ink-300 disabled:cursor-not-allowed transition p-1"
              aria-label="Send"
            >
              <LuSend size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
