export type WorkflowStatus = 'draft' | 'review' | 'approved' | 'published';
export type PermissionEffect = 'allow' | 'deny';

export interface Tower {
  id: string;
  code: string; // EM, Canvas, Construct, IH
  name: string;
  description: string;
  status: 'active' | 'inactive';
  adGroup: string; // Keycloak/AD group name
}

export interface TowerModule {
  id: string;
  towerId: string;
  name: string;
  code: string;
  description: string;
}

export interface ModuleFeature {
  id: string;
  moduleId: string;
  name: string;
  code: string;
}

export interface FeatureAction {
  id: string;
  featureId: string;
  name: string;
  code: string; // e.g. 'view_document', 'upload_document'
}

export interface Role {
  id: string;
  towerId: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  version: number;
  createdBy: string;
  createdAt: string;
}

export interface RolePermission {
  roleId: string;
  actionId: string;
  effect: PermissionEffect;
}

export interface AccessGroup {
  id: string;
  towerId: string;
  name: string;
  description: string;
  /** One group carries multiple roles — all must belong to the same tower */
  roleIds: string[];
  roleNames: string[];
  memberCount: number;
  status: WorkflowStatus;
}

/** Many-to-many join between a group and its roles (mirrors DB group_roles table) */
export interface GroupRoleAssignment {
  groupId: string;
  roleId: string;
}

export interface UserAssignment {
  userId: string;
  userName: string;
  email: string;
  adGroups: string[]; // tower memberships from Keycloak
  assignedGroups: { groupId: string; groupName: string; towerId: string; towerCode: string }[];
}

export interface WorkflowItem {
  id: string;
  entityType: 'role' | 'group' | 'user_assignment';
  entityId: string;
  entityName: string;
  status: WorkflowStatus;
  submittedBy: string;
  submittedAt: string;
  reviewedBy?: string;
  approvedBy?: string;
  publishedAt?: string;
  changesSummary: string;
}
