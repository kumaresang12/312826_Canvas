/**
 * Static catalogues for the brief authoring page (RIAI-4963).
 *
 * Extracted from `UmpBriefEditPage.tsx` so the page file stays focused
 * on layout + state machinery, and the catalogues become independently
 * unit-testable. (Sergio review on PR #486.)
 *
 * All four catalogues match Figma "Delivery V0.1" Flow rows:
 *   - CHANNEL_CATALOGUE   → row 8 (Channels block)
 *   - KPI_METRIC_CATALOGUE → row 9 (KPI block)
 *   - KPI_CALCULATIONS    → row 9 (KPI block — Calculation dropdown)
 *   - REGION_CATALOGUE    → row 11 (Region block)
 *
 * TODO(RIAI-3656): replace with Canon-sourced catalogues once the
 * ontology serves them; until then these are hand-curated to the Figma
 * spec.
 */

import {
  FaFacebook,
  FaInstagram,
  FaLinkedin,
  FaPinterest,
  FaSnapchat,
  FaTiktok,
} from 'react-icons/fa';

/**
 * Curated channel catalogue used by the Channels block. Backend may
 * return a subset under `brief.channels`; this mapping pulls brand
 * iconography in + flags the two AI-recommended primaries with the
 * violet sparkle.
 */
export const CHANNEL_CATALOGUE: {
  id: string;
  name: string;
  Icon: typeof FaInstagram;
  primary?: boolean;
}[] = [
  { id: 'instagram', name: 'Instagram', Icon: FaInstagram, primary: true },
  { id: 'tiktok', name: 'TikTok', Icon: FaTiktok, primary: true },
  { id: 'snapchat', name: 'Snapchat', Icon: FaSnapchat },
  { id: 'facebook', name: 'Facebook', Icon: FaFacebook },
  { id: 'pinterest', name: 'Pinterest', Icon: FaPinterest },
  { id: 'linkedin', name: 'LinkedIn', Icon: FaLinkedin },
];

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
