/**
 * Pure functions that detect and mask secrets in chat content.
 *
 * Two flavours of masking:
 *
 *  1. `maskSecrets(text)` — produces a labelled, opaque replacement
 *     (`[GitHub PAT • redacted]`). Idempotent. Used at render time for chat
 *     bubbles, markdown output, and any other display surface.
 *
 *  2. `applySecureMask(text, vault)` — placeholder-aware: each newly
 *     detected secret is replaced with `[Label • redacted-#xxxxx]`, and the
 *     real value is stored in the supplied `vault` map keyed by the id. The
 *     companion `resolveSecureMask(text, vault)` substitutes the real values
 *     back in just before sending. Used by the secure chat input hook so
 *     that the textarea displays only the mask while the backend still
 *     receives the raw credential.
 */

import { SECRET_PATTERNS, type SecretPattern } from './secretPatterns';

export interface DetectedSecret {
  kind: string;
  label: string;
  start: number;
  end: number;
  value: string;
}

const ALL_KINDS_PATTERN: RegExp = (() => {
  const parts = SECRET_PATTERNS.map((p) => `(?:${p.source})`);
  // If any pattern uses case-insensitive matching, propagate `i` to the
  // combined probe so `hasSecrets` stays consistent with the per-kind walk.
  const needsCaseInsensitive = SECRET_PATTERNS.some((p) =>
    (p.flags ?? '').includes('i'),
  );
  return new RegExp(parts.join('|'), needsCaseInsensitive ? 'gi' : 'g');
})();

const PER_KIND_PATTERNS: ReadonlyArray<{ pattern: SecretPattern; regex: RegExp }> = SECRET_PATTERNS.map(
  (pattern) => ({
    pattern,
    regex: new RegExp(pattern.source, `${pattern.flags ?? ''}g`),
  }),
);

// ─── public detection helpers ──────────────────────────────────────────────

/**
 * Returns every secret occurrence in `text`, with patterns evaluated in
 * registry order. Earlier (more-specific) kinds win over later (generic)
 * kinds when their ranges overlap, so `token=ghp_…` masks as a `GitHub PAT`,
 * not as a generic `Credential`, and `Bearer eyJ…` masks as a `JWT`, not as
 * a generic `Bearer token`.
 */
export const detectSecrets = (text: string): DetectedSecret[] => {
  if (!text) return [];
  const findings: DetectedSecret[] = [];

  const overlapsExisting = (start: number, end: number): boolean => {
    for (const f of findings) {
      if (start < f.end && end > f.start) return true;
    }
    return false;
  };

  for (const { pattern, regex } of PER_KIND_PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (!overlapsExisting(start, end)) {
        findings.push({
          kind: pattern.kind,
          label: pattern.label,
          start,
          end,
          value: match[0],
        });
      }
      if (match.index === regex.lastIndex) regex.lastIndex += 1;
    }
  }

  findings.sort((a, b) => a.start - b.start);
  return findings;
};

/** Quick predicate. */
export const hasSecrets = (text: string): boolean => {
  if (!text) return false;
  ALL_KINDS_PATTERN.lastIndex = 0;
  return ALL_KINDS_PATTERN.test(text);
};

/** Counts secrets grouped by label. */
export const summarizeSecrets = (text: string): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const finding of detectSecrets(text)) {
    counts.set(finding.label, (counts.get(finding.label) ?? 0) + 1);
  }
  return counts;
};

// ─── render-time masking (opaque labels, idempotent) ───────────────────────

const buildOpaqueToken = (label: string): string => `[${label} • redacted]`;

/**
 * Replaces every detected secret in `text` with `[Label • redacted]`.
 * Idempotent; safe to call on already-masked text.
 */
export const maskSecrets = (text: string): string => {
  if (!text) return text;
  const findings = detectSecrets(text);
  if (findings.length === 0) return text;

  let cursor = 0;
  const pieces: string[] = [];
  for (const finding of findings) {
    if (finding.start > cursor) pieces.push(text.slice(cursor, finding.start));
    pieces.push(buildOpaqueToken(finding.label));
    cursor = finding.end;
  }
  if (cursor < text.length) pieces.push(text.slice(cursor));
  return pieces.join('');
};

// ─── secure-input masking (placeholder ↔ vault) ────────────────────────────

/**
 * Format used inside the chat textarea after a secret has been masked:
 *
 *     [GitHub PAT • redacted-#a1b2c3]
 *
 * The trailing `-#xxxxxx` is the vault key. `resolveSecureMask` looks it up
 * in the vault to substitute the real value back at send time. The visible
 * portion (`[GitHub PAT • redacted-#…]`) is what the user sees in the input.
 */
const PLACEHOLDER_REGEX = /\[([^\]\n]+?) • redacted-#([a-z0-9]{6,})\]/g;

const makeVaultId = (): string => {
  // Use CSPRNG output so placeholder ids are not predictable.
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }

  // Fallback for environments without Web Crypto support (not cryptographically secure).
  return Math.random().toString(36).slice(2, 10);
};

const buildPlaceholder = (label: string, id: string): string =>
  `[${label} • redacted-#${id}]`;

export interface SecureMaskResult {
  /** The text with every newly-detected secret replaced by a placeholder. */
  masked: string;
  /** Secrets that were detected on this call and added to the vault. */
  newlyDetected: Array<{ id: string; label: string }>;
}

/**
 * Walks `text`, replaces every newly-detected secret with a placeholder, and
 * stores the real value in `vault` (mutated in-place). Existing placeholders
 * in `text` are preserved verbatim.
 */
export const applySecureMask = (
  text: string,
  vault: Map<string, string>,
): SecureMaskResult => {
  if (!text) return { masked: text, newlyDetected: [] };

  const findings = detectSecrets(text);
  if (findings.length === 0) return { masked: text, newlyDetected: [] };

  let cursor = 0;
  const pieces: string[] = [];
  const newlyDetected: Array<{ id: string; label: string }> = [];

  for (const finding of findings) {
    if (finding.start > cursor) pieces.push(text.slice(cursor, finding.start));
    const id = makeVaultId();
    vault.set(id, finding.value);
    newlyDetected.push({ id, label: finding.label });
    pieces.push(buildPlaceholder(finding.label, id));
    cursor = finding.end;
  }
  if (cursor < text.length) pieces.push(text.slice(cursor));

  return { masked: pieces.join(''), newlyDetected };
};

/**
 * Substitutes every `[Label • redacted-#id]` placeholder in `text` with the
 * matching real value from `vault`. Placeholders whose ids are missing from
 * the vault are left as-is.
 */
export const resolveSecureMask = (text: string, vault: ReadonlyMap<string, string>): string => {
  if (!text) return text;
  return text.replace(PLACEHOLDER_REGEX, (placeholder, _label, id: string) => {
    return vault.get(id) ?? placeholder;
  });
};

/**
 * Returns the set of vault ids currently referenced by placeholders in
 * `text`. Useful for garbage-collecting the vault when the user deletes a
 * placeholder.
 */
export const collectVaultIdsInText = (text: string): Set<string> => {
  const ids = new Set<string>();
  if (!text) return ids;
  PLACEHOLDER_REGEX.lastIndex = 0;
  for (const match of text.matchAll(PLACEHOLDER_REGEX)) {
    ids.add(match[2]);
  }
  return ids;
};
