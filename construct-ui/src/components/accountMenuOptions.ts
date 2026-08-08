/** Hardcoded account-menu personas (Figma). Selection is local UI state only. */
export const ACCOUNT_PERSONAS = [
  { id: 'service-engineer', label: 'Service Engineer' },
  { id: 'manager', label: 'Manager' },
  { id: 'admin', label: 'Admin' },
] as const;

export type AccountPersonaId = (typeof ACCOUNT_PERSONAS)[number]['id'];

/** Hardcoded account-menu languages (Figma). Selection is local UI state only. */
export const ACCOUNT_LANGUAGES = [
  { id: 'en-US', label: 'English (United States)' },
  { id: 'fr-FR', label: 'Français (France)' },
  { id: 'de-DE', label: 'Deutsch (Deutschland)' },
  { id: 'id-ID', label: 'Indonesia (Indonesia)' },
  { id: 'it-IT', label: 'Italiano (Italia)' },
  { id: 'ja-JP', label: '日本語（日本）' },
  { id: 'ko-KR', label: '한국어(대한민국)' },
  { id: 'pt-BR', label: 'Português (Brasil)' },
  { id: 'es-419', label: 'Español (Latinoamérica)' },
  { id: 'es', label: 'Español' },
] as const;

export type AccountLanguageId = (typeof ACCOUNT_LANGUAGES)[number]['id'];

export const DEFAULT_ACCOUNT_PERSONA: AccountPersonaId = 'service-engineer';
export const DEFAULT_ACCOUNT_LANGUAGE: AccountLanguageId = 'en-US';
