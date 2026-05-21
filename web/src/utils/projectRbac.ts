export type ProjectRoleName = "Project Owner" | "Project Editor" | "Project Member";

export interface ProjectCapabilities {
  project_id?: string;
  view_metadata?: boolean;
  edit_metadata?: boolean;
  manage_members?: boolean;
  archive_project?: boolean;
  delete_project?: boolean;
}

const LEGACY_ROLE_MAP: Record<string, ProjectRoleName> = {
  Owner: "Project Owner",
  Editor: "Project Editor",
  Contributor: "Project Member",
  Viewer: "Project Member",
  "Sub Journey Owner": "Project Owner",
  "Journey Orchestrator": "Project Editor",
  "Step Owner": "Project Editor",
  "Step Executor": "Project Editor",
  Reviewer: "Project Member",
};

export function normalizeProjectRole(role: string | null | undefined): ProjectRoleName | undefined {
  const raw = (role ?? "").trim();
  if (!raw) return undefined;
  if (raw === "Project Owner" || raw === "Project Editor" || raw === "Project Member") {
    return raw;
  }
  return LEGACY_ROLE_MAP[raw];
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Project Owner";
}

export function isEditorRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Project Editor";
}

export function isMemberRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Project Member";
}

export function canManageProjectMembers(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  if (capabilities && typeof capabilities.manage_members === "boolean") {
    return capabilities.manage_members;
  }
  const normalized = normalizeProjectRole(role);
  return normalized === "Project Owner" || normalized === "Project Editor";
}

export function canEditProjectMetadata(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  if (capabilities && typeof capabilities.edit_metadata === "boolean") {
    return capabilities.edit_metadata;
  }
  const normalized = normalizeProjectRole(role);
  return normalized === "Project Owner" || normalized === "Project Editor";
}

export function filterAssignableProjectRoles(roles: ProjectRoleName[]): ProjectRoleName[] {
  return roles.filter((role) => role !== "Project Owner");
}
