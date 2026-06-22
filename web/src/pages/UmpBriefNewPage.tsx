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

import { listProjectBriefs } from '../api/ump-api';
import { BRIEF_VIEW_SUBMITTED } from '../constants/briefView';
import type { Brief, BriefState } from '../types/brief';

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

const BRIEF_STATE_BADGE: Record<BriefState, string> = {
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  InReview: 'bg-amber-50 text-amber-700 border-amber-100',
  Locked: 'bg-ink-100 text-ink-600 border-ink-200',
  Draft: 'bg-ink-50 text-ink-600 border-ink-200',
};

// Stub data for Being-shell Apps quick-access popover (RIAI-3656 demo).
// Replaced with a real app registry once the Being shell ships. (The former
// STUB_PROJECTS list was dropped in RIAI-5585 — the bottom-left affordance is
// now the on-page Brief list, not a project route.)
const STUB_APPS = [
  { name: 'Briefing', path: '/home', current: true },
  { name: 'Memory', path: '/home/memory', current: false },
  { name: 'Workflow', path: '/home/workflow', current: false },
];

// SC-6: draft recovery — survive a tab close/disconnect between intake
// and the streamed brief completing.
const DRAFT_BRIEF_KEY = 'ump_draft_brief_id';
const DRAFT_PROJECT_KEY = 'ump_draft_project_id';
// RIAI-6124: restore intent text when user navigates back from the brief page.
// Key is project-scoped so intents don't bleed across projects.
const INTENT_DRAFT_KEY = 'ump_intent_draft';
const INTENT_MAX_CHARS = 2000;

