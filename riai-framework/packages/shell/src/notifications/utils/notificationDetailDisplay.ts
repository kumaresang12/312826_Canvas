function hasTechnicalSuffix(value: string): boolean {
  const trimmed = value.trim();
  const suffixMatch = trimmed.match(/\(([^()]+)\)\s*$/);
  if (!suffixMatch) return false;
  const suffix = suffixMatch[1].trim();
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suffix) ||
    /^(phase|step|task|journey|project|chat|collab)-[a-z0-9_-]+$/i.test(suffix)
  );
}

/** Strips UUID or technical-id suffixes from Phase/Step detail values before display. */
export function formatNotificationKeyDetailValue(label: string, value: string): string {
  const normalizedLabel = label.trim().toLowerCase();
  if ((normalizedLabel === 'phase' || normalizedLabel === 'step') && hasTechnicalSuffix(value)) {
    return value.replace(/\s*\([^()]+\)\s*$/, '').trim();
  }
  return value;
}
