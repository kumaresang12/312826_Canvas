import { useEffect, useState } from 'react';
import { LuBell, LuMenu, LuPaperclip, LuSend, LuSparkles, LuTag } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

// Marketing Insights intake — RIAI-6535. This is the first MI screen
// ("Start your insight"), built to the finalizing Figma. Later MI pages
// (working surface / refine — RIAI-6104) build on top of this landing.
//
// PI2 entry model (RIAI-6102): pick the Marketing Insights module → enter a
// prompt → start a session. Project-first entry (RIAI-6103) is on hold pending
// the Projects scope decision, so this scaffold is a top-level module surface.
// Backend session creation is tracked under RIAI-6102; this page is the
// landing + prompt entry only — `handleSubmit` is a marked stub until that
// lands.

// Breadcrumb is static for the scaffold to match the Figma frame. Once project
// context is wired (RIAI-6103/6238) the trailing crumb becomes the live
// project/campaign name.
const BREADCRUMB = ['Being', 'Marketing Insights', 'Spring Campaign 2026'];

export default function UmpInsightNewPage() {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');

  // Template-suggestion pill. The real classification comes from the MI
  // backend (RIAI-6102); for the scaffold any non-empty prompt surfaces the
  // Competitive Intelligence suggestion, matching the Figma flow.
  const showSuggestion = prompt.trim().length > 0;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') navigate(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  function handleSubmit() {
    const text = prompt.trim();
    if (!text) return;
    // TODO(RIAI-6102): create an MI session from the prompt and navigate to the
    // Insight working surface (RIAI-6104). No backend yet — log for now so the
    // intake is testable without 404ing against an unbuilt endpoint.
    console.warn('TODO RIAI-6102: start Marketing Insights session →', text);
  }

  function applyTemplate() {
    // TODO(RIAI-6102): apply the Competitive Intelligence research template to
    // the session once the MI template registry (RIAI-6178) is available.
    console.warn('TODO RIAI-6102: apply Competitive Intelligence template');
  }

  return (
    <div
      className="min-h-screen flex flex-col bg-ink-50"
      style={{ fontFamily: 'Inter, sans-serif' }}
    >
      {/* Top bar — breadcrumb (left) + notifications/menu (right). */}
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

        {/* Bottom — template-suggestion pill + prompt input. */}
        <div className="w-full max-w-2xl mx-auto pb-10 flex flex-col items-center gap-3">
          {showSuggestion && (
            <button
              type="button"
              onClick={applyTemplate}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-full text-[13px] text-indigo-700 hover:bg-indigo-100 transition"
            >
              <LuSparkles size={14} strokeWidth={1.5} />
              This sounds like a Competitive Intelligence brief - apply the template
            </button>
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
