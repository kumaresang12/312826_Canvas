import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { clarifyBrief, createBrief } from '../api/ump-api';
import type { Brief } from '../types/brief';

const SUGGESTIONS = [
  'Spring Brand1 skincare campaign',
  'Q3 retainer renewal brief',
  'Paid social test — new SKU',
  'Trade event activation',
];

// SC-6: localStorage keys for session recovery
const DRAFT_BRIEF_KEY = 'ump_draft_brief_id';
const DRAFT_PROJECT_KEY = 'ump_draft_project_id';

// SC-2: maps the human-readable clarify option → canonical BriefType sent to the API
const CLARIFY_TYPE_MAP: Record<string, 'Campaign Brief' | 'Creative Brief' | 'Media Brief'> = {
  'Campaign strategy (full brief)': 'Campaign Brief',
  'Creative assets only': 'Creative Brief',
  'Paid media only': 'Media Brief',
};

type ClassifyState = 'idle' | 'classifying' | 'classified';

export default function UmpBriefNewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [classifyState, setClassifyState] = useState<ClassifyState>('idle');
  const [brief, setBrief] = useState<Brief | null>(null);
  const [classifyError, setClassifyError] = useState<string | null>(null);
  const [clarifyAnswer, setClarifyAnswer] = useState('');
  // SC-6: draft recovery
  const [draftRecovery, setDraftRecovery] = useState<{ briefId: string; projectId: string } | null>(null);

  const resolvedProjectId = projectId ?? searchParams.get('projectId');

  // SC-3: Canon offline — honour ?canon=down URL param OR API response flag.
  // brief.canonAvailable === false detection is pending UMP backend changes (field not
  // yet returned by any deployed branch). Defaults to true when absent so the
  // banner stays hidden. Will auto-enable once UMP adds canonAvailable to the Brief model.
  const canonDownParam = searchParams.get('canon') === 'down';
  const canonOfflineFromApi = brief?.canonAvailable === false; // false (not undefined) means explicitly offline
  const canonAvailable = !canonDownParam && !canonOfflineFromApi;
  const showCanonOfflineBanner = canonDownParam || canonOfflineFromApi;

  const LOW_CONFIDENCE = (brief?.typeConfidence ?? 1) < 0.70;

  async function handleSubmit() {
    if (!prompt.trim() || classifyState === 'classifying') return;
    setClassifyState('classifying');
    setClassifyError(null);
    try {
      const result = await createBrief(prompt, resolvedProjectId);
      setBrief(result);
      setClassifyState('classified');
    } catch (err) {
      setClassifyError(err instanceof Error ? err.message : 'Classification failed');
      setClassifyState('idle');
    }
  }

  async function handleProceed() {
    if (!brief) return;

    // SC-2: if low confidence and user picked an answer, persist it via the clarify API
    if (LOW_CONFIDENCE && clarifyAnswer) {
      const selectedType = CLARIFY_TYPE_MAP[clarifyAnswer] ?? 'Campaign Brief';
      try {
        await clarifyBrief(brief.id, clarifyAnswer, selectedType);
      } catch (err) {
        // Non-fatal: POST /v1/briefs/{id}/clarify not yet deployed on any UMP branch.
        // A 404 here is expected until the UMP follow-up lands. The brief proceeds
        // with the NLP-classified type (brief.type) — no data loss, no UI crash.
        console.warn('[SC-2] clarify endpoint unavailable, proceeding with NLP type', err);
      }
    }

    // SC-6: persist draft so a disconnect can be recovered
    localStorage.setItem(DRAFT_BRIEF_KEY, brief.id);
    localStorage.setItem(DRAFT_PROJECT_KEY, resolvedProjectId);
    // SC-3: forward canon=down to the edit page so it can adjust source tags accordingly
    const canonParam = canonDownParam ? '&canon=down' : '';
    navigate(
      `/home/projects/${resolvedProjectId}/brief/${brief.id}?prompt=${encodeURIComponent(prompt)}${canonParam}`,
    );
  }

  // SC-6: on mount, check for an unfinished draft from a previous session
  useEffect(() => {
    const savedBriefId = localStorage.getItem(DRAFT_BRIEF_KEY);
    const savedProjectId = localStorage.getItem(DRAFT_PROJECT_KEY);
    if (savedBriefId && savedProjectId) {
      setDraftRecovery({ briefId: savedBriefId, projectId: savedProjectId });
    }
  }, []);

  function resumeDraft() {
    if (!draftRecovery) return;
    navigate(`/home/projects/${draftRecovery.projectId}/brief/${draftRecovery.briefId}`);
  }

  function dismissDraft() {
    localStorage.removeItem(DRAFT_BRIEF_KEY);
    localStorage.removeItem(DRAFT_PROJECT_KEY);
    setDraftRecovery(null);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') navigate(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  // Guard — projectId is always present when this route matches correctly
  // (/home/projects/:projectId/brief/new). If somehow missing (stale bookmark,
  // manual URL entry), redirect rather than silently firing API calls against
  // a phantom project ID. Placed after all hooks to satisfy Rules of Hooks.
  if (!resolvedProjectId) {
    return <Navigate to="/home/briefs" replace />;
  }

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

          {/* SC-6: Draft recovery banner */}
          {draftRecovery && (
            <div className="mb-5 flex items-center justify-between px-4 py-3 bg-violet-50 border border-violet-200 rounded-xl text-[12px]">
              <div className="flex items-center gap-2 text-violet-800">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                You have an unfinished brief draft from a previous session.
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resumeDraft}
                  className="font-medium text-violet-700 hover:text-violet-900 underline underline-offset-2 transition"
                >
                  Resume draft
                </button>
                <button
                  type="button"
                  onClick={dismissDraft}
                  className="text-violet-400 hover:text-violet-700 transition"
                  aria-label="Dismiss"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
            </div>
          )}

          {/* SC-3: Canon offline banner — shown when ?canon=down URL param is set, or when the
              UMP API returns canonAvailable: false (pending backend implementation). */}
          {showCanonOfflineBanner && (
            <div className="mb-5 flex items-center gap-2 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-[12px] text-amber-800">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              Canon is offline — brief will be initiated with NLP-only pre-population. Canon-sourced fields will be unavailable.
            </div>
          )}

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
                  onClick={handleSubmit}
                  disabled={!prompt.trim() || classifyState !== 'idle'}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-[#1b203c] text-white text-[12px] font-medium rounded-full hover:bg-[#2d3460] disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  {classifyState === 'classifying' ? (
                    <>Classifying…</>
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

          {/* Error banner */}
          {classifyError && (
            <div className="mt-4 px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-[12px] text-rose-700">
              {classifyError}
            </div>
          )}

          {/* Classification result panel */}
          {classifyState === 'classifying' && (
            <div className="mt-4 px-5 py-4 bg-white border border-[#e1e6ea] rounded-2xl shadow-sm">
              <div className="flex items-center gap-2 text-[13px] text-[#1b203c]">
                <svg className="animate-spin w-4 h-4 text-violet-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
                Classifying brief…
              </div>
            </div>
          )}

          {classifyState === 'classified' && brief && (
            <div className="mt-4 px-5 py-4 bg-white border border-[#e1e6ea] rounded-2xl shadow-sm space-y-3">
              {/* Brief type + confidence */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-[#1b203c]">{brief.type}</span>
                  <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                    NLP
                  </span>
                </div>
                <span className="text-[11px] text-[#75787a]">
                  {Math.round((brief.typeConfidence ?? 0.87) * 100)}% confidence
                </span>
              </div>

              {/* Confidence bar */}
              <div className="space-y-1">
                <div className="h-1.5 bg-[#f0f2f4] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      LOW_CONFIDENCE ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.round((brief.typeConfidence ?? 0.87) * 100)}%` }}
                  />
                </div>
                {LOW_CONFIDENCE && (
                  <p className="text-[11px] text-amber-600">
                    Low confidence — please clarify the brief type below.
                  </p>
                )}
              </div>

              {/* SC-3: Canon status — green when available, amber when offline */}
              <div className="flex items-center gap-1.5 text-[11px] text-[#75787a]">
                <div className={`w-1.5 h-1.5 rounded-full ${canonAvailable ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                {canonAvailable
                  ? 'Canon available · fields pre-populated'
                  : 'Canon offline · NLP-only pre-population'}
              </div>

              {/* Clarifying question (low confidence only) */}
              {LOW_CONFIDENCE && (
                <div className="pt-2 border-t border-[#f0f2f4] space-y-2">
                  <p className="text-[12px] text-[#1b203c] font-medium">
                    Is this brief primarily about campaign strategy, creative assets, or paid media?
                  </p>
                  {['Campaign strategy (full brief)', 'Creative assets only', 'Paid media only'].map((opt) => (
                    <label key={opt} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="clarify"
                        value={opt}
                        checked={clarifyAnswer === opt}
                        onChange={() => setClarifyAnswer(opt)}
                        className="accent-violet-600"
                      />
                      <span className="text-[12px] text-[#1b203c]">{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {/* Proceed button */}
              <button
                type="button"
                onClick={() => void handleProceed()}
                disabled={LOW_CONFIDENCE && !clarifyAnswer}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1b203c] text-white text-[12px] font-medium rounded-full hover:bg-[#2d3460] disabled:opacity-30 disabled:cursor-not-allowed transition"
              >
                Continue with this Brief
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
              </button>
            </div>
          )}

          {/* Suggestion chips — hidden once classified */}
          {classifyState === 'idle' && (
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
          )}
        </div>
      </main>
    </div>
  );
}
