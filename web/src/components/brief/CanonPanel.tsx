import type { ReactNode } from 'react';

import type { Brief } from '../../types/brief';
import { getBrandPack } from '../../utils/briefView';
import ContextProductPill from './ContextProductPill';

// RIAI-4755 — Canon right-rail panel
//
// Context-aware third lane from Figma "Delivery V0.1" Flow frames 03, 11, 15.
// Surfaces Canon-side reference data (brand pack, comparisons, marketing-cost
// tables, per-region stats, etc.) for whichever section card the user is
// currently focused on in the brief canvas.
//
// Backend wiring: real data flows through `brief` where the model exposes it
// (audienceOptions, competitorRefs, getBrandPack(), channels, region,
// timeline). Where the UMP API doesn't yet carry Canon-side detail, the
// panel falls back to Figma-accurate stubs tagged with TODO(RIAI-3656) so
// the demo renders the right shape without false-promising real data.

export type FocusedBlock =
  | 'audience'
  | 'messaging'
  | 'competitor'
  | 'channels'
  | 'region'
  | 'timeline'
  // RIAI-4963 #4 (Malavika round 2): Objective / Budget / KPI section cards
  // now also set `focusedBlock` so the right rail reacts to clicks on them.
  // Until block-specific Canon variants land for these, they fall through to
  // a generic "context for this block" panel — the rail no longer stays
  // visibly inert when the user clicks an unwired section.
  | 'objective'
  | 'budget'
  | 'kpi'
  | null;

interface CanonPanelProps {
  block: FocusedBlock;
  brief: Brief | null | undefined;
}

// Small-caps section label inside the rail.
function RailLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500 mb-2">
      {children}
    </p>
  );
}

// "View all data" pill at the bottom of every populated rail variant.
function ViewAllData() {
  return (
    <div className="pt-4 mt-4 border-t border-ink-100">
      {/* TODO(RIAI-3656): wire to the Canon deep-link / data-room route. */}
      <button
        type="button"
        className="px-4 py-1.5 bg-white border border-ink-200 rounded-full text-[11px] text-ink-700 hover:border-ink-400 hover:text-ink-900 transition"
      >
        View all data
      </button>
    </div>
  );
}

