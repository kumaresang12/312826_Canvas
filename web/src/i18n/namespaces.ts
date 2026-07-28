/** Ordered i18next namespace list shared by config and locale tooling. */
export const I18N_NAMESPACES = [
  'common',
  'dashboard',
  'navigation',
  'sidebar',
  'status',
  'emptyState',
  'agentCreation',
  'collaboration',
  'dialogs',
  'tooltips',
  'canvas',
  'chat',
  'journey',
  'notifications',
  'help',
  'project',
  'pages',
  'mcp',
] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];
