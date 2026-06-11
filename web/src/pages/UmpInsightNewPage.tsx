import { useEffect, useState } from 'react';
import {
  LuBell,
  LuCopy,
  LuMenu,
  LuPaperclip,
  LuRotateCw,
  LuSend,
  LuSparkles,
  LuTag,
  LuX,
} from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

// Marketing Insights intake → research-plan flow — RIAI-6535. This is the
// first MI surface, built to the finalizing Figma. Later MI pages (the full
// Insight working surface / refine — RIAI-6104) build on top of this.
//
// Two phases live on this page:
//   1. 'intake'       — "Start your insight" hero + prompt entry. Typing
//                        surfaces a template-suggestion pill; clicking it
//                        applies the template as a removable chip.
//   2. 'conversation' — after send: the prompt echoed as a message, an
//                        assistant ack, and a "Generating Research Plan…"
//                        skeleton, with a "Create a Campaign" / Refine bar.
//
// PI2 entry model (RIAI-6102): pick the Marketing Insights module → enter a
// prompt → start a session. Project-first entry (RIAI-6103) is on hold.
// Backend session + research-plan generation are tracked under RIAI-6102 /
// RIAI-6104 — the conversation phase here is a static scaffold (no streaming
// yet), so the suggested template and skeleton are presentational.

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
  const [submittedPrompt, setSubmittedPrompt] = useState('');
  const [submittedTemplate, setSubmittedTemplate] = useState<string | null>(null);
  // Conversation-phase "Create a Campaign" input.
  const [refinePrompt, setRefinePrompt] = useState('');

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

  function handleSubmit() {
    const text = prompt.trim();
    if (!text) return;
    // TODO(RIAI-6102/6104): create the MI session and stream the research plan.
    // No backend yet — switch to the conversation scaffold so the flow is
    // testable without 404ing against an unbuilt endpoint.
    setSubmittedPrompt(text);
    setSubmittedTemplate(templateApplied ? SUGGESTED_TEMPLATE : null);
    setPhase('conversation');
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
            {/* User message + avatar */}
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-start gap-3">
                <div className="max-w-md bg-white border border-ink-100 rounded-2xl px-4 py-3 text-[14px] text-ink-900 shadow-sm">
                  {submittedPrompt}
                </div>
                <span className="shrink-0 w-7 h-7 rounded-full bg-ink-100 flex items-center justify-center text-[11px] font-medium text-ink-700">
                  S
                </span>
              </div>
              {submittedTemplate && (
                <div className="mr-10">
                  <TemplateChip label={submittedTemplate} />
                </div>
              )}
            </div>

            {/* Assistant ack */}
            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-3">
                <span className="shrink-0 mt-0.5 text-ink-900">
                  <LuSparkles size={16} strokeWidth={1.75} />
                </span>
                <p className="text-[14px] text-ink-700">
                  Got it. I&apos;ve extracted what I can from your prompt.
                </p>
              </div>
              <div className="flex items-center gap-3 pl-7 text-ink-400">
                <button type="button" aria-label="Copy" className="hover:text-ink-700 transition">
                  <LuCopy size={14} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  aria-label="Regenerate"
                  className="hover:text-ink-700 transition"
                >
                  <LuRotateCw size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Generating status + research-plan skeleton */}
            <p className="text-center text-[12px] text-ink-400">Generating Research Plan…</p>
            <div
              aria-hidden
              className="flex flex-col gap-3"
              role="presentation"
            >
              <div className="h-4 w-1/2 bg-ink-100 rounded animate-pulse" />
              <div className="h-4 w-3/4 bg-ink-100 rounded animate-pulse" />
              <div className="flex justify-end">
                <div className="h-4 w-24 bg-ink-100 rounded animate-pulse" />
              </div>
              <div className="h-4 w-2/3 bg-ink-100 rounded animate-pulse" />
              <div className="h-40 w-full bg-ink-100 rounded-2xl animate-pulse" />
            </div>
          </div>

          {/* Bottom bar — Create a Campaign + Refine */}
          <div className="sticky bottom-0 w-full bg-ink-50 px-6 pb-8 pt-2">
            <div className="w-full max-w-3xl mx-auto flex items-center gap-3">
              <div className="flex-1 bg-white rounded-2xl border border-ink-200 shadow-sm flex items-center gap-2 px-5 py-2.5">
                <input
                  value={refinePrompt}
                  onChange={(e) => setRefinePrompt(e.target.value)}
                  placeholder="Create a Campaign"
                  className="flex-1 text-sm text-ink-900 placeholder:text-ink-400 bg-transparent outline-none py-2"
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
                  disabled={!refinePrompt.trim()}
                  className="text-ink-900 hover:text-ink-700 disabled:text-ink-300 disabled:cursor-not-allowed transition p-1"
                  aria-label="Send"
                >
                  <LuSend size={16} strokeWidth={1.5} />
                </button>
              </div>
              <button
                type="button"
                className="shrink-0 px-5 py-2.5 bg-ink-900 text-white rounded-full text-[13px] font-medium hover:bg-ink-800 transition"
              >
                Refine
              </button>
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
