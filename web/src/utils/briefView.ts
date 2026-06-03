/**
 * Brief read-helpers — bridge the path A contract change (RIAI-4147).
 *
 * After the UMP /v1/briefing/* → /v1/briefs/* convergence, the orchestrator
 * no longer auto-populates `brief.objective` / `brief.budget` / `brief.region`
 * on create. Those values live inside `brief.extractedFields` instead, each
 * tagged with a `source` (`nlp_extracted` / `canon_enriched` / ...) and
 * per-field `confidence`.
 *
 * These helpers read from `extractedFields` first and fall back to the
 * structured fields. UI sites that need a display string call the helpers
 * instead of accessing the Brief shape directly — that way:
 *
 * 1. The storyboard keeps rendering even when extractedFields is the only
 *    populated path (current backend behaviour).
 * 2. We can later flip a structured-field-mapping switch in UMP without
 *    touching the UI again.
 */

import type { Brief } from '../types/brief';

interface BriefField {
  value: unknown;
  source: string;
  confidence: number;
}

function getField(brief: Brief | undefined | null, name: string): BriefField | undefined {
  // Brief.extractedFields isn't in the canvas-side type yet — read defensively.
  const ef = (brief as unknown as { extractedFields?: Record<string, BriefField> })
    ?.extractedFields;
  return ef?.[name];
}

/** Return the brief's campaign objective, preferring the NLP-extracted value. */
export function getObjective(brief: Brief | undefined | null): string {
  const ef = getField(brief, 'campaign_objective');
  if (ef?.value != null && ef.value !== '') return String(ef.value);
  return brief?.objective ?? '';
}

/** Return the brief's brand if extracted. */
export function getBrand(brief: Brief | undefined | null): string | undefined {
  const ef = getField(brief, 'brand');
  return ef?.value != null ? String(ef.value) : undefined;
}

/**
 * Parse `extractedFields.budget_range.value` (e.g. "£400k", "USD 1.2m",
 * "200,000") into a {amount, currency} pair. Falls back to the structured
 * `brief.budget` when extractedFields doesn't carry a budget_range entry.
 */
export function getBudget(
  brief: Brief | undefined | null,
): { amount: number; currency: string; envelope: number } {
  const ef = getField(brief, 'budget_range');
  if (ef?.value != null) {
    const parsed = parseBudgetString(String(ef.value));
    if (parsed.amount > 0) {
      return {
        amount: parsed.amount,
        currency: parsed.currency,
        envelope: brief?.budget?.envelope ?? 0,
      };
    }
  }
  return {
    amount: brief?.budget?.amount ?? 0,
    currency: brief?.budget?.currency ?? 'GBP',
    envelope: brief?.budget?.envelope ?? 0,
  };
}

export function formatBudgetAmount(amount: number, currency: string): string {
  if (!amount) return '—';

  const normalizedCurrency = currency.toUpperCase();

  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: normalizedCurrency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${normalizedCurrency} ${amount.toLocaleString()}`;
  }
}

/** Best-effort regions list — prefers extractedFields.markets, falls back to brief.region. */
export function getRegions(brief: Brief | undefined | null): string[] {
  const ef = getField(brief, 'markets');
  if (ef?.value != null) {
    const raw = String(ef.value);
    return raw
      .split(/[,;/]| and /i)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return brief?.region ?? [];
}

/** Convenience accessor for the Canon-enriched brand-pack fields. */
export function getBrandPack(brief: Brief | undefined | null): {
  keyMessage?: string;
  toneOfVoice?: string;
  competitiveContext?: string;
  campaignInsights?: string;
} {
  return {
    keyMessage: getField(brief, 'key_message')?.value as string | undefined,
    toneOfVoice: getField(brief, 'tone_of_voice')?.value as string | undefined,
    competitiveContext: getField(brief, 'competitive_context')?.value as string | undefined,
    campaignInsights: getField(brief, 'campaign_insights')?.value as string | undefined,
  };
}

// ---------------------------------------------------------------------------
// Internal — budget string parser
// ---------------------------------------------------------------------------

const CURRENCY_SYMBOL: Record<string, string> = {
  '£': 'GBP',
  $: 'USD',
  '€': 'EUR',
};

const CURRENCY_WORD: Record<string, string> = {
  euro: 'EUR',
  euros: 'EUR',
  pound: 'GBP',
  pounds: 'GBP',
  dollar: 'USD',
  dollars: 'USD',
};

const CURRENCY_CODE_REGEX = /\b(GBP|USD|EUR|JPY|AUD|CAD|SGD|HKD)\b/i;

function parseBudgetString(raw: string): { amount: number; currency: string } {
  if (!raw) return { amount: 0, currency: 'GBP' };

  let currency = 'GBP';
  const sym = raw.match(/[£$€]/);
  if (sym) currency = CURRENCY_SYMBOL[sym[0]] ?? 'GBP';
  // Word-based fallback: "202k euros" → EUR even without the € symbol.
  const word = raw.match(/\b(euros?|pounds?|dollars?)\b/i);
  if (!sym && word) currency = CURRENCY_WORD[word[1].toLowerCase()] ?? currency;
  // Explicit ISO code wins if present (most unambiguous).
  const code = raw.match(CURRENCY_CODE_REGEX);
  if (code) currency = code[1].toUpperCase();

  // Strip currency symbols, codes, words, commas, spaces — leave digits + decimal + k/m suffix.
  const cleaned = raw
    .replace(/[£$€]/g, '')
    .replace(CURRENCY_CODE_REGEX, '')
    .replace(/\b(euros?|pounds?|dollars?)\b/gi, '')
    .replace(/[,\s]/g, '');

  const numMatch = cleaned.match(/^(\d+(?:\.\d+)?)([kKmM])?$/);
  if (!numMatch) {
    // Last-ditch: pull the first plain number out of the string.
    const fallback = raw.match(/(\d[\d,.]*)/);
    if (!fallback) return { amount: 0, currency };
    const amount = parseFloat(fallback[1].replace(/,/g, ''));
    return { amount: Number.isFinite(amount) ? amount : 0, currency };
  }

  let amount = parseFloat(numMatch[1]);
  const suffix = numMatch[2]?.toLowerCase();
  if (suffix === 'k') amount *= 1_000;
  if (suffix === 'm') amount *= 1_000_000;
  return { amount, currency };
}
