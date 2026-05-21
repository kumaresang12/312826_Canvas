export type ProjectRoleName = "Owner" | "Editor" | "Member";

export interface ProjectCapabilities {
  project_id?: string;
  view_metadata?: boolean;
  edit_metadata?: boolean;
  manage_members?: boolean;
  archive_project?: boolean;
  delete_project?: boolean;
}

const LEGACY_ROLE_MAP: Record<string, ProjectRoleName> = {
  Owner: "Owner",
  Editor: "Editor",
  Member: "Member",
  "Project Owner": "Owner",
  "Project Editor": "Editor",
  "Project Member": "Member",
  Contributor: "Member",
  Viewer: "Member",
  "Sub Journey Owner": "Owner",
  "Journey Orchestrator": "Editor",
  "Step Owner": "Editor",
  "Step Executor": "Editor",
  Reviewer: "Member",
};

export function normalizeProjectRole(role: string | null | undefined): ProjectRoleName | undefined {
  const raw = (role ?? "").trim();
  if (!raw) return undefined;
  if (raw === "Owner" || raw === "Editor" || raw === "Member") {
    return raw;
  }
  return LEGACY_ROLE_MAP[raw];
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Owner";
}

export function isEditorRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Editor";
}

export function isMemberRole(role: string | null | undefined): boolean {
  return normalizeProjectRole(role) === "Member";
}

export function canManageProjectMembers(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  const normalized = normalizeProjectRole(role);
  if (normalized === "Owner" || normalized === "Editor") {
    return true;
  }
  if (normalized === "Member") {
    return false;
  }
  if (capabilities && typeof capabilities.manage_members === "boolean") {
    return capabilities.manage_members;
  }
  return false;
}

export function canEditProjectMetadata(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  const normalized = normalizeProjectRole(role);
  if (normalized === "Owner" || normalized === "Editor") {
    return true;
  }
  if (normalized === "Member") {
    return false;
  }
  if (capabilities && typeof capabilities.edit_metadata === "boolean") {
    return capabilities.edit_metadata;
  }
  return false;
}

export function canArchiveProject(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  const normalized = normalizeProjectRole(role);
  if (normalized === "Owner") {
    return true;
  }
  if (normalized === "Editor" || normalized === "Member") {
    return false;
  }
  if (capabilities && typeof capabilities.archive_project === "boolean") {
    return capabilities.archive_project;
  }
  return false;
}

export function canDeleteProject(capabilities?: ProjectCapabilities | null, role?: string | null): boolean {
  const normalized = normalizeProjectRole(role);
  if (normalized === "Owner") {
    return true;
  }
  if (normalized === "Editor" || normalized === "Member") {
    return false;
  }
  if (capabilities && typeof capabilities.delete_project === "boolean") {
    return capabilities.delete_project;
  }
  return false;
}

export function filterAssignableProjectRoles(roles: ProjectRoleName[]): ProjectRoleName[] {
  return roles.filter((role) => role !== "Owner");
}
