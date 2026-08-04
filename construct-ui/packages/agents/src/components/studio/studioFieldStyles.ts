/** Shared field chrome — replaces removed `ui-text-field*` classes from canvas-ui before 0.6. */

export const fieldRootStyle = {
  width: '100%',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
} as const;

export const fieldLabelStyle = {
  display: 'block',
  fontSize: 14,
  fontWeight: 500,
  lineHeight: 1.4,
  color: 'var(--color-text-secondary, #344054)',
} as const;

export const fieldHintStyle = {
  fontSize: 12,
  lineHeight: 1.4,
  color: 'var(--color-text-tertiary, #667085)',
} as const;

export const fieldInputStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  margin: 0,
  height: 40,
  padding: '0 12px',
  borderRadius: 8,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
  color: 'var(--color-text-primary, #101828)',
  font: 'inherit',
  outline: 'none',
};

export const fieldTextAreaStyle = {
  ...fieldInputStyle,
  height: 'auto' as const,
  paddingTop: 10,
  paddingBottom: 10,
  lineHeight: 1.5,
  resize: 'vertical' as const,
};
