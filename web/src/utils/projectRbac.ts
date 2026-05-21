export type ProjectRoleName = "Owner" | "Editor" | "Member";

export interface ProjectCapabilities {
  project_id?: string;
  view_metadata?: boolean;
  edit_metadata?: boolean;
  manage_members?: boolean;
  archive_project?: boolean;
  delete_project?: boolean;
}

export interface ProjectTeamMemberLite {
  id?: string | null;
  role?: string | null;
  capabilities?: ProjectCapabilities | null;
}

export function getCurrentProjectTeamMember(
  teamMembers: ProjectTeamMemberLite[] | undefined,
  userId: string | null | undefined
): ProjectTeamMemberLite | undefined {
  const normalizedUserId = (userId ?? "").trim();
  if (!normalizedUserId || !teamMembers?.length) return undefined;
  return teamMembers.find((member) => (member.id ?? "").trim() === normalizedUserId);
}

export function canArchiveProjectForUser(
  teamMembers: ProjectTeamMemberLite[] | undefined,
  userId: string | null | undefined
): boolean {
  const member = getCurrentProjectTeamMember(teamMembers, userId);
  if (!member) return false;
  return canArchiveProject(member.capabilities, member.role);
}

export function canEditProjectMetadataForUser(
  teamMembers: ProjectTeamMemberLite[] | undefined,
  userId: string | null | undefined
): boolean {
  const member = getCurrentProjectTeamMember(teamMembers, userId);
  if (!member) return false;
  return canEditProjectMetadata(member.capabilities, member.role);
}

export function normalizeProjectRole(role: string | null | undefined): ProjectRoleName | undefined {
  const raw = (role ?? "").trim();
  if (!raw) return undefined;
  if (raw === "Owner" || raw === "Editor" || raw === "Member") {
    return raw;
  }
  return undefined;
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
