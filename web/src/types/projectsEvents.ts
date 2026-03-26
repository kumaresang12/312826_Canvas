/** Payload for `window` CustomEvent `projects-updated` (e.g. after sidebar rename). */
export interface ProjectsUpdatedEventDetail {
  projectId: string;
  project_name: string;
  /** Previous display name; used to update worklist filters keyed by name. */
  previous_project_name?: string;
}

export function readProjectsUpdatedDetail(event: Event): ProjectsUpdatedEventDetail | null {
  if (!('detail' in event)) return null;
  const d = (event as CustomEvent<unknown>).detail;
  if (!d || typeof d !== 'object') return null;
  const { projectId, project_name, previous_project_name } = d as Record<string, unknown>;
  if (typeof projectId !== 'string' || typeof project_name !== 'string') return null;
  return {
    projectId,
    project_name,
    previous_project_name:
      typeof previous_project_name === 'string' ? previous_project_name : undefined,
  };
}
