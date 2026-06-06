export function normalizeDurationSeconds(rawValue: unknown): number | undefined {
  const numeric =
    typeof rawValue === 'number'
      ? rawValue
      : typeof rawValue === 'string'
        ? Number(rawValue)
        : Number.NaN;
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return undefined;
  }
  return numeric >= 1000 ? Math.ceil(numeric / 1000) : Math.ceil(numeric);
}
