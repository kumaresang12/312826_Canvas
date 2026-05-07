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
      {/* Header — matches Canvas page header style */}
      <div className="flex items-center justify-between px-8 py-4 border-b border-[#e1e6ea] bg-white">
        <div className="flex items-center gap-2 text-[13px] text-[#75787a]">
          <button
            type="button"
            onClick={() => navigate(`/home/projects/${resolvedProjectId}`)}
            className="hover:text-[#1b203c] transition"
          >
            Project
          </button>
          <span>/</span>
          <span className="text-[#1b203c] font-medium">New Brief</span>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="text-[13px] text-[#75787a] hover:text-[#1b203c] transition"
        >
          ✕ Cancel
        </button>
      </div>

      {/* Main content — centred like Canvas home */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-16">
        <div className="w-full max-w-2xl">
          {/* Spark icon + heading */}
          <div className="flex flex-col items-center mb-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[rgba(89,192,183,0.12)] text-2xl mb-4">
              ✦
            </div>
            <h1 className="text-[28px] font-semibold text-[#1b203c] tracking-tight mb-2">
              What are we briefing?
            </h1>
            <p className="text-[14px] text-[#75787a] max-w-sm">
              Describe the campaign. The AI will pick the brief type, draft the first version,
              and pull audience and KPI data automatically.
            </p>
          </div>

          {/* Input card — matches Canvas chat input style */}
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
              <span className="text-[11px] text-[#b0b7bf]">⏎ submit · Esc cancel</span>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={!prompt.trim() || submitting}
                className="flex items-center gap-2 px-4 py-2 bg-[#1b203c] text-white text-[13px] font-medium rounded-xl hover:bg-[#2d3460] disabled:opacity-30 disabled:cursor-not-allowed transition"
              >
                {submitting ? (
                  <>
                    <span className="size-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Drafting…
                  </>
                ) : (
                  <>✦ Draft Brief</>
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="mt-3 text-[13px] text-red-500 text-center">{error}</p>
          )}

          {/* Suggestion chips */}
          <div className="flex flex-wrap justify-center gap-2 mt-6">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setPrompt(s)}
                className="px-3 py-1.5 bg-white border border-[#e1e6ea] rounded-full text-[12px] text-[#75787a] hover:text-[#1b203c] hover:border-[#c0c7cf] transition"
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
