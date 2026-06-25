/**
 * Formats a large number into a compact human-readable string.
 * e.g. 1240000 → "1.2M", 412000 → "412K", 42 → "42"
 */
export function formatCompact(n: number, decimals = 1): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(decimals)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(decimals)}K`;
  return String(n);
}
