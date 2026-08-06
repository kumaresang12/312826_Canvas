/**
 * Minimal shared chrome for Agent Studio markup that is not yet covered by a
 * public `@riai/canvas-ui` export (section labels; TextArea label/count row).
 *
 * Prefer framework `Input` / `Select` / `Button` when possible — those bring
 * their own layout and do not need these styles.
 *
 * Form control text: Framework `size="sm"` (`text-sm` / 14px) across Agent Studio.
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

/** Control value text — same as Agent name Input (`size="sm"` / text-sm). */
export const studioControlTextStyle = {
  fontFamily: 'inherit',
  fontSize: 'var(--text-sm, 14px)',
  fontWeight: 400,
  lineHeight: '20px',
  color: 'var(--color-text-primary, #101828)',
} as const;

/**
 * Native textarea chrome matching former DS utility classes (no Tailwind).
 * Keep visual parity until canvas-ui exports TextArea publicly.
 */
export const textAreaControlStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  scrollPaddingBlock: 12,
  borderRadius: 'var(--radius-lg, 8px)',
  background: 'var(--color-bg-primary, #ffffff)',
  padding: '12px 14px',
  ...studioControlTextStyle,
  lineHeight: 1.5,
  border: 'none',
  boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(16, 24, 40, 0.05)), inset 0 0 0 1px var(--color-border-primary, #d0d5dd)',
  outline: 'none',
  transition: 'box-shadow 100ms linear',
} as const;

export const textAreaControlFocusStyle = {
  boxShadow:
    'var(--shadow-xs, 0 1px 2px rgba(16, 24, 40, 0.05)), inset 0 0 0 2px var(--color-border-brand-solid, #46afb8)',
} as const;
