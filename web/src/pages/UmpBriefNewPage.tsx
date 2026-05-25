import { useEffect, useRef, useState } from 'react';
import {
  LuArchive,
  LuCheck,
  LuChevronDown,
  LuChevronRight,
  LuHouse,
  LuPaperclip,
  LuSend,
  LuSettings,
  LuX,
} from 'react-icons/lu';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

// Brief intake — RIAI-4963 redesign. Matches "Delivery V0.1" Flow page
// Row 1 (Hello, Amara welcome screen). This screen is a pure intake
// surface: type a prompt, hit send, navigate to the brief edit page in
// /pending state. All classification, pre-fill-vs-DIY choice, and
// streaming happen inside the chat on the next screen — there is no
// intermediate classify panel here anymore.
const SUGGESTIONS = [
  'Q3 campaign brief for Being, targeting 25-34 females',
  'Channel strategy Brand1 Q2',
  'Tagline for Brand1, London market',
  'Mood board, Brand1 spring, earthy minimal',
];

// Stub data for Being-shell quick-access popovers (RIAI-3656 demo).
// Replaced with real project list + app registry once the Being shell ships.
const STUB_PROJECTS = [
  { id: 'brand-1-spring-2025', name: 'Brand 1 — Spring 2025' },
  { id: 'brand-2-summer-2025', name: 'Brand 2 — Summer 2025' },
  { id: 'being-q3-2026', name: 'Being — Q3 2026' },
];

const STUB_APPS = [
  { name: 'Briefing', path: '/home', current: true },
  { name: 'Memory', path: '/home/memory', current: false },
  { name: 'Workflow', path: '/home/workflow', current: false },
];

// SC-6: draft recovery — survive a tab close/disconnect between intake
// and the streamed brief completing.
const DRAFT_BRIEF_KEY = 'ump_draft_brief_id';
const DRAFT_PROJECT_KEY = 'ump_draft_project_id';

