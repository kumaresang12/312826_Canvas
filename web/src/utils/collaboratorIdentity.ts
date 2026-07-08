type CollaboratorIdSource = {
  collab_id?: string | null;
  collabId?: string | null;
  id?: string | number | null;
  user_id?: string | null;
  [key: string]: unknown;
};

const COLLAB_ID_KEYS = ['collab_id', 'collabId', 'id'] as const;

export function resolveCollaboratorCollabId(
  collaborator: CollaboratorIdSource | null | undefined,
): string | undefined {
  if (!collaborator) {
    return undefined;
  }

  for (const key of COLLAB_ID_KEYS) {
    const raw = collaborator[key];
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
    if (raw != null) {
      const asString = String(raw).trim();
      if (asString) {
        return asString;
      }
    }
  }

  return undefined;
}
