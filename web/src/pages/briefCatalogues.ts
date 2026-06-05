/**
 * Static catalogues for the brief authoring page (RIAI-4963).
 *
 * Extracted from `UmpBriefEditPage.tsx` so the page file stays focused
 * on layout + state machinery, and the catalogues become independently
 * unit-testable. (Sergio review on PR #486.)
 *
 * Static catalogues match Figma "Delivery V0.1" Flow rows:
 *   - KPI_METRIC_CATALOGUE → row 9 (KPI block)
 *   - KPI_CALCULATIONS    → row 9 (KPI block — Calculation dropdown)
 *   - REGION_CATALOGUE    → row 11 (Region block)
 * Channels (row 8) are fetched dynamically from GET /v1/canon/channels;
 * CHANNEL_ICON_MAP, PRIMARY_CHANNEL_NAMES, and DEFAULT_CHANNEL_ICON
 * are helpers for the runtime fetch and its fallback.
 */

import {
  FaFacebook,
  FaGlobe,
  FaInstagram,
  FaLinkedin,
  FaPinterest,
  FaSnapchat,
  FaTiktok,
} from 'react-icons/fa';

/** Shape of a channel entry used by the Channels block grid and done-state list. */
export type ChannelCatalogueItem = {
  id: string;       // name.toLowerCase() — matches resolve_channel_ids case-insensitive name lookup
  name: string;
  Icon: typeof FaInstagram;
  primary?: boolean;
};

/** Generic fallback icon for channels that have no branded icon. */
export const DEFAULT_CHANNEL_ICON = FaGlobe;

/**
 * Brand icon lookup keyed by lowercase channel name.
 * Merged with GET /v1/canon/channels results at runtime.
 * Channels not in this map get DEFAULT_CHANNEL_ICON.
 */
export const CHANNEL_ICON_MAP: Record<string, typeof FaInstagram> = {
  instagram: FaInstagram,
  tiktok: FaTiktok,
  snapchat: FaSnapchat,
  facebook: FaFacebook,
  pinterest: FaPinterest,
  linkedin: FaLinkedin,
};

/**
 * Correct display names for channels whose lowercase key doesn't
 * round-trip via simple capitalisation (e.g. "tiktok" → "TikTok").
 * Used only in the Canon-unavailable fallback path.
 */
export const CHANNEL_DISPLAY_NAMES: Record<string, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  snapchat: 'Snapchat',
  facebook: 'Facebook',
  pinterest: 'Pinterest',
  linkedin: 'LinkedIn',
};

/** Lowercase channel names that show the AI-recommended sparkle indicator. */
export const PRIMARY_CHANNEL_NAMES = new Set(['instagram', 'tiktok']);

/**
 * KPI metric catalogue used by the KPI block table editor. Primaries
 * (sparkle ✦) are the AI-recommended starting set; the rest are
 * available via the "+ add row" picker.
 */
export const KPI_METRIC_CATALOGUE: {
  id: string;
  name: string;
  defaultDisplay: string;
  primary?: boolean;
}[] = [
  { id: 'sov', name: 'Share of Voice (SOV)', defaultDisplay: 'SoV', primary: true },
  { id: 'ctr', name: 'Click-Through Rate (CTR)', defaultDisplay: 'CTR', primary: true },
  { id: 'conversion', name: 'Conversion Rate', defaultDisplay: 'Conversion Rate' },
  { id: 'cpl', name: 'Cost Per Lead (CPL)', defaultDisplay: 'CPL' },
  { id: 'cac', name: 'Customer Acquisition Cost (CAC)', defaultDisplay: 'CAC' },
  { id: 'roi', name: 'Return on Investment (ROI)', defaultDisplay: 'ROI' },
  { id: 'clv', name: 'Customer Lifetime Value (CLV)', defaultDisplay: 'CLV' },
];

/** Calculation modes available in the KPI table editor's Calculation column. */
export const KPI_CALCULATIONS = ['Percentage', 'Average', 'Sum', 'Count', 'Median'] as const;
export type KpiCalculation = (typeof KPI_CALCULATIONS)[number];

/** Row shape produced by the KPI table editor. */
export type KpiRow = {
  metricId: string;
  calculation: KpiCalculation;
  displayAs: string;
};

/**
 * Curated region chips for the Region block. UK is the AI-recommended
 * primary (sparkle).
 */
export const REGION_CATALOGUE: { id: string; name: string; primary?: boolean }[] = [
  { id: 'uk', name: 'UK', primary: true },
  { id: 'us', name: 'US' },
  { id: 'asia', name: 'Asia' },
  { id: 'north-america', name: 'North America' },
  { id: 'japan', name: 'Japan' },
  { id: 'china', name: 'China' },
  { id: 'canada', name: 'Canada' },
];
