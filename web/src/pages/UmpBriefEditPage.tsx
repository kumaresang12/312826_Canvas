import { useEffect, useMemo, useState } from 'react';
import { LuBell, LuLink, LuX } from 'react-icons/lu';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { getBrief, patchBrief, submitBrief } from '../api/ump-api';
import ChatPanel from '../components/brief/ChatPanel';
import SectionLabel from '../components/brief/SectionLabel';
import type { AgentInfo, ChatMessage } from '../components/brief/types';
import { useBriefStream } from '../features/agui/useBriefStream';
import type { Brief } from '../types/brief';
import { getBrandPack, getBudget, getObjective, getRegions } from '../utils/briefView';

// AG-UI streaming is the only brief-creation path. Brief is created and
// enriched via POST /v1/briefs:stream; per-block shimmer hydrates as
// STATE_DELTA events arrive from intent_extractor → audience_matcher →
// competitor_searcher → kpi_recommender. Seeded by the seed_being_demo_data
// Alembic migration.
const AGUI_TENANT_SLUG = 'being-global';

type Phase =
  | 'generating'
  | 'selectAudience'
  | 'competitive'
  | 'messaging'
  | 'channels'
  | 'kpi'
  | 'timeline'
  | 'complete'
  | 'submitted';

const AGENT_DEFS = [
  { id: 'intent_extractor',    letter: 'I', name: 'Intent Extractor',   color: 'bg-violet-200' },
  { id: 'audience_matcher',    letter: 'A', name: 'Audience Matcher',   color: 'bg-emerald-200' },
  { id: 'competitor_searcher', letter: 'C', name: 'Competitor Search',  color: 'bg-rose-200' },
  { id: 'kpi_recommender',     letter: 'K', name: 'KPI Recommender',    color: 'bg-amber-200' },
];

// Derive agent progress from orchestrationLog rather than a fake clock.
// While the stream is running, agents without a log entry render as queued.
function agentsFromBrief(brief: Brief | null, streamRunning: boolean): AgentInfo[] {
  const log = brief?.orchestrationLog ?? [];
  return AGENT_DEFS.map((a) => {
    const entry = log.find((e) => e.step_name === a.id);
    if (entry?.status === 'completed') {
      return { ...a, status: 'done' as const, progress: 100, detail: 'done' };
    }
    if (entry?.status === 'running') {
      return { ...a, status: 'running' as const, progress: 60, detail: 'working…' };
    }
    return {
      ...a,
      status: 'queued' as const,
      progress: 0,
      detail: streamRunning ? 'queued' : 'idle',
    };
  });
}

