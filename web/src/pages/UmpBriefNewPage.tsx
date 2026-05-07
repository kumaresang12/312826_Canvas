import { useEffect, useState } from 'react';
import { LuArrowUpRight, LuMic, LuPaperclip, LuX } from 'react-icons/lu';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { createBrief } from '../api/ump-api';

const SUGGESTIONS = [
  'Spring Brand1 skincare campaign',
  'Q3 retainer renewal brief',
  'Paid social test - new SKU',
  'Trade event activation',
];

export default function UmpBriefNewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resolvedProjectId = projectId ?? searchParams.get('projectId') ?? 'spring-2025';

  async function handleSubmit() {
    if (!prompt.trim() || submitting) return;
    setSubmitting(true);
    try {
      const brief = await createBrief(prompt, resolvedProjectId);
      navigate(
        `/home/projects/${resolvedProjectId}/brief/${brief.id}?prompt=${encodeURIComponent(prompt)}`,
      );
    } catch (err) {
      console.error('createBrief failed', err);
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') navigate(`/home/projects/${resolvedProjectId}`);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, resolvedProjectId]);

  return (
    <div className="min-h-screen flex flex-col bg-cream-50" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="flex items-center justify-between px-8 py-5 border-b border-ink-200/40 bg-white/60 backdrop-blur-sm">
        <nav className="flex items-center gap-2 text-xs text-ink-500">
          <Link to="/home" className="hover:text-ink-900">
            Home
          </Link>
          <span>/</span>
          <Link to={`/home/projects/${resolvedProjectId}`} className="hover:text-ink-900">
            Brief Creation
          </Link>
          <span>/</span>
          <span className="text-ink-900 font-medium">New Brief</span>
        </nav>
        <Link to={`/home/projects/${resolvedProjectId}`} className="text-ink-500 hover:text-ink-900">
          <LuX size={16} />
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-2xl">
          <div className="text-xs text-ink-500 mb-2">Briefing</div>
          <h1 className="text-3xl font-semibold text-ink-900 tracking-tight mb-3">
            What are we briefing?
          </h1>
          <p className="text-sm text-ink-500 mb-8 max-w-md">
            Describe the campaign in your own words. The platform will pick the right brief type,
            draft the first version, and pull what it can from Canon.
          </p>

          <div className="bg-white rounded-2xl border border-ink-200 shadow-sm p-1">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. spring campaign for Brand1 skincare, 15% share of voice target, launching 1 April…"
              className="w-full px-5 pt-4 pb-2 text-sm text-ink-900 placeholder:text-ink-400 bg-transparent resize-none outline-none min-h-[110px]"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
            <div className="flex items-center justify-between px-4 py-2 border-t border-ink-100">
              <span className="text-[11px] text-ink-400">Press ⏎ to submit · Esc to cancel</span>
              <div className="flex items-center gap-2">
                <button className="text-ink-400 hover:text-ink-700">
                  <LuPaperclip size={14} strokeWidth={1.5} />
                </button>
                <button className="text-ink-400 hover:text-ink-700">
                  <LuMic size={14} strokeWidth={1.5} />
                </button>
                <button
                  onClick={() => void handleSubmit()}
                  disabled={!prompt.trim() || submitting}
                  className="px-4 py-1.5 bg-ink-900 text-white text-xs rounded-full hover:bg-ink-700 disabled:opacity-30 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                >
                  {submitting ? 'Drafting…' : 'Draft Brief'}
                  {!submitting && <LuArrowUpRight size={12} />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-6">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => setPrompt(s)}
                className="px-3 py-1.5 bg-white border border-ink-200 rounded-full text-xs text-ink-700 hover:bg-cream-100 transition"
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
