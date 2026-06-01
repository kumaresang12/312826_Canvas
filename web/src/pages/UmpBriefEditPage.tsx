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
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { getBrief, getUmpBaseUrl, patchBrief, sectionChat, submitBrief } from '../api/ump-api';
import type { WrtSectionContext } from '../api/ump-api';
import AttachmentChip, { type Attachment, type AttachmentSource } from '../components/brief/AttachmentChip';
import CalendarPicker from '../components/brief/CalendarPicker';
import CanonPanel, { type FocusedBlock } from '../components/brief/CanonPanel';
import ChatPanel from '../components/brief/ChatPanel';
import { RichTextEditor } from '../components/brief/RichTextEditor';
import SectionCard, { WaitingForInput } from '../components/brief/SectionCard';
import { deriveCardState } from '../components/brief/sectionState';
import UmpSourceModal, { type UmpSourceRow } from '../components/brief/UmpSourceModal';
import UploadPicker, { type UploadSource } from '../components/brief/UploadPicker';
import type { AgentInfo, ChatMessage } from '../components/brief/types';
import { useBriefStream } from '../features/agui/useBriefStream';
import type { Brief } from '../types/brief';
import { formatBudgetAmount, getBrandPack, getBudget, getObjective } from '../utils/briefView';
import {
  CHANNEL_CATALOGUE,
  KPI_CALCULATIONS,
  KPI_METRIC_CATALOGUE,
  REGION_CATALOGUE,
  type KpiCalculation,
  type KpiRow,
} from './briefCatalogues';

// Catalogues moved to ./briefCatalogues (CHANNEL_CATALOGUE,
// KPI_METRIC_CATALOGUE, KPI_CALCULATIONS, REGION_CATALOGUE + KpiCalculation,
// KpiRow types) — imported above. (Sergio review on PR #486.)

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

