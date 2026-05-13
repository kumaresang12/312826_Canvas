/**
 * Registry of secret patterns recognized by the chat masker.
 *
 * Each entry matches one credential kind. Patterns must not contain capture
 * groups (use non-capturing `(?:…)` if grouping is needed) so they can be
 * combined via alternation when the detector wants a single fast probe.
 *
 * Patterns are ordered from most-specific to least-specific so that a
 * narrower match (e.g. `gho_…` GitHub OAuth) wins over a broader fallback
 * (e.g. `Bearer …`).
 */

export interface SecretPattern {
  /** Stable id used for telemetry / debugging. */
  kind: string;
  /** Short human label shown when the masked token is hovered or read aloud. */
  label: string;
  /** Regex source string. Must not contain capture groups. */
  source: string;
  /** Optional regex flags. `g` is appended automatically by the masker. */
  flags?: string;
}

export const SECRET_PATTERNS: ReadonlyArray<SecretPattern> = [
  // --- GitHub ---------------------------------------------------------------
  {
    kind: 'github_pat_classic',
    label: 'GitHub PAT',
    source: '\\bghp_[A-Za-z0-9]{36}\\b',
  },
  {
    kind: 'github_pat_fine_grained',
    label: 'GitHub PAT',
    source: '\\bgithub_pat_[A-Za-z0-9_]{22,}\\b',
  },
  {
    kind: 'github_oauth_app',
    label: 'GitHub token',
    source: '\\b(?:gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\\b',
  },

  // --- GitLab ---------------------------------------------------------------
  {
    kind: 'gitlab_pat',
    label: 'GitLab PAT',
    source: '\\bglpat-[A-Za-z0-9_\\-]{20,}\\b',
  },

  // --- AWS ------------------------------------------------------------------
  {
    kind: 'aws_access_key_id',
    label: 'AWS access key',
    source: '\\b(?:AKIA|ASIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA)[0-9A-Z]{16}\\b',
  },

  // --- Cloud / SaaS keys with distinctive prefixes --------------------------
  {
    kind: 'google_api_key',
    label: 'Google API key',
    source: '\\bAIza[A-Za-z0-9_\\-]{35}\\b',
  },
  {
    kind: 'slack_token',
    label: 'Slack token',
    source: '\\bxox[baprs]-[A-Za-z0-9-]{10,}\\b',
  },
  {
    kind: 'stripe_key',
    label: 'Stripe key',
    source: '\\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\\b',
  },
  {
    kind: 'openai_project_key',
    label: 'OpenAI key',
    source: '\\bsk-proj-[A-Za-z0-9_\\-]{40,}\\b',
  },
  {
    kind: 'openai_api_key',
    label: 'OpenAI key',
    // Classic OpenAI keys: `sk-` (hyphen) + 32+ chars. Distinguished from Stripe
    // (`sk_live_…` with underscore) by the explicit `-` after `sk`.
    source: '\\bsk-[A-Za-z0-9]{32,}\\b',
  },
  {
    kind: 'npm_token',
    label: 'npm token',
    source: '\\bnpm_[A-Za-z0-9]{36}\\b',
  },

  // --- JWT / private keys ---------------------------------------------------
  {
    kind: 'jwt',
    label: 'JWT',
    source: '\\beyJ[A-Za-z0-9_\\-]+\\.eyJ[A-Za-z0-9_\\-]+\\.[A-Za-z0-9_\\-]+\\b',
  },
  {
    kind: 'private_key_block',
    label: 'Private key',
    source: '-----BEGIN [A-Z ]*PRIVATE KEY-----[\\s\\S]*?-----END [A-Z ]*PRIVATE KEY-----',
  },

  // --- Generic catch-alls ---------------------------------------------------
  // Order matters: these are broader, so they sit after the specific kinds so
  // a more precise match (e.g. JWT) wins before the generic Bearer catches it.
  {
    kind: 'bearer_token',
    label: 'Bearer token',
    // Match `Bearer ` followed by 20+ allowed chars. Word-boundary anchors keep
    // it from matching mid-prose like "Bearer with you".
    source: '\\bBearer\\s+[A-Za-z0-9._\\-]{20,}\\b',
  },
  {
    kind: 'labelled_credential',
    label: 'Credential',
    // `password = value`, `api_key: "value"`, `secret=value`, `token: value`.
    // Requires a `:` or `=` separator and a non-trivial value (8+ chars).
    // The whole expression — label + sep + value — is masked, so the label
    // (e.g. `password`) is also hidden along with the value.
    source:
      '(?:password|passwd|pwd|api[_-]?key|access[_-]?token|secret|token)\\s*[:=]\\s*["\']?[^\\s"\']{8,}["\']?',
    flags: 'i',
  },
];