export default function UmpBriefNewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [draftRecovery, setDraftRecovery] = useState<{ briefId: string; projectId: string } | null>(null);
  // Being-shell quick-access popover state — only one open at a time.
  const [openPopover, setOpenPopover] = useState<'profile' | 'projects' | 'apps' | null>(null);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);
  // RIAI-5585: Brief list shown below the hero (scroll target). Lists the
  // project's previously created/submitted briefs so the user can reference
  // them while creating a new one.
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [briefsLoading, setBriefsLoading] = useState(true);
  // RIAI-5585: scroll target for the footer "Brief list" affordance. The
  // bottom strip + centre chevron are scroll hints down to the list below,
  // NOT a route change — the briefs live on this same page now.
  const briefListRef = useRef<HTMLElement | null>(null);
  function scrollToBriefList() {
    setOpenPopover(null);
    briefListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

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

  // RIAI-5585: load the project's briefs for the list-below. Best-effort —
  // an empty/failed fetch just renders the empty state, never blocks intake.
  useEffect(() => {
    let alive = true;
    setBriefsLoading(true);
    listProjectBriefs(resolvedProjectId)
      .then((rows) => {
        if (alive) setBriefs(rows);
      })
      .catch(() => {
        if (alive) setBriefs([]);
      })
      .finally(() => {
        if (alive) setBriefsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [resolvedProjectId]);

  // Open a brief from the list. Draft → normal (editable) authoring view;
  // In Review / Approved → read-only review view via `?view=submitted`
  // (mirrors the Success-screen Pending Approval card; RIAI-5585).
  function openBrief(b: Brief) {
    const readonly = b.state === 'InReview' || b.state === 'Approved' || b.state === 'Locked';
    navigate(
      `/home/projects/${resolvedProjectId}/brief/${b.id}${readonly ? `?view=${BRIEF_VIEW_SUBMITTED}` : ''}`,
    );
  }

  function handleSubmit() {
    const text = prompt.trim().slice(0, INTENT_MAX_CHARS);
    if (!text) return;
    // SC-6: stash draft markers — the real brief id arrives via the stream
    // on the edit page and replaces 'pending' once the first STATE_DELTA lands.
    localStorage.setItem(DRAFT_BRIEF_KEY, 'pending');
    localStorage.setItem(DRAFT_PROJECT_KEY, resolvedProjectId);
    const canonSearch = canonDownParam ? '?canon=down' : '';
    // RIAI-6124: persist intent so it survives a back navigation (project-scoped).
    // Best-effort — storage can throw in private/restricted environments.
    try { sessionStorage.setItem(`${INTENT_DRAFT_KEY}_${resolvedProjectId}`, text); } catch { /* ignore */ }
    navigate(
      `/home/projects/${resolvedProjectId}/brief/pending${canonSearch}`,
      { state: { prompt: text } },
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

  // RIAI-6124: restore intent text on back navigation (project-scoped key;
  // re-runs if the project changes while this component stays mounted).
  useEffect(() => {
    try {
      setPrompt((sessionStorage.getItem(`${INTENT_DRAFT_KEY}_${resolvedProjectId}`) ?? '').slice(0, INTENT_MAX_CHARS));
    } catch {
      setPrompt('');
    }
  }, [resolvedProjectId]);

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
    // Outer wrapper is forced to flex-direction: column by the global
    // `.app-root > *` rule in styles/index.scss — so we add an INNER
    // wrapper that explicitly uses flex-row for the sidebar | main
    // layout. Without this, the w-14 aside stacks ABOVE the main column
    // instead of beside it, which made the icons look mid-page and the
    // hero look pushed down.
    <div
      ref={popoverRootRef}
      className="min-h-screen bg-white"
      style={{ fontFamily: 'Inter, sans-serif' }}
    >
      {/* RIAI-5585: the global `.app-root > *` rule forces this page's root to
          `overflow: hidden`, so the Brief list section below the hero was
          clipped — only reachable via programmatic scrollIntoView and impossible
          to wheel back up from. This inner wrapper is the real scroll container:
          the hero fills the first viewport, the Brief list scrolls in below, and
          the footer "Brief list" affordance smooth-scrolls to it both ways. */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="flex flex-row min-h-screen">
      {/* Being-app sidebar rail.
          RIAI-4963 #1 (Malavika round 2): match Figma layout — B. brand
          mark at TOP, divider, then the 4 nav icons stacked at BOTTOM.
          Previously the B. logo sat in the main content column and the
          icons were stacked from the top. */}
      <aside className="w-14 min-h-screen flex flex-col items-center justify-between py-5 border-r border-ink-100 relative">
        {/* Brand mark + divider — anchored to the TOP via justify-between */}
        <div className="flex flex-col items-center">
          <span className="text-base font-semibold text-ink-900 tracking-tight">B.</span>
          <div className="w-6 border-t border-ink-200 mt-8" />
        </div>
        {/* Nav icons — anchored to the BOTTOM via justify-between */}
        <div className="flex flex-col items-center gap-5 pb-1">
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
          <div className="relative">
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

      {/* Main content column. RIAI-4963 #1: the B. brand mark used to sit
          here at the top of the column. It now lives in the sidebar (per
          Figma) so the hero gets the vertical real estate it expects. */}
      <div className="flex-1 flex flex-col">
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
                maxLength={INTENT_MAX_CHARS}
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
            RIAI-4963 #1 (Malavika round 2): match Figma layout — each side
            now shows `Label  See all ›`, with a centered chevron-down
            "discover more" indicator between them. The label itself is the
            popover trigger (was a separate chevron button); "See all ›"
            navigates to the full list page. */}
        <footer className="px-8 pt-4 pb-5 grid grid-cols-3 items-end text-xs text-ink-500">
          {/* Brief list — bottom-left. RIAI-5585: renamed from "Project list"
              and rewired from a route change (/home/projects, a Canvas-specific
              page that broke the single-page intake → review demo) to a smooth
              scroll down to the Brief list section on THIS page. */}
          <div className="relative flex items-center gap-3 justify-self-start">
            <button
              type="button"
              onClick={scrollToBriefList}
              className="text-ink-500 hover:text-ink-900 transition"
            >
              Brief list
            </button>
          </div>

          {/* Centered "discover more" chevron — Figma decoration between the
              two corner groups. RIAI-5585: now an active scroll-hint down to
              the Brief list below. */}
          <div className="justify-self-center">
            <button
              type="button"
              onClick={scrollToBriefList}
              aria-label="Scroll to brief list"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white border border-ink-200 text-ink-400 hover:text-ink-700 hover:border-ink-300 transition"
            >
              <LuChevronDown size={14} />
            </button>
          </div>

          {/* Apps — bottom-right */}
          <div className="relative flex items-center gap-3 justify-self-end">
            <button
              type="button"
              onClick={() => toggle('apps')}
              className="text-ink-500 hover:text-ink-900 transition"
              aria-haspopup="menu"
              aria-expanded={openPopover === 'apps'}
            >
              Apps
            </button>
            <Link
              to="/home/apps"
              onClick={() => setOpenPopover(null)}
              className="inline-flex items-center gap-1 text-ink-400 hover:text-ink-700 transition"
            >
              See all
              <LuChevronRight size={12} />
            </Link>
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

      {/* RIAI-5585 — Brief list. Sits below the hero so the Create Brief
          screen stays a clean single-viewport intake; the chevron-down hint
          above invites the scroll down to it. Renamed from "Project list"
          per AC. Lists Draft / In Review / Approved briefs for this project
          with name, version and status; clicking opens the brief — read-only
          (?view=submitted) once it's In Review / Approved, editable for Draft. */}
      <section
        ref={briefListRef}
        id="brief-list"
        className="border-t border-ink-100 bg-white px-6 py-12 scroll-mt-4"
      >
        <div className="max-w-2xl mx-auto">
          <h2 className="text-[20px] font-semibold text-ink-900 mb-1">Brief list</h2>
          <p className="text-[13px] text-ink-500 mb-6">
            Previously created and submitted briefs for this project.
          </p>

          {briefsLoading ? (
            <p className="py-8 text-center text-[13px] text-ink-400">Loading briefs…</p>
          ) : briefs.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-400">
              No briefs yet — create your first one above.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 border border-ink-100 rounded-2xl overflow-hidden">
              {briefs.map((b) => {
                const label = b.state === 'InReview' ? 'In Review' : b.state;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => openBrief(b)}
                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-ink-50 transition"
                    >
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium text-ink-900 truncate">
                          {b.name ?? b.id}
                        </span>
                        <span className="block text-[12px] text-ink-400">v{b.version}</span>
                      </span>
                      <span
                        className={`shrink-0 px-3 py-1 rounded-full text-[12px] font-medium border ${BRIEF_STATE_BADGE[b.state]}`}
                      >
                        {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}
