export const knowledgeCardStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  width: '100%',
  boxSizing: 'border-box',
  padding: '14px 16px',
  borderRadius: 12,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
} as const;

export const knowledgeCardTitleStyle = {
  margin: 0,
  fontSize: 14,
  fontWeight: 600,
  color: 'var(--color-text-primary, #0f172a)',
} as const;

export const knowledgeSectionLabelStyle = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase' as const,
  color: 'var(--color-text-tertiary, #94a3b8)',
};

export const parseKnowledgeNumber = (raw: string, fallback: number) => {
  const next = Number(raw);
  return Number.isFinite(next) ? next : fallback;
};