// Inline UK silhouette SVG. Stylised blob shape — matches the Figma frame 22
// map graphic which is itself a stylised silhouette, not an OS-grade map.
// Kept inline (≪100 LOC) per orchestration plan; extract to RegionMap.tsx
// only if this grows.
const UK_SILHOUETTE_SVG = (
  <svg
    viewBox="0 0 200 260"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="UK map"
    role="img"
    className="w-full h-auto max-h-48 mx-auto"
  >
    <path
      d="M104 8 C112 12 116 22 114 32 C120 36 126 44 124 54 C130 60 134 70 130 80 C140 84 148 94 144 104 C152 110 156 122 150 132 C158 140 158 154 148 162 C156 172 152 188 140 194 C144 204 136 216 124 218 C124 230 114 240 102 240 C96 250 82 252 74 244 C64 248 52 244 48 234 C36 234 28 224 30 212 C20 208 16 196 22 186 C12 180 10 166 18 158 C10 150 12 134 22 128 C14 118 18 102 30 98 C24 88 30 74 42 72 C40 60 50 48 62 50 C62 38 74 30 86 34 C88 22 96 12 104 8 Z M156 78 C162 76 168 82 166 88 C164 94 156 94 154 88 C152 84 152 80 156 78 Z M52 248 C58 246 64 250 62 256 C60 260 52 260 50 254 C48 252 50 250 52 248 Z"
      fill="#E5E7EB"
      stroke="#111827"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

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

// Flip to `true` to re-enable the low-confidence chip in the UI.
// Data (brief.typeConfidence, extractedFields[*].confidence) stays on the wire either way.
const SHOW_LOW_CONFIDENCE_CHIP = false;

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

/**
 * Current field values snapshotted at the time of a chat message (RIAI-4685 AC4).
 * Lets Raziya's agent know what the user has already filled in for the active section.
 */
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

/**
 * Maps current brief phase → sectionContext for POST /v1/section-chat/chat (RIAI-4686).
 * sectionId values must match Raziya's supported set:
 *   audience-strategy | kpi-review | channel-mix | budget-planning | workflow-overview
 *
 * @param currentFields  Snapshot of filled form fields so the agent knows current state (RIAI-4685 AC4).
 */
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
    campaignName: brief ? `${brief.type} · ${brief.projectId}` : '',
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
  // RIAI-4755 — which section card is currently focused; drives the Canon
  // right-rail content. Set by hover or click on a SectionCard.
  const [focusedBlock, setFocusedBlock] = useState<FocusedBlock>(null);
  // Which section was last clicked — drives the context chip in ChatPanel.
  // null = no chip (initial state, or objective/budget clicked).
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const SECTION_CONTEXT_LABEL: Record<string, string> = {
    audience: 'Audience Strategy',
    competitor: 'Competitive Context',
    messaging: 'Messaging Architecture',
    channels: 'Channel Mix',
    kpi: 'KPI Review',
    timeline: 'Timeline',
    region: 'Region',
  };
  const [phase, setPhase] = useState<Phase>('generating');
  // RIAI-3656 (Stream G) — Multi-select audience. Backend currently exposes
  // a singular `selectedAudience` field; we keep an array in UI state and
  // fall back to writing the first id when the backend rejects the array.
  // TODO(RIAI-3656): backend schema change to accept `selectedAudiences`.
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>([]);
  // RIAI-3656 (Stream G) — Pre-fill / Do-it-yourself chat choice. `null`
  // means the bot is still asking; once set we kick off (or have kicked off)
  // the matching flow. DIY suppresses auto-populated values on the cards.
  const [prefillChoice, setPrefillChoice] = useState<'prefill' | 'diy' | null>(null);
  // Draft state for in-progress audience selection — committed on Submit.
  const [audienceEditing, setAudienceEditing] = useState(false);
  const [audienceDraft, setAudienceDraft] = useState<string[]>([]);
  const [competitiveContext, setCompetitiveContext] = useState('');
  const [messaging, setMessaging] = useState('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [selectedKpis, setSelectedKpis] = useState<string[]>([]);
  const [customKpi, setCustomKpi] = useState('');
  const [customKpiUserMessage, setCustomKpiUserMessage] = useState('');
  const [region, setRegion] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  // RIAI-4684 — SSE streaming state
  const [liveMessages, setLiveMessages] = useState<import('../components/brief/types').ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  /** Accumulates AG-UI TEXT_MESSAGE_CHUNK tokens; flushed to liveMessages on RUN_FINISHED */
  const streamingTextRef = useRef('');
  /** Tracks previous sectionId to detect section-boundary crossings (RIAI-4685 AC5) */
  const prevSectionIdRef = useRef<WrtSectionContext['sectionId'] | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<Date | null>(null);
  const [editSectionsOpen, setEditSectionsOpen] = useState(false);
  const [channelsEditing, setChannelsEditing] = useState(false);
  const [channelsDraft, setChannelsDraft] = useState<string[]>([]);
  // Flip to true when the user clicks "Pending Approval" on the Success screen
  // to review the submitted brief in read-only mode.
  const [viewingSubmitted, setViewingSubmitted] = useState(false);
  const canEdit = !viewingSubmitted;
  // Track manual edits so DIY suppression doesn't hide user-typed values.
  const [userEditedObjective, setUserEditedObjective] = useState(false);
  const [userEditedBudget, setUserEditedBudget] = useState(false);
  const [competitorEditing, setCompetitorEditing] = useState(false);
  const [competitorDraft, setCompetitorDraft] = useState('');
  const [messagingEditing, setMessagingEditing] = useState(false);
  const [messagingDraft, setMessagingDraft] = useState('');
  const [objectiveEditing, setObjectiveEditing] = useState(false);
  const [objectiveDraft, setObjectiveDraft] = useState('');
  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState<{ amount: string; currency: string }>({ amount: '', currency: 'GBP' });
  const [kpiRows, setKpiRows] = useState<KpiRow[]>([]);
  const [kpiEditing, setKpiEditing] = useState(false);
  const [kpiAddOpen, setKpiAddOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [approverEmails, setApproverEmails] = useState<string[]>(['lewis@being.com']);
  const [approverInput, setApproverInput] = useState('');
  const [submitNotes, setSubmitNotes] = useState('');
  const [timelineEditing, setTimelineEditing] = useState(false);
  const [timelinePickerOpen, setTimelinePickerOpen] = useState<null | 'launch' | 'start' | 'end'>(null);
  const [timelineDraft, setTimelineDraft] = useState<{ launch: string; start: string; end: string }>({
    launch: '',
    start: '',
    end: '',
  });
  const [regionEditing, setRegionEditing] = useState(false);

  // RIAI-3656 (Stream D) — Document upload UI. Attachments are persisted
  // to localStorage per (briefId, blockKey). The UploadPicker is anchored
  // to whichever block opened it. TODO(RIAI-3656): swap localStorage for
  // a real attachments API on the brief.
  type AttachBlock = 'competitiveContext' | 'messaging';
  const [attachments, setAttachments] = useState<Record<AttachBlock, Attachment[]>>({
    competitiveContext: [],
    messaging: [],
  });
  const [pickerOpenFor, setPickerOpenFor] = useState<AttachBlock | null>(null);
  const [sourceModalFor, setSourceModalFor] = useState<AttachBlock | null>(null);
  const [deviceDropFor, setDeviceDropFor] = useState<AttachBlock | null>(null);

  const attachmentsKey = (block: AttachBlock) =>
    `ump:attachments:${briefId ?? 'pending'}:${block}`;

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
    persistAttachments(
      block,
      attachments[block].filter((a) => a.id !== id),
    );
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

  function handleDeviceFiles(block: AttachBlock, files: FileList | null) {
    if (!files || files.length === 0) return;
    // TODO(RIAI-3656): actually upload the file payload to the
    // attachments API. For the demo we only persist the filename.
    const items: Attachment[] = Array.from(files).map((f) => ({
      id: genId(),
      name: f.name,
      source: 'device',
    }));
    addAttachments(block, items);
    setDeviceDropFor(null);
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

  // Persist a field + refresh the auto-save timestamp on success. Soft-fail:
  // a transient PATCH error keeps the last successful "saved at" so the
  // status text doesn't regress to "—" between flaky calls.
  async function autoSave(updates: Record<string, unknown>) {
    if (!briefId || briefId === 'pending') return;
    try {
      await patchBrief(briefId, updates);
      setAutoSavedAt(new Date());
    } catch {
      // intentionally swallowed — the optimistic UI already reflects the change
    }
  }

  // SC-3: Canon offline — from URL param (forwarded from NewPage) OR API response field
  const canonOffline = searchParams.get('canon') === 'down' || brief?.canonAvailable === false;

  const initialPrompt = searchParams.get('prompt') || brief?.prompt || '';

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
          setChannelsDraft(b.selectedChannels);
        }
        if (b.selectedKpis?.length) setSelectedKpis(b.selectedKpis);
        if (b.region?.length) setRegion(b.region);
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
  useEffect(() => {
    if (!projectId || briefId !== 'pending') return;
    if (!briefStream.brief.id) return;
    const prompt = searchParams.get('prompt') || '';
    navigate(
      `/home/projects/${projectId}/brief/${briefStream.brief.id}?prompt=${encodeURIComponent(prompt)}`,
      { replace: true },
    );
  }, [briefStream.brief.id, briefId, projectId]);

  // Bubble streaming errors into the page's existing loadError banner;
  // clear the banner when the stream recovers.
  useEffect(() => {
    if (briefStream.error) {
      setLoadError(briefStream.error);
    } else {
      setLoadError(null);
    }
  }, [briefStream.error]);

  // Transition out of generating once the stream has finished AND the brief
  // is in local state. No fake timer — the wait is the real wait.
  useEffect(() => {
    if (briefStream.isRunning) return;
    if (brief !== null && phase === 'generating') setPhase('selectAudience');
  }, [briefStream.isRunning, brief, phase]);

  const completeness = useMemo(() => {
    let n = 0;
    if (selectedAudiences.length >= 1) n++;
    if (competitiveContext.trim().length > 0) n++;
    if (messaging.trim().length > 0) n++;
    if (selectedChannels.length > 0) n++;
    if (selectedKpis.length >= 2) n++;
    if (region.length > 0) n++;
    return Math.round((n / 6) * 100);
  }, [selectedAudiences, competitiveContext, messaging, selectedChannels, selectedKpis, region]);

  useEffect(() => {
    if (completeness === 100 && phase !== 'complete' && phase !== 'submitted') setPhase('complete');
  }, [completeness, phase]);

  // RIAI-3656 (Stream G) — toggle a card in the in-progress draft selection.
  function toggleAudienceDraft(id: string) {
    setAudienceDraft((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  // RIAI-3656 (Stream G) — autoSave the new array key first; if backend
  // doesn't yet accept it, fall back to the singular field so the demo
  // still persists at least one audience id.
  // TODO(RIAI-3656): drop the fallback once backend ships the array schema.
  async function autoSaveAudiences(ids: string[]) {
    if (!briefId || briefId === 'pending') return;
    try {
      await patchBrief(briefId, { selectedAudiences: ids } as unknown as Partial<Brief>);
      setAutoSavedAt(new Date());
    } catch {
      try {
        await patchBrief(briefId, { selectedAudience: ids[0] ?? null } as Partial<Brief>);
        setAutoSavedAt(new Date());
      } catch {
        // both attempts failed — optimistic UI keeps the local change
      }
    }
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
    setChannelsDraft(selectedChannels);
    setChannelsEditing(false);
  }

  function startChannelsEdit() {
    setChannelsDraft(selectedChannels);
    setChannelsEditing(true);
  }

  async function handleChatSubmit(text: string) {
    // 1. Structured brief field updates based on active phase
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
            setChatLoading(false);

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
            setChatLoading(false);
            setLiveMessages((prev) => [
              ...prev,
              { from: 'agent' as const, text: `Sorry, something went wrong (${code}). Please try again.`, timestamp: new Date().toISOString() },
            ]);
          },
        },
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
        m.push({ text: 'Great — the brief shell is ready. Fill in each section when you are.' });
      }
    }

    // Free-form chat-driven edits (e.g. "Add a KPI: ...").
    if (customKpiUserMessage) m.push({ from: 'user', text: customKpiUserMessage });
    if (customKpi.trim()) {
      m.push({ text: 'Great! KPI added!', kpiChip: { label: customKpi, value: '≥ 2,000,000' } });
    }

    // Append live SSE conversation messages after the scripted flow (RIAI-4684)
    return [...m, ...liveMessages];
  }, [brief, briefStream.isRunning, customKpi, customKpiUserMessage, prefillChoice, liveMessages]); // eslint-disable-line react-hooks/exhaustive-deps

  const isGenerating = phase === 'generating';
  const isStreaming = briefStream.isRunning;
  const backUrl = `/home/ump/projects/${projectId ?? ''}`;

  // Display name for the title bar + breadcrumb. Resolution order
  // (RIAI-5033):
  //   1. `brief.name` — explicit human-readable field. TODO(RIAI-3656):
  //      UMP API PR #20 follow-up to emit this; absent today.
  //   2. `extractedFields.campaign_name` — intent_extractor sometimes
  //      surfaces a campaign label inline with the other NLP fields.
  //   3. Fallback — humanise the project slug
  //      (e.g. "spring-2025" → "Spring 2025"). The streamed brief
  //      hasn't necessarily landed on first paint, so guard via optional
  //      chaining.
  const briefDisplayName = useMemo(() => {
    if (brief?.name && brief.name.trim().length > 0) return brief.name;
    const ef = (brief as unknown as {
      extractedFields?: Record<string, { value?: unknown }>;
    })?.extractedFields;
    const campaignName = ef?.campaign_name?.value;
    if (typeof campaignName === 'string' && campaignName.trim().length > 0) {
      return campaignName;
    }
    const slug = brief?.projectId ?? projectId ?? '';
    if (!slug) return '…';
    return slug
      .split(/[-_]/)
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() + w.slice(1))
      .join(' ');
  }, [brief, projectId]);

  // Section TOC — the dropdown anchored to "Edit Sections" in the sub-toolbar.
  // Each row mirrors a block on the canvas; status is derived from the same
  // signals the block headers use (Done = field populated / selection made).
  // Gate Canon/AI-enriched content on user explicitly choosing Pre-fill
  // (RIAI-5268). null (no choice yet) and 'diy' both suppress auto-populated
  // values so cards show "Waiting for input" until the decision gate is passed.
  // NLP-extracted fields (objective, budget) use `prefillChoice !== null`
  // — they surface for both choices since they come from the user's own prompt.
  const autoFillAllowed = prefillChoice === 'prefill';
  const sectionTOC = useMemo(() => {
    const items: { id: string; label: string; done: boolean }[] = [
      { id: 'objective', label: 'Objective', done: prefillChoice !== null && !!getObjective(brief) },
      { id: 'budget', label: 'Budget', done: prefillChoice !== null && !!getBudget(brief).amount },
      { id: 'audience', label: 'Audience', done: selectedAudiences.length >= 1 },
      { id: 'competitor-context', label: 'Competitor Context', done: competitiveContext.length > 0 },
      { id: 'messaging', label: 'Messaging Architecture', done: messaging.length > 0 },
      { id: 'channels', label: 'Channels', done: selectedChannels.length > 0 },
      { id: 'kpi', label: 'KPI', done: selectedKpis.length >= 2 },
      { id: 'timeline', label: 'Timeline', done: !!brief?.timeline?.launch },
      { id: 'region', label: 'Region', done: region.length > 0 },
    ];
    return items;
  }, [brief, selectedAudiences, competitiveContext, messaging, selectedChannels, selectedKpis, region, autoFillAllowed]);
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
  const audienceReady = (brief?.audienceOptions?.length ?? 0) > 0;
  const competitorReady = (brief?.competitorRefs?.length ?? 0) > 0;
  const channelsReady = (brief?.channels?.length ?? 0) > 0;
  const kpisReady = (brief?.kpiSuggestions?.length ?? 0) > 0;
  const audienceShimmer = isStreaming && !audienceReady;
  const competitorShimmer = isStreaming && !competitorReady;
  const channelsShimmer = isStreaming && !channelsReady;
  const kpisShimmer = isStreaming && !kpisReady;

  if (phase === 'submitted') {
    return (
      <SubmittedSuccess
        briefDisplayName={briefDisplayName}
        approverEmails={approverEmails}
        onContinue={() => navigate('/home/briefs')}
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
          <span className="text-ink-900 font-medium">{briefDisplayName}</span>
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

      {submitError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-full text-xs shadow-lg">
          <span>{submitError}</span>
          <button onClick={() => setSubmitError(null)} className="ml-2 text-white/70 hover:text-white" aria-label="Dismiss"><LuX size={14} /></button>
        </div>
      )}

      {/* Canon degraded banner */}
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
          isLoading={chatLoading}
          contextLabel={activeSection ? SECTION_CONTEXT_LABEL[activeSection] : undefined}
          inputPlaceholder={
            phase === 'competitive' ? 'Write the competitive context…'
            : phase === 'messaging' ? 'Describe the messaging architecture…'
            : (phase === 'kpi' || phase === 'timeline' || phase === 'complete') ? 'Add a KPI: e.g. reach 2 million impressions'
            : 'Type your prompt'
          }
        />

        <div className={`flex-1 overflow-y-auto p-8 ${chatCollapsed ? 'pl-14' : ''}`}>
          <div className="space-y-8 max-w-3xl">
            {/* Initial loading state — show as soon as the user picks Pre-fill or
                Do it myself (prefillChoice !== null) and the brief shell hasn't
                arrived yet. Large shimmer cards stand in for the section cards
                until the first STATE_DELTA lands and hasBriefShell becomes true. */}
            {!hasBriefShell && prefillChoice !== null && (
              <div className="space-y-4">
                <div className="h-40 bg-ink-100/70 rounded-2xl shimmer" />
                <div className="h-72 bg-ink-100/70 rounded-2xl shimmer" />
                <div className="h-40 bg-ink-100/70 rounded-2xl shimmer" />
              </div>
            )}

            {/* Title block — sub-toolbar (version + last-edited / Automated +
                Edit Sections) above the campaign name + author + auto-save +
                collaborator avatars row. */}
            {hasBriefShell && (
              <div>
                <div className="flex items-center justify-between text-[11px] text-ink-400 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium tracking-wide">V{brief?.version ?? '1.0.0'}</span>
                    <span className="text-ink-300">·</span>
                    <span>{lastEditedLabel}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-ink-500">Automated</span>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setEditSectionsOpen((v) => !v)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-ink-200 rounded-lg text-[11px] text-ink-700 hover:border-ink-300 transition"
                      >
                        <span className="w-3 h-3 rounded-sm border border-ink-400 flex items-center justify-center">
                          <span className="block w-1.5 h-1.5 bg-ink-400 rounded-[1px]" />
                        </span>
                        Edit Sections
                        <LuChevronDown size={12} />
                      </button>
                      {editSectionsOpen && (
                        <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-ink-200 rounded-lg shadow-lg z-30 py-2">
                          <div className="px-3 pb-2 border-b border-ink-100 flex items-center gap-2">
                            <span className="text-[11px] uppercase tracking-wider text-ink-500">Progress</span>
                            <div className="flex-1 h-1 bg-ink-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-ink-900 transition-all duration-500"
                                style={{ width: `${sectionsProgressPct}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-ink-700 font-medium">{sectionsProgressPct}%</span>
                          </div>
                          <ul className="py-1">
                            {sectionTOC.map((s) => (
                              <li key={s.id} className="flex items-center justify-between px-3 py-1.5 text-[12px] hover:bg-ink-50 transition cursor-pointer">
                                <span className="flex items-center gap-2 text-ink-900">
                                  <span className={`w-1.5 h-1.5 rounded-full ${s.done ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                  {s.label}
                                </span>
                                <span className={`text-[10px] font-medium ${s.done ? 'text-emerald-600' : 'text-amber-600'}`}>
                                  {s.done ? 'Done' : 'Required'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <h1 className="font-figma text-figma-4xl leading-[1.1] font-bold text-ink-900 tracking-tight">
                  {briefDisplayName}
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
            {hasBriefShell && (() => {
              // Objective is NLP-extracted from the user's own intent prompt — not
              // AI-generated Canon enrichment — so it must always show regardless
              // Show once the decision gate is passed (either choice), not before.
              const objective = prefillChoice !== null ? getObjective(brief) : '';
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
                    hasContent: prefillChoice !== null && !!getObjective(brief),
                  })}
                  source="nlp"
                  meta="Input from Amara O.'s prompt"
                  saved={done && !objectiveEditing && !!autoSavedAt}
                  onMenuClick={() => done && startEdit()}
                  onSelect={() => { setActiveSection(null); setFocusedBlock(null); }}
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
                    <WaitingForInput onClick={startEdit} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Budget — same pattern as Objective: NLP-pre-populated when
                intent_extractor surfaces brief.budget.amount, otherwise
                click-to-edit. Currency dropdown for GBP/USD/EUR. */}
            {hasBriefShell && (() => {
              // Budget is NLP-extracted from the user's own intent prompt — not
              // AI-generated Canon enrichment — so it must always show regardless
              // Show once the decision gate is passed (either choice), not before.
              const { amount: rawAmount, currency, envelope } = getBudget(brief);
              const amount = prefillChoice !== null ? rawAmount : 0;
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
                    hasContent: prefillChoice !== null && !!getBudget(brief).amount,
                  })}
                  source="nlp"
                  meta="Input from Amara O.'s prompt"
                  saved={done && !budgetEditing && !!autoSavedAt}
                  onMenuClick={() => done && startEdit()}
                  onSelect={() => { setActiveSection(null); setFocusedBlock(null); }}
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
                            <option value="GBP">GBP</option>
                            <option value="USD">USD</option>
                            <option value="EUR">EUR</option>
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
                        {currency} £ {amount.toLocaleString()}
                      </div>
                      <div className="mt-4">
                        <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-ink-900 transition-all duration-700"
                            style={{ width: envelope ? `${Math.min(100, (amount / envelope) * 100)}%` : '22%' }}
                          />
                        </div>
                        <div className="text-[11px] text-ink-400 mt-1 text-right">
                          {envelope ? `Envelope ${currency} £${envelope.toLocaleString()} / year` : 'Within envelope'}
                        </div>
                      </div>
                    </div>
                  ) : isStreaming ? (
                    <div className="space-y-2">
                      <div className="h-7 w-40 shimmer rounded" />
                      <div className="h-1.5 w-full shimmer rounded-full" />
                    </div>
                  ) : (
                    <WaitingForInput onClick={startEdit} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Brand context — Canon-enriched (RIAI-4147). Hidden when Canon is
                offline or no brand-pack data present; not in the always-on
                section TOC. */}
            {hasBriefShell && (() => {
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
            {hasBriefShell && (() => {
              // RIAI-3656 (Stream G) — DIY hides AG-UI segments until user
              // enters editing; we still let them open the block to pick.
              const allSegments = (autoFillAllowed ? (brief?.audienceOptions ?? []) : []);
              const segmentsFound = allSegments.length;
              const done = selectedAudiences.length >= 1;
              const inEditing = audienceEditing || (!done && segmentsFound > 0);
              const activeIds = audienceEditing ? audienceDraft : selectedAudiences;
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
                  onMenuClick={() => done && startAudienceEditing()}
                  onSelect={() => { setActiveSection('audience'); setFocusedBlock(null); }}
                >
                  {audienceShimmer ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-72 shimmer rounded-xl" />
                      <div className="h-72 shimmer rounded-xl" />
                      <div className="h-72 shimmer rounded-xl" />
                    </div>
                  ) : segmentsFound === 0 ? (
                    <WaitingForInput />
                  ) : (
                    <div>
                      <p className="text-xs text-ink-500 mb-3">Select audience(s).</p>
                      <div className={`grid gap-3 ${inEditing ? 'grid-cols-3' : 'grid-cols-1'}`}>
                        {(inEditing ? allSegments : allSegments.filter((s) => activeIds.includes(s.id))).map((seg) => {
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
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-cream-100 border border-ink-200 rounded-full text-[11px] text-ink-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-ink-900" />
                            {audienceDraft.length} selected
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
            {hasBriefShell && (() => {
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
                  onMenuClick={() => done && startEdit()}
                  onSelect={() => { setActiveSection('competitor'); setFocusedBlock('competitor'); }}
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
                    <WaitingForInput onClick={startEdit} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Messaging Architecture — Figma frame 10. Inline textarea
                editor with Save/Cancel. Canon brand-pack right panel
                deferred to RIAI-3656. */}
            {hasBriefShell && (() => {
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
                  onMenuClick={() => done && startEdit()}
                  onSelect={() => { setActiveSection('messaging'); setFocusedBlock('messaging'); }}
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
                    <WaitingForInput onClick={startEdit} />
                  )}
                </SectionCard>
              );
            })()}

            {/* Channels — Figma row 8. Two modes:
                - Editing (default until a selection is made + on re-edit):
                  3×2 grid of the curated catalogue with a sparkle on the
                  AI-recommended primaries, Cancel/Submit footer.
                - Done: condensed vertical list of selected channels only.
                Single-select / multi-select handled by toggleChannel +
                autoSave on every click; the explicit Cancel/Submit chrome
                is presentational for now (TODO RIAI-3656: pending-edits
                model + Regenerate action). */}
            {hasBriefShell && (() => {
              const channelRefs = brief?.channels?.length ?? 0;
              const done = selectedChannels.length > 0;
              const showGrid = channelsEditing || !done;
              const sel = (id: string) => selectedChannels.includes(id);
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
                  onSelect={() => { setActiveSection('channels'); setFocusedBlock(null); }}
                  meta={
                    channelsShimmer
                      ? 'Ranking…'
                      : channelRefs > 0
                        ? `${channelRefs} Channel reference${channelRefs === 1 ? '' : 's'} found`
                        : undefined
                  }
                  saved={done && !channelsEditing && !!autoSavedAt}
                  onMenuClick={() => done && setChannelsEditing(true)}
                >
                  {channelsShimmer ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                      <div className="h-14 shimmer rounded-xl" />
                    </div>
                  ) : showGrid ? (
                    <>
                      <p className="text-xs text-ink-500 mb-3">Select channel(s).</p>
                      <div className="grid grid-cols-3 gap-3">
                        {CHANNEL_CATALOGUE.map((ch) => {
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
                          {selectedChannels.length}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setChannelsEditing(false)}
                            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setChannelsEditing(false)}
                            disabled={selectedChannels.length === 0}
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
                        const ch = CHANNEL_CATALOGUE.find((c) => c.id === id);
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
            {hasBriefShell && (() => {
              const metricRefs = brief?.kpiSuggestions?.length ?? 0;
              const done = kpiRows.length > 0;
              const availableForAdd = KPI_METRIC_CATALOGUE.filter(
                (m) => !kpiRows.some((r) => r.metricId === m.id),
              );
              return (
                <SectionCard
                  label="KPI"
                  state={deriveCardState({
                    backendStatus: brief?.sectionStatus?.kpi?.status,
                    isEditing: kpiEditing,
                    isSaving: false,
                    hasContent: kpiRows.length > 0,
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
                  onMenuClick={() => done && setKpiEditing(true)}
                  onSelect={() => { setActiveSection('kpi'); setFocusedBlock(null); }}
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
                        setKpiEditing(true);
                      }}
                    />
                  ) : kpiEditing ? (
                    <div>
                      <p className="text-sm text-ink-900 mb-4">Edit metric(s).</p>
                      <div className="grid grid-cols-[1fr_180px_180px_auto] gap-3 mb-2 text-[10px] uppercase tracking-wider text-ink-400">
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
                              className="grid grid-cols-[1fr_180px_180px_auto] gap-3 items-center"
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
                                className="appearance-none px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 cursor-pointer"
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
                                className="px-3 py-2 bg-white border border-ink-200 rounded-lg text-sm text-ink-900 outline-none focus:border-ink-400 transition"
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
                            onClick={() => {
                              setKpiAddOpen(false);
                              setKpiEditing(false);
                            }}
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
                            disabled={kpiRows.length === 0}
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
            {hasBriefShell && (() => {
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
                  onMenuClick={() => done && setTimelineEditing(true)}
                  onSelect={() => { setActiveSection('timeline'); setFocusedBlock(null); }}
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
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-ink-200 text-[11px] text-ink-500">
                          0
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setTimelineEditing(false)}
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
                              setBrief((b) => (b ? { ...b, timeline: nextTimeline } : b));
                              void autoSave({ timeline: nextTimeline });
                              setTimelineEditing(false);
                            }}
                            disabled={!timelineDraft.launch && !timelineDraft.start && !timelineDraft.end}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Submit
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
                        setTimelineEditing(true);
                      }}
                    />
                  )}
                </SectionCard>
              );
            })()}

            {/* Region — Figma row 11. Curated chip selector. */}
            {hasBriefShell && (() => {
              // brief.region from the streamed snapshot is an empty array,
              // so `brief?.region ?? region` falls through to `[]` and masks
              // the local `region` state. Prefer local state when it has
              // content; same pattern as Timeline's setBrief mirror.
              const tags = region.length > 0 ? region : brief?.region ?? region;
              const done = tags.length > 0;
              const toggleRegion = (name: string) => {
                const next = tags.includes(name) ? tags.filter((r) => r !== name) : [...tags, name];
                setRegion(next);
                setBrief((b) => (b ? { ...b, region: next } : b));
                void autoSave({ region: next });
              };
              return (
                <SectionCard
                  label="Region"
                  state={deriveCardState({
                    backendStatus: undefined,
                    isEditing: regionEditing,
                    isSaving: false,
                    hasContent: tags.length > 0,
                  })}
                  source="canon"
                  meta={done ? '1 Regional reference found' : undefined}
                  // RIAI-5033 — see Competitor Context for the TODO.
                  attribution={done && !regionEditing ? 'Last edited by Amara O.' : undefined}
                  saved={done && !regionEditing && !!autoSavedAt}
                  onMenuClick={() => done && setRegionEditing(true)}
                  onSelect={() => { setActiveSection('region'); setFocusedBlock(null); }}
                >
                  {regionEditing || !done ? (
                    <div>
                      <p className="text-sm text-ink-900 mb-4">Select region(s).</p>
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
                                onClick={() => toggleRegion(r)}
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
                              onClick={() => toggleRegion(r.name)}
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
                            onClick={() => setRegionEditing(false)}
                            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegionEditing(false)}
                            disabled={tags.length === 0}
                            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
                          >
                            Submit
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Done — Figma frame 22 shows a UK silhouette map above
                       per-region Customer Base + Sales stats. Map only renders
                       when UK is among the selected tags; other regions fall
                       back to the label-only stats list.
                       TODO(RIAI-3656): real Canon wiring for stats + map. */
                    <div className="space-y-4">
                      {tags.some((r) => r.toUpperCase().includes('UK')) && (
                        <div className="px-2 py-2 bg-cream-50 rounded-lg flex justify-center">
                          {UK_SILHOUETTE_SVG}
                        </div>
                      )}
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
            {hasBriefShell && (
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
            11, 15. Content swaps based on which section card is focused. */}
        <CanonPanel block={focusedBlock} brief={brief} />

        {/* Bottom indicator — sticky progress pill while incomplete, full-width
            Complete bar with Submit CTA when all required sections done. */}
        {hasBriefShell && phase !== 'complete' && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-6 z-20">
            <button
              type="button"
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
              <LuChevronDown size={12} className="text-ink-400" />
            </button>
          </div>
        )}
        {hasBriefShell && phase === 'complete' && (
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
}: {
  briefDisplayName: string;
  approverEmails: string[];
  onContinue: () => void;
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
