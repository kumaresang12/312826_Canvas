const OWNER_ROLE_VALUE = 'owner';

const PROJECT_ROLE_ASSIGNMENTS: Record<string, string[]> = {
  owner: ['editor', 'member'],
  editor: ['editor', 'member'],
  member: ['member'],
};

export function normalizeProjectRole(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

export function toRoleLabel(role: string): string {
  const normalized = normalizeProjectRole(role);
  if (!normalized) return '';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function getAssignableProjectRoleNames(currentRole: unknown): string[] {
  const normalized = normalizeProjectRole(currentRole);
  return PROJECT_ROLE_ASSIGNMENTS[normalized] ?? ['member'];
}

export function formatProjectRoleLabel(
  role: string,
  description?: string,
): string {
  const baseLabel = toRoleLabel(role);
  const normalizedDescription = typeof description === 'string' ? description.trim() : '';
  return normalizedDescription ? `${baseLabel} - ${normalizedDescription}` : baseLabel;
}

export const TEAM_MEMBER_ROLE_VALUES = {
  OWNER: OWNER_ROLE_VALUE,
};