/**
 * Minimal shared chrome for Agent Studio markup that is not yet covered by a
 * public `@riai/canvas-ui` export (section labels; TextArea label/count row).
 *
 * Prefer framework `Input` / `Select` / `Button` when possible — those bring
 * their own layout and do not need these styles.
 */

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