function Sources({ items }: { items: string[] }) {
  return (
    <div className="mt-4">
      <RailLabel>Sources</RailLabel>
      <ul className="space-y-1">
        {items.map((s) => (
          <li
            key={s}
            className="text-[11px] text-ink-700 underline underline-offset-2 decoration-ink-300 hover:decoration-ink-900 cursor-pointer"
          >
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Audience — frame 03
// Per-segment 3-bar revenue chart + marketing-costs table + comparisons.
// ---------------------------------------------------------------------------

function AudiencePanel({ brief }: { brief: Brief | null | undefined }) {
  const segments = brief?.audienceOptions ?? [];
  // TODO(RIAI-3656): once Canon serves per-segment revenue + cost figures,
  // pull these from brief.canonEnriched instead of the static demo map.
  const demo: Record<string, { yoy: number[]; cost: string }> = {
    default: { yoy: [42, 58, 71], cost: '£12k' },
  };

  return (
    <div>
      <RailLabel>Audience · Canon</RailLabel>
      <p className="text-[11px] text-ink-500 mb-3">Revenue (YoY by segment)</p>
      <div className="flex items-end gap-4 h-20 mb-4">
        {(segments.length > 0 ? segments : [{ id: 'a', name: 'Seg A' }, { id: 'b', name: 'Seg B' }, { id: 'c', name: 'Seg C' }]).map(
          (s, idx) => {
            const bars = demo.default.yoy;
            return (
              <div key={s.id ?? idx} className="flex-1 flex flex-col items-center">
                <div className="flex items-end gap-0.5 h-16">
                  {bars.map((h, i) => (
                    <div
                      key={i}
                      className="w-2 bg-ink-900/80 rounded-sm"
                      style={{ height: `${h}%`, opacity: 0.4 + i * 0.3 }}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[10px] text-ink-500 truncate w-full text-center">
                  {s.name ?? `Seg ${idx + 1}`}
                </p>
              </div>
            );
          },
        )}
      </div>

      <RailLabel>Marketing Costs</RailLabel>
      <table className="w-full text-[11px] text-ink-700 mb-1">
        <tbody>
          {[
            ['Acquisition', '£18 / customer'],
            ['Retention', '£4 / customer'],
            ['Campaign avg', '£12k / month'],
          ].map(([k, v]) => (
            <tr key={k} className="border-b border-ink-100 last:border-0">
              <td className="py-1.5 text-ink-500">{k}</td>
              <td className="py-1.5 text-right font-medium text-ink-900">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4">
        <RailLabel>Comparisons</RailLabel>
        <p className="text-[11px] text-ink-700 leading-relaxed">
          {/* TODO(RIAI-3656): pull comparison narrative from Canon's audience
              insight service when the endpoint lands. */}
          Sensitive-skin minimalists over-index on ingredient-led discovery vs.
          the broader skincare buyer (1.6x), and convert 2.1x higher when shown
          provenance copy.
        </p>
      </div>

      <Sources items={['Skincare Trends 2025', 'Being Loyalty Panel Q1', 'Canon Audience Atlas']} />
      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Messaging — frame 11 brand pack
// ---------------------------------------------------------------------------

function MessagingPanel({ brief }: { brief: Brief | null | undefined }) {
  const pack = getBrandPack(brief);

  return (
    <div>
      <RailLabel>Brand Pack · Canon</RailLabel>

      <p className="text-[12px] font-semibold text-ink-900 mb-1">Core principles</p>
      <ul className="text-[11px] text-ink-700 space-y-0.5 mb-4">
        {['Clarity', 'Trust', 'Simplicity', 'Transparency', 'Confidence'].map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <span className="w-1 h-1 bg-ink-400 rounded-full" />
            {p}
          </li>
        ))}
      </ul>

      <p className="text-[12px] font-semibold text-ink-900 mb-1">Tone of Voice</p>
      <ul className="text-[11px] text-ink-700 space-y-0.5 mb-4">
        {[
          'Clear, not clinical',
          'Confident, not authoritative',
          'Warm, not casual',
          'Expert, not exclusionary',
        ].map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <span className="w-1 h-1 bg-ink-400 rounded-full" />
            {p}
          </li>
        ))}
      </ul>

      <p className="text-[12px] font-semibold text-ink-900 mb-1">Messaging Pillars</p>
      <p className="text-[11px] text-ink-700 leading-relaxed mb-4">
        {pack.keyMessage ??
          // TODO(RIAI-3656): replace with Canon brand-pack pillars feed when
          // extractedFields.messaging_pillars lands.
          'Skin-first science. Visible results. Ingredient transparency.'}
      </p>

      <p className="text-[12px] font-semibold text-ink-900 mb-1">Additional Info</p>
      <p className="text-[11px] text-ink-500 leading-relaxed">
        {pack.toneOfVoice ??
          'Brand pack v3.2 · approved 14 May 2025 · Owner: Brand Strategy.'}
      </p>

      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Competitor — frame 15
// ---------------------------------------------------------------------------

function CompetitorPanel({ brief }: { brief: Brief | null | undefined }) {
  const refs = brief?.competitorRefs ?? [];
  // TODO(RIAI-3656): when Canon competitor service surfaces creative refs,
  // pull image + tagline from there instead of stubbing.
  const fallback = [
    { brand: 'Avant Garden', campaign: 'Bloom Forward', year: 2024 },
    { brand: 'Bloom from Within', campaign: 'Inner Light', year: 2024 },
  ];
  const items = refs.length > 0 ? refs : fallback;

  return (
    <div>
      <RailLabel>Competitor · Canon</RailLabel>

      <div className="space-y-3 mb-4">
        {items.slice(0, 2).map((r, i) => (
          <div key={(r as { id?: string }).id ?? i} className="space-y-1">
            <div className="aspect-[16/9] bg-ink-100 rounded-md flex items-center justify-center">
              <span className="text-[10px] text-ink-400">{r.brand}</span>
            </div>
            <p className="text-[11px] font-medium text-ink-900">{r.brand}</p>
            <p className="text-[10px] text-ink-500">{r.campaign} · {r.year}</p>
          </div>
        ))}
      </div>

      <RailLabel>Comparisons</RailLabel>
      <p className="text-[11px] text-ink-700 leading-relaxed">
        {/* TODO(RIAI-3656): drive from Canon competitor-context narrative. */}
        Avant Garden leads on aspirational lifestyle; Bloom from Within leads on
        ingredient storytelling. Being differentiates on transparency + clinical
        evidence.
      </p>

      <Sources items={['Competitor Watch 2025', 'Canon Creative Vault']} />
      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Channels — per-channel engagement YoY
// ---------------------------------------------------------------------------

function ChannelsPanel({ brief }: { brief: Brief | null | undefined }) {
  const channels = brief?.channels ?? [];
  // TODO(RIAI-3656): Canon doesn't surface YoY deltas today — stub with the
  // Figma copy until the channel-insights service lands.
  const yoy: Record<string, { y2024: string; y2025: string }> = {
    instagram: { y2024: '6.2%', y2025: '7.2%' },
    tiktok: { y2024: '8.1%', y2025: '9.4%' },
    snapchat: { y2024: '3.1%', y2025: '2.9%' },
    facebook: { y2024: '4.0%', y2025: '3.8%' },
    pinterest: { y2024: '2.5%', y2025: '2.7%' },
    linkedin: { y2024: '1.8%', y2025: '1.9%' },
  };

  const rows = channels.length > 0
    ? channels
    : [
        { id: 'instagram', name: 'Instagram', engagementRate: 0.072 },
        { id: 'tiktok', name: 'TikTok', engagementRate: 0.094 },
        { id: 'snapchat', name: 'Snapchat', engagementRate: 0.029 },
        { id: 'facebook', name: 'Facebook', engagementRate: 0.038 },
      ];

  return (
    <div>
      <RailLabel>Channels · Canon</RailLabel>
      <p className="text-[11px] text-ink-500 mb-3">Engagement YoY</p>
      <div className="space-y-3 mb-2">
        {rows.map((c) => {
          const y = yoy[c.id] ?? { y2024: '—', y2025: '—' };
          return (
            <div key={c.id}>
              <p className="text-[11px] font-medium text-ink-900 mb-1">{c.name}</p>
              <div className="flex justify-between text-[11px] text-ink-700">
                <span className="text-ink-500">2024 · {y.y2024}</span>
                <span className="text-ink-500">2025 · {y.y2025}</span>
              </div>
            </div>
          );
        })}
      </div>

      <Sources items={['Marketing Data 2025', 'Channel Atlas Q1']} />
      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Region — per-region Customer Base + Sales
// ---------------------------------------------------------------------------

function RegionPanel({ brief }: { brief: Brief | null | undefined }) {
  const regions = brief?.region ?? [];
  // TODO(RIAI-3656): Canon region service should provide live figures; the
  // demo numbers below mirror Figma frame 22 exactly.
  const stats: Record<string, { base: string; sales: string }> = {
    UK: { base: '1.1M', sales: '£2.1M' },
    US: { base: '0.9M', sales: '£1.8M' },
    Asia: { base: '5.1M', sales: '£4.2M' },
    Japan: { base: '0.7M', sales: '£1.4M' },
    China: { base: '3.2M', sales: '£2.9M' },
    Canada: { base: '0.3M', sales: '£0.6M' },
    'North America': { base: '1.2M', sales: '£2.4M' },
  };
  const rows = regions.length > 0 ? regions : ['UK', 'US', 'Asia'];

  return (
    <div>
      <RailLabel>Region · Canon</RailLabel>
      <p className="text-[11px] text-ink-500 mb-3">Customer Base · Sales</p>
      <table className="w-full text-[11px]">
        <thead>
          <tr className="text-ink-500 text-left">
            <th className="font-normal pb-1.5">Region</th>
            <th className="font-normal pb-1.5 text-right">Base</th>
            <th className="font-normal pb-1.5 text-right">Sales</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const s = stats[r] ?? { base: '—', sales: '—' };
            return (
              <tr key={r} className="border-t border-ink-100">
                <td className="py-1.5 text-ink-900">{r}</td>
                <td className="py-1.5 text-right text-ink-700">{s.base}</td>
                <td className="py-1.5 text-right text-ink-700">{s.sales}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant: Timeline — per-phase weeks
// ---------------------------------------------------------------------------

function TimelinePanel({ brief }: { brief: Brief | null | undefined }) {
  // TODO(RIAI-3656): Canon could derive phase length from comparable past
  // campaigns; for the demo we use the Figma frame 15 totals.
  const phases = [
    { label: 'Media', weeks: 1 },
    { label: 'Creative', weeks: 4 },
    { label: 'Production', weeks: 2 },
    { label: 'Testing', weeks: 2 },
  ];
  const total = phases.reduce((acc, p) => acc + p.weeks, 0);

  return (
    <div>
      <RailLabel>Timeline · Canon</RailLabel>

      {brief?.timeline?.start && (
        <p className="text-[11px] text-ink-500 mb-3">
          {brief.timeline.start} → {brief.timeline.end || '—'}
        </p>
      )}

      <table className="w-full text-[11px] mb-2">
        <tbody>
          {phases.map((p) => (
            <tr key={p.label} className="border-b border-ink-100 last:border-0">
              <td className="py-1.5 text-ink-700">{p.label}</td>
              <td className="py-1.5 text-right font-medium text-ink-900">
                {p.weeks} {p.weeks === 1 ? 'week' : 'weeks'}
              </td>
            </tr>
          ))}
          <tr>
            <td className="pt-2 text-[11px] font-semibold text-ink-900">Total</td>
            <td className="pt-2 text-right text-[11px] font-semibold text-ink-900">
              {Math.round(total / 4)} months
            </td>
          </tr>
        </tbody>
      </table>

      <ViewAllData />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Default empty state
// ---------------------------------------------------------------------------

function EmptyState() {
  return (
    <div>
      <RailLabel>Canon</RailLabel>
      <p className="text-[11px] text-ink-500 leading-relaxed">
        {/* RIAI-5700: drop "Hover" — since RIAI-5278 the rail only reacts to
            an explicit card SELECT (click), never hover, so the copy must not
            invite a hover that does nothing. */}
        Click a section card to see Canon context for that block —
        brand pack, comparisons, audience insights, and per-region stats.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Container
// ---------------------------------------------------------------------------

export default function CanonPanel({ block, brief }: CanonPanelProps) {
  return (
    <aside
      // RIAI-4963 #4 (Malavika round 2): rail was `hidden xl:flex` (≥1280px),
      // so on laptop viewports (1024–1279px) the rail never appeared and
      // section-card clicks looked inert. Drop the breakpoint to `lg` so the
      // rail is visible at 1024px+. Narrow Canvas viewports still hide it.
      //
      // Dry-run fixes:
      //  - Horizontal scroll: the rail constrained width (w-72) but never
      //    clamped overflow on the x-axis, so wide children (segment bars,
      //    long Canon labels) pushed a horizontal scrollbar inside the column.
      //    `overflow-x-hidden` + `min-w-0` lets flex/truncate children shrink
      //    to the column instead of overflowing it.
      //  - Responsive width: a single fixed w-72 didn't track the layout — it
      //    crowded the canvas on laptop widths and looked thin on wide screens.
      //    Step the width by breakpoint (lg 18rem → xl 20rem → 2xl 22rem).
      className="hidden lg:flex flex-col w-72 xl:w-80 2xl:w-[22rem] shrink-0 min-w-0 border-l border-ink-100 bg-white/60 overflow-y-auto overflow-x-hidden px-5 py-8"
      aria-label="Canon reference panel"
    >
      {/* RIAI-4017 — Context Product stamp pinned at the top of the rail.
          Visible across every section variant so the user always knows
          which Brand Policy Pack drove the run. Renders nothing when
          the brief carries no stamp (composer skipped or pre-4017 row). */}
      <ContextProductPill contextProduct={brief?.contextProduct ?? null} />

      {block === 'audience' && <AudiencePanel brief={brief ?? null} />}
      {block === 'messaging' && <MessagingPanel brief={brief ?? null} />}
      {block === 'competitor' && <CompetitorPanel brief={brief ?? null} />}
      {block === 'channels' && <ChannelsPanel brief={brief ?? null} />}
      {block === 'region' && <RegionPanel brief={brief ?? null} />}
      {block === 'timeline' && <TimelinePanel brief={brief ?? null} />}
      {/* RIAI-4963 #4: Objective/Budget/KPI focus still fires onFocus →
          setFocusedBlock so the rail acknowledges the click. Block-specific
          Canon variants are a follow-up (RIAI-3656) — fall through to the
          generic EmptyState until those land. */}
      {(block === 'objective' || block === 'budget' || block === 'kpi') && (
        <EmptyState />
      )}
      {block == null && <EmptyState />}
    </aside>
  );
}
