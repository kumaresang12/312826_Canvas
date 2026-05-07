import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { createBrief } from '../api/ump-api';

const SUGGESTIONS = [
  'Spring Brand1 skincare campaign',
  'Q3 retainer renewal brief',
  'Paid social test — new SKU',
  'Trade event activation',
];

export default function UmpBriefNewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedProjectId = projectId ?? searchParams.get('projectId') ?? 'spring-2025';

  async function handleSubmit() {
    if (!prompt.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const brief = await createBrief(prompt, resolvedProjectId);
      navigate(
        `/home/projects/${resolvedProjectId}/brief/${brief.id}?prompt=${encodeURIComponent(prompt)}`,
      );
    } catch (err) {
      console.error('createBrief failed', err);
      setError('Failed to create brief. Is the UMP API running on :8002?');
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') navigate(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--color-bg-default, #f6f8f9)', fontFamily: 'inherit' }}
    >
      {/* Header — breadcrumb matching prototype style */}
      <div className="flex items-center justify-between px-8 py-5 border-b border-[#e8eaed]">
        <nav className="flex items-center gap-2 text-[12px] text-[#75787a]">
          <button
            type="button"
            onClick={() => navigate(`/home/ump/projects/${resolvedProjectId}`)}
            className="hover:text-[#1b203c] transition"
          >
            Project
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={() => navigate(`/home/ump/projects/${resolvedProjectId}`)}
            className="hover:text-[#1b203c] transition"
          >
            Brief Creation
          </button>
          <span>/</span>
          <span className="text-[#1b203c] font-medium">New Brief</span>
        </nav>
        <button
          type="button"
          onClick={() => navigate(`/home/ump/projects/${resolvedProjectId}`)}
          className="text-[#75787a] hover:text-[#1b203c] transition"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      {/* Main content — left-aligned, vertically centred, matching prototype */}
      <main className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-2xl">
          <p className="text-[12px] text-[#75787a] mb-2">Briefing</p>
          <h1 className="text-[30px] font-semibold text-[#1b203c] tracking-tight mb-3">
            What are we briefing?
          </h1>
          <p className="text-[14px] text-[#75787a] mb-8 max-w-[420px]">
            Describe the campaign in your own words. The platform will pick the right brief
            type, draft the first version, and pull what it can from Canon.
          </p>

          {/* Input card */}
          <div className="bg-white rounded-2xl border border-[#e1e6ea] shadow-sm overflow-hidden">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. spring campaign for Brand1 skincare, 15% share of voice target, launching 1 April…"
              className="w-full px-5 pt-4 pb-2 text-[14px] text-[#1b203c] placeholder:text-[#b0b7bf] bg-transparent resize-none outline-none min-h-[110px]"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              autoFocus
            />
            <div className="flex items-center justify-between px-4 py-3 border-t border-[#f0f2f4]">
              <span className="text-[11px] text-[#b0b7bf]">Press ⏎ to submit · Esc to cancel</span>
              <div className="flex items-center gap-2">
                <button type="button" className="text-[#b0b7bf] hover:text-[#75787a] transition">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>
                </button>
                <button type="button" className="text-[#b0b7bf] hover:text-[#75787a] transition">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 013 3v8a3 3 0 01-6 0V4a3 3 0 013-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={!prompt.trim() || submitting}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-[#1b203c] text-white text-[12px] font-medium rounded-full hover:bg-[#2d3460] disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  {submitting ? (
                    <>
                      <span className="size-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Drafting…
                    </>
                  ) : (
                    <>
                      Draft Brief
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p className="mt-3 text-[13px] text-red-500">{error}</p>
          )}

          {/* Suggestion chips — left-aligned */}
          <div className="flex flex-wrap gap-2 mt-6">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setPrompt(s)}
                className="px-3 py-1.5 bg-white border border-[#e1e6ea] rounded-full text-[12px] text-[#75787a] hover:text-[#1b203c] hover:bg-[#f6f8fa] transition"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