export default function UmpBriefNewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [draftRecovery, setDraftRecovery] = useState<{ briefId: string; projectId: string } | null>(null);
  // Being-shell quick-access popover state — only one open at a time.
  const [openPopover, setOpenPopover] = useState<'profile' | 'projects' | 'apps' | null>(null);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);

  // Close any open popover on outside click / Escape.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!popoverRootRef.current) return;
      if (!popoverRootRef.current.contains(e.target as Node)) setOpenPopover(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenPopover(null);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  function toggle(name: 'profile' | 'projects' | 'apps') {
    setOpenPopover((cur) => (cur === name ? null : name));
  }

  function handleSignOut() {
    // TODO(RIAI-3656): wire to real auth flow / logout endpoint.
    console.warn('TODO RIAI-3656: sign-out');
    setOpenPopover(null);
  }

  const resolvedProjectId = projectId ?? searchParams.get('projectId') ?? 'spring-2025';
  const canonDownParam = searchParams.get('canon') === 'down';

  function handleSubmit() {
    const text = prompt.trim();
    if (!text) return;
    // SC-6: stash draft markers — the real brief id arrives via the stream
    // on the edit page and replaces 'pending' once the first STATE_DELTA lands.
    localStorage.setItem(DRAFT_BRIEF_KEY, 'pending');
    localStorage.setItem(DRAFT_PROJECT_KEY, resolvedProjectId);
    const canonParam = canonDownParam ? '&canon=down' : '';
    navigate(
      `/home/projects/${resolvedProjectId}/brief/pending?prompt=${encodeURIComponent(text)}${canonParam}`,
    );
  }

  // Draft recovery banner on mount — only surfaces a real prior brief,
  // not the 'pending' marker (which would loop us straight back to streaming).
  useEffect(() => {
    const savedBriefId = localStorage.getItem(DRAFT_BRIEF_KEY);
    const savedProjectId = localStorage.getItem(DRAFT_PROJECT_KEY);
    if (savedBriefId && savedBriefId !== 'pending' && savedProjectId) {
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

  return (
    <div ref={popoverRootRef} className="min-h-screen flex bg-white" style={{ fontFamily: 'Inter, sans-serif' }}>
      {/* Being-app sidebar rail. RIAI-3656: icons wired to stub destinations
          ahead of the Being shell integration. */}
      <aside className="w-14 flex flex-col items-center py-5 gap-5 border-r border-ink-100 relative">
        <button
          type="button"
          onClick={() => navigate('/home/archive')}
          className="text-ink-500 hover:text-ink-900 transition"
          aria-label="Archive"
        >
          <LuArchive size={18} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => navigate('/home/settings')}
          className="text-ink-500 hover:text-ink-900 transition"
          aria-label="Settings"
        >
          <LuSettings size={18} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => navigate('/home')}
          className="text-ink-500 hover:text-ink-900 transition"
          aria-label="Home"
        >
          <LuHouse size={18} strokeWidth={1.5} />
        </button>
        <div className="mt-auto relative">
          <button
            type="button"
            onClick={() => toggle('profile')}
            className="w-7 h-7 rounded-full bg-ink-100 flex items-center justify-center text-[11px] font-medium text-ink-700 hover:bg-ink-200 transition"
            aria-label="Profile menu"
            aria-haspopup="menu"
            aria-expanded={openPopover === 'profile'}
          >
            S
          </button>
          {openPopover === 'profile' && (
            <div
              role="menu"
              className="absolute left-10 bottom-0 w-40 bg-white border border-ink-200 rounded-md shadow-lg py-1 text-xs text-ink-700 z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                className="w-full text-left px-3 py-2 hover:bg-ink-50 transition"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Floating banners — Canon offline + draft recovery */}
      {canonDownParam && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200 rounded-full text-xs text-amber-800 shadow-sm">
          Canon offline — brief will be initiated with NLP-only pre-population.
        </div>
      )}
      {draftRecovery && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 bg-violet-50 border border-violet-200 rounded-full text-xs text-violet-800 shadow-sm">
          <span>Unfinished brief draft from a previous session.</span>
          <button onClick={resumeDraft} className="font-medium underline underline-offset-2 hover:text-violet-900">
            Resume
          </button>
          <button onClick={dismissDraft} className="text-violet-400 hover:text-violet-700" aria-label="Dismiss">
            <LuX size={12} />
          </button>
        </div>
      )}

      {/* Main content column */}
      <div className="flex-1 flex flex-col">
        {/* Being brand mark — top-left */}
        <div className="px-8 py-6">
          <span className="text-xl font-semibold text-ink-900 tracking-tight">B.</span>
        </div>

        {/* Hero — centered */}
        <main className="flex-1 flex flex-col items-center justify-center px-6">
          <div className="w-full max-w-2xl text-center">
            <h1 className="text-[44px] leading-[1.15] font-semibold text-ink-900 tracking-tight">
              Hello, Amara.
              <br />
              What can I do for you?
            </h1>

            {/* Prompt input — pill */}
            <div className="mt-10 w-full bg-white rounded-2xl border border-ink-200 shadow-sm flex items-center gap-2 px-5 py-3">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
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

            {/* Suggestion chips */}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPrompt(s)}
                  className="px-4 py-2 bg-white border border-ink-200 rounded-full text-xs text-ink-700 hover:bg-ink-50 hover:border-ink-300 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* Bottom strip — Project list (left) + Apps quick access (right).
            RIAI-3656: chevrons toggle real popovers anchored above. */}
        <footer className="px-8 pt-4 pb-5 flex items-end justify-between text-xs text-ink-500">
          {/* Project list — bottom-left */}
          <div className="relative flex items-center gap-2">
            <span>Project list</span>
            <button
              type="button"
              onClick={() => toggle('projects')}
              className="w-6 h-6 rounded-full bg-white border border-ink-200 flex items-center justify-center text-ink-400 hover:text-ink-700 hover:border-ink-300 transition"
              aria-label="Expand project list"
              aria-haspopup="menu"
              aria-expanded={openPopover === 'projects'}
            >
              <LuChevronDown size={12} />
            </button>
            {openPopover === 'projects' && (
              <div
                role="menu"
                className="absolute left-0 bottom-9 w-64 bg-white border border-ink-200 rounded-md shadow-lg z-50"
              >
                <ul className="divide-y divide-ink-100">
                  {STUB_PROJECTS.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenPopover(null);
                          navigate(`/home/projects/${p.id}`);
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-ink-700 hover:bg-ink-50 transition"
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-ink-100 px-3 py-2 text-right">
                  <Link
                    to="/home/projects"
                    onClick={() => setOpenPopover(null)}
                    className="text-[11px] text-ink-600 hover:text-ink-900 underline underline-offset-2"
                  >
                    See all
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Apps — bottom-right */}
          <div className="relative flex items-center gap-2">
            <span>Apps</span>
            <button
              type="button"
              onClick={() => toggle('apps')}
              className="w-6 h-6 rounded-full bg-white border border-ink-200 flex items-center justify-center text-ink-400 hover:text-ink-700 hover:border-ink-300 transition"
              aria-label="Open apps launcher"
              aria-haspopup="menu"
              aria-expanded={openPopover === 'apps'}
            >
              <LuChevronDown size={12} />
            </button>
            {openPopover === 'apps' && (
              <div
                role="menu"
                className="absolute right-0 bottom-9 w-64 bg-white border border-ink-200 rounded-md shadow-lg z-50"
              >
                <ul className="divide-y divide-ink-100">
                  {STUB_APPS.map((app) => (
                    <li key={app.name}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenPopover(null);
                          if (!app.current) navigate(app.path);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs text-ink-700 hover:bg-ink-50 transition"
                      >
                        <span>{app.name}</span>
                        {app.current ? (
                          <LuCheck size={12} className="text-ink-700" />
                        ) : (
                          <LuChevronRight size={12} className="text-ink-400" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-ink-100 px-3 py-2 text-right">
                  <Link
                    to="/home/apps"
                    onClick={() => setOpenPopover(null)}
                    className="text-[11px] text-ink-600 hover:text-ink-900 underline underline-offset-2"
                  >
                    See all
                  </Link>
                </div>
              </div>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
