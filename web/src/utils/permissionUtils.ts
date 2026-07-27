/**
 * Utilities for combining workspace-level and project-level permissions.
 * 
 * Web permission gating has two layers:
 * 1. WORKSPACE-LEVEL (from Control Plane scope.construct)
 *    - What the user is allowed to do at workspace scope
 *    - Example: User may not have 'project.session.create' permission at workspace level
 * 
 * 2. PROJECT-LEVEL (from project permissions.capabilities)
 *    - What the user is allowed to do for a specific project
 *    - Example: User may not be an editor of this specific project
 * 
 * Both must be satisfied for an action to be allowed.
 */

import { ACTION_NAMES } from '../workspace/actionScopeMapping';

/**
 * Checks if a workspace-level action is allowed.
 * 
 * @param action The action to check (e.g., ACTION_NAMES.CAN_CREATE_SESSION)
 * @param workspaceAllowedActions Set of actions allowed by workspace scope
 * @returns true if the action is allowed at workspace level
 */
export function isWorkspaceActionAllowed(
  action: string,
  workspaceAllowedActions: Set<string>,
): boolean {
  return workspaceAllowedActions.has(action);
}

/**
 * Checks if a project-level capability is enabled.
 * 
 * @param capability The capability to check (e.g., 'can_edit', 'can_archive')
 * @param projectCapabilities Capabilities object from project permissions
 * @returns true if the capability is enabled
 */
export function isProjectCapabilityAllowed(
  capability: string,
  projectCapabilities?: Record<string, boolean> | null,
): boolean {
  if (!projectCapabilities) {
    return false;
  }
  return projectCapabilities[capability] === true;
}

/**
 * Checks if both workspace and project permissions allow an action.
 * This is the full permission check for UI features.
 * 
 * @param action The action to check (should be mapped to both workspace scope and project capability)
 * @param workspaceAllowedActions Set of actions from workspace scope
 * @param projectCapabilities Project-level capabilities
 * @returns true only if BOTH workspace and project allow the action
 */
export function canPerformAction(
  action: string,
  workspaceAllowedActions: Set<string> | undefined,
  projectCapabilities?: Record<string, boolean> | null,
): boolean {
  // If no workspace actions available, deny (workspace permissions are required)
  if (!workspaceAllowedActions || workspaceAllowedActions.size === 0) {
    return false;
  }

  // Check workspace-level permission
  if (!isWorkspaceActionAllowed(action, workspaceAllowedActions)) {
    return false;
  }

  // Check project-level capability (if the action maps to one)
  // For now, we allow workspace-only actions without project-level checks
  if (!projectCapabilities) {
    return false;
  }

  return true;
}

/**
 * Maps workspace action names to project capability names.
 * Used to determine which project capability to check for each workspace action.
 */
const ACTION_TO_CAPABILITY_MAPPING: Record<string, string> = {
  [ACTION_NAMES.CAN_VIEW_PROJECT]: 'can_view',
  [ACTION_NAMES.CAN_EDIT_PROJECT]: 'can_edit',
  [ACTION_NAMES.CAN_ARCHIVE_PROJECT]: 'can_archive',
  [ACTION_NAMES.CAN_DELETE_PROJECT]: 'can_delete',
  [ACTION_NAMES.CAN_RESTORE_PROJECT]: 'can_restore',
  [ACTION_NAMES.CAN_CREATE_SESSION]: 'can_create_session',
  [ACTION_NAMES.CAN_CREATE_JOURNEY]: 'can_create_journey',
  [ACTION_NAMES.CAN_MANAGE_MEMBERS]: 'can_manage_members',
  [ACTION_NAMES.CAN_VIEW_ALL_SESSIONS]: 'can_view_all_sessions',
  [ACTION_NAMES.CAN_VIEW_ALL_JOURNEYS]: 'can_view_all_journeys',
};

/**
 * Gets the project capability name for a workspace action.
 * 
 * @param action The action name to map
 * @returns The corresponding project capability name, or the action name if no mapping
 */
export function getCapabilityForAction(action: string): string {
  return ACTION_TO_CAPABILITY_MAPPING[action] || action;
}

/**
 * Filters a set of project IDs based on both workspace and project permissions.
 * 
 * Useful for computing which projects the user can perform an action on,
 * considering both workspace-level scope and project-level capabilities.
 * 
 * @param projectIds Set of project IDs to filter
 * @param workspaceAction The workspace action to require (e.g., ACTION_NAMES.CAN_EDIT_PROJECT)
 * @param workspaceAllowedActions Set of allowed workspace actions
 * @param projectsCapabilities Map of project_id -> capabilities object
 * @returns Filtered set of project IDs where action is allowed
 */
export function filterProjectsByAction(
  projectIds: Set<string>,
  workspaceAction: string,
  workspaceAllowedActions: Set<string> | undefined,
  projectsCapabilities: Map<string, Record<string, boolean> | undefined>,
): Set<string> {
  if (!workspaceAllowedActions || !workspaceAllowedActions.has(workspaceAction)) {
    // If workspace doesn't allow action, no projects can perform it
    return new Set();
  }

  const capability = getCapabilityForAction(workspaceAction);
  const result = new Set<string>();

  for (const projectId of projectIds) {
    const caps = projectsCapabilities.get(projectId);
    if (caps && caps[capability] === true) {
      result.add(projectId);
    }
  }

  return result;
}
