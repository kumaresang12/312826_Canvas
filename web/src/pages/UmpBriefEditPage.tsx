import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LuBell,
  LuChevronDown,
  LuMenu,
  LuPanelRight,
  LuPlus,
  LuSparkles,
  LuTrash2,
  LuX,
} from 'react-icons/lu';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { attachReference, deleteReference, getBrief, getChannels, getSectionCanonContext, getUmpBaseUrl, patchBrief, sectionChat, submitBrief, UmpApiError, UmpSessionExpiredError } from '../api/ump-api';
import type { WrtSectionContext } from '../api/ump-api';
import { popUmpReauthSnapshot, registerUmpReauthSnapshot } from '../api/umpReauth';
import AttachmentChip, { type Attachment, type AttachmentSource } from '../components/brief/AttachmentChip';
import CalendarPicker from '../components/brief/CalendarPicker';
import CanonPanel, { type CanonRailState, type FocusedBlock } from '../components/brief/CanonPanel';
import ChatPanel from '../components/brief/ChatPanel';
import { RichTextEditor } from '../components/brief/RichTextEditor';
import SectionCard, { WaitingForInput } from '../components/brief/SectionCard';
import { deriveCardState } from '../components/brief/sectionState';
import UmpSourceModal, { type UmpSourceRow } from '../components/brief/UmpSourceModal';
import UploadPicker, { type UploadSource } from '../components/brief/UploadPicker';
import type { AgentInfo, ChatMessage } from '../components/brief/types';
import { BRIEF_VIEW_SUBMITTED } from '../constants/briefView';
import { useBriefStream } from '../features/agui/useBriefStream';
import type { Brief } from '../types/brief';
import { formatBudgetAmount, getBrandPack, getBudget, getObjective } from '../utils/briefView';
import { timelineErrorMessage } from '../utils/timelineErrors';
import {
  CHANNEL_DISPLAY_NAMES,
  CHANNEL_ICON_MAP,
  DEFAULT_CHANNEL_ICON,
  PRIMARY_CHANNEL_NAMES,
  KPI_CALCULATIONS,
  KPI_METRIC_CATALOGUE,
  REGION_CATALOGUE,
  type ChannelCatalogueItem,
  type KpiCalculation,
  type KpiRow,
} from './briefCatalogues';

// Catalogues in ./briefCatalogues (KPI_METRIC_CATALOGUE, KPI_CALCULATIONS,
// REGION_CATALOGUE + KpiCalculation, KpiRow types, CHANNEL_ICON_MAP,
// PRIMARY_CHANNEL_NAMES, ChannelCatalogueItem) — imported above. (Sergio review on PR #486.)

// Stub Customer Base + Sales stats per selected region, matches Figma frame
// 22 numbers for UK / US / Asia. Other regions get placeholder TBC values.
// TODO(RIAI-3656): replace with Canon-sourced regional facts.
const REGION_STATS: Record<string, { customerBase: string; sales: string }> = {
  UK: { customerBase: '1.1M', sales: '£2.1M' },
  US: { customerBase: '0.9M', sales: '£1.8M' },
  Asia: { customerBase: '5.1M', sales: '£4.2M' },
  Japan: { customerBase: 'TBC', sales: 'TBC' },
  China: { customerBase: 'TBC', sales: 'TBC' },
  Canada: { customerBase: 'TBC', sales: 'TBC' },
  'North America': { customerBase: 'TBC', sales: 'TBC' },
};

// RIAI-4963 #6 (Malavika round 2): low-confidence chip removed from UI
// per Figma. Flip this to `true` to bring the chip back without
// reintroducing the markup. Data (brief.typeConfidence,
// extractedFields[*].confidence) stays on the wire either way.
const SHOW_LOW_CONFIDENCE_CHIP = false;

// sessionStorage key for reload-recovery of the pending prompt.
// Written on fresh navigation; cleared once the brief ID resolves. (RIAI-5853)
const PENDING_PROMPT_KEY = 'ump_pending_prompt';

// RIAI-4963 #8 (Malavika round 2): the stylised UK silhouette previously
// rendered above the Region stats is not in Figma. Removed; the
// per-region Customer Base + Sales table below is the canonical view.
// If/when Figma adds a real map widget we'll bring it back as a
// dedicated component, not an inline SVG.

// Stub audience-segment detail keyed by segment name (lowercased). The UMP
// seed (seed_being_demo_data) returns "Conscious 30s" / "Curl Conscious" /
// "Soft Ritualists"; we also keep the original Figma-named entries so the
// lookup is forward-compatible if the seed is later updated to match Figma.
// Pre-populates the photo / age / metrics table per Figma frame 03 until
// Canon serves richer audience records.
// TODO(RIAI-3656): replace with API-sourced fields when the audience
// ontology extends. Keep ordering deterministic — 5 metric rows per Figma.
const DEMO_AUDIENCE_DETAIL: Record<
  string,
  {
    ageRange: string;
    description: string;
    metrics: Array<{ label: string; value: string }>;
    primary?: boolean;
    imageBg?: string;
    imageUrl?: string;  // future Canon field (RIAI-3656); undefined until Canon serves audience imagery
  }
> = {
  // API-real segment names (seed_being_demo_data)
  'conscious 30s': {
    ageRange: '25-34',
    description:
      'Young professionals focused on prevention, hydration, and maintaining healthy skin through simple daily routines and accessible products.',
    primary: true,
    imageBg: 'linear-gradient(160deg, #e8d5c4 0%, #c9a890 60%, #a07858 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '€45' },
      { label: 'Science-Led', value: '61%' },
      { label: 'Social Discovery', value: '82%' },
      { label: 'Sustainable Packaging', value: '58%' },
      { label: 'Pays for Simplicity', value: '49%' },
    ],
  },
  'curl conscious': {
    ageRange: '25-35',
    description:
      'Consumers prioritising gentle formulations, simplified routines, and reliable products that support long-term skin comfort and balance.',
    imageBg: 'linear-gradient(160deg, #c9a88c 0%, #8a6248 60%, #5c3d2a 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '€58' },
      { label: 'Science-Led', value: '61%' },
      { label: 'Social Discovery', value: '82%' },
      { label: 'Sustainable Packaging', value: '58%' },
      { label: 'Pays for Simplicity', value: '49%' },
    ],
  },
  'soft ritualists': {
    ageRange: '30-45',
    description:
      'Affluent consumers viewing skincare as part of a broader wellness lifestyle centered around quality, rituals, and self-care.',
    imageBg: 'linear-gradient(160deg, #c4b8c4 0%, #7a6878 60%, #4a3d50 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '€110' },
      { label: 'Science-Led', value: '61%' },
      { label: 'Social Discovery', value: '82%' },
      { label: 'Sustainable Packaging', value: '58%' },
      { label: 'Pays for Simplicity', value: '49%' },
    ],
  },
  // Figma-named segments (kept for forward-compat if seed updates)
  'preventative skincare seekers': {
    ageRange: '20-30',
    description:
      'Early-career professionals starting a long-term skincare routine. They follow dermatologist creators on TikTok and Instagram, prefer minimal-ingredient products, and use Being primarily for SPF, retinoids, and barrier-repair serums.',
    primary: true,
    imageBg: 'linear-gradient(160deg, #e2cfc4 0%, #b89080 60%, #8a6055 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '$45-80' },
      { label: 'Science-Led', value: 'High' },
      { label: 'Social Discovery', value: 'Very High' },
      { label: 'Sustainable Packaging', value: 'Medium' },
      { label: 'Pays for Simplicity', value: 'High' },
    ],
  },
  'sensitive skin minimalists': {
    ageRange: '28-42',
    description:
      "Reactive-skin consumers who curate a short, fragrance-free routine. They trust dermatology endorsements and clinical claims, avoid trend-driven launches, and reach for Being's barrier-repair and ceramide ranges.",
    imageBg: 'linear-gradient(160deg, #d4cfc9 0%, #a09890 60%, #6e6560 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '$60-110' },
      { label: 'Science-Led', value: 'Very High' },
      { label: 'Social Discovery', value: 'Low' },
      { label: 'Sustainable Packaging', value: 'High' },
      { label: 'Pays for Simplicity', value: 'Very High' },
    ],
  },
  'premium wellness consumers': {
    ageRange: '35-55',
    description:
      'Affluent buyers who treat skincare as part of a broader wellness routine — pair Being with high-end supplements and treatments. Respond to provenance, sustainability credentials, and clinical efficacy data over price.',
    imageBg: 'linear-gradient(160deg, #d4b896 0%, #a07840 60%, #6e4e20 100%)',
    metrics: [
      { label: 'Monthly Spend', value: '$150-250' },
      { label: 'Science-Led', value: 'High' },
      { label: 'Social Discovery', value: 'Medium' },
      { label: 'Sustainable Packaging', value: 'Very High' },
      { label: 'Pays for Simplicity', value: 'High' },
    ],
  },
};

// AG-UI streaming is the only brief-creation path. Brief is created and
// enriched via POST /v1/briefs:stream; per-block shimmer hydrates as
// STATE_DELTA events arrive from intent_extractor → audience_matcher →
// competitor_searcher → kpi_recommender. Seeded by the seed_being_demo_data
// Alembic migration.
const AGUI_TENANT_SLUG = 'being-global';

// RIAI-5824: volatile authoring state preserved across an SSO re-auth
// round-trip. All fields optional — a snapshot may predate some edits.
interface ReauthSnapshot {
  selectedAudiences?: string[];
  selectedChannels?: string[];
  channelsDraft?: string[];
  selectedKpis?: string[];
  region?: string[];
  regionDraft?: string[];
  messaging?: string;
  competitiveContext?: string;
}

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

interface SectionCurrentFields {
  selectedAudience?: string;
  competitiveContext?: string;
  messaging?: string;
  selectedChannels?: string[];
  selectedKpis?: string[];
  region?: string[];
}

/** Validation rules per sectionId — constraints Raziya can surface to the user (RIAI-4685 AC4). */
const SECTION_VALIDATION: Record<WrtSectionContext['sectionId'], Record<string, unknown>> = {
  'audience-strategy': { required: ['selectedAudience'], minOptions: 1 },
  'channel-mix':       { required: ['selectedChannels'], minItems: { selectedChannels: 1 } },
  'kpi-review':        { required: ['selectedKpis'],     minItems: { selectedKpis: 2 } },
  'budget-planning':   { required: [] },
  'workflow-overview': {
    required: ['competitiveContext', 'messaging'],
    minLength: { competitiveContext: 10, messaging: 10 },
  },
};

// Shorten a free-text value to a short brief name (mirrors the server rule:
// <=6 words AND <=48 chars, truncated on a word boundary, trailing punctuation
// stripped). Returns "" when nothing usable remains. Shared by briefDisplayName
// (what to show) and briefNameResolved (whether a real name exists) so the two
// can never disagree and reintroduce the slug flash.
function shortBriefName(text: string): string {
  let s = text.trim().replace(/\s+/g, ' ');
  const term = s.search(/[.!?](\s|$)/);
  if (term > 0) s = s.slice(0, term);
  const words = s.split(' ');
  if (words.length > 6) s = words.slice(0, 6).join(' ');
  if (s.length > 48) {
    const clipped = s.slice(0, 48);
    const lastSpace = clipped.lastIndexOf(' ');
    s = lastSpace > 0 ? clipped.slice(0, lastSpace) : clipped;
  }
  return s.replace(/[\s.,;:-]+$/, '').trim();
}

// Brief sections that expose an attach-without-parse zone (RIAI-6155, FR-08).
// Today only the two rich-text sections carry the attach affordance.
type AttachBlock = 'competitiveContext' | 'messaging';

// Single source of truth for the UI-block → backend section_code mapping sent
// to POST /v1/briefs/{id}:attach. Codes are provisional pending OI-FRD-05 OQ-8
// (canonical section-code vocabulary + which sections get attachment zones);
// the backend currently treats section_code as an opaque bounded string.
const BLOCK_SECTION_CODE: Record<AttachBlock, string> = {
  competitiveContext: 'competitive_context',
  messaging: 'messaging',
};

// Canonical `section_definition.code` values the RIAI-6162 backend serves (its
// SECTION_ENTITY_MAP). `blockToSection` must only emit codes from this set — the
// backend returns 200 + neutral-empty (NOT a 404) for an unknown code, so a typo
// would fail silently; the guard in the fetch effect warns on drift. A shared
// constants module / contract test is the durable fix once 6162 lands on `dev`.
const CANON_SECTION_CODES = new Set<string>([
  'campaign_objectives',
  'target_audience',
  'messaging_strategy',
  'channel_media_strategy',
  'regional_requirements',
  'timeline_milestones',
  'kpis_success_metrics',
]);