export default function UmpBriefEditPage() {
  const { projectId, briefId } = useParams<{ projectId: string; briefId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [brief, setBrief] = useState<Brief | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('generating');
  const [selectedAudience, setSelectedAudience] = useState<string | undefined>();
  const [competitiveContext, setCompetitiveContext] = useState('');
  const [messaging, setMessaging] = useState('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [selectedKpis, setSelectedKpis] = useState<string[]>([]);
  const [customKpi, setCustomKpi] = useState('');
  const [customKpiUserMessage, setCustomKpiUserMessage] = useState('');
  const [region, setRegion] = useState<string[]>([]);
  const [regionDraft, setRegionDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // SC-3: Canon offline — from URL param (forwarded from NewPage) OR API response field
  const canonOffline = searchParams.get('canon') === 'down' || brief?.canonAvailable === false;

  const initialPrompt = searchParams.get('prompt') || brief?.prompt || '';

  const briefStream = useBriefStream({
    url: '/v1/briefs:stream',
    projectId: projectId ?? '',
    tenantId: AGUI_TENANT_SLUG,
  });

  // If briefId === 'pending' we arrived from UmpBriefNewPage before the API
  // call was made — start the stream now. Otherwise hydrate from getBrief.
  useEffect(() => {
    if (!projectId) return;
    if (briefId === 'pending') {
      const prompt = searchParams.get('prompt') || '';
      void briefStream.run(prompt);
      return;
    }
    if (!briefId) return;
    // Stream may have already hydrated the brief and navigated /pending → /<id>;
    // skip the redundant getBrief to avoid a stale "Couldn't load brief" toast.
    if (brief && brief.id === briefId) return;
    getBrief(briefId)
      .then((b) => {
        setBrief(b);
        setLoadError(null);
        if (b.selectedAudience) setSelectedAudience(b.selectedAudience);
        if (b.competitiveContext) setCompetitiveContext(b.competitiveContext);
        if (b.messaging) setMessaging(b.messaging);
        if (b.selectedChannels?.length) setSelectedChannels(b.selectedChannels);
        if (b.selectedKpis?.length) setSelectedKpis(b.selectedKpis);
        if (b.region?.length) setRegion(b.region);
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'Failed to load brief');
      });
  }, [briefId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mirror streamed brief into local state on every STATE_DELTA so per-block
  // shimmer flips to data as soon as each field lands.
  useEffect(() => {
    const streamed = briefStream.brief;
    if (!streamed.id) return;
    if (briefId !== 'pending' && briefId !== streamed.id) return;
    setBrief(streamed as unknown as Brief);
    setLoadError(null);
  }, [briefStream.brief, briefId]);

  // First id from the stream → replace /pending in the URL with the real id.
  useEffect(() => {
    if (!projectId || briefId !== 'pending') return;
    if (!briefStream.brief.id) return;
    const prompt = searchParams.get('prompt') || '';
    navigate(
      `/home/projects/${projectId}/brief/${briefStream.brief.id}?prompt=${encodeURIComponent(prompt)}`,
      { replace: true },
    );
  }, [briefStream.brief.id, briefId, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bubble streaming errors into the page's existing loadError banner.
  useEffect(() => {
    if (briefStream.error) setLoadError(briefStream.error);
  }, [briefStream.error]);

  // Transition out of generating once the stream has finished AND the brief
  // is in local state. No fake timer — the wait is the real wait.
  useEffect(() => {
    if (briefStream.isRunning) return;
    if (brief !== null && phase === 'generating') setPhase('selectAudience');
  }, [briefStream.isRunning, brief, phase]);

  const completeness = useMemo(() => {
    let n = 0;
    if (selectedAudience) n++;
    if (competitiveContext.trim().length > 0) n++;
    if (messaging.trim().length > 0) n++;
    if (selectedChannels.length > 0) n++;
    if (selectedKpis.length >= 2) n++;
    if (region.length > 0) n++;
    return Math.round((n / 6) * 100);
  }, [selectedAudience, competitiveContext, messaging, selectedChannels, selectedKpis, region]);

  useEffect(() => {
    if (completeness === 100 && phase !== 'complete' && phase !== 'submitted') setPhase('complete');
  }, [completeness, phase]);

  function selectAudience(id: string) {
    setSelectedAudience(id);
    if (briefId) void patchBrief(briefId, { selectedAudience: id });
    setPhase('competitive');
  }

  function toggleChannel(id: string) {
    const next = selectedChannels.includes(id)
      ? selectedChannels.filter((x) => x !== id)
      : [...selectedChannels, id];
    setSelectedChannels(next);
    if (briefId) void patchBrief(briefId, { selectedChannels: next });
    if (phase === 'channels') setPhase('kpi');
  }

  function toggleKpi(id: string) {
    const next = selectedKpis.includes(id)
      ? selectedKpis.filter((x) => x !== id)
      : [...selectedKpis, id];
    setSelectedKpis(next);
    if (briefId) void patchBrief(briefId, { selectedKpis: next });
    if (next.length >= 2 && phase === 'kpi') setPhase('timeline');
  }

  function handleChatSubmit(text: string) {
    if (phase === 'competitive') {
      setCompetitiveContext(text);
      if (briefId) void patchBrief(briefId, { competitiveContext: text });
      setPhase('messaging');
    } else if (phase === 'messaging') {
      setMessaging(text);
      if (briefId) void patchBrief(briefId, { messaging: text });
      setPhase('channels');
    } else if (phase === 'kpi' || phase === 'timeline' || phase === 'complete') {
      const cleaned = text.replace(/^add a kpi[:\-]?\s*/i, '').trim();
      setCustomKpiUserMessage(text);
      setCustomKpi(cleaned.length > 30 ? cleaned.slice(0, 30) : cleaned || 'Custom KPI');
    }
  }

  function commitRegion() {
    const tag = regionDraft.trim();
    if (!tag) return;
    if (!region.includes(tag)) setRegion((r) => [...r, tag]);
    setRegionDraft('');
  }

  async function handleSubmit() {
    if (submitting || !briefId) return;
    setSubmitting(true);
    await submitBrief(briefId);
    if (projectId) localStorage.setItem(`ump:brief:${projectId}`, 'InReview');
    // SC-6: brief is no longer a recoverable draft
    localStorage.removeItem('ump_draft_brief_id');
    localStorage.removeItem('ump_draft_project_id');
    setPhase('submitted');
    setTimeout(() => navigate('/home/briefs'), 1500);
  }

  const messages: ChatMessage[] = useMemo(() => {
    const m: ChatMessage[] = [];
    if (initialPrompt) m.push({ from: 'user', text: initialPrompt });
    m.push({ text: 'This looks like a Campaign Brief, right?', action: { label: 'Continue with this Brief', icon: '✓' } });

    const log = brief?.orchestrationLog ?? [];
    const completedSteps = log.filter((e) => e.status === 'completed').map((e) => e.step_name);
    const objectiveStr = getObjective(brief);

    if (phase === 'generating') {
      m.push({
        text: 'Your brief is generating…',
        agentTask: agentsFromBrief(brief, briefStream.isRunning),
      });
      if (completedSteps.includes('intent_extractor') && objectiveStr) {
        m.push({
          text: `Objective extracted: "${objectiveStr.slice(0, 100)}${objectiveStr.length > 100 ? '…' : ''}"`,
        });
      }
      if (completedSteps.includes('intent_extractor')) {
        const { amount, currency } = getBudget(brief);
        if (amount) {
          m.push({ text: `Budget identified: ${currency} £${amount.toLocaleString()} — within annual envelope.` });
        }
      }
      if (completedSteps.includes('audience_matcher')) {
        const count = brief?.audienceOptions?.length ?? 0;
        const regions = getRegions(brief);
        const reg = regions.length ? regions[0] : 'UK';
        m.push({ text: `Found ${count} ${reg} audience segments.` });
      }
      return m;
    }

    const stepLabel: Record<string, string> = {
      intent_extractor: `Objective extracted from your prompt${objectiveStr ? `: "${objectiveStr.slice(0, 80)}${objectiveStr.length > 80 ? '…' : ''}"` : '.'}`,
      audience_matcher: `Found ${brief?.audienceOptions?.length ?? 0} audience segments via AI.`,
      competitor_searcher: `Found ${brief?.competitorRefs?.length ?? 0} relevant competitor campaigns.`,
      kpi_recommender: `KPI suggestions ready.`,
    };
    if (completedSteps.length > 0) {
      completedSteps.forEach((step) => {
        if (stepLabel[step]) m.push({ text: stepLabel[step] });
      });
    } else {
      m.push({ text: 'Brief created.' });
    }

    if (phase === 'selectAudience') {
      m.push({ text: 'Select an audience segment.' });
    } else {
      m.push({ text: 'Select an audience segment.', action: { label: 'Audience segment selected', icon: '✓', done: true } });
    }

    if (['competitive', 'messaging', 'channels', 'kpi', 'timeline', 'complete', 'submitted'].includes(phase)) {
      const compCount = brief?.competitorRefs?.length ?? 2;
      m.push({
        text: `${compCount} relevant competitor campaign${compCount !== 1 ? 's' : ''} were found. What's the competitive context?`,
        action: phase === 'competitive' ? { label: 'I need some help' } : undefined,
      });
    }
    if (['messaging', 'channels', 'kpi', 'timeline', 'complete', 'submitted'].includes(phase)) {
      m.push({ text: 'Describe the messaging architecture for this campaign.' });
    }
    if (['channels', 'kpi', 'timeline', 'complete', 'submitted'].includes(phase)) {
      m.push({ text: 'Select channels. Below is last year\'s performance data.', referenceCard: { label: 'Channel performance' } });
    }
    if (['kpi', 'timeline', 'complete', 'submitted'].includes(phase)) {
      m.push({ text: 'Pick KPIs that match your objective. Add your own if needed.' });
    }
    if (customKpiUserMessage) m.push({ from: 'user', text: customKpiUserMessage });
    if (customKpi.trim()) m.push({ text: 'Great! KPI added!', kpiChip: { label: customKpi, value: '≥ 2,000,000' } });
    if (['timeline', 'complete', 'submitted'].includes(phase)) {
      const launch = brief?.timeline?.launch;
      const launchLabel = launch
        ? new Date(launch).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'April 1st, 2026';
      m.push({ text: `Confirmed that Launch date is ${launchLabel}.`, action: { label: 'Yes, continue with this', icon: '✓' } });
    }
    if (phase === 'complete' || phase === 'submitted') {
      const inFlight = submitting || phase === 'submitted';
      m.push({
        text: 'Your brief is completed! Do you want to submit it?',
        action: { label: inFlight ? 'Submitting…' : 'Yes, I want to submit', icon: '▷', onClick: inFlight ? undefined : () => void handleSubmit() },
      });
    }
    if (phase === 'submitted') m.push({ text: 'Submitted. The approver has been notified.' });
    return m;
  }, [phase, brief, briefStream.isRunning, customKpi, customKpiUserMessage, submitting, initialPrompt]); // eslint-disable-line react-hooks/exhaustive-deps

  const isGenerating = phase === 'generating';
  const isStreaming = briefStream.isRunning;
  const backUrl = `/home/ump/projects/${projectId ?? ''}`;

  // Per-block readiness — flips from shimmer → data the moment the relevant
  // STATE_DELTA lands. Blocks appear as soon as the brief id exists so
  // shimmer has a place to live.
  const hasBriefShell = !!brief?.id;
  const audienceReady = (brief?.audienceOptions?.length ?? 0) > 0;
  const competitorReady = (brief?.competitorRefs?.length ?? 0) > 0;
  const channelsReady = (brief?.channels?.length ?? 0) > 0;
  const kpisReady = (brief?.kpiSuggestions?.length ?? 0) > 0;
  const audienceShimmer = isStreaming && !audienceReady;
  const competitorShimmer = isStreaming && !competitorReady;
  const channelsShimmer = isStreaming && !channelsReady;
  const kpisShimmer = isStreaming && !kpisReady;

  return (
    <div className="min-h-screen flex flex-col bg-cream-50" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="flex items-center justify-between px-8 py-4 border-b border-ink-200/40 bg-white/40 backdrop-blur-sm">
        <nav className="flex items-center gap-2 text-xs text-ink-500">
          <Link to="/home" className="hover:text-ink-900">Home</Link>
          <span>/</span>
          <Link to={backUrl} className="hover:text-ink-900">Brief Creation</Link>
          <span>/</span>
          <span className="text-ink-900 font-medium">{brief ? `Brief ${briefId?.slice(-6)}` : '…'}</span>
        </nav>
        <Link to={backUrl} className="text-xl text-ink-500 hover:text-ink-900 leading-none">
          <LuX size={16} />
        </Link>
      </header>

      {loadError && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-full text-xs shadow-lg">
          <span>Couldn&apos;t load brief data.</span>
          <button
            onClick={() => {
              setLoadError(null);
              if (briefId && briefId !== 'pending') {
                getBrief(briefId).then(setBrief).catch(() => setLoadError('Retry failed.'));
              }
            }}
            className="underline underline-offset-2"
          >
            Retry
          </button>
          <button onClick={() => setLoadError(null)} className="ml-2 text-white/70 hover:text-white" aria-label="Dismiss">
            <LuX size={14} />
          </button>
        </div>
      )}

      {brief && brief.typeConfidence < 0.70 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-amber-100 text-amber-800 rounded-full text-xs border border-amber-300 shadow">
          ⚠ Low confidence ({Math.round(brief.typeConfidence * 100)}%) · NLP-only pre-population
        </div>
      )}

      {phase === 'complete' && !bannerDismissed && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-ink-900 text-white rounded-full text-xs shadow-lg">
          <LuBell size={14} strokeWidth={1.75} />
          <span>Your brief is completed! You can now submit it.</span>
          <button onClick={() => setBannerDismissed(true)} className="ml-2 text-white/70 hover:text-white" aria-label="Dismiss">
            <LuX size={14} />
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative">
        <ChatPanel
          prompt={initialPrompt}
          messages={messages}
          collapsed={chatCollapsed}
          onToggleCollapsed={() => setChatCollapsed((v) => !v)}
          onSubmit={isGenerating ? undefined : handleChatSubmit}
          inputPlaceholder={
            phase === 'competitive' ? 'Write the competitive context…'
            : phase === 'messaging' ? 'Describe the messaging architecture…'
            : (phase === 'kpi' || phase === 'timeline' || phase === 'complete') ? 'Add a KPI: e.g. reach 2 million impressions'
            : 'Type your prompt'
          }
        />

        <div className={`flex-1 overflow-y-auto p-8 ${chatCollapsed ? 'pl-14' : ''}`}>
          <div className="space-y-8 max-w-3xl">
            {/* Title block */}
            {hasBriefShell ? (
              <div>
                <div className="flex items-start justify-between mb-1">
                  <div className="text-[10px] text-ink-400 font-medium uppercase tracking-wider">v{brief?.version ?? '1.0.0'}</div>
                  <div className="text-[10px] text-ink-400">Last edited just now</div>
                </div>
                <h1 className="text-3xl font-semibold text-ink-900 tracking-tight">
                  {brief ? `${brief.type} · ${brief.projectId}` : 'Brand 1 Campaign Brief'}
                </h1>
                <div className="text-[11px] text-ink-500 mt-1">Brief ID: {briefId}</div>
                {brief && !isGenerating && (
                  <div className="flex items-center gap-3 mt-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-ink-500">
                      <div className="w-24 h-1 bg-ink-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-violet-400 transition-all"
                          style={{ width: `${Math.round((brief.typeConfidence ?? 0.87) * 100)}%` }}
                        />
                      </div>
                      <span>{Math.round((brief.typeConfidence ?? 0.87) * 100)}% NLP confidence</span>
                    </div>
                    <span className="text-ink-300">·</span>
                    <span className="text-[11px] text-ink-500">
                      {brief.orchestrationLog?.filter((e) => e.status === 'completed').length ?? 0} of 4 agents completed
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Objective */}
            {hasBriefShell && (() => {
              const objective = getObjective(brief);
              if (!objective && isStreaming) {
                return (
                  <div className="grid grid-cols-[140px_1fr] gap-8">
                    <SectionLabel label="Objective" status="active" source="nlp_extracted" hint="Extracting…" />
                    <div className="space-y-2">
                      <div className="h-3 w-full shimmer rounded" />
                      <div className="h-3 w-3/4 shimmer rounded" />
                    </div>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-[140px_1fr] gap-8">
                  <SectionLabel label="Objective" status="complete" source="nlp_extracted" />
                  <p className="text-sm text-ink-700 leading-relaxed">
                    {objective || <span className="text-ink-400 italic">Objective not yet extracted — refine the prompt or PATCH the brief.</span>}
                  </p>
                </div>
              );
            })()}

            {/* Budget */}
            {hasBriefShell && (() => {
              const { amount, currency, envelope } = getBudget(brief);
              if (!amount && isStreaming) {
                return (
                  <div className="grid grid-cols-[140px_1fr] gap-8">
                    <SectionLabel label="Budget" status="active" source="nlp_extracted" hint="Extracting…" />
                    <div className="space-y-2">
                      <div className="h-5 w-32 shimmer rounded" />
                      <div className="h-1.5 w-full shimmer rounded-full" />
                    </div>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-[140px_1fr] gap-8">
                  <SectionLabel label="Budget" status="complete" source="nlp_extracted" />
                  <div>
                    <div className="text-base font-medium text-ink-900">
                      {currency} £{amount ? amount.toLocaleString() : '—'}
                    </div>
                    <div className="mt-3">
                      <div className="text-[11px] text-ink-400 mb-1">
                        {envelope ? `Envelope ${currency} £${envelope.toLocaleString()} / year` : 'Annual envelope'}
                      </div>
                      <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                        <div className="h-full bg-ink-900 transition-all duration-700" style={{ width: envelope ? `${Math.min(100, (amount / envelope) * 100)}%` : '22%' }} />
                      </div>
                      <div className="text-[11px] text-ink-400 mt-1 text-right">Within envelope</div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Brand context — Canon-enriched (RIAI-4147). Renders only when
                canonAvailable AND at least one brand-pack field is present. */}
            {hasBriefShell && (() => {
              const pack = getBrandPack(brief);
              const hasAny = pack.keyMessage || pack.toneOfVoice || pack.competitiveContext || pack.campaignInsights;
              if (!hasAny || canonOffline) return null;
              return (
                <div className="grid grid-cols-[140px_1fr] gap-8">
                  <SectionLabel
                    label="Brand context"
                    status="complete"
                    source="canon_enriched"
                    hint="From Canon brand pack"
                  />
                  <div className="space-y-3 text-sm text-ink-700">
                    {pack.keyMessage && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-ink-400 mb-0.5">Key message</div>
                        <p className="leading-relaxed">{pack.keyMessage}</p>
                      </div>
                    )}
                    {pack.toneOfVoice && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-ink-400 mb-0.5">Tone of voice</div>
                        <p className="leading-relaxed">{pack.toneOfVoice}</p>
                      </div>
                    )}
                    {pack.competitiveContext && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-ink-400 mb-0.5">Competitive context</div>
                        <p className="leading-relaxed">{pack.competitiveContext}</p>
                      </div>
                    )}
                    {pack.campaignInsights && (
                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-ink-400 mb-0.5">Campaign insights</div>
                        <p className="leading-relaxed">{pack.campaignInsights}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Audience */}
            {hasBriefShell && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel
                  label="Audience"
                  status={audienceShimmer ? 'active' : selectedAudience ? 'complete' : 'active'}
                  hint={audienceShimmer ? 'Analysing via AI…' : `${brief?.audienceOptions?.length ?? 0} segments found`}
                  source={canonOffline ? 'nlp_extracted' : 'canon_enriched'}
                />
                <div className="space-y-2">
                  {audienceShimmer ? (
                    <>
                      <div className="h-16 shimmer rounded-xl" />
                      <div className="h-16 shimmer rounded-xl" />
                      <div className="h-16 shimmer rounded-xl" />
                    </>
                  ) : (
                    <>
                      <div className="text-xs text-ink-500 mb-2">Select audience(s).</div>
                      {(brief?.audienceOptions ?? []).map((a) => {
                        const sel = selectedAudience === a.id;
                        return (
                          <div key={a.id} className="flex items-center justify-between bg-cream-50 border border-ink-100 rounded-xl px-4 py-3">
                            <div>
                              <div className="text-sm font-medium text-ink-900">{a.name}</div>
                              <div className="text-[11px] text-ink-500 mt-0.5">Engagement rate {a.engagementRate}% · {a.source}</div>
                            </div>
                            <button
                              onClick={() => selectAudience(a.id)}
                              disabled={isGenerating}
                              className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${sel ? 'bg-ink-900 text-white' : 'bg-white text-ink-900 border border-ink-200 hover:bg-ink-100'} disabled:opacity-50`}
                            >
                              {sel ? 'Selected' : 'Select'}
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Competitor refs */}
            {hasBriefShell && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel label="Competitor References" status={competitorShimmer ? 'active' : 'complete'} hint={competitorShimmer ? 'Searching…' : undefined} />
                {competitorShimmer ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="h-28 shimmer rounded-xl" />
                    <div className="h-28 shimmer rounded-xl" />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {(brief?.competitorRefs ?? []).map((c) => (
                      <div key={c.id} className="bg-cream-50 border border-ink-100 rounded-xl p-4 h-28 flex flex-col justify-between">
                        <div>
                          <div className="text-sm font-medium text-ink-900">{c.brand}</div>
                          <div className="text-[11px] text-ink-500">{c.campaign} · {c.year}</div>
                        </div>
                        <button className="self-start inline-flex items-center gap-1 px-3 py-1 bg-white border border-ink-200 rounded-full text-[11px] text-ink-700">
                          View <LuLink size={10} strokeWidth={1.75} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Competitive Context */}
            {!isGenerating && selectedAudience && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel
                  label="Competitive Context"
                  status={competitiveContext.length > 0 ? 'complete' : 'active'}
                  hint={competitiveContext.length > 0 ? undefined : 'Reply in the chat →'}
                />
                {competitiveContext.length > 0 ? (
                  <p className="text-sm text-ink-700 leading-relaxed">{competitiveContext}</p>
                ) : (
                  <div className="text-xs text-ink-400 italic px-4 py-3 bg-cream-50 border border-dashed border-ink-200 rounded-xl">
                    Awaiting your reply in the chat…
                  </div>
                )}
              </div>
            )}

            {/* Messaging */}
            {!isGenerating && competitiveContext.length > 0 && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel
                  label="Messaging"
                  status={messaging.length > 0 ? 'complete' : 'active'}
                  hint={messaging.length > 0 ? `${brief?.competitorRefs?.length ?? 2} competitor campaigns found` : 'Reply in the chat →'}
                />
                {messaging.length > 0 ? (
                  <p className="text-sm text-ink-700 leading-relaxed">{messaging}</p>
                ) : (
                  <div className="text-xs text-ink-400 italic px-4 py-3 bg-cream-50 border border-dashed border-ink-200 rounded-xl">
                    Awaiting your reply in the chat…
                  </div>
                )}
              </div>
            )}

            {/* Channels */}
            {hasBriefShell && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel label="Channels" status={channelsShimmer ? 'active' : selectedChannels.length > 0 ? 'complete' : 'active'} hint={channelsShimmer ? 'Ranking…' : undefined} />
                {channelsShimmer ? (
                  <div className="space-y-2">
                    <div className="h-12 shimmer rounded-xl" />
                    <div className="h-12 shimmer rounded-xl" />
                    <div className="h-12 shimmer rounded-xl" />
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(brief?.channels ?? []).map((ch) => {
                      const sel = selectedChannels.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          onClick={() => toggleChannel(ch.id)}
                          className={`w-full flex items-center justify-between bg-cream-50 border rounded-xl px-4 py-3 transition text-left ${sel ? 'border-ink-900' : 'border-ink-100 hover:border-ink-200'}`}
                        >
                          <div>
                            <div className="text-sm font-medium text-ink-900">{ch.name}</div>
                            <div className="text-[11px] text-ink-500">Engagement rate {ch.engagementRate}%</div>
                          </div>
                          <div className={`w-4 h-4 rounded-full border-2 ${sel ? 'bg-ink-900 border-ink-900' : 'border-ink-300'}`} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* KPIs */}
            {hasBriefShell && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel
                  label="KPI"
                  status={kpisShimmer ? 'active' : selectedKpis.length >= 2 ? 'complete' : 'active'}
                  hint={kpisShimmer ? 'Ranking…' : 'Suggested from your stated objective'}
                  source="nlp_extracted"
                />
                <div>
                  {kpisShimmer ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-20 shimmer rounded-xl" />
                      <div className="h-20 shimmer rounded-xl" />
                      <div className="h-20 shimmer rounded-xl" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-3">
                      {(brief?.kpiSuggestions ?? []).map((k) => {
                        const sel = selectedKpis.includes(k.id);
                        return (
                          <button
                            key={k.id}
                            onClick={() => toggleKpi(k.id)}
                            className={`text-left bg-cream-50 border rounded-xl px-3 py-3 transition ${sel ? 'border-ink-900' : 'border-ink-100 hover:border-ink-200'}`}
                          >
                            <div className="text-[11px] text-ink-500 mb-0.5">{k.name}</div>
                            <div className="text-sm font-medium text-ink-900">{k.target}</div>
                            {sel && <div className="mt-2 text-[10px] text-emerald-600 font-medium">✓ Selected</div>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {customKpi && (
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-2 bg-cream-50 border border-ink-200 rounded-xl text-xs text-ink-900">
                      <span className="font-medium">{customKpi}</span>
                      <span className="text-ink-400">≥ 2,000,000</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Region */}
            {!isGenerating && selectedKpis.length >= 2 && (
              <div className="grid grid-cols-[140px_1fr] gap-8">
                <SectionLabel label="Region" status={region.length > 0 ? 'complete' : 'active'} />
                <div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {(brief?.region ?? region).map((r) => (
                      <span key={r} className="px-3 py-1 bg-ink-900 text-white rounded-full text-xs font-medium">{r}</span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={regionDraft}
                      onChange={(e) => setRegionDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitRegion(); } }}
                      placeholder="Add region…"
                      className="px-4 py-2 bg-cream-50 border border-ink-200 rounded-xl text-sm text-ink-900 placeholder:text-ink-400 outline-none focus:border-ink-400 transition"
                    />
                    <button onClick={commitRegion} className="px-4 py-2 bg-ink-900 text-white rounded-xl text-xs hover:bg-ink-700 transition">Add</button>
                  </div>
                </div>
              </div>
            )}

            {/* Completeness footer */}
            {!isGenerating && (
              <div className="pt-4 pb-8 border-t border-ink-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-32 h-1.5 bg-ink-100 rounded-full overflow-hidden">
                    <div className="h-full bg-ink-900 transition-all duration-500" style={{ width: `${completeness}%` }} />
                  </div>
                  <span className="text-xs text-ink-500">{completeness}% complete</span>
                </div>
                {phase === 'complete' && (
                  <button
                    onClick={() => void handleSubmit()}
                    disabled={submitting}
                    className="px-5 py-2 bg-ink-900 text-white rounded-full text-sm font-medium hover:bg-ink-700 disabled:opacity-50 transition"
                  >
                    {submitting ? 'Submitting…' : 'Submit for Review'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