export default function UmpBriefEditPage() {
  const { projectId, briefId } = useParams<{ projectId: string; briefId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Prompt is passed via navigation state (never in the URL — RIAI-5853).
  // Fall back to sessionStorage so a page reload during streaming can recover.
  const pendingPrompt: string =
    (location.state as { prompt?: string } | null)?.prompt ??
    (briefId === 'pending' ? sessionStorage.getItem(PENDING_PROMPT_KEY) : null) ??
    '';

  // Persist prompt to sessionStorage for reload recovery.
  // Cleared in the /pending → /real-id URL-rewrite effect once the brief resolves.
  useEffect(() => {
    if (briefId === 'pending') {
      if (pendingPrompt) {
        sessionStorage.setItem(PENDING_PROMPT_KEY, pendingPrompt);
      } else {
        sessionStorage.removeItem(PENDING_PROMPT_KEY);
      }
      return;
    }
    sessionStorage.removeItem(PENDING_PROMPT_KEY);
  }, [briefId, pendingPrompt]);

  const [brief, setBrief] = useState<Brief | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // RIAI-4755 — which section card is currently focused; drives the Canon
  // right-rail content. Set by hover or click on a SectionCard.
  const [focusedBlock, setFocusedBlock] = useState<FocusedBlock>(null);
  // Per-section Canon source material for the right rail, keyed by
  // `${briefId}:${block}` and cached so re-selecting a section (or returning
  // after a Canon/Commenting tab switch) doesn't re-fetch. The fetch fires on
  // section select regardless of whether the rail is visible. A
  // `canonAvailable=false` response from the API => degraded state.
  //
  // Cache scope (decided for R1): per-session, NOT invalidated when a section is
  // regenerated/edited. R1 Canon source material is brand-level and stable within a
  // session, so staleness isn't a concern yet. `contextDigest` on the response is the
  // intended invalidation key — wire it up once editing a section can shift its Canon
  // provenance.
  const [canonCache, setCanonCache] = useState<Record<string, CanonRailState>>({});
  const canonFetchedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (focusedBlock == null || !brief?.id) return;
    // FocusedBlock -> canonical section_definition.code. These MUST match the
    // backend's section codes exactly (source of truth: `section_definition.code` /
    // SECTION_ENTITY_MAP in the ump backend). A drifted code fails silently — the
    // backend returns 200 + neutral-empty for an unknown code (it does NOT 404) — so the
    // CANON_SECTION_CODES guard below warns on drift. Blocks with no Canon section
    // (competitor, budget) resolve to null -> neutral empty state.
    const blockToSection: Record<string, string | null> = {
      objective: 'campaign_objectives',
      audience: 'target_audience',
      messaging: 'messaging_strategy',
      channels: 'channel_media_strategy',
      region: 'regional_requirements',
      timeline: 'timeline_milestones',
      kpi: 'kpis_success_metrics',
      competitor: null,
      budget: null,
    };
    const key = `${brief.id}:${focusedBlock}`;
    if (canonFetchedRef.current.has(key)) return; // cached — don't re-fetch
    canonFetchedRef.current.add(key);
    const sectionCode = blockToSection[focusedBlock] ?? null;
    if (sectionCode != null && !CANON_SECTION_CODES.has(sectionCode)) {
      // Drift guard: the backend returns 200 + neutral-empty (not a 404) for an unknown
      // section code, so a typo here would otherwise fail silently. Surface it in dev.
      console.warn(
        `Canon: blockToSection produced unknown section code "${sectionCode}" for block ` +
          `"${focusedBlock}" — check it against the backend section_definition codes.`,
      );
    }
    if (sectionCode == null) {
      setCanonCache((prev) => ({ ...prev, [key]: { status: 'ready', sectionCode: null, items: [] } }));
      return;
    }
    setCanonCache((prev) => ({ ...prev, [key]: { status: 'loading', sectionCode, items: [] } }));
    getSectionCanonContext(brief.id, sectionCode)
      .then((res) => {
        // Degraded (Canon unreachable) is transient — drop the key so re-selecting retries.
        if (!res.canonAvailable) canonFetchedRef.current.delete(key);
        setCanonCache((prev) => ({
          ...prev,
          [key]: {
            status: res.canonAvailable ? 'ready' : 'degraded',
            sectionCode,
            sourceIndicator: res.sourceIndicator,
            items: res.sourceItems,
          },
        }));
      })
      .catch((err: unknown) => {
        // Session expiry triggers the SSO redirect inside umpFetch — don't swallow it
        // into a degraded panel (it would briefly flash "Canon unavailable" mid-redirect).
        if (err instanceof UmpSessionExpiredError) return;
        canonFetchedRef.current.delete(key); // transient — allow retry on re-select
        // A 404 here means the brief is missing or cross-tenant (a real contract/auth
        // problem), NOT a Canon outage — and NOT a bad section code (the backend returns
        // 200 + neutral-empty for an unknown code; drift is caught by CANON_SECTION_CODES
        // above). umpFetch throws UmpApiError on every non-2xx, so surface the 404 rather
        // than letting it look like a generic outage.
        if (err instanceof UmpApiError && err.status === 404) {
          console.warn(`Canon context 404 for brief "${brief.id}" — brief missing or cross-tenant?`);
        }
        setCanonCache((prev) => ({ ...prev, [key]: { status: 'degraded', sectionCode, items: [] } }));
      });
  }, [focusedBlock, brief?.id]);
  const [phase, setPhase] = useState<Phase>('generating');
  // RIAI-3656 (Stream G) — Multi-select audience. Backend currently exposes
  // a singular `selectedAudience` field; we keep an array in UI state and
  // fall back to writing the first id when the backend rejects the array.
  // TODO(RIAI-3656): backend schema change to accept `selectedAudiences`.
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>([]);
  // RIAI-3656 (Stream G) — Pre-fill / Do-it-yourself chat choice. `null`
  // means the bot is still asking; once set we kick off (or have kicked off)
  // the matching flow. DIY suppresses auto-populated values on the cards.
  // RIAI-5585: a brief opened in read-only review mode (`?view=submitted`)
  // has no decision to make — its content already exists and is loaded via
  // getBrief. Seed prefillChoice to 'prefill' so `cardsReady` flips true the
  // moment the brief hydrates (otherwise the canvas is stuck on the decision-
  // gate shimmer frame and the chat shows "Pre-fill / Do it myself").
  const [prefillChoice, setPrefillChoice] = useState<'prefill' | 'diy' | null>(
    () => (searchParams.get('view') === BRIEF_VIEW_SUBMITTED ? 'prefill' : null),
  );
  // Draft state for in-progress audience selection — committed on Submit.
  const [audienceEditing, setAudienceEditing] = useState(false);
  const [audienceDraft, setAudienceDraft] = useState<string[]>([]);
  const [competitiveContext, setCompetitiveContext] = useState('');
  const [messaging, setMessaging] = useState('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  // RIAI-4963 #7 (Malavika round 2): channel selection now uses a draft
  // buffer + explicit Submit, instead of auto-committing on every chip
  // click. Mirrors the audienceDraft pattern (line ~246). `channelsDraft`
  // diverges from `selectedChannels` while the user is mid-edit; Submit
  // copies draft → selectedChannels + autoSave + phase advance.
  const [channelsDraft, setChannelsDraft] = useState<string[]>([]);
  const [channelCatalogue, setChannelCatalogue] = useState<ChannelCatalogueItem[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [selectedKpis, setSelectedKpis] = useState<string[]>([]);
  const [customKpi, setCustomKpi] = useState('');
  const [customKpiUserMessage, setCustomKpiUserMessage] = useState('');
  const [region, setRegion] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [liveMessages, setLiveMessages] = useState<import('../components/brief/types').ChatMessage[]>([]);
  /** Accumulates AG-UI TEXT_MESSAGE_CHUNK tokens; flushed to liveMessages on RUN_FINISHED */
  const streamingTextRef = useRef('');
  const prevSectionIdRef = useRef<WrtSectionContext['sectionId'] | null>(null);
  /** AbortController for the in-flight sectionChat SSE stream — aborted on unmount to prevent state updates after navigation. */
  const chatAbortRef = useRef<AbortController | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<Date | null>(null);
  // RIAI-4963 fidelity: the section checklist lives in the bottom Progress
  // pill (expands upward), per Figma — not in the Edit Sections control.
  const [progressOpen, setProgressOpen] = useState(false);
  const [channelsEditing, setChannelsEditing] = useState(false);
  const [competitorEditing, setCompetitorEditing] = useState(false);
  const [competitorDraft, setCompetitorDraft] = useState('');
  const [messagingEditing, setMessagingEditing] = useState(false);
  const [messagingDraft, setMessagingDraft] = useState('');
  const [objectiveEditing, setObjectiveEditing] = useState(false);
  const [objectiveDraft, setObjectiveDraft] = useState('');
  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState<{ amount: string; currency: string }>({ amount: '', currency: 'GBP' });
  // RIAI-4963 #10 follow-up: when the user clicks the Pending Approval
  // card on the Success screen, we keep `phase === 'submitted'` (the
  // brief IS submitted — that's the truth) but flip this flag so the
  // page renders the brief edit view in a read-only "Pending Approval"
  // mode instead of the Success splash. Lets the user review what they
  // submitted without exposing the Submit bar (which would let them
  // double-submit) or Edit Sections (changes after submission would
  // confuse the approver).
  //
  // RIAI-5585: arriving from the Create Brief page's Brief list with
  // `?view=submitted` opens this read-only review view directly (same locked
  // state) instead of re-showing the Success splash. The success card still
  // sets it imperatively via setViewingSubmitted for the in-session flow.
  const [viewingSubmitted, setViewingSubmitted] = useState(
    () => searchParams.get('view') === BRIEF_VIEW_SUBMITTED,
  );
  // Read-only review mode blocks edit entry across all section kebabs
  // and the Edit Sections dropdown. Computed alongside viewingSubmitted
  // so callers can `canEdit && startEdit()` uniformly rather than
  // repeating the negation everywhere.
  // Also block editing when the brief has left Draft state (InReview /
  // Approved / Locked) — brief.state is undefined while the stream is
  // still generating (safe to allow editing then).
  const canEdit =
    !viewingSubmitted &&
    brief?.state !== 'InReview' &&
    brief?.state !== 'Approved' &&
    brief?.state !== 'Locked';
  // RIAI-5272 / RIAI-5273 (Carlo QA, scope reversal approved by Malavika):
  // Objective and Budget are intent-derived (the user already typed them in
  // the prompt), so they are ALWAYS pre-populated from the NLP-extracted
  // brief values — in both Pre-fill and "Do it myself" modes. The previous
  // DIY suppression (#517 `autoFillAllowed` clamp + per-field userEdited
  // bypass) is removed: getObjective/getBudget(brief) now drive the cards
  // directly, and a manual edit simply updates brief.objective/budget.
  const [kpiRows, setKpiRows] = useState<KpiRow[]>([]);
  const [kpiRowsSnapshot, setKpiRowsSnapshot] = useState<KpiRow[]>([]);
  const [kpiEditing, setKpiEditing] = useState(false);
  const [kpiAddOpen, setKpiAddOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [approverEmails, setApproverEmails] = useState<string[]>(['lewis@being.com']);
  const [approverInput, setApproverInput] = useState('');
  const [submitNotes, setSubmitNotes] = useState('');
  const [timelineEditing, setTimelineEditing] = useState(false);
  const [timelinePickerOpen, setTimelinePickerOpen] = useState<null | 'launch' | 'start' | 'end'>(null);
  // RIAI-5671: inline validation message when the backend rejects a timeline edit (422).
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [timelineDraft, setTimelineDraft] = useState<{ launch: string; start: string; end: string }>({
    launch: '',
    start: '',
    end: '',
  });
  const [regionEditing, setRegionEditing] = useState(false);
  // RIAI-5539 / RIAI-5540 (Carlo QA): Region had no draft buffer, so chip
  // clicks auto-committed (autoSave fired on every toggle) and Cancel had
  // nothing to roll back to. Mirror the channelsDraft pattern — stage chip
  // toggles in `regionDraft`, commit on Submit, restore on Cancel.
  const [regionDraft, setRegionDraft] = useState<string[]>([]);

  // RIAI-3656 (Stream D) — Document upload UI. Attachments are persisted
  // to localStorage per (briefId, blockKey). The UploadPicker is anchored
  // to whichever block opened it. TODO(RIAI-3656): swap localStorage for
  // a real attachments API on the brief.
  const [attachments, setAttachments] = useState<Record<AttachBlock, Attachment[]>>({
    competitiveContext: [],
    messaging: [],
  });
  const [pickerOpenFor, setPickerOpenFor] = useState<AttachBlock | null>(null);
  const [sourceModalFor, setSourceModalFor] = useState<AttachBlock | null>(null);
  const [deviceDropFor, setDeviceDropFor] = useState<AttachBlock | null>(null);

  const attachmentsKey = (block: AttachBlock) =>
    `ump:attachments:${briefId ?? 'pending'}:${block}`;

  // Fetch platform-global channel catalogue from Canon on mount.
  // Uses name.toLowerCase() as id for backward compat with resolve_channel_ids (case-insensitive name match).
  useEffect(() => {
    let cancelled = false;
    getChannels()
      .then((channels) => {
        if (cancelled) return;
        setChannelCatalogue(
          channels.map((ch) => {
            const key = ch.name.toLowerCase();
            return {
              id: key,
              name: ch.name,
              Icon: CHANNEL_ICON_MAP[key] ?? DEFAULT_CHANNEL_ICON,
              primary: PRIMARY_CHANNEL_NAMES.has(key),
            };
          }),
        );
      })
      .catch(() => {
        // Canon unavailable — fall back to the curated icon map so the block
        // stays usable. CHANNEL_DISPLAY_NAMES gives correct casing (TikTok not Tiktok).
        if (!cancelled) {
          setChannelCatalogue(
            Object.entries(CHANNEL_ICON_MAP).map(([key, Icon]) => ({
              id: key,
              name: CHANNEL_DISPLAY_NAMES[key] ?? (key.charAt(0).toUpperCase() + key.slice(1)),
              Icon,
              primary: PRIMARY_CHANNEL_NAMES.has(key),
            })),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogueLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Abort any in-flight sectionChat SSE stream on unmount to prevent
  // React state updates on an unmounted component.
  useEffect(() => () => { chatAbortRef.current?.abort(); }, []);

  // Hydrate attachments from localStorage when brief id is known.
  useEffect(() => {
    if (!briefId || briefId === 'pending') return;
    const next: Record<AttachBlock, Attachment[]> = {
      competitiveContext: [],
      messaging: [],
    };
    (['competitiveContext', 'messaging'] as AttachBlock[]).forEach((block) => {
      try {
        const raw = localStorage.getItem(attachmentsKey(block));
        if (raw) next[block] = JSON.parse(raw) as Attachment[];
      } catch {
        // ignore malformed entries
      }
    });
    setAttachments(next);
  }, [briefId]);

  function persistAttachments(block: AttachBlock, next: Attachment[]) {
    setAttachments((cur) => ({ ...cur, [block]: next }));
    try {
      // TODO(RIAI-3656): replace localStorage with attachments API.
      localStorage.setItem(attachmentsKey(block), JSON.stringify(next));
    } catch {
      // quota or disabled storage — UI still reflects state in-memory
    }
  }

  function addAttachments(block: AttachBlock, items: Attachment[]) {
    persistAttachments(block, [...attachments[block], ...items]);
  }

  function removeAttachment(block: AttachBlock, id: string) {
    // Optimistic UI removal.
    persistAttachments(
      block,
      attachments[block].filter((a) => a.id !== id),
    );
    // Backend rows have a `ref-<hex>` id (RIAI-6155). Local-only items
    // (canon/link demo rows with `att_…` ids) have nothing to delete.
    if (briefId && briefId !== 'pending' && id.startsWith('ref-')) {
      deleteReference(briefId, id).catch((err) => {
        window.alert(
          `Remove failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }
  }

  function genId() {
    return `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function handlePickerChoice(block: AttachBlock, choice: UploadSource) {
    setPickerOpenFor(null);
    if (choice === 'canon') {
      setSourceModalFor(block);
    } else if (choice === 'device') {
      setDeviceDropFor(block);
    } else if (choice === 'link') {
      const url = window.prompt('Paste a URL to attach:');
      if (url && url.trim().length > 0) {
        addAttachments(block, [
          { id: genId(), name: url.trim(), source: 'link' },
        ]);
      }
    }
  }

  function handleSourceModalAdd(block: AttachBlock, rows: UmpSourceRow[]) {
    addAttachments(
      block,
      rows.map((r) => ({ id: genId(), name: r.name, source: 'canon' as AttachmentSource })),
    );
    setSourceModalFor(null);
  }

  async function handleDeviceFiles(block: AttachBlock, files: FileList | null) {
    if (!files || files.length === 0) return;
    setDeviceDropFor(null);
    // RIAI-6155 (FR-08): upload each file to the attach-without-parse endpoint.
    // The brief must already exist (the endpoint attaches to a brief id).
    if (!briefId || briefId === 'pending') {
      window.alert('Save the brief before attaching files.');
      return;
    }
    const sectionCode = BLOCK_SECTION_CODE[block];
    const added: Attachment[] = [];
    for (const f of Array.from(files)) {
      try {
        const ref = await attachReference(briefId, f, sectionCode, f.name);
        // Use the backend reference id so the chip maps to a real row.
        added.push({ id: ref.id, name: ref.fileName ?? f.name, source: 'device' });
      } catch (err) {
        window.alert(
          `Attach failed for ${f.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    if (added.length > 0) addAttachments(block, added);
  }

  // Seed kpiRows from the AI primaries the first time the KPI block is
  // touched. We don't pull from `brief.kpiSuggestions` here because the
  // backend Brief.kpiSuggestions shape is {id, name, target} — a different
  // model than the table editor expects. TODO(RIAI-3656): once the
  // backend grows a richer KPI shape, hydrate kpiRows from it instead.
  function ensureKpiSeed() {
    if (kpiRows.length > 0) return;
    setKpiRows(
      KPI_METRIC_CATALOGUE.filter((m) => m.primary).map((m) => ({
        metricId: m.id,
        calculation: 'Percentage',
        displayAs: m.defaultDisplay,
      })),
    );
  }

  function addKpiRow(metricId: string) {
    const def = KPI_METRIC_CATALOGUE.find((m) => m.id === metricId);
    if (!def) return;
    setKpiRows((rows) => [
      ...rows,
      { metricId: def.id, calculation: 'Percentage', displayAs: def.defaultDisplay },
    ]);
    setKpiAddOpen(false);
  }

  function updateKpiRow(idx: number, patch: Partial<KpiRow>) {
    setKpiRows((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function removeKpiRow(idx: number) {
    setKpiRows((rows) => rows.filter((_, i) => i !== idx));
  }

  function commitKpis() {
    // TODO(RIAI-3656): backend schema for rich KPI rows; for now we
    // mirror the metricIds into the existing selectedKpis array so
    // completeness math + sticky progress pill keep working.
    const ids = kpiRows.map((r) => r.metricId);
    setSelectedKpis(ids);
    void autoSave({ selectedKpis: ids });
    setKpiEditing(false);
    // Advance phase so context chip updates from "Channel Mix" / "KPI Review" → "Timeline"
    // when the user manually commits KPIs without going through the chat flow.
    if (phase === 'channels' || phase === 'kpi') setPhase('timeline');
  }

  // Snapshot the current rows when entering edit mode so Cancel can restore
  // them — same pattern as startChannelsEdit / startRegionEdit (RIAI-6380).
  function startKpiEdit() {
    setKpiRowsSnapshot(kpiRows);
    setKpiEditing(true);
  }

  function cancelKpiEdit() {
    setKpiRows(kpiRowsSnapshot);
    setKpiAddOpen(false);
    setKpiEditing(false);
  }

  // Persist a field + refresh the auto-save timestamp on success. Soft-fail:
  // a transient PATCH error keeps the last successful "saved at" so the
  // status text doesn't regress to "—" between flaky calls. Returns a
  // UmpApiError on a 422 validation failure so the caller can surface it
  // inline + revert the optimistic change (RIAI-5671); all other errors stay
  // soft-failed and return null.
  async function autoSave(updates: Record<string, unknown>): Promise<UmpApiError | null> {
    if (!briefId || briefId === 'pending') return null;
    try {
      const updated = await patchBrief(briefId, updates);
      setBrief((b) => {
        if (!b) return b;
        // Always sync version. When objective or budget are saved the server
        // clears NLP entries from extractedFields (campaign_objective /
        // budget_range) — sync those back so getObjective/getBudget reflect
        // the user edit rather than the stale NLP value (RIAI-5770).
        const serverSync: Record<string, unknown> = { version: updated.version };
        if ('objective' in updates) serverSync.objective = updated.objective;
        if ('objective' in updates || 'budget' in updates) {
          serverSync.extractedFields = (updated as unknown as { extractedFields?: unknown }).extractedFields;
        }
        return { ...b, ...serverSync };
      });
      setAutoSavedAt(new Date());
      return null;
    } catch (e) {
      if (e instanceof UmpApiError && e.status === 422) return e;
      // Non-validation (transient/network) errors stay swallowed — the
      // optimistic UI already reflects the change and "saved at" is preserved.
      return null;
    }
  }

  // SC-3: Canon offline — from URL param (forwarded from NewPage) OR API response field
  const canonOffline = searchParams.get('canon') === 'down' || brief?.canonAvailable === false;

  const initialPrompt = pendingPrompt || brief?.prompt || '';

  const briefStream = useBriefStream({
    url: `${getUmpBaseUrl()}/v1/briefs:stream`,
    projectId: projectId ?? '',
    tenantId: AGUI_TENANT_SLUG,
  });

  // If briefId === 'pending' we arrived from UmpBriefNewPage before the API
  // call was made — start the stream now. Otherwise hydrate from getBrief.
  useEffect(() => {
    if (!projectId) return;
    if (briefId === 'pending') {
      void briefStream.run(pendingPrompt);
      return;
    }
    if (!briefId) return;
    // Stream may have already hydrated the brief and navigated /pending → /<id>;
    // skip the redundant getBrief to avoid a stale "Couldn't load brief" toast.
    if (brief && brief.id === briefId) return;
    getBrief(briefId)
      .then((b) => {
        setBrief(b);
        // Non-Draft briefs loaded via GET (InReview / Approved / Locked) have no
        // prefill-vs-DIY decision to make — seed prefillChoice so cardsReady flips
        // true without waiting for the ?view=submitted URL param (RIAI-5585 followup).
        if (b.state !== 'Draft') setPrefillChoice('prefill');
        setLoadError(null);
        // RIAI-3656 (Stream G) — read singular field until backend ships
        // a `selectedAudiences` array, then prefer the array if present.
        const persistedMulti = (b as unknown as { selectedAudiences?: string[] }).selectedAudiences;
        if (persistedMulti && persistedMulti.length) {
          setSelectedAudiences(persistedMulti);
        } else if (b.selectedAudience) {
          setSelectedAudiences([b.selectedAudience]);
        }
        if (b.competitiveContext) setCompetitiveContext(b.competitiveContext);
        if (b.messaging) setMessaging(b.messaging);
        if (b.selectedChannels?.length) {
          setSelectedChannels(b.selectedChannels);
          // RIAI-4963 #7: seed the draft from the committed selection so
          // entering edit mode doesn't immediately look "dirty".
          setChannelsDraft(b.selectedChannels);
        }
        if (b.selectedKpis?.length) {
          setSelectedKpis(b.selectedKpis);
          // Rebuild kpiRows so the card's done-state list renders on reload.
          // calculation/displayAs default since the backend only stores metricIds.
          setKpiRows(
            b.selectedKpis.map((metricId) => {
              const def = KPI_METRIC_CATALOGUE.find((m) => m.id === metricId);
              return {
                metricId,
                calculation: 'Percentage' as KpiCalculation,
                displayAs: def?.defaultDisplay ?? metricId,
              };
            }),
          );
        }
        if (b.region?.length) {
          setRegion(b.region);
          // Seed the draft alongside so re-entering edit mode doesn't
          // immediately look dirty (mirrors channelsDraft seeding above).
          setRegionDraft(b.region);
        }
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'Failed to load brief');
      });
  }, [briefId]);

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
  // Forward the prompt via state so initialPrompt stays populated after navigation;
  // clear the sessionStorage fallback since it's no longer needed. (RIAI-5853)
  useEffect(() => {
    if (!projectId || briefId !== 'pending') return;
    if (!briefStream.brief.id) return;
    sessionStorage.removeItem(PENDING_PROMPT_KEY);
    navigate(
      `/home/projects/${projectId}/brief/${briefStream.brief.id}`,
      { replace: true, state: { prompt: pendingPrompt } },
    );
  }, [briefStream.brief.id, briefId, projectId]);

  // Bubble streaming errors into the page's existing loadError banner —
  // AND clear the banner when the stream recovers. Without the else-branch
  // the banner stays stuck on the first failure even after a successful
  // retry (e.g. local UMP API restarted with `UMP_AUTH_STUB=1` after a
  // 401 burst). Effect fires on every change of `briefStream.error`, so
  // the null→non-null and non-null→null directions are both handled.
  useEffect(() => {
    if (briefStream.error) {
      setLoadError(briefStream.error);
    } else {
      setLoadError(null);
    }
  }, [briefStream.error]);

  // RIAI-5824: persist volatile authoring state so it survives the full-page
  // SSO re-auth round-trip. Committed fields already auto-save server-side and
  // reload via getBrief; this covers the uncommitted edit buffers + selections
  // a 401 might catch mid-flight. Re-registers on change so the provider always
  // closes over the latest values.
  useEffect(() => {
    if (!briefId) return undefined;
    return registerUmpReauthSnapshot(`brief-edit:${briefId}`, () => ({
      selectedAudiences,
      selectedChannels,
      channelsDraft,
      selectedKpis,
      region,
      regionDraft,
      messaging,
      competitiveContext,
    }));
  }, [
    briefId,
    selectedAudiences,
    selectedChannels,
    channelsDraft,
    selectedKpis,
    region,
    regionDraft,
    messaging,
    competitiveContext,
  ]);

  // RIAI-5824: rehydrate the snapshot saved before an SSO redirect. Read it
  // exactly once (consuming it from sessionStorage), then overlay it only after
  // the server seed has landed — or while a pending brief is still streaming —
  // so restored edits win over the freshly-loaded copy instead of being
  // clobbered by the async getBrief.
  const reauthSnapReadRef = useRef(false);
  const reauthSnapRef = useRef<ReauthSnapshot | null>(null);
  const reauthSnapAppliedRef = useRef(false);
  useEffect(() => {
    if (!briefId) return;
    if (!reauthSnapReadRef.current) {
      reauthSnapReadRef.current = true;
      reauthSnapRef.current = popUmpReauthSnapshot<ReauthSnapshot>(`brief-edit:${briefId}`);
    }
    const snap = reauthSnapRef.current;
    if (!snap || reauthSnapAppliedRef.current) return;
    const serverReady = briefId === 'pending' || (brief != null && brief.id === briefId);
    if (!serverReady) return;
    reauthSnapAppliedRef.current = true;
    if (snap.selectedAudiences) setSelectedAudiences(snap.selectedAudiences);
    if (snap.selectedChannels) setSelectedChannels(snap.selectedChannels);
    if (snap.channelsDraft) setChannelsDraft(snap.channelsDraft);
    if (snap.selectedKpis) {
      setSelectedKpis(snap.selectedKpis);
      setKpiRows(
        snap.selectedKpis.map((metricId) => {
          const def = KPI_METRIC_CATALOGUE.find((m) => m.id === metricId);
          return {
            metricId,
            calculation: 'Percentage' as KpiCalculation,
            displayAs: def?.defaultDisplay ?? metricId,
          };
        }),
      );
    }
    if (snap.region) setRegion(snap.region);
    if (snap.regionDraft) setRegionDraft(snap.regionDraft);
    if (typeof snap.messaging === 'string') setMessaging(snap.messaging);
    if (typeof snap.competitiveContext === 'string') setCompetitiveContext(snap.competitiveContext);
  }, [briefId, brief]);

  // Transition out of generating once the stream has finished AND the brief
  // is in local state. No fake timer — the wait is the real wait.
  useEffect(() => {
    if (briefStream.isRunning) return;
    if (brief !== null && phase === 'generating') setPhase('selectAudience');
  }, [briefStream.isRunning, brief, phase]);

  const completeness = useMemo(() => {
    // Dry-run fix (validation gate): this previously counted only 6 sections
    // and OMITTED Objective, Budget and Timeline — so a brief with those three
    // empty still reached 100%, flipped phase → 'complete', and exposed the
    // Submit CTA while the progress pill (which counts all 9) still read ~67%.
    // Count every required section so Complete is gated on all 9 being done,
    // matching `sectionTOC` exactly (single definition of "done").
    const checks = [
      !!getObjective(brief),
      !!getBudget(brief).amount,
      selectedAudiences.length >= 1,
      // Copilot review (PR #554): use the same predicate as sectionTOC and the
      // per-card `done` checks (plain `.length > 0`, no trim) so the progress
      // pill and the Complete/Submit gate can't disagree on whitespace-only
      // values. sectionTOC remains the single definition of "done".
      competitiveContext.length > 0,
      messaging.length > 0,
      selectedChannels.length > 0,
      selectedKpis.length >= 2,
      !!brief?.timeline?.launch,
      region.length > 0,
    ];
    const n = checks.filter(Boolean).length;
    return Math.round((n / checks.length) * 100);
  }, [brief, selectedAudiences, competitiveContext, messaging, selectedChannels, selectedKpis, region]);

  useEffect(() => {
    if (completeness === 100 && phase !== 'complete' && phase !== 'submitted') setPhase('complete');
  }, [completeness, phase]);

  // RIAI-3656 (Stream G) — toggle a card in the in-progress draft selection.
  function toggleAudienceDraft(id: string) {
    setAudienceDraft((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  // RIAI-3656 (Stream G): persist via the shared autoSave path so version +
  // saved-at stay in sync with other PATCHes. PatchBriefRequest only defines
  // the singular `selectedAudience` (string) — sending the plural array key
  // is silently dropped by Pydantic (extra=ignore) and returns 200 OK, so the
  // selection never persists (RIAI-5860). Send the singular field the schema
  // accepts; multi-audience persistence still awaits the backend array schema.
  async function autoSaveAudiences(ids: string[]) {
    await autoSave({ selectedAudience: ids[0] ?? null });
  }

  function commitAudienceSelection() {
    setSelectedAudiences(audienceDraft);
    setAudienceEditing(false);
    void autoSaveAudiences(audienceDraft);
    if (phase === 'selectAudience' || phase === 'generating') setPhase('competitive');
  }

  function cancelAudienceEditing() {
    setAudienceDraft(selectedAudiences);
    setAudienceEditing(false);
  }

  function startAudienceEditing() {
    setAudienceDraft(selectedAudiences);
    setAudienceEditing(true);
  }

  // RIAI-4963 #7 (Malavika round 2): toggle only the DRAFT while the
  // grid is open. The Submit button at the bottom of the channels grid
  // commits the draft via `commitChannelsDraft()` — that's what triggers
  // autoSave + phase advance. Previously each chip click immediately
  // saved + advanced the phase, surprising the user.
  function toggleChannel(id: string) {
    setChannelsDraft((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  function commitChannelsDraft() {
    const next = channelsDraft;
    setSelectedChannels(next);
    void autoSave({ selectedChannels: next });
    setChannelsEditing(false);
    if (phase === 'channels') setPhase('kpi');
  }

  function cancelChannelsDraft() {
    // Drop unsaved selections and roll back to whatever's committed.
    setChannelsDraft(selectedChannels);
    setChannelsEditing(false);
  }

  function startChannelsEdit() {
    setChannelsDraft(selectedChannels);
    setChannelsEditing(true);
  }

  // RIAI-5539 / RIAI-5540 (Carlo QA): Region draft buffer — same shape as
  // the channels functions above. Chip clicks stage into `regionDraft`;
  // Submit commits (autoSave + phase advance), Cancel rolls back to the
  // committed `region`. Fixes the auto-commit-on-click bug (5539) and the
  // Cancel-does-nothing bug (5540) in one pass.
  function toggleRegionDraft(name: string) {
    setRegionDraft((cur) =>
      cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name],
    );
  }

  function commitRegionDraft() {
    const next = regionDraft;
    setRegion(next);
    setBrief((b) => (b ? { ...b, region: next } : b));
    void autoSave({ region: next });
    setRegionEditing(false);
  }

  function cancelRegionDraft() {
    setRegionDraft(region);
    setRegionEditing(false);
  }

  function startRegionEdit() {
    setRegionDraft(region);
    setRegionEditing(true);
  }

  function buildSectionContext(
    phase: Phase,
    brief: Brief | null,
    currentFields: SectionCurrentFields = {},
  ): WrtSectionContext {
    const phaseMap: Record<Phase, { sectionId: WrtSectionContext['sectionId']; sectionName: string }> = {
      generating:     { sectionId: 'workflow-overview',  sectionName: 'Brief Generation' },
      selectAudience: { sectionId: 'audience-strategy',  sectionName: 'Audience Strategy' },
      competitive:    { sectionId: 'audience-strategy',  sectionName: 'Audience Strategy' },
      messaging:      { sectionId: 'workflow-overview',  sectionName: 'Messaging' },
      channels:       { sectionId: 'channel-mix',        sectionName: 'Channel Mix' },
      kpi:            { sectionId: 'kpi-review',         sectionName: 'KPI Review' },
      timeline:       { sectionId: 'workflow-overview',  sectionName: 'Timeline' },
      complete:       { sectionId: 'workflow-overview',  sectionName: 'Brief Complete' },
      submitted:      { sectionId: 'workflow-overview',  sectionName: 'Brief Submitted' },
    };
    const { sectionId, sectionName } = phaseMap[phase];
    return {
      sectionId,
      sectionName,
      campaignName: brief?.name ?? brief?.projectId ?? '',
      data: {
        briefId:        brief?.id ?? null,
        phase,
        sectionType:    sectionId,
        currentFields: {
          selectedAudience:   currentFields.selectedAudience   ?? brief?.selectedAudience   ?? null,
          competitiveContext: currentFields.competitiveContext ?? brief?.competitiveContext  ?? null,
          messaging:          currentFields.messaging          ?? brief?.messaging           ?? null,
          selectedChannels:   currentFields.selectedChannels  ?? brief?.selectedChannels    ?? [],
          selectedKpis:       currentFields.selectedKpis      ?? brief?.selectedKpis        ?? [],
          region:             currentFields.region            ?? brief?.region              ?? [],
        },
        validationRules: SECTION_VALIDATION[sectionId],
        audienceOptions: brief?.audienceOptions?.length ?? 0,
      },
    };
  }

  async function handleChatSubmit(text: string) {
    if (phase === 'competitive') {
      setCompetitiveContext(text);
      void autoSave({ competitiveContext: text });
      setPhase('messaging');
    } else if (phase === 'messaging') {
      setMessaging(text);
      void autoSave({ messaging: text });
      setPhase('channels');
    } else if (phase === 'kpi' || phase === 'timeline' || phase === 'complete') {
      const cleaned = text.replace(/^add a kpi[:-]?\s*/i, '').trim();
      setCustomKpiUserMessage(text);
      setCustomKpi(cleaned.length > 30 ? cleaned.slice(0, 30) : cleaned || 'Custom KPI');
    }

    // 2. Append user bubble then stream AI response via AG-UI SSE (RIAI-4686)
    const now = new Date().toISOString();
    setLiveMessages((prev) => [...prev, { from: 'user' as const, text, timestamp: now }]);
    setChatLoading(true);
    streamingTextRef.current = '';

    // Build section context with current field snapshot (RIAI-4685 AC4).
    // Fix #1 (Copilot): use activeSection → phase mapping so the sectionId
    // sent to the backend always matches the context chip shown in ChatPanel.
    // Fix #2 (Copilot): pass the submitted `text` as the value for the active
    // section's field so the agent sees what the user just typed, not the
    // stale pre-update state value.
    const SECTION_TO_PHASE: Record<string, Phase> = {
      audience:   'selectAudience',
      competitor: 'competitive',
      messaging:  'messaging',
      channels:   'channels',
      kpi:        'kpi',
      timeline:   'timeline',
      region:     'timeline',
    };
    const effectivePhase = (activeSection && SECTION_TO_PHASE[activeSection]) ?? phase;
    const sectionCtx = buildSectionContext(effectivePhase, brief, {
      selectedAudience:   selectedAudiences[0],
      // Include submitted text for whichever section is active so the agent
      // sees the value the user just entered (state update hasn't flushed yet).
      competitiveContext: phase === 'competitive' ? text : competitiveContext,
      messaging:          phase === 'messaging'   ? text : messaging,
      selectedChannels,
      selectedKpis,
      region,
    });

    // scopeChanged = true when user crosses a section boundary mid-conversation (RIAI-4685 AC5)
    const scopeChanged =
      prevSectionIdRef.current !== null &&
      prevSectionIdRef.current !== sectionCtx.sectionId;
    prevSectionIdRef.current = sectionCtx.sectionId;

    const abortController = new AbortController();
    chatAbortRef.current = abortController;

    try {
      await sectionChat(
        {
          message: text,
          sectionContext: sectionCtx,
          conversationId: null,
          scopeChanged,
        },
        {
          onToken: (token) => {
            streamingTextRef.current += token;
          },
          onDone: () => {
            const responseText = streamingTextRef.current;
            if (responseText) {
              setLiveMessages((prev) => [
                ...prev,
                { from: 'agent' as const, text: responseText, timestamp: new Date().toISOString() },
              ]);
            }
            // setChatLoading cleared in finally block — single clearing point

            // Best-effort: apply AI-mentioned selections to the brief UI
            const lower = responseText.toLowerCase();

            // Audience — match segment name → auto-select
            if ((phase === 'selectAudience' || phase === 'competitive') && selectedAudiences.length === 0 && brief?.audienceOptions) {
              const matched = brief.audienceOptions.find((a) => lower.includes(a.name.toLowerCase()));
              if (matched) {
                setSelectedAudiences([matched.id]);
                setAudienceDraft([matched.id]);
                setAudienceEditing(false);
                void autoSaveAudiences([matched.id]);
                if (phase === 'selectAudience' || phase === 'generating') setPhase('competitive');
              }
            }

            // Channels — match channel names → bulk-add any mentioned
            if (brief?.channels?.length) {
              const toAdd = brief.channels
                .filter((ch) => !selectedChannels.includes(ch.id) && lower.includes(ch.name.toLowerCase()))
                .map((ch) => ch.id);
              if (toAdd.length > 0) {
                const next = [...selectedChannels, ...toAdd];
                setSelectedChannels(next);
                void autoSave({ selectedChannels: next });
                // Advance phase just like manual toggleChannel does
                if (phase === 'channels') setPhase('kpi');
              }
            }

            // KPIs — match KPI names → bulk-add any mentioned
            if (brief?.kpiSuggestions?.length) {
              const toAdd = brief.kpiSuggestions
                .filter((k) => !selectedKpis.includes(k.id) && lower.includes(k.name.toLowerCase()))
                .map((k) => k.id);
              if (toAdd.length > 0) {
                const next = [...selectedKpis, ...toAdd];
                setSelectedKpis(next);
                void autoSave({ selectedKpis: next });
                if (phase === 'channels' || phase === 'kpi') setPhase('timeline');
              }
            }
          },
          onError: (code, message) => {
            console.error(`[sectionChat] ${code}: ${message}`);
            // setChatLoading cleared in finally block — single clearing point
            setLiveMessages((prev) => [
              ...prev,
              { from: 'agent' as const, text: `Sorry, something went wrong (${code}). Please try again.`, timestamp: new Date().toISOString() },
            ]);
          },
        },
        abortController.signal,
      );
    } catch (err) {
      // Fix #3 (Copilot): surface fetch/non-2xx errors to the user — previously
      // only console.error'd, leaving the spinner with no visible failure message.
      console.error('[sectionChat] unexpected error', err);
      setLiveMessages((prev) => [
        ...prev,
        {
          from: 'agent' as const,
          text: 'Sorry, the request failed. Please check your connection and try again.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      // Safety net: always clear loading state even if the stream closes
      // without firing onDone/onError (e.g. empty body on server error).
      setChatLoading(false);
    }
  }

  function addApprover() {
    const email = approverInput.trim();
    if (!email || approverEmails.includes(email)) return;
    setApproverEmails((arr) => [...arr, email]);
    setApproverInput('');
  }

  function removeApprover(email: string) {
    setApproverEmails((arr) => arr.filter((e) => e !== email));
  }

  async function handleSubmit() {
    if (submitting || !briefId || approverEmails.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // TODO(RIAI-3656): backend currently accepts a single approver; the
      // multi-recipient list is captured locally for the post-submit
      // Success screen but only the first is persisted upstream until the
      // backend schema (Brief.approvers) lands.
      await submitBrief(briefId);
      // Mark project brief as In Review so homepage + project page can show the badge
      if (projectId) localStorage.setItem(`ump:brief:${projectId}`, 'InReview');
      // SC-6: clear draft recovery markers — brief is no longer a recoverable draft
      localStorage.removeItem('ump_draft_brief_id');
      localStorage.removeItem('ump_draft_project_id');
      setPhase('submitted');
      setSubmitModalOpen(false);
    } catch (err) {
      // Surface the failure instead of leaving the "Sending…" button stuck.
      setSubmitError(err instanceof Error ? err.message : 'Failed to send for review');
    } finally {
      setSubmitting(false);
    }
  }

  const messages: ChatMessage[] = useMemo(() => {
    // Chat copy aligned with Figma "Delivery V0.1" Flow rows 2-4.
    // The user's prompt is rendered as the top bubble by ChatPanel directly,
    // so we don't duplicate it here.
    //
    // The flow is intentionally minimal:
    //   1. Bot asks: Pre-fill or do it yourself?
    //   2. User picks Pre-fill (today's default — AG-UI auto-populates).
    //   3. Bot: "Perfect, I'm on it. Give me a second." + live agent progress.
    //   4. Bot: "Brief generated." once the stream ends.
    //   5. After that, the chat is reserved for free-form edits via the input.
    //
    // TODO(RIAI-3656): expose Pre-fill / Do it myself as live buttons. Today
    // we always take the Pre-fill path because that's the only one the AG-UI
    // stream supports; the Do-it-yourself branch (empty waiting cards, no
    // agents) is a follow-up.
    const m: ChatMessage[] = [];
    // RIAI-5585: read-only review mode — the original prompt bubble (rendered
    // by ChatPanel) is the whole story. Skip the Pre-fill/DIY decision gate and
    // the agent-progress narrative; there's nothing to decide or generate.
    if (viewingSubmitted) {
      return m;
    }
    // RIAI-3656 (Stream G) — bot asks Pre-fill vs Do-it-yourself.
    if (prefillChoice === null) {
      m.push({
        text: 'Would you like me to pre-fill the brief or do it yourself?',
        actions: [
          { label: 'Pre-fill', onClick: () => setPrefillChoice('prefill') },
          { label: 'Do it myself', onClick: () => setPrefillChoice('diy') },
        ],
      });
    } else {
      m.push({ text: 'Would you like me to pre-fill the brief or do it yourself?' });
      m.push({ from: 'user', text: prefillChoice === 'prefill' ? 'Pre-fill' : 'Do it myself' });

      if (prefillChoice === 'prefill') {
        if (briefStream.isRunning) {
          m.push({
            text: "Perfect, I'm on it. Give me a second.",
            agentTask: agentsFromBrief(brief, true),
          });
        } else if (brief?.id) {
          m.push({ text: "Perfect, I'm on it. Give me a second." });
          m.push({ text: 'Brief generated.' });
        }
      } else {
        // DIY — no agent progress shown. Still persist the brief shell.
        // RIAI-4963 #2 (Malavika round 2): gate the "ready" message on the
        // shell actually existing (brief.id present, not still streaming).
        // Before this guard the message rendered immediately on prefillChoice
        // resolution, before the right pane had a brief to render against —
        // user saw the message but no shell. Mirrors the prefill branch
        // (line ~666) which already gates on briefStream.isRunning / brief?.id.
        if (briefStream.isRunning || !brief?.id) {
          m.push({ text: "Setting things up — one moment." });
        } else {
          m.push({ text: 'Great — the brief shell is ready. Fill in each section when you are.' });
        }
      }
    }

    // Free-form chat-driven edits (e.g. "Add a KPI: ...").
    if (customKpiUserMessage) m.push({ from: 'user', text: customKpiUserMessage });
    if (customKpi.trim()) {
      m.push({ text: 'Great! KPI added!', kpiChip: { label: customKpi, value: '≥ 2,000,000' } });
    }

    return [...m, ...liveMessages];
  }, [brief, briefStream.isRunning, customKpi, customKpiUserMessage, prefillChoice, viewingSubmitted, liveMessages]);

  const isGenerating = phase === 'generating';
  const isStreaming = briefStream.isRunning;
  // RIAI-5702: the "Brief Creation" breadcrumb must go to the Create Brief
  // intake (UmpBriefNewPage), not the project-detail page. Previously this
  // pointed at /home/ump/projects/<id> (UmpProjectDetailPage) — the wrong
  // page for a crumb labelled "Brief Creation". Align with where the Success
  // screen's "Back to briefs" CTA already sends the user.
  const backUrl = `/home/projects/${projectId ?? ''}/brief/new`;

  // Display name for the title bar + breadcrumb. Resolution order:
  //   1. `brief.name` — canonical short name from UMP. The
  //      backend now ALWAYS emits a 2-6 word, <=48 char name derived from
  //      the campaign name/objective (never the raw prompt). This is the
  //      normal path; the rest are defensive.
  //   2. `extractedFields.campaign_name` — first-paint / older-backend
  //      fallback before `brief.name` has landed.
  //   3. `extractedFields.campaign_objective` — last NLP-derived proxy.
  //   4. Fallback — humanise the project slug (e.g. "spring-2025").
  //
  // Fallbacks (2) and (3) are passed through `shortName`, which mirrors the
  // server rule (briefing.service.shorten_to_brief_name): <=6 words AND
  // <=48 chars, truncated on a WORD boundary. The previous `.slice(0,48)`
  // cut mid-word — e.g. "...among lapsed" became "...among lap".
  const briefDisplayName = useMemo(() => {
    if (brief?.name && brief.name.trim().length > 0) return brief.name.trim();
    const ef = (brief as unknown as {
      extractedFields?: Record<string, { value?: unknown }>;
    })?.extractedFields;
    const campaignName = ef?.campaign_name?.value;
    if (typeof campaignName === 'string' && campaignName.trim().length > 0) {
      const n = shortBriefName(campaignName);
      if (n.length > 0) return n;
    }
    const campaignObjective = ef?.campaign_objective?.value;
    if (typeof campaignObjective === 'string' && campaignObjective.trim().length > 0) {
      const n = shortBriefName(campaignObjective);
      if (n.length > 0) return n;
    }
    const slug = brief?.projectId ?? projectId ?? '';
    if (!slug) return '…';
    return slug
      .split(/[-_]/)
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() + w.slice(1))
      .join(' ');
  }, [brief, projectId]);

  // Drive the brief-name loading state. `briefNameResolved` is true once a real
  // name source exists (brief.name → campaign_name → campaign_objective).
  // `briefNameLoading` is true while the AI is still generating and no name has
  // resolved yet — it gates the shimmer shown in the breadcrumb + title so we
  // don't flash the humanised project slug ("Spring 2025") before the real
  // name lands.
  const briefNameResolved = useMemo(() => {
    if (brief?.name && brief.name.trim().length > 0) return true;
    const ef = (brief as unknown as {
      extractedFields?: Record<string, { value?: unknown }>;
    })?.extractedFields;
    // Mirror briefDisplayName exactly: a source only counts as a real name if
    // shortBriefName(...) yields something non-empty. Checking the raw string
    // here would flip "resolved" true for a value that shortens to "" (e.g.
    // punctuation-only), hiding the shimmer while the UI still shows the slug.
    const cn = ef?.campaign_name?.value;
    if (typeof cn === 'string' && shortBriefName(cn).length > 0) return true;
    const co = ef?.campaign_objective?.value;
    return typeof co === 'string' && shortBriefName(co).length > 0;
  }, [brief]);
  const briefNameLoading = (isStreaming || isGenerating) && !briefNameResolved;

  // Section TOC — the dropdown anchored to "Edit Sections" in the sub-toolbar.
  // Each row mirrors a block on the canvas; status is derived from the same
  // signals the block headers use (Done = field populated / selection made).
  // RIAI-5272/5273: Objective + Budget count as done whenever the brief
  // carries an NLP-extracted value (no DIY suppression — see note above).
  const sectionTOC = useMemo(() => {
    const items: { id: string; label: string; done: boolean }[] = [
      { id: 'objective', label: 'Objective', done: !!getObjective(brief) },
      { id: 'budget', label: 'Budget', done: !!getBudget(brief).amount },
      { id: 'audience', label: 'Audience', done: selectedAudiences.length >= 1 },
      { id: 'competitor-context', label: 'Competitor Context', done: competitiveContext.length > 0 },
      { id: 'messaging', label: 'Messaging Architecture', done: messaging.length > 0 },
      { id: 'channels', label: 'Channels', done: selectedChannels.length > 0 },
      { id: 'kpi', label: 'KPI', done: selectedKpis.length >= 2 },
      { id: 'timeline', label: 'Timeline', done: !!brief?.timeline?.launch },
      { id: 'region', label: 'Region', done: region.length > 0 },
    ];
    return items;
  }, [brief, selectedAudiences, competitiveContext, messaging, selectedChannels, selectedKpis, region]);
  const sectionsDoneCount = sectionTOC.filter((s) => s.done).length;
  const sectionsProgressPct = Math.round((sectionsDoneCount / sectionTOC.length) * 100);

  // "Last edited now" matches Figma frame 01. Pre-save we still show "Last
  // edited now" rather than "—" — design intent is a confidence affordance,
  // not a precise timestamp.
  const lastEditedLabel = 'Last edited now';
  const autoSavedLabel = autoSavedAt
    ? `Auto-saved on ${autoSavedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at ${autoSavedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}`
    : 'Not yet saved';

  // Per-block readiness — flips from shimmer → data the moment the relevant
  // STATE_DELTA lands. Blocks appear as soon as the brief id exists so
  // shimmer has a place to live.
  const hasBriefShell = !!brief?.id;
  // RIAI-5268 (Carlo QA): the Pre-fill / "Do it myself" choice is a real
  // decision gate. The canvas must stay EMPTY until the user picks a mode —
  // the brief shell streaming in (brief.id) is not enough on its own.
  // Cards render only once both the shell exists AND a choice has been made.
  const cardsReady = hasBriefShell && prefillChoice !== null;
  const audienceReady = (brief?.audienceOptions?.length ?? 0) > 0;
  const competitorReady = (brief?.competitorRefs?.length ?? 0) > 0;
  const channelsReady = (brief?.channels?.length ?? 0) > 0;
  const kpisReady = (brief?.kpiSuggestions?.length ?? 0) > 0;
  const audienceShimmer = isStreaming && !audienceReady;
  const competitorShimmer = isStreaming && !competitorReady;
  const channelsShimmer = isStreaming && !channelsReady;
  const kpisShimmer = isStreaming && !kpisReady;

  // Show the Success splash only on first arrival to 'submitted' phase —
  // once the user clicks the Pending Approval card we flip into the
  // read-only review view while keeping `phase === 'submitted'`.
  if (phase === 'submitted' && !viewingSubmitted) {
    return (
      <SubmittedSuccess
        briefDisplayName={briefDisplayName}
        approverEmails={approverEmails}
        // Copilot review on PR #517: the sidebar Briefs item now lands on
        // the Hello-Amara intake (Sidebar.tsx). Align the Success-screen
        // "Back to briefs" CTA with the same destination so users don't
        // get bounced to /home/briefs (the legacy out-of-scope page).
        onContinue={() => navigate(`/home/projects/${projectId ?? 'spring-2025'}/brief/new`)}
        // RIAI-4963 #10 (Malavika round 2): clicking the Pending Approval
        // card flips into the read-only "review what I submitted" view.
        // Keeps phase='submitted' (the brief IS submitted) but suppresses
        // the Success splash via `viewingSubmitted`. Submit + Edit Sections
        // are hidden in this mode (see below) so the user can't double-
        // submit or sneak changes past the approver.
        onViewBrief={() => {
          setViewingSubmitted(true);
          if (briefId && briefId !== 'pending') {
            navigate(`/home/projects/${projectId ?? ''}/brief/${briefId}`);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream-50" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="flex items-center justify-between px-8 py-4 border-b border-ink-200/40 bg-white">
        <nav className="flex items-center gap-2 text-sm">
          {/* TODO(RIAI-3656): drive tenant label from the active client
              instead of hard-coding "Being". */}
          <Link to="/home" className="text-ink-500 hover:text-ink-900 transition">Being</Link>
          <span className="text-ink-300">/</span>
          <Link to={backUrl} className="text-ink-500 hover:text-ink-900 transition">Brief Creation</Link>
          <span className="text-ink-300">/</span>
          {briefNameLoading ? (
            <span role="status" aria-busy="true">
              <span
                className="inline-block h-4 w-40 bg-ink-100 shimmer rounded align-middle"
                aria-hidden="true"
              />
              <span className="sr-only">Generating brief name…</span>
            </span>
          ) : (
            <span className="text-ink-900 font-medium">{briefDisplayName}</span>
          )}
        </nav>
        <div className="flex items-center gap-4 text-ink-500">
          <button
            type="button"
            onClick={() => setChatCollapsed((v) => !v)}
            className="hover:text-ink-900 transition"
            aria-label="Toggle chat panel"
          >
            <LuPanelRight size={18} strokeWidth={1.5} />
          </button>
          <button type="button" className="hover:text-ink-900 transition" aria-label="Notifications">
            <LuBell size={18} strokeWidth={1.5} />
          </button>
          <button type="button" className="hover:text-ink-900 transition" aria-label="Menu">
            <LuMenu size={18} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {loadError && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-full text-xs shadow-lg">
          <span>Couldn&apos;t load brief data.</span>
          <button
            onClick={() => {
              setLoadError(null);
              // Two retry paths depending on what we're loading:
              //   - briefId === 'pending'  → we're mid-stream-creation; re-fire
              //     the AG-UI stream with the same prompt. getBrief('pending')
              //     would 404 because 'pending' is a URL sentinel, not a real id.
              //   - briefId is a real id   → page-load path; retry getBrief.
              if (briefId === 'pending') {
                if (pendingPrompt) void briefStream.run(pendingPrompt);
              } else if (briefId) {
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

      {submitError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-full text-xs shadow-lg">
          <span>{submitError}</span>
          <button onClick={() => setSubmitError(null)} className="ml-2 text-white/70 hover:text-white" aria-label="Dismiss"><LuX size={14} /></button>
        </div>
      )}

      {/* Canon degraded / low-confidence banner.
          RIAI-4963 #6 (Malavika round 2): chip hidden from the UI per Figma
          — the Figma frames don't show this banner and Malavika confirmed
          we should remove it. The underlying `brief.typeConfidence` data
          stays on the wire (extractedFields and the top-level field) so
          downstream consumers + a future re-introduction of the chip can
          read it without re-extracting. To bring this back, flip
          `SHOW_LOW_CONFIDENCE_CHIP` to true. */}
      {SHOW_LOW_CONFIDENCE_CHIP && brief && brief.typeConfidence < 0.70 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-amber-100 text-amber-800 rounded-full text-xs border border-amber-300 shadow">
          ⚠ Low confidence ({Math.round(brief.typeConfidence * 100)}%) · NLP-only pre-population
        </div>
      )}

      {phase === 'complete' && !bannerDismissed && !viewingSubmitted && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-ink-900 text-white rounded-full text-xs shadow-lg">
          <LuBell size={14} strokeWidth={1.75} />
          <span>Your brief is completed! You can now submit it.</span>
          <button onClick={() => setBannerDismissed(true)} className="ml-2 text-white/70 hover:text-white" aria-label="Dismiss">
            <LuX size={14} />
          </button>
        </div>
      )}

      {/* RIAI-4963 #10 follow-up: when reviewing an already-submitted brief
          (clicked from the Pending Approval card on the Success screen),
          show a persistent banner so the user knows this is a read-only
          review view — the brief is in approval, no edits or resubmits. */}
      {viewingSubmitted && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          <span>Pending Approval — review only</span>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative">
        <ChatPanel
          prompt={initialPrompt}
          messages={messages}
          collapsed={chatCollapsed}
          onToggleCollapsed={() => setChatCollapsed((v) => !v)}
          onSubmit={isGenerating ? undefined : handleChatSubmit}
          isLoading={chatLoading}
          contextLabel={(() => {
            // Only show context chip after "Do it myself" is chosen (RIAI-4684)
            if (prefillChoice !== 'diy') return undefined;
            if (!activeSection) return undefined;
            const sectionLabels: Record<string, string> = {
              audience:   'Audience Strategy',
              competitor: 'Competitive Context',
              messaging:  'Messaging',
              channels:   'Channel Mix',
              kpi:        'KPI Review',
              timeline:   'Timeline',
              region:     'Region',
            };
            return sectionLabels[activeSection] ?? undefined;
          })()}
          inputPlaceholder={
            phase === 'competitive' ? 'Write the competitive context…'
            : phase === 'messaging' ? 'Describe the messaging architecture…'
            : (phase === 'kpi' || phase === 'timeline' || phase === 'complete') ? 'Add a KPI: e.g. reach 2 million impressions'
            : 'Type your prompt'
          }
        />

        {/* RIAI-5699: clicking the empty canvas (scroll-area padding or the
            gaps between cards) deselects — clears focusedBlock so the Canon
            rail dismisses back to its empty "Click a section card…" state.
            Guarded by `target === currentTarget` so clicks on a card (a
            descendant) never trigger it — only direct hits on the backdrop. */}
        <div
          className={`flex-1 overflow-y-auto p-8 ${chatCollapsed ? 'pl-14' : ''}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setFocusedBlock(null);
          }}
        >
          <div
            className="space-y-8 max-w-3xl"
            onClick={(e) => {
              if (e.target === e.currentTarget) setFocusedBlock(null);
            }}
          >
            {/* Loading / pre-choice state — show the Figma "Delivery V0.1"
                loading frame (large rounded grey shimmer rectangles) whenever
                the canvas isn't ready to render cards yet. This covers BOTH
                the initial stream (before the brief shell lands) AND the
                RIAI-5268 decision-gate window (shell has streamed in but the
                user hasn't picked Pre-fill / DIY): the centre stays a clean
                loading frame instead of flashing to blank. Replaced in-place
                by the populated cards once `cardsReady` flips true. */}
            {!cardsReady && (isStreaming || hasBriefShell) && (
              <div className="space-y-4">
                <div className="h-40 bg-ink-100/70 rounded-2xl shimmer" />
                <div className="h-72 bg-ink-100/70 rounded-2xl shimmer" />
                <div className="h-40 bg-ink-100/70 rounded-2xl shimmer" />
              </div>
            )}

            {/* Title block — sub-toolbar (version + last-edited / Automated +
                Edit Sections) above the campaign name + author + auto-save +
                collaborator avatars row. */}
            {cardsReady && (
              <div>
                <div className="flex items-center justify-between text-[11px] text-ink-400 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium tracking-wide">V{brief?.version ?? '1.0.0'}</span>
                    <span className="text-ink-300">·</span>
                    <span>{lastEditedLabel}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-ink-500">Automated</span>
                    {/* RIAI-4963 fidelity: Edit Sections is a plain button per
                        Figma (not a dropdown). The section-status checklist it
                        used to host now lives in the bottom Progress pill. The
                        section-management action is a follow-up — decorative
                        for now, like Add Section. Hidden in review-only mode. */}
                    {canEdit && (
                      <button
                        type="button"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-ink-200 rounded-lg text-[11px] text-ink-700 hover:border-ink-300 transition"
                      >
                        <span className="w-3 h-3 rounded-sm border border-ink-400 flex items-center justify-center">
                          <span className="block w-1.5 h-1.5 bg-ink-400 rounded-[1px]" />
                        </span>
                        Edit Sections
                      </button>
                    )}
                  </div>
                </div>
                <h1 className="font-figma text-figma-4xl leading-[1.1] font-bold text-ink-900 tracking-tight">
                  {briefNameLoading ? (
                    <>
                      <span
                        className="inline-block h-10 w-80 max-w-full bg-ink-100 shimmer rounded-lg align-middle"
                        aria-hidden="true"
                      />
                      <span className="sr-only">Generating brief name…</span>
                    </>
                  ) : (
                    briefDisplayName
                  )}
                </h1>
                <div className="flex items-center justify-between mt-2">
                  <div className="text-[12px] text-ink-500">
                    {/* TODO(RIAI-3656): swap "Amara Osei" for the authenticated user
                        once Keycloak claims flow into the page. */}
                    <span className="text-ink-900 font-medium">Amara Osei</span>
                    <span className="mx-2 text-ink-300">·</span>
                    <span>{autoSavedLabel}</span>
                  </div>
                  {/* Collaborator avatars — stubbed A/S/M from the Figma frame.
                      TODO(RIAI-3656): drive from a real collaborators list once
                      the backend exposes one. */}
                  <div className="flex -space-x-2">
                    {[
                      { letter: 'A', bg: 'bg-violet-200', fg: 'text-violet-900' },
                      { letter: 'S', bg: 'bg-emerald-200', fg: 'text-emerald-900' },
                      { letter: 'M', bg: 'bg-rose-200', fg: 'text-rose-900' },
                    ].map((a) => (
                      <div
                        key={a.letter}
                        className={`w-6 h-6 rounded-full ${a.bg} ${a.fg} flex items-center justify-center text-[10px] font-semibold ring-2 ring-white`}
                      >
                        {a.letter}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Objective — NLP-pre-populated from the prompt when intent_extractor
                writes to brief.objective. Falls back to click-to-edit when the
                upstream node didn't surface a value (current state for many
                prompts). Kebab re-enters editing on the done card. */}
            {cardsReady && (() => {
              // RIAI-5272: Objective is always pre-populated from the NLP
              // intent extraction (brief.objective), in both Pre-fill and DIY.
              const objective = getObjective(brief);
              const done = !!objective;
              const startEdit = () => {
                setObjectiveDraft(objective);
                setObjectiveEditing(true);
              };
              return (
                <SectionCard
                  label="Objective"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: objectiveEditing,
                    isSaving: false,
                    hasContent: !!getObjective(brief),
                  })}
                  source="nlp"
                  meta="Input from Amara O.'s prompt"
                  saved={done && !objectiveEditing && !!autoSavedAt}
                  // RIAI-4963 #4: previously unwired → rail stayed on EmptyState
                  onFocus={() => setFocusedBlock('objective')}
                  onMenuClick={canEdit ? startEdit : undefined}
                >
                  {objectiveEditing ? (
                    <div>
                      <textarea
                        value={objectiveDraft}
                        onChange={(e) => setObjectiveDraft(e.target.value)}
                        rows={4}
                        autoFocus
                        placeholder="State the campaign objective — what success looks like…"
                        className="w-full text-sm text-ink-900 placeholder:text-ink-300 bg-transparent outline-none resize-y leading-relaxed"
                      />
                      <div className="flex items-center justify-end gap-3 mt-3">
                        <button
                          type="button"
                          onClick={() => setObjectiveEditing(false)}
                          className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = objectiveDraft.trim();
                            setBrief((b) => (b ? { ...b, objective: next } : b));
                            void autoSave({ objective: next });
                            setObjectiveEditing(false);
                          }}
                          disabled={objectiveDraft.trim().length === 0}
                          className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : done ? (
                    <p className="text-sm text-ink-700 leading-relaxed">{objective}</p>
                  ) : isStreaming ? (
                    <div className="space-y-2">
                      <div className="h-3 w-full shimmer rounded" />
                      <div className="h-3 w-3/4 shimmer rounded" />
                    </div>
                  ) : (
                    <WaitingForInput onClick={canEdit ? startEdit : undefined} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Budget — same pattern as Objective: NLP-pre-populated when
                intent_extractor surfaces brief.budget.amount, otherwise
                click-to-edit. Currency dropdown for GBP/USD/EUR. */}
            {cardsReady && (() => {
              // RIAI-5273: Budget is always pre-populated from the NLP intent
              // extraction (brief.budget.amount), in both Pre-fill and DIY.
              const { amount, currency, envelope } = getBudget(brief);
              const done = !!amount;
              const startEdit = () => {
                setBudgetDraft({ amount: amount ? String(amount) : '', currency: currency || 'GBP' });
                setBudgetEditing(true);
              };
              return (
                <SectionCard
                  label="Budget"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: budgetEditing,
                    isSaving: false,
                    hasContent: !!getBudget(brief).amount,
                  })}
                  source="nlp"
                  meta="Input from Amara O.'s prompt"
                  saved={done && !budgetEditing && !!autoSavedAt}
                  // RIAI-4963 #4: previously unwired → rail stayed on EmptyState
                  onFocus={() => setFocusedBlock('budget')}
                  onMenuClick={canEdit ? startEdit : undefined}
                >
                  {budgetEditing ? (
                    <div>
                      <div className="grid grid-cols-[1fr_120px] gap-3 mb-4">
                        <div>
                          <label className="block text-[12px] text-ink-700 mb-1">Amount</label>
                          <input
                            // text + inputMode=numeric keeps the soft-keyboard
                            // numeric on mobile but lets us scrub thousands
                            // separators (Number("250,000") is NaN under
                            // type=number too — the locale comma never sticks).
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={budgetDraft.amount}
                            onChange={(e) =>
                              setBudgetDraft((d) => ({
                                ...d,
                                amount: e.target.value.replace(/[^0-9]/g, ''),
                              }))
                            }
                            autoFocus
                            placeholder="400000"
                            className="w-full px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] text-ink-700 mb-1">Currency</label>
                          <select
                            value={budgetDraft.currency}
                            onChange={(e) => setBudgetDraft((d) => ({ ...d, currency: e.target.value }))}
                            className="w-full px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                          >
                            <option value="GBP">£ GBP</option>
                            <option value="USD">$ USD</option>
                            <option value="EUR">€ EUR</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setBudgetEditing(false)}
                          className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const n = Number(budgetDraft.amount);
                            if (!Number.isFinite(n) || n <= 0) return;
                            const nextBudget = { amount: n, currency: budgetDraft.currency, envelope: envelope || 0 };
                            setBrief((b) => (b ? { ...b, budget: nextBudget } : b));
                            void autoSave({ budget: nextBudget });
                            setBudgetEditing(false);
                          }}
                          disabled={
                            !budgetDraft.amount ||
                            !Number.isFinite(Number(budgetDraft.amount)) ||
                            Number(budgetDraft.amount) <= 0
                          }
                          className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : done ? (
                    <div>
                      <div className="text-2xl font-semibold text-ink-900">
                        {formatBudgetAmount(amount, currency)}
                      </div>
                      <div className="mt-4">
                        <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-ink-900 transition-all duration-700"
                            style={{ width: envelope ? `${Math.min(100, (amount / envelope) * 100)}%` : '22%' }}
                          />
                        </div>
                        <div className="text-[11px] text-ink-400 mt-1 text-right">
                          {envelope ? `Envelope ${formatBudgetAmount(envelope, currency)} / year` : 'Within envelope'}
                        </div>
                      </div>
                    </div>
                  ) : isStreaming ? (
                    <div className="space-y-2">
                      <div className="h-7 w-40 shimmer rounded" />
                      <div className="h-1.5 w-full shimmer rounded-full" />
                    </div>
                  ) : (
                    <WaitingForInput onClick={canEdit ? startEdit : undefined} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Brand context — Canon-enriched (RIAI-4147). Hidden when Canon is
                offline or no brand-pack data present; not in the always-on
                section TOC. */}
            {cardsReady && (() => {
              const pack = getBrandPack(brief);
              const hasAny = pack.keyMessage || pack.toneOfVoice || pack.competitiveContext || pack.campaignInsights;
              if (!hasAny || canonOffline) return null;
              return (
                <SectionCard label="Brand context" status="done" source="canon" meta="From Canon brand pack">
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
                </SectionCard>
              );
            })()}

            {/* Audience — RIAI-3656 (Stream G) — multi-select.
                Editing mode: clicking cards toggles inclusion in the draft;
                Submit commits + autoSaves (with array→singular fallback);
                Cancel discards the draft.
                Done mode: only selected cards shown (filtered grid). */}
            {cardsReady && (() => {
              // Audience suggestions are Canon-sourced and always shown once
              // the user has entered the canvas (both Pre-fill and DIY) —
              // they can't be invented by the user. DIY just means we don't
              // auto-SELECT them; the user picks. (Objective/Budget differ:
              // those are intent-derived and pre-populated — see RIAI-5272/3.)
              // TODO(RIAI-5763): remove filter once all segments have rich data served from API.
              const allSegments = (brief?.audienceOptions ?? []).filter(
                (s) => !!DEMO_AUDIENCE_DETAIL[s.name.toLowerCase()],
              );
              const segmentsFound = allSegments.length;
              const done = selectedAudiences.length >= 1;
              // RIAI-5274 (Carlo QA): collapse on load. Previously a card
              // with streamed segments but no selection (`!done &&
              // segmentsFound > 0`) rendered the full grid pre-expanded.
              // Now the grid opens only while editing; an un-filled card
              // shows a clickable WaitingForInput entry (below).
              const inEditing = audienceEditing;
              const activeIds = audienceEditing ? audienceDraft : selectedAudiences;
              // Done-state uses ALL audienceOptions (not just stub-matched) so a
              // selected segment without DEMO_AUDIENCE_DETAIL entry still renders
              // instead of showing an empty grid. Edit-mode still uses allSegments
              // (stub-filtered) to avoid showing unstyled cards while picking.
              const doneSegments = (brief?.audienceOptions ?? []).filter(
                (s) => activeIds.includes(s.id),
              );
              // If audienceOptions is empty/missing but IDs are committed (e.g.
              // stream didn't complete or Canon was down), synthesise minimal
              // placeholder entries so the done-state still renders a card per selection.
              const displaySegments =
                !inEditing && done && doneSegments.length === 0
                  ? activeIds.map((id) => ({ id, name: id, engagementRate: 0, source: '' }))
                  : doneSegments;
              return (
                <SectionCard
                  label="Audience"
                  state={deriveCardState({
                    backendStatus: brief?.sectionStatus?.audience?.status,
                    isEditing: audienceEditing,
                    isSaving: false,
                    hasContent: selectedAudiences.length >= 1,
                  })}
                  source={canonOffline ? 'nlp' : 'canon'}
                  meta={audienceShimmer ? 'Analysing via AI…' : segmentsFound > 0 ? `${segmentsFound} Audience segments found` : undefined}
                  saved={done && !audienceEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startAudienceEditing : undefined}
                  onFocus={() => { setFocusedBlock('audience'); setActiveSection('audience'); }}
                >
                  {audienceShimmer ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-72 shimmer rounded-xl" />
                      <div className="h-72 shimmer rounded-xl" />
                      <div className="h-72 shimmer rounded-xl" />
                    </div>
                  ) : !done && (segmentsFound === 0 || !audienceEditing) ? (
                    // RIAI-4963 follow-up: click to enter editing so the
                    // kebab path is mirrored by a clearly clickable card.
                    // RIAI-5274 (Carlo QA): also collapse to this entry when
                    // segments exist but nothing is selected yet — was
                    // pre-expanding the full grid on load.
                    // Note: segmentsFound===0 no longer overrides done=true —
                    // a selected audience always renders its card, even when
                    // audienceOptions is empty (e.g. stream didn't complete).
                    <WaitingForInput onClick={canEdit ? startAudienceEditing : undefined} />
                  ) : (
                    <div>
                      {inEditing && (
                        <p className="text-xs text-ink-500 mb-3">Select audience(s).</p>
                      )}
                      <div className={`grid gap-3 ${inEditing ? 'grid-cols-3' : 'grid-cols-1'}`}>
                        {(inEditing ? allSegments : displaySegments).map((seg) => {
                          // Merge demo detail keyed by segment name. The UMP
                          // audience_matcher returns id/name/engagementRate/
                          // source today; the rest is stubbed here.
                          // TODO(RIAI-3656): drop the merge once Canon serves
                          // photo/age/description/metrics on the segment.
                          const detail = DEMO_AUDIENCE_DETAIL[seg.name.toLowerCase()];
                          const a = { ...seg, ...detail } as typeof seg & Partial<typeof detail>;
                          const sel = activeIds.includes(seg.id);
                          // Truncate long descriptions defensively (Figma
                          // frame 03 caps at ~3 lines / ~180 chars).
                          const desc = a.description
                            ? a.description.length > 180
                              ? a.description.slice(0, 177).trimEnd() + '…'
                              : a.description
                            : null;
                          return (
                            <button
                              key={seg.id}
                              type="button"
                              onClick={() => {
                                if (!inEditing) return;
                                if (!audienceEditing) startAudienceEditing();
                                toggleAudienceDraft(seg.id);
                              }}
                              disabled={isGenerating || !inEditing}
                              className={`relative flex flex-col text-left bg-white border-2 rounded-xl overflow-hidden transition disabled:opacity-50 ${sel ? 'border-ink-900 ring-2 ring-ink-900 ring-offset-1' : 'border-ink-100 hover:border-ink-300'}`}
                            >
                              {/* Selected checkmark badge */}
                              {sel && (
                                <div className="absolute top-2 right-2 z-10 w-6 h-6 bg-ink-900 rounded-full flex items-center justify-center shadow">
                                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                    <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                                  </svg>
                                </div>
                              )}
                              {/* Photo — TODO(RIAI-3656): replace imageBg gradient with
                                  a.imageUrl once Canon serves audience imagery. */}
                              {a.imageUrl ? (
                                <img
                                  src={a.imageUrl}
                                  alt=""
                                  className="h-40 w-full object-cover"
                                />
                              ) : (
                                <div
                                  className="h-40 w-full"
                                  style={a.imageBg ? { background: a.imageBg } : undefined}
                                  aria-hidden="true"
                                />
                              )}
                              <div className="p-3 flex flex-col gap-2 flex-1">
                                <div>
                                  <div className="flex items-center gap-1 text-sm font-semibold text-ink-900">
                                    <span>{seg.name}</span>
                                    {a.primary && (
                                      <span
                                        className="text-violet-600 text-xs"
                                        aria-label="AI-recommended primary"
                                        title="AI-recommended primary"
                                      >
                                        ✦
                                      </span>
                                    )}
                                  </div>
                                  {a.ageRange && (
                                    <div className="text-[11px] text-ink-500 mt-0.5">
                                      Age: {a.ageRange}
                                    </div>
                                  )}
                                </div>
                                {desc && (
                                  <p className="text-[11px] text-ink-600 leading-snug line-clamp-3">
                                    {desc}
                                  </p>
                                )}
                                {a.metrics && a.metrics.length > 0 && (
                                  <dl className="mt-auto pt-2 border-t border-ink-100 text-[11px]">
                                    {a.metrics.map((m, i) => (
                                      <div
                                        key={m.label}
                                        className={`flex justify-between py-1 ${i < (a.metrics?.length ?? 0) - 1 ? 'border-b border-ink-100' : ''}`}
                                      >
                                        <dt className="text-ink-500">{m.label}</dt>
                                        <dd className="text-ink-900 font-medium">{m.value}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                )}
                                {!a.metrics && (
                                  <div className="text-[11px] text-ink-500 mt-0.5">
                                    Engagement {seg.engagementRate}% · {seg.source}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {/* RIAI-3656 (Stream G) — Submit footer per Figma frame 06:
                          count badge on the left, Cancel + Submit on the right.
                          Only shown while editing the selection. */}
                      {audienceEditing && (
                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-ink-100">
                          {/* RIAI-4963 fidelity: count badge matches the other
                              cards' edit footers (Channels/Region/Timeline) —
                              a number circle, not a "{n} selected" pill. */}
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                            {audienceDraft.length}
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={cancelAudienceEditing}
                              className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={commitAudienceSelection}
                              disabled={audienceDraft.length === 0}
                              className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                            >
                              Submit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </SectionCard>
              );
            })()}

            {/* Competitor Context — Figma frame 07. Three states: shimmer
                during stream → WaitingForInput (click to edit) → inline
                textarea editor with Save/Cancel → saved paragraph. Kebab
                re-enters editing. Rich-text toolbar deferred to RIAI-3656. */}
            {cardsReady && (() => {
              const refsCount = brief?.competitorRefs?.length ?? 0;
              const done = competitiveContext.length > 0;
              const startEdit = () => {
                setCompetitorDraft(competitiveContext);
                setCompetitorEditing(true);
              };
              return (
                <SectionCard
                  label="Competitor Context"
                  status={competitorShimmer || competitorEditing ? 'editing' : done ? 'done' : 'required'}
                  state={deriveCardState({
                    backendStatus: brief?.sectionStatus?.competitor?.status,
                    isEditing: competitorEditing,
                    isSaving: false,
                    hasContent: competitiveContext.length > 0,
                  })}
                  source="canon"
                  meta={competitorShimmer ? 'Searching…' : refsCount > 0 ? `${refsCount} Competitor references found` : undefined}
                  // RIAI-5033 — hardcoded attribution for the demo.
                  // TODO(RIAI-3656): swap for brief.lastEditedBy once UMP emits it.
                  attribution={done && !competitorEditing && !competitorShimmer ? 'Last edited by Amara O.' : undefined}
                  saved={done && !competitorEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startEdit : undefined}
                  onFocus={() => { setFocusedBlock('competitor'); setActiveSection('competitor'); }}
                >
                  {competitorShimmer ? (
                    <div className="space-y-2">
                      <div className="h-3 w-full shimmer rounded" />
                      <div className="h-3 w-5/6 shimmer rounded" />
                    </div>
                  ) : competitorEditing ? (
                    <div className="relative">
                      {/* RIAI-4742 — rich-text editor with floating
                          toolbar (Tiptap). Stores HTML; persists via
                          the same `competitiveContext` string field. */}
                      <RichTextEditor
                        value={competitorDraft}
                        onChange={setCompetitorDraft}
                        placeholder="Describe the competitive context — references, positioning, gaps to attack…"
                        onAttachClick={() => setPickerOpenFor('competitiveContext')}
                        autoFocus
                      />
                      {/* RIAI-3656 Stream D — UploadPicker anchored under
                          the editor toolbar for this block. */}
                      {pickerOpenFor === 'competitiveContext' && (
                        <UploadPicker
                          onPick={(choice) => handlePickerChoice('competitiveContext', choice)}
                          onClose={() => setPickerOpenFor(null)}
                        />
                      )}
                      {deviceDropFor === 'competitiveContext' && (
                        <DeviceDropZone
                          onCancel={() => setDeviceDropFor(null)}
                          onFiles={(files) => handleDeviceFiles('competitiveContext', files)}
                        />
                      )}
                      {attachments.competitiveContext.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {attachments.competitiveContext.map((a) => (
                            <AttachmentChip
                              key={a.id}
                              attachment={a}
                              variant="chip"
                              onRemove={(id) => removeAttachment('competitiveContext', id)}
                            />
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-3 mt-3">
                        <button
                          type="button"
                          onClick={() => setCompetitorEditing(false)}
                          className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = competitorDraft.trim();
                            setCompetitiveContext(next);
                            void autoSave({ competitiveContext: next });
                            setCompetitorEditing(false);
                          }}
                          disabled={competitorDraft.replace(/<[^>]+>/g, '').trim().length === 0}
                          className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : done ? (
                    /* Tiptap output is sanitised by default (only the
                       allow-listed marks from StarterKit), so we render
                       it directly with dangerouslySetInnerHTML. */
                    <div>
                      <div
                        className="tiptap-rendered text-sm text-ink-700 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: competitiveContext }}
                      />
                      {attachments.competitiveContext.length > 0 && (
                        <div className="grid grid-cols-2 gap-3 mt-4">
                          {attachments.competitiveContext.map((a) => (
                            <AttachmentChip key={a.id} attachment={a} variant="card" />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <WaitingForInput onClick={canEdit ? startEdit : undefined} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Messaging Architecture — Figma frame 10. Inline textarea
                editor with Save/Cancel. Canon brand-pack right panel
                deferred to RIAI-3656. */}
            {cardsReady && (() => {
              const done = messaging.length > 0;
              const startEdit = () => {
                setMessagingDraft(messaging);
                setMessagingEditing(true);
              };
              return (
                <SectionCard
                  label="Messaging Architecture"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: messagingEditing,
                    isSaving: false,
                    hasContent: messaging.length > 0,
                  })}
                  // RIAI-5033 — see Competitor Context for the TODO.
                  attribution={done && !messagingEditing ? 'Last edited by Amara O.' : undefined}
                  saved={done && !messagingEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startEdit : undefined}
                  onFocus={() => { setFocusedBlock('messaging'); setActiveSection('messaging'); }}
                >
                  {messagingEditing ? (
                    <div className="relative">
                      {/* RIAI-4743 — rich-text editor with floating
                          toolbar (Tiptap). Stores HTML; persists via
                          the same `messaging` string field. */}
                      <RichTextEditor
                        value={messagingDraft}
                        onChange={setMessagingDraft}
                        placeholder="Outline the messaging architecture — core message, supporting pillars, proof points…"
                        onAttachClick={() => setPickerOpenFor('messaging')}
                        autoFocus
                      />
                      {pickerOpenFor === 'messaging' && (
                        <UploadPicker
                          onPick={(choice) => handlePickerChoice('messaging', choice)}
                          onClose={() => setPickerOpenFor(null)}
                        />
                      )}
                      {deviceDropFor === 'messaging' && (
                        <DeviceDropZone
                          onCancel={() => setDeviceDropFor(null)}
                          onFiles={(files) => handleDeviceFiles('messaging', files)}
                        />
                      )}
                      {attachments.messaging.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {attachments.messaging.map((a) => (
                            <AttachmentChip
                              key={a.id}
                              attachment={a}
                              variant="chip"
                              onRemove={(id) => removeAttachment('messaging', id)}
                            />
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-3 mt-3">
                        <button
                          type="button"
                          onClick={() => setMessagingEditing(false)}
                          className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = messagingDraft.trim();
                            setMessaging(next);
                            void autoSave({ messaging: next });
                            setMessagingEditing(false);
                          }}
                          disabled={messagingDraft.replace(/<[^>]+>/g, '').trim().length === 0}
                          className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : done ? (
                    /* Tiptap output is sanitised by default — render
                       directly via dangerouslySetInnerHTML. */
                    <div>
                      <div
                        className="tiptap-rendered text-sm text-ink-700 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: messaging }}
                      />
                      {attachments.messaging.length > 0 && (
                        <div className="grid grid-cols-2 gap-3 mt-4">
                          {attachments.messaging.map((a) => (
                            <AttachmentChip key={a.id} attachment={a} variant="card" />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <WaitingForInput onClick={canEdit ? startEdit : undefined} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Channels — Figma row 8. Two modes:
                - Editing (default until a selection is made + on re-edit):
                  3×2 grid of the curated catalogue with a sparkle on the
                  AI-recommended primaries, Cancel/Submit footer.
                - Done: condensed vertical list of selected channels only.

                RIAI-4963 #7 (Malavika round 2): chip clicks now stage into
                `channelsDraft` instead of committing immediately. Submit
                copies draft → selectedChannels + autoSave + phase advance.
                "Waiting for user input" pill appears while the draft has
                uncommitted changes (or no committed selection yet). */}
            {cardsReady && (() => {
              const channelRefs = brief?.channels?.length ?? 0;
              const done = selectedChannels.length > 0;
              // RIAI-5225 (Carlo QA): collapse on load. The grid no longer
              // opens just because the card is un-filled (`|| !done`) — it
              // opens only while editing. An un-filled card shows a clickable
              // WaitingForInput entry (below) instead of pre-expanding.
              const showGrid = channelsEditing;
              const sel = (id: string) => channelsDraft.includes(id);
              const draftDirty =
                channelsDraft.length !== selectedChannels.length ||
                channelsDraft.some((id) => !selectedChannels.includes(id));
              const waitingForInput = showGrid && (draftDirty || !done);
              return (
                <SectionCard
                  label="Channels"
                  state={deriveCardState({
                    backendStatus: brief?.sectionStatus?.channels?.status,
                    isEditing: channelsEditing,
                    isSaving: false,
                    hasContent: selectedChannels.length > 0,
                  })}
                  source="canon"
                  onFocus={() => { setFocusedBlock('channels'); setActiveSection('channels'); }}
                  meta={
                    channelsShimmer
                      ? 'Ranking…'
                      : channelRefs > 0
                        ? `${channelRefs} Channel reference${channelRefs === 1 ? '' : 's'} found`
                        : undefined
                  }
                  saved={done && !channelsEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startChannelsEdit : undefined}
                >
                  {channelsShimmer || catalogueLoading ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                    </div>
                  ) : !showGrid && !done ? (
                    <WaitingForInput onClick={canEdit ? startChannelsEdit : undefined} />
                  ) : showGrid ? (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs text-ink-500">Select channel(s).</p>
                        {waitingForInput && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-medium rounded-full border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Waiting for user input
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        {channelCatalogue.map((ch) => {
                          const isSelected = sel(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => toggleChannel(ch.id)}
                              className={`flex items-center justify-center gap-2 px-4 py-3 bg-white border-2 rounded-xl text-sm font-medium text-ink-900 transition ${isSelected ? 'border-ink-900' : 'border-ink-100 hover:border-ink-300'}`}
                            >
                              <ch.Icon size={16} className="text-ink-900" />
                              <span>{ch.name}</span>
                              {ch.primary && (
                                <LuSparkles size={12} className="text-violet-500" strokeWidth={2} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between mt-5">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                          {channelsDraft.length}
                        </span>
                        <div className="flex items-center gap-3">
                          {/* Copilot review on PR #517: only show Cancel
                              when there's a committed selection to revert
                              to. In the initial required state (grid
                              forced open by !done), Cancel can't exit the
                              grid and would just reset the draft, which is
                              misleading. */}
                          {done && (
                            <button
                              type="button"
                              onClick={cancelChannelsDraft}
                              className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={commitChannelsDraft}
                            disabled={channelsDraft.length === 0}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Submit
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      {selectedChannels.map((id) => {
                        const ch = channelCatalogue.find((c) => c.id === id);
                        if (!ch) return null;
                        return (
                          <div
                            key={id}
                            className="flex items-center gap-3 bg-white border border-ink-100 rounded-xl px-4 py-3"
                          >
                            <ch.Icon size={16} className="text-ink-900" />
                            <span className="text-sm font-medium text-ink-900">{ch.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SectionCard>
              );
            })()}

            {/* KPI — Figma row 9. Three modes:
                - Edit metric(s): table with Metric / Calculation / Display As
                  + delete; "+" row opens a metric picker for the unselected
                  members of the catalogue; Cancel / Done footer.
                - Select metric(s): list of saved rows with an Edit row that
                  re-enters editing.
                - Done: bare list, "Last edited by …" meta. */}
            {cardsReady && (() => {
              const metricRefs = brief?.kpiSuggestions?.length ?? 0;
              const done = kpiRows.length >= 2;
              const availableForAdd = KPI_METRIC_CATALOGUE.filter(
                (m) => !kpiRows.some((r) => r.metricId === m.id),
              );
              return (
                <SectionCard
                  label="KPI"
                  // RIAI-4963 #4: previously unwired → rail stayed on EmptyState
                  onFocus={() => { setFocusedBlock('kpi'); setActiveSection('kpi'); }}
                  state={deriveCardState({
                    backendStatus: brief?.sectionStatus?.kpi?.status,
                    isEditing: kpiEditing,
                    isSaving: false,
                    hasContent: kpiRows.length >= 2,
                  })}
                  source="canon"
                  meta={
                    kpisShimmer
                      ? 'Ranking…'
                      : metricRefs > 0
                        ? `${metricRefs} Metric reference${metricRefs === 1 ? '' : 's'} found`
                        : undefined
                  }
                  // RIAI-5033 — see Competitor Context for the TODO.
                  attribution={done && !kpiEditing && !kpisShimmer ? 'Last edited by Amara O.' : undefined}
                  saved={done && !kpiEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startKpiEdit : undefined}
                >
                  {kpisShimmer ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-12 shimmer rounded-xl" />
                      <div className="h-12 shimmer rounded-xl" />
                      <div className="h-12 shimmer rounded-xl" />
                    </div>
                  ) : !done && !kpiEditing ? (
                    <WaitingForInput
                      onClick={() => {
                        ensureKpiSeed();
                        startKpiEdit();
                      }}
                    />
                  ) : kpiEditing ? (
                    <div>
                      <p className="text-sm text-ink-900 mb-4">Edit metric(s).</p>
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,180px)_minmax(0,180px)_auto] gap-3 mb-2 text-[10px] uppercase tracking-wider text-ink-400">
                        <span>Metric</span>
                        <span>Calculation</span>
                        <span>Display As</span>
                        <span />
                      </div>
                      <div className="space-y-2">
                        {kpiRows.map((row, idx) => {
                          const def = KPI_METRIC_CATALOGUE.find((m) => m.id === row.metricId);
                          return (
                            <div
                              key={`${row.metricId}-${idx}`}
                              className="grid grid-cols-[minmax(0,1fr)_minmax(0,180px)_minmax(0,180px)_auto] gap-3 items-center"
                            >
                              <div className="flex items-center justify-between px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900">
                                <span className="flex items-center gap-1.5">
                                  {def?.name ?? row.metricId}
                                  {def?.primary && <LuSparkles size={12} className="text-violet-500" />}
                                </span>
                                <LuChevronDown size={12} className="text-ink-400" />
                              </div>
                              <select
                                value={row.calculation}
                                onChange={(e) => updateKpiRow(idx, { calculation: e.target.value as KpiCalculation })}
                                className="min-w-0 appearance-none px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 cursor-pointer"
                              >
                                {KPI_CALCULATIONS.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                              <input
                                value={row.displayAs}
                                onChange={(e) => updateKpiRow(idx, { displayAs: e.target.value })}
                                className="min-w-0 px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                              />
                              <button
                                type="button"
                                onClick={() => removeKpiRow(idx)}
                                className="p-2 text-ink-400 hover:text-rose-600 transition"
                                aria-label="Remove metric"
                              >
                                <LuTrash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      {/* Add row */}
                      <div className="relative mt-2">
                        <button
                          type="button"
                          onClick={() => setKpiAddOpen((v) => !v)}
                          disabled={availableForAdd.length === 0}
                          className="w-full flex items-center justify-center py-3 border border-dashed border-ink-200 rounded-lg text-ink-400 hover:text-ink-700 hover:border-ink-300 transition disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <LuPlus size={14} />
                        </button>
                        {kpiAddOpen && availableForAdd.length > 0 && (
                          <div className="absolute left-0 right-0 mt-2 bg-white border border-ink-200 rounded-lg shadow-lg z-20 py-1">
                            {availableForAdd.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => addKpiRow(m.id)}
                                className="w-full text-left px-3 py-2 text-sm text-ink-900 hover:bg-ink-50 transition"
                              >
                                {m.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-5">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                          {kpiRows.length}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={cancelKpiEdit}
                            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setKpiAddOpen(false);
                              commitKpis();
                            }}
                            disabled={kpiRows.length < 2}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {kpiRows.map((row) => {
                        const def = KPI_METRIC_CATALOGUE.find((m) => m.id === row.metricId);
                        return (
                          <div
                            key={row.metricId}
                            className="flex items-center justify-between bg-white border border-ink-100 rounded-xl px-4 py-3"
                          >
                            <span className="text-sm text-ink-900">{def?.name ?? row.metricId}</span>
                            {def?.primary && <LuSparkles size={12} className="text-violet-500" />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SectionCard>
              );
            })()}

            {/* Timeline — Figma row 10. Editor has three date fields
                (Launch, Start, End). Native HTML date inputs used for now;
                TODO(RIAI-3656) custom calendar popover matching the Figma
                month-grid picker. */}
            {cardsReady && (() => {
              const launch = brief?.timeline?.launch;
              const start = brief?.timeline?.start;
              const end = brief?.timeline?.end;
              const done = !!(launch || start || end);
              const fmt = (d: string | undefined) =>
                d
                  ? new Date(d).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })
                  : '—';
              return (
                <SectionCard
                  label="Timeline"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: timelineEditing,
                    isSaving: false,
                    hasContent: !!(brief?.timeline?.launch || brief?.timeline?.start || brief?.timeline?.end),
                  })}
                  source="canon"
                  meta={done ? '1 Scheduling reference found' : undefined}
                  // RIAI-5033 — see Competitor Context for the TODO.
                  attribution={done && !timelineEditing ? 'Last edited by Amara O.' : undefined}
                  saved={done && !timelineEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? () => {
                    setTimelineDraft({
                      launch: brief?.timeline?.launch?.slice(0, 10) ?? '',
                      start: brief?.timeline?.start?.slice(0, 10) ?? '',
                      end: brief?.timeline?.end?.slice(0, 10) ?? '',
                    });
                    setTimelineError(null);
                    setTimelineEditing(true);
                  } : undefined}
                  onFocus={() => { setFocusedBlock('timeline'); setActiveSection('timeline'); }}
                >
                  {timelineEditing ? (
                    <div>
                      <div className="mb-4 relative">
                        <label className="block text-[12px] text-ink-700 mb-1">Launch Date</label>
                        <button
                          type="button"
                          onClick={() =>
                            setTimelinePickerOpen((p) => (p === 'launch' ? null : 'launch'))
                          }
                          className="w-full text-left px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                        >
                          {timelineDraft.launch ? fmt(timelineDraft.launch) : 'DD/MM/YYYY'}
                        </button>
                        {timelinePickerOpen === 'launch' && (
                          <CalendarPicker
                            value={timelineDraft.launch}
                            onChange={(iso) => setTimelineDraft((d) => ({ ...d, launch: iso }))}
                            onClose={() => setTimelinePickerOpen(null)}
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="relative">
                          <label className="block text-[12px] text-ink-700 mb-1">Start Date</label>
                          <button
                            type="button"
                            onClick={() =>
                              setTimelinePickerOpen((p) => (p === 'start' ? null : 'start'))
                            }
                            className="w-full text-left px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                          >
                            {timelineDraft.start ? fmt(timelineDraft.start) : 'DD/MM/YYYY'}
                          </button>
                          {timelinePickerOpen === 'start' && (
                            <CalendarPicker
                              value={timelineDraft.start}
                              onChange={(iso) => setTimelineDraft((d) => ({ ...d, start: iso }))}
                              onClose={() => setTimelinePickerOpen(null)}
                            />
                          )}
                        </div>
                        <div className="relative">
                          <label className="block text-[12px] text-ink-700 mb-1">End Date</label>
                          <button
                            type="button"
                            onClick={() =>
                              setTimelinePickerOpen((p) => (p === 'end' ? null : 'end'))
                            }
                            className="w-full text-left px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
                          >
                            {timelineDraft.end ? fmt(timelineDraft.end) : 'DD/MM/YYYY'}
                          </button>
                          {timelinePickerOpen === 'end' && (
                            <CalendarPicker
                              value={timelineDraft.end}
                              onChange={(iso) => setTimelineDraft((d) => ({ ...d, end: iso }))}
                              onClose={() => setTimelinePickerOpen(null)}
                            />
                          )}
                        </div>
                      </div>
                      {timelineError && (
                        <p className="text-[12px] text-rose-600 mb-3" role="alert">
                          {timelineError}
                        </p>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                          0
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setTimelineError(null);
                              setTimelineEditing(false);
                            }}
                            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              // Mirror the saved value into local brief state so the
                              // done view renders immediately; otherwise the block
                              // re-renders against the stale brief.timeline and
                              // snaps back to "Waiting for input".
                              const nextTimeline = {
                                launch: timelineDraft.launch,
                                start: timelineDraft.start,
                                end: timelineDraft.end,
                              };
                              const prevTimeline = brief?.timeline;
                              setTimelineError(null);
                              setBrief((b) => (b ? { ...b, timeline: nextTimeline } : b));
                              void (async () => {
                                const err = await autoSave({ timeline: nextTimeline });
                                if (err) {
                                  // Backend rejected the range (RIAI-5671/5672): revert the
                                  // optimistic value, surface the message inline, and keep the
                                  // editor open so the user can correct it.
                                  setBrief((b) => (b ? { ...b, timeline: prevTimeline } : b));
                                  setTimelineError(timelineErrorMessage(err));
                                } else {
                                  setTimelineEditing(false);
                                }
                              })();
                            }}
                            disabled={!timelineDraft.launch && !timelineDraft.start && !timelineDraft.end}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : done ? (
                    <div className="space-y-3 text-sm">
                      <div>
                        <div className="text-[12px] text-ink-500 mb-0.5">Launch Date</div>
                        <div className="text-ink-900">{fmt(launch)}</div>
                      </div>
                      <div>
                        <div className="text-[12px] text-ink-500 mb-0.5">Start Date</div>
                        <div className="text-ink-900">{fmt(start)}</div>
                      </div>
                      <div>
                        <div className="text-[12px] text-ink-500 mb-0.5">End Date</div>
                        <div className="text-ink-900">{fmt(end)}</div>
                      </div>
                    </div>
                  ) : (
                    <WaitingForInput
                      onClick={() => {
                        setTimelineDraft({
                          launch: launch?.slice(0, 10) ?? '',
                          start: start?.slice(0, 10) ?? '',
                          end: end?.slice(0, 10) ?? '',
                        });
                        setTimelineError(null);
                        setTimelineEditing(true);
                      }}
                    />
                  )}
                </SectionCard>
              );
            })()}

            {/* Region — Figma row 11. Curated chip selector. */}
            {cardsReady && (() => {
              // brief.region from the streamed snapshot is an empty array,
              // so `brief?.region ?? region` falls through to `[]` and masks
              // the local `region` state. Prefer local state when it has
              // content; same pattern as Timeline's setBrief mirror.
              const committed = region.length > 0 ? region : brief?.region ?? region;
              const done = committed.length > 0;
              // RIAI-5539/5540: while editing, the pill row + chips reflect
              // the uncommitted `regionDraft`; otherwise the committed set.
              const tags = regionEditing ? regionDraft : committed;
              return (
                <SectionCard
                  label="Region"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: regionEditing,
                    isSaving: false,
                    hasContent: done,
                  })}
                  source="canon"
                  meta={done ? '1 Regional reference found' : undefined}
                  // RIAI-5033 — see Competitor Context for the TODO.
                  attribution={done && !regionEditing ? 'Last edited by Amara O.' : undefined}
                  saved={done && !regionEditing && !!autoSavedAt}
                  onMenuClick={canEdit ? startRegionEdit : undefined}
                  onFocus={() => { setFocusedBlock('region'); setActiveSection('region'); }}
                >
                  {/* RIAI-5227 (Carlo QA): collapse on load. The grid only
                      shows while editing; an un-filled card shows a clickable
                      WaitingForInput entry instead of pre-expanding. */}
                  {!regionEditing && !done ? (
                    <WaitingForInput onClick={canEdit ? startRegionEdit : undefined} />
                  ) : regionEditing ? (
                    <div>
                      <p className="text-xs text-ink-500 mb-3">Select region(s).</p>
                      {/* Selected pill row — matches the input-like row in Figma */}
                      <div className="min-h-[40px] px-3 py-2 bg-white border border-ink-200 rounded-lg mb-4 flex flex-wrap items-center gap-2">
                        {tags.length === 0 ? (
                          <span className="text-[12px] text-ink-300">No regions selected</span>
                        ) : (
                          tags.map((r) => (
                            <span
                              key={r}
                              className="inline-flex items-center gap-1 px-3 py-1 bg-ink-100 rounded-full text-xs text-ink-900"
                            >
                              {r}
                              <button
                                type="button"
                                onClick={() => toggleRegionDraft(r)}
                                className="text-ink-400 hover:text-ink-900 transition"
                                aria-label={`Remove ${r}`}
                              >
                                <LuX size={10} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                      {/* Suggestion chips */}
                      <div className="flex flex-wrap items-center gap-2">
                        {REGION_CATALOGUE.map((r) => {
                          const sel = tags.includes(r.name);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => toggleRegionDraft(r.name)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs transition ${
                                sel
                                  ? 'bg-ink-900 text-white border-ink-900'
                                  : 'bg-white text-ink-700 border-ink-200 hover:border-ink-300'
                              }`}
                            >
                              {r.name}
                              {r.primary && (
                                <LuSparkles
                                  size={11}
                                  className={sel ? 'text-violet-200' : 'text-violet-500'}
                                />
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className="px-3 py-1.5 rounded-full border border-ink-200 bg-white text-xs text-ink-500 hover:border-ink-300 transition"
                        >
                          See All
                        </button>
                      </div>
                      <div className="flex items-center justify-between mt-5">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                          {tags.length}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={cancelRegionDraft}
                            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={commitRegionDraft}
                            disabled={regionDraft.length === 0}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Submit
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Done — per-region Customer Base + Sales stats. The
                       UK silhouette previously shown above this table was
                       removed for RIAI-4963 #8 (Malavika round 2) — not in
                       Figma. Real map widget is a follow-up under RIAI-3656. */
                    <div className="space-y-4">
                      {tags.map((r) => {
                        const stats = REGION_STATS[r];
                        return (
                          <div key={r}>
                            <div className="text-sm font-semibold text-ink-900 mb-1">{r}</div>
                            {stats ? (
                              <div className="grid grid-cols-2 gap-3 text-[12px]">
                                <div>
                                  <div className="text-ink-300">Customer Base</div>
                                  <div className="text-ink-500">2025</div>
                                  <div className="text-ink-900 font-medium">{stats.customerBase}</div>
                                </div>
                                <div>
                                  <div className="text-ink-300">Sales</div>
                                  <div className="text-ink-500">2025</div>
                                  <div className="text-ink-900 font-medium">{stats.sales}</div>
                                </div>
                              </div>
                            ) : (
                              <p className="text-[12px] text-ink-500 leading-relaxed">
                                Customer Base, sales and market context for {r} flow from Canon —
                                see the side panel for full data.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SectionCard>
              );
            })()}

            {/* Add Section — Figma row 11/12 footer. Decorative for now;
                TODO(RIAI-3656): custom user-defined sections beyond the
                fixed nine-section model. */}
            {cardsReady && (
              <button
                type="button"
                className="w-full py-3 border border-dashed border-ink-200 rounded-xl text-[12px] text-ink-500 hover:text-ink-900 hover:border-ink-300 transition flex items-center justify-center gap-2"
              >
                <LuPlus size={14} />
                Add Section
              </button>
            )}
          </div>
        </div>

        {/* RIAI-4755 — Canon right-rail panel. Third lane from Figma frames 03,
            11, 15. Content swaps based on which section card is focused.
            RIAI-5268 follow-up: the rail is part of the canvas, so it stays
            hidden until the user makes the Pre-fill / DIY choice — same gate
            as the cards. (RIAI-5278: once shown it only carries Canon data for
            the focused card, never Audience-on-load.) */}
        {cardsReady && (
          <CanonPanel
            block={focusedBlock}
            brief={brief}
            canon={focusedBlock && brief?.id ? canonCache[`${brief.id}:${focusedBlock}`] : undefined}
          />
        )}

        {/* Bottom indicator — sticky progress pill while incomplete, full-width
            Complete bar with Submit CTA when all required sections done.
            RIAI-4963 #10 follow-up: when reviewing an already-submitted
            brief (viewingSubmitted) we hide BOTH the progress pill AND the
            Submit bar — the brief is locked in approval; the user can read
            but can't resubmit or edit. */}
        {cardsReady && phase !== 'complete' && !viewingSubmitted && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-6 z-20">
            {/* RIAI-4963 fidelity: the Progress pill expands UPWARD into the
                section checklist (Figma frame). Clicking toggles the panel;
                the chevron flips. This is the single home for the section
                status list (moved out of the Edit Sections control). */}
            {progressOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-72 bg-white border border-ink-200 rounded-xl shadow-lg py-2">
                <ul className="py-1">
                  {sectionTOC.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between px-3 py-1.5 text-[12px] hover:bg-ink-50 transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-ink-900">
                        <span className={`w-1.5 h-1.5 rounded-full ${s.done ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        {s.label}
                      </span>
                      <span className={`text-[10px] font-medium ${s.done ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {s.done ? 'Done' : 'Waiting for input'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <button
              type="button"
              onClick={() => setProgressOpen((v) => !v)}
              className="flex items-center gap-3 px-4 py-2 bg-white border border-ink-200 rounded-full shadow-md text-[12px]"
            >
              <span className="text-ink-500">Progress</span>
              <div className="w-24 h-1 bg-ink-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-ink-900 transition-all duration-500"
                  style={{ width: `${sectionsProgressPct}%` }}
                />
              </div>
              <span className="text-ink-900 font-medium">{sectionsProgressPct}%</span>
              <LuChevronDown
                size={12}
                className={`text-ink-400 transition-transform ${progressOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        )}
        {hasBriefShell && phase === 'complete' && !viewingSubmitted && (
          <div className="absolute left-0 right-0 bottom-4 z-20 px-8">
            <div className="ml-auto max-w-2xl flex items-center justify-between px-5 py-3 bg-ink-900 text-white rounded-2xl shadow-lg">
              <span className="flex items-center gap-2 text-[13px]">
                <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                Complete
              </span>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(true)}
                className="px-5 py-1.5 bg-white text-ink-900 rounded-full text-[12px] font-medium hover:bg-ink-100 transition"
              >
                Submit
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Send-for-review modal — Figma row 12. Approver email picker + optional
          notes. Sends via existing submitBrief; multi-recipient capture is
          local-only until backend Brief.approvers schema lands. */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 bg-ink-900/40 flex items-center justify-center px-6">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6">
            <div className="flex items-start justify-between mb-2">
              <h2 className="text-lg font-semibold text-ink-900">Send for review</h2>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="text-ink-400 hover:text-ink-900 transition"
                aria-label="Close"
              >
                <LuX size={16} />
              </button>
            </div>
            <p className="text-[12px] text-ink-500 mb-5">Choose a brief reviewer to evaluate your submission.</p>
            <label className="block text-[12px] text-ink-900 font-medium mb-2">Approver</label>
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-white border border-ink-200 rounded-lg mb-4">
              {approverEmails.map((e) => (
                <span
                  key={e}
                  className="inline-flex items-center gap-1.5 px-2 py-1 bg-ink-100 rounded-full text-[12px] text-ink-900"
                >
                  <span className="w-4 h-4 rounded-full bg-violet-200 text-violet-900 text-[9px] font-semibold flex items-center justify-center">
                    {e[0]?.toUpperCase()}
                  </span>
                  {e}
                  <button
                    type="button"
                    onClick={() => removeApprover(e)}
                    className="text-ink-400 hover:text-ink-900 transition"
                    aria-label={`Remove ${e}`}
                  >
                    <LuX size={10} />
                  </button>
                </span>
              ))}
              <input
                value={approverInput}
                onChange={(e) => setApproverInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addApprover();
                  }
                }}
                placeholder={approverEmails.length === 0 ? 'name@being.com' : ''}
                className="flex-1 min-w-[120px] text-[12px] text-ink-900 placeholder:text-ink-300 bg-transparent outline-none py-1"
              />
            </div>
            <label className="block text-[12px] text-ink-900 font-medium mb-2">
              Notes <span className="text-ink-400 font-normal">(Optional)</span>
            </label>
            <textarea
              value={submitNotes}
              onChange={(e) => setSubmitNotes(e.target.value)}
              placeholder="Add any notes regarding the brief that you would like to have reviewed"
              className="w-full px-3 py-2 bg-white border border-ink-200 rounded-lg text-[12px] text-ink-900 placeholder:text-ink-300 outline-none focus:border-ink-400 transition min-h-[100px] resize-none mb-5"
            />
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="px-5 py-2 text-[12px] text-ink-700 hover:text-ink-900 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting || approverEmails.length === 0}
                className="px-5 py-2 bg-ink-900 text-white rounded-full text-[12px] font-medium hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
              >
                {submitting ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* RIAI-3656 Stream D — UMP Source modal (frame 20). Rendered at
          the page root so it overlays the canvas regardless of which
          block opened it. */}
      {sourceModalFor && (
        <UmpSourceModal
          onAdd={(rows) => handleSourceModalAdd(sourceModalFor, rows)}
          onClose={() => setSourceModalFor(null)}
        />
      )}
    </div>
  );
}

// RIAI-3656 Stream D — drop-zone surfaced inside the editor when the
// "From device" choice is picked. Accepts drag-drop OR click-to-pick;
// the demo persists only the filename. TODO(RIAI-3656): wire to a real
// upload endpoint.
function DeviceDropZone({
  onFiles,
  onCancel,
}: {
  onFiles: (files: FileList | null) => void;
  onCancel: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`mt-3 rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
        dragging ? 'border-violet-500 bg-violet-50' : 'border-ink-200 bg-ink-50/40'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      <p className="text-[12px] text-ink-700">Drop your files here</p>
      <p className="text-[11px] text-ink-500 mt-1">or</p>
      <label className="inline-block mt-2 cursor-pointer text-[12px] font-medium text-violet-700 hover:text-violet-900">
        Browse files
        <input
          type="file"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
      </label>
      <div className="mt-3">
        <button
          type="button"
          onClick={onCancel}
          className="text-[11px] text-ink-500 hover:text-ink-900 transition"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// Post-submit Success screen rendered as a sibling component to keep
// UmpBriefEditPage focused on the editor; UmpBriefEditPage swaps to this
// when phase === 'submitted'. Matches Figma "Delivery V0.1" Flow row 12
// final frame.
function SubmittedSuccess({
  briefDisplayName,
  approverEmails,
  onContinue,
  onViewBrief,
}: {
  briefDisplayName: string;
  approverEmails: string[];
  onContinue: () => void;
  // RIAI-4963 #10: fires when the Pending Approval card is clicked. The
  // parent decides where to navigate (it owns projectId/briefId).
  onViewBrief?: () => void;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-white" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="flex items-center justify-between px-8 py-4 border-b border-ink-200/40">
        <nav className="flex items-center gap-2 text-sm">
          <span className="text-ink-500">Being</span>
          <span className="text-ink-300">/</span>
          <span className="text-ink-500">Brief Creation</span>
          <span className="text-ink-300">/</span>
          <span className="text-ink-900 font-medium">{briefDisplayName}</span>
        </nav>
        <div className="flex items-center gap-4 text-ink-500">
          <button type="button" className="hover:text-ink-900 transition" aria-label="Notifications">
            <LuBell size={18} strokeWidth={1.5} />
          </button>
          <button type="button" className="hover:text-ink-900 transition" aria-label="Menu">
            <LuMenu size={18} strokeWidth={1.5} />
          </button>
        </div>
      </header>
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16">
        <div className="w-12 h-12 rounded-full bg-emerald-500 flex items-center justify-center mb-3">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <p className="text-[12px] text-ink-500 mb-4">Success</p>
        <h1 className="font-figma text-3xl font-semibold text-ink-900 tracking-tight text-center mb-6 max-w-lg">
          {briefDisplayName} has been sent to
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
          {approverEmails.map((e) => (
            <span
              key={e}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-ink-200 rounded-full text-[12px] text-ink-900"
            >
              <span className="w-5 h-5 rounded-full bg-ink-100 text-[10px] font-semibold flex items-center justify-center text-ink-700">
                {e[0]?.toUpperCase()}
              </span>
              {e}
            </span>
          ))}
        </div>
        {/* RIAI-4963 #10: card is now a clickable button that navigates
            back to the brief edit page for review. Falls back to a
            non-interactive <div> if no handler is supplied (e.g. unit
            tests, storybook). */}
        {onViewBrief ? (
          <button
            type="button"
            onClick={onViewBrief}
            className="w-full max-w-sm bg-white border border-ink-100 rounded-2xl shadow-sm p-5 text-left hover:border-ink-300 hover:shadow-md transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-ink-200"
            aria-label={`Open ${briefDisplayName} brief`}
          >
            <span className="inline-block px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-medium rounded">
              Pending Approval
            </span>
            <h3 className="text-base font-semibold text-ink-900 mt-2">{briefDisplayName}</h3>
            <div className="flex -space-x-2 mt-3">
              {[
                { letter: 'A', bg: 'bg-violet-200', fg: 'text-violet-900' },
                { letter: 'S', bg: 'bg-emerald-200', fg: 'text-emerald-900' },
                { letter: 'M', bg: 'bg-rose-200', fg: 'text-rose-900' },
              ].map((a) => (
                <div
                  key={a.letter}
                  className={`w-5 h-5 rounded-full ${a.bg} ${a.fg} flex items-center justify-center text-[9px] font-semibold ring-2 ring-white`}
                >
                  {a.letter}
                </div>
              ))}
            </div>
          </button>
        ) : (
          <div className="w-full max-w-sm bg-white border border-ink-100 rounded-2xl shadow-sm p-5">
            <span className="inline-block px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-medium rounded">
              Pending Approval
            </span>
            <h3 className="text-base font-semibold text-ink-900 mt-2">{briefDisplayName}</h3>
            <div className="flex -space-x-2 mt-3">
              {[
                { letter: 'A', bg: 'bg-violet-200', fg: 'text-violet-900' },
                { letter: 'S', bg: 'bg-emerald-200', fg: 'text-emerald-900' },
                { letter: 'M', bg: 'bg-rose-200', fg: 'text-rose-900' },
              ].map((a) => (
                <div
                  key={a.letter}
                  className={`w-5 h-5 rounded-full ${a.bg} ${a.fg} flex items-center justify-center text-[9px] font-semibold ring-2 ring-white`}
                >
                  {a.letter}
                </div>
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onContinue}
          className="mt-10 text-[12px] text-ink-500 hover:text-ink-900 underline underline-offset-2 transition"
        >
          Back to briefs
        </button>
      </main>
    </div>
  );
}
