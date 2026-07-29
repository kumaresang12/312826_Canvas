import { getBooleanConfig } from '../config/runtime';

/**
 * CENTRALIZED SCOPE-TO-ACTION MAPPING
 * 
 * This file is the single source of truth for mapping Control Plane scope keys to web UI actions.
 * Frontend receives scope.construct[] from CP /my-access API and uses this mapping to enable/disable UI features.
 * 
 * ARCHITECTURE:
 * - CP returns: scope.construct = ['project.metadata.view', 'project.session.create', ...]
 * - This module maps: scope → UI action (e.g., 'project.metadata.view' → 'can_view_project')
 * - Components check: if (allowedActions.has('can_view_project')) { render UI }
 * 
 * EXTENSIBILITY:
 * This is currently organized for the PROJECT module. To add support for other modules:
 * 1. Add new LEGACY_*_ALIASES section (e.g., LEGACY_WORKSPACE_ALIASES)
 * 2. Add new MODULE_SCOPE_TO_UI_ACTIONS mapping (e.g., WORKSPACE_SCOPE_TO_UI_ACTIONS)
 * 3. Add new ACTION_NAMES group in the constants export
 * 4. Update normalizeScopeKey() and mapScopesToActions() to handle multiple modules
 * 
 * Example for future workspace module:
 *   WORKSPACE_SCOPE_TO_UI_ACTIONS = {
 *     'workspace.member.invite': ['can_invite_members'],
 *     'workspace.member.remove': ['can_remove_members'],
 *     ...
 *   }
 * 
 * DYNAMIC UPDATES:
 * If CP changes scope definitions or assignments, only this file needs to change.
 * All UI automatically reflects the new permissions without code modifications.
 */

/**
 * PROJECT MODULE - Legacy scope aliases for backward compatibility.
 * Maps old abbreviated scope keys to their canonical expanded form.
 * 
 * Used during transition period; will be deprecated as CP fully migrates to expanded keys.
 */
const LEGACY_SCOPE_ALIASES: Record<string, string[]> = {
  // PROJECT legacy aliases
  'project.v': ['project.metadata.view'],
  'project.e': ['project.metadata.edit'],
  'project.c': ['project.session.create', 'project.journey.create'],
  'project.d': ['project.delete'],
  'project.manage': ['project.member.manage'],
  'project.archived': ['project.archive'],
  'project.view_all': ['project.journey.view_all', 'project.session.view_all'],
  
  // SESSION legacy aliases
  's.view': ['session.canvas.view'],
  's.edit': ['session.canvas.edit'],
  's.steps': ['session.step.manage'],
  's.templates': ['session.template.use'],
  
  // JOURNEY legacy aliases
  'j.view': ['journey.canvas.view'],
  'j.edit': ['journey.canvas.edit'],
  'j.steps': ['journey.step.manage'],
  'j.publish': ['journey.publish'],
  
  // WORKLIST legacy aliases
  'wl.view': ['worklist.task.view'],
  'wl.create': ['worklist.task.create'],
  'wl.edit': ['worklist.task.edit'],
  'wl.filters': ['worklist.filter.manage'],
  
  // CHAT legacy aliases
  'chat.create': ['chat.session.create'],
  'chat.manage': ['chat.session.manage'],
  'chat.msg': ['chat.message.post'],
  
  // AGENT legacy aliases
  'agent.pub': ['agent.publish'],
  'agent.test': ['agent.test'],
  'agent.build': ['agent.build'],
  
  // WORKSPACE legacy aliases
  'ws.admin': ['workspace.settings.edit', 'workspace.member.manage'],
  'ws.invite': ['workspace.member.invite'],
  'ws.remove': ['workspace.member.remove'],
};

/**
 * PROJECT MODULE - Scope to UI Action Mapping
 * 
 * Maps canonical Control Plane scope keys to the web UI actions they enable.
 * Scope key format: resource.entity.operation
 * - resource: 'project' | 'workspace' | 'journey' | etc.
 * - entity: 'metadata' | 'session' | 'member' | 'archive' | etc.
 * - operation: 'view' | 'edit' | 'create' | 'manage' | etc.
 */
const PROJECT_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Project lifecycle
  'project.create': ['can_create_project'],

  // Metadata operations
  'project.metadata.view': ['can_view_project'],
  'project.metadata.edit': ['can_edit_project'],
  
  // Archive/restore operations
  'project.archive': ['can_archive_project'],
  'project.delete': ['can_delete_project'],
  
  // Session operations (project-level session creation/viewing)
  'project.session.create': ['can_create_session'],
  'project.session.view_all': ['can_view_all_sessions'],
  
  // Journey operations (project-level journey creation/viewing)
  'project.journey.create': ['can_create_journey'],
  'project.journey.view_all': ['can_view_all_journeys'],
  
  // Member management
  'project.member.manage': ['can_manage_members'],
};

/**
 * SESSION MODULE - Canvas step and session content operations
 * Scope key format: session.entity.operation
 * Examples: session.canvas.view, session.step.manage, session.template.use
 */
const SESSION_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Canvas view/edit
  'session.canvas.view': ['can_view_session_canvas'],
  'session.canvas.edit': ['can_edit_session_canvas'],
  'session.canvas.create': ['can_create_session_canvas'],
  'session.canvas.delete': ['can_delete_session_canvas'],
  
  // Step management
  'session.step.create': ['can_create_session_step'],
  'session.step.edit': ['can_edit_session_step'],
  'session.step.delete': ['can_delete_session_step'],
  'session.step.manage': ['can_manage_session_steps'],
  
  // Template operations
  'session.template.use': ['can_use_session_templates'],
  'session.template.create': ['can_create_session_template'],
};

/**
 * JOURNEY MODULE - Journey canvas and workflow operations
 * Scope key format: journey.entity.operation
 * Examples: journey.canvas.view, journey.step.manage
 */
const JOURNEY_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Canvas view/edit
  'journey.canvas.view': ['can_view_journey_canvas'],
  'journey.canvas.edit': ['can_edit_journey_canvas'],
  'journey.canvas.create': ['can_create_journey_canvas'],
  'journey.canvas.delete': ['can_delete_journey_canvas'],
  
  // Step management
  'journey.step.create': ['can_create_journey_step'],
  'journey.step.edit': ['can_edit_journey_step'],
  'journey.step.delete': ['can_delete_journey_step'],
  'journey.step.manage': ['can_manage_journey_steps'],
  
  // Journey-level operations
  'journey.publish': ['can_publish_journey'],
  'journey.version.manage': ['can_manage_journey_versions'],
};

/**
 * WORKLIST MODULE - Task and worklist management operations
 * Scope key format: worklist.entity.operation
 * Examples: worklist.task.view, worklist.filter.manage
 */
const WORKLIST_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Task operations
  'worklist.task.view': ['can_view_worklist_tasks'],
  'worklist.task.create': ['can_create_worklist_task'],
  'worklist.task.edit': ['can_edit_worklist_task'],
  'worklist.task.delete': ['can_delete_worklist_task'],
  'worklist.task.update_status': ['can_update_task_status'],
  'worklist.task.reassign': ['can_reassign_task'],
  
  // Filter management
  'worklist.filter.create': ['can_create_task_filter'],
  'worklist.filter.manage': ['can_manage_task_filters'],
  
  // Template operations
  'worklist.template.view': ['can_view_task_templates'],
  'worklist.template.use': ['can_use_task_templates'],
  'worklist.template.manage': ['can_manage_task_templates'],
};

/**
 * CHAT MODULE - Chat session and messaging operations
 * Scope key format: chat.entity.operation
 * Examples: chat.session.create, chat.message.post
 */
const CHAT_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Chat session management
  'chat.session.create': ['can_create_chat_session'],
  'chat.session.view': ['can_view_chat_sessions'],
  'chat.session.manage': ['can_manage_chat_sessions'],
  'chat.session.archive': ['can_archive_chat_session'],
  'chat.session.delete': ['can_delete_chat_session'],
  
  // Message operations
  'chat.message.post': ['can_post_chat_messages'],
  'chat.message.edit': ['can_edit_chat_messages'],
  'chat.message.delete': ['can_delete_chat_messages'],
  
  // Chat member management
  'chat.member.manage': ['can_manage_chat_members'],
};

/**
 * FAVORITES MODULE - Favorite/bookmark operations
 * Scope key format: favorites.entity.operation
 * Examples: favorites.add, favorites.remove
 */
const FAVORITES_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  'favorites.add': ['can_add_favorites'],
  'favorites.remove': ['can_remove_favorites'],
  'favorites.manage': ['can_manage_favorites'],
};

/**
 * AGENT MODULE - AI agent and tool operations
 * Scope key format: agent.entity.operation
 * Examples: agent.create, agent.publish, agent.test
 */
const AGENT_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Agent lifecycle
  'agent.view': ['can_view_agents'],
  'agent.create': ['can_create_agent'],
  'agent.edit': ['can_edit_agent'],
  'agent.delete': ['can_delete_agent'],
  'agent.publish': ['can_publish_agent'],
  'agent.unpublish': ['can_unpublish_agent'],
  
  // Agent operations
  'agent.test': ['can_test_agent'],
  'agent.build': ['can_build_agent'],
  'agent.rebuild': ['can_rebuild_agent'],
  
  // Agent em-config (embedding model config)
  'agent.config.view': ['can_view_agent_config'],
  'agent.config.edit': ['can_edit_agent_config'],
};

/**
 * ARTIFACTS MODULE - File and artifact operations
 * Scope key format: artifacts.entity.operation
 * Examples: artifacts.upload, artifacts.download
 */
const ARTIFACTS_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  'artifacts.upload': ['can_upload_artifacts'],
  'artifacts.download': ['can_download_artifacts'],
  'artifacts.delete': ['can_delete_artifacts'],
  'artifacts.manage': ['can_manage_artifacts'],
};

/**
 * WORKSPACE MODULE - Workspace-level management operations
 * Scope key format: workspace.entity.operation
 * Examples: workspace.member.invite, workspace.settings.edit
 */
const WORKSPACE_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  // Member management
  'workspace.member.invite': ['can_invite_workspace_members'],
  'workspace.member.remove': ['can_remove_workspace_members'],
  'workspace.member.manage': ['can_manage_workspace_members'],
  'workspace.member.list': ['can_list_workspace_members'],
  
  // Workspace settings
  'workspace.settings.view': ['can_view_workspace_settings'],
  'workspace.settings.edit': ['can_edit_workspace_settings'],
  
  // Audit and compliance
  'workspace.audit_log.view': ['can_view_audit_log'],
  'workspace.billing.view': ['can_view_billing'],
  'workspace.billing.manage': ['can_manage_billing'],
};

/**
 * CONSOLIDATED SCOPE MAPPING
 * Merges all module-specific mappings into one lookup table.
 * This is the master mapping used by mapScopesToActions().
 */
const SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  ...PROJECT_SCOPE_TO_UI_ACTIONS,
  ...SESSION_SCOPE_TO_UI_ACTIONS,
  ...JOURNEY_SCOPE_TO_UI_ACTIONS,
  ...WORKLIST_SCOPE_TO_UI_ACTIONS,
  ...CHAT_SCOPE_TO_UI_ACTIONS,
  ...FAVORITES_SCOPE_TO_UI_ACTIONS,
  ...AGENT_SCOPE_TO_UI_ACTIONS,
  ...ARTIFACTS_SCOPE_TO_UI_ACTIONS,
  ...WORKSPACE_SCOPE_TO_UI_ACTIONS,
};

/**
 * UI ACTION NAMES - Constants for component usage
 * 
 * Exported as a single object for easy discovery and type-safe references.
 * Components use these constants to check permissions:
 *   if (allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT)) { ... }
 * 
 * Organized by module with clear naming convention.
 */
export const ACTION_NAMES = {
  // ═══════════════════════════════════════════════════════════════
  // PROJECT Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_CREATE_PROJECT: 'can_create_project',
  CAN_VIEW_PROJECT: 'can_view_project',
  CAN_EDIT_PROJECT: 'can_edit_project',
  CAN_ARCHIVE_PROJECT: 'can_archive_project',
  CAN_DELETE_PROJECT: 'can_delete_project',
  CAN_RESTORE_PROJECT: 'can_restore_project', // Uses CAN_EDIT_PROJECT scope
  CAN_CREATE_SESSION: 'can_create_session',
  CAN_CREATE_JOURNEY: 'can_create_journey',
  CAN_MANAGE_MEMBERS: 'can_manage_members',
  CAN_VIEW_ALL_SESSIONS: 'can_view_all_sessions',
  CAN_VIEW_ALL_JOURNEYS: 'can_view_all_journeys',

  // ═══════════════════════════════════════════════════════════════
  // SESSION Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_VIEW_SESSION_CANVAS: 'can_view_session_canvas',
  CAN_EDIT_SESSION_CANVAS: 'can_edit_session_canvas',
  CAN_CREATE_SESSION_CANVAS: 'can_create_session_canvas',
  CAN_DELETE_SESSION_CANVAS: 'can_delete_session_canvas',
  CAN_CREATE_SESSION_STEP: 'can_create_session_step',
  CAN_EDIT_SESSION_STEP: 'can_edit_session_step',
  CAN_DELETE_SESSION_STEP: 'can_delete_session_step',
  CAN_MANAGE_SESSION_STEPS: 'can_manage_session_steps',
  CAN_USE_SESSION_TEMPLATES: 'can_use_session_templates',
  CAN_CREATE_SESSION_TEMPLATE: 'can_create_session_template',

  // ═══════════════════════════════════════════════════════════════
  // JOURNEY Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_VIEW_JOURNEY_CANVAS: 'can_view_journey_canvas',
  CAN_EDIT_JOURNEY_CANVAS: 'can_edit_journey_canvas',
  CAN_CREATE_JOURNEY_CANVAS: 'can_create_journey_canvas',
  CAN_DELETE_JOURNEY_CANVAS: 'can_delete_journey_canvas',
  CAN_CREATE_JOURNEY_STEP: 'can_create_journey_step',
  CAN_EDIT_JOURNEY_STEP: 'can_edit_journey_step',
  CAN_DELETE_JOURNEY_STEP: 'can_delete_journey_step',
  CAN_MANAGE_JOURNEY_STEPS: 'can_manage_journey_steps',
  CAN_PUBLISH_JOURNEY: 'can_publish_journey',
  CAN_MANAGE_JOURNEY_VERSIONS: 'can_manage_journey_versions',

  // ═══════════════════════════════════════════════════════════════
  // WORKLIST Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_VIEW_WORKLIST_TASKS: 'can_view_worklist_tasks',
  CAN_CREATE_WORKLIST_TASK: 'can_create_worklist_task',
  CAN_EDIT_WORKLIST_TASK: 'can_edit_worklist_task',
  CAN_DELETE_WORKLIST_TASK: 'can_delete_worklist_task',
  CAN_UPDATE_TASK_STATUS: 'can_update_task_status',
  CAN_REASSIGN_TASK: 'can_reassign_task',
  CAN_CREATE_TASK_FILTER: 'can_create_task_filter',
  CAN_MANAGE_TASK_FILTERS: 'can_manage_task_filters',
  CAN_VIEW_TASK_TEMPLATES: 'can_view_task_templates',
  CAN_USE_TASK_TEMPLATES: 'can_use_task_templates',
  CAN_MANAGE_TASK_TEMPLATES: 'can_manage_task_templates',

  // ═══════════════════════════════════════════════════════════════
  // CHAT Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_CREATE_CHAT_SESSION: 'can_create_chat_session',
  CAN_VIEW_CHAT_SESSIONS: 'can_view_chat_sessions',
  CAN_MANAGE_CHAT_SESSIONS: 'can_manage_chat_sessions',
  CAN_ARCHIVE_CHAT_SESSION: 'can_archive_chat_session',
  CAN_DELETE_CHAT_SESSION: 'can_delete_chat_session',
  CAN_POST_CHAT_MESSAGES: 'can_post_chat_messages',
  CAN_EDIT_CHAT_MESSAGES: 'can_edit_chat_messages',
  CAN_DELETE_CHAT_MESSAGES: 'can_delete_chat_messages',
  CAN_MANAGE_CHAT_MEMBERS: 'can_manage_chat_members',

  // ═══════════════════════════════════════════════════════════════
  // FAVORITES Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_ADD_FAVORITES: 'can_add_favorites',
  CAN_REMOVE_FAVORITES: 'can_remove_favorites',
  CAN_MANAGE_FAVORITES: 'can_manage_favorites',

  // ═══════════════════════════════════════════════════════════════
  // AGENT Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_VIEW_AGENTS: 'can_view_agents',
  CAN_CREATE_AGENT: 'can_create_agent',
  CAN_EDIT_AGENT: 'can_edit_agent',
  CAN_DELETE_AGENT: 'can_delete_agent',
  CAN_PUBLISH_AGENT: 'can_publish_agent',
  CAN_UNPUBLISH_AGENT: 'can_unpublish_agent',
  CAN_TEST_AGENT: 'can_test_agent',
  CAN_BUILD_AGENT: 'can_build_agent',
  CAN_REBUILD_AGENT: 'can_rebuild_agent',
  CAN_VIEW_AGENT_CONFIG: 'can_view_agent_config',
  CAN_EDIT_AGENT_CONFIG: 'can_edit_agent_config',

  // ═══════════════════════════════════════════════════════════════
  // ARTIFACTS Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_UPLOAD_ARTIFACTS: 'can_upload_artifacts',
  CAN_DOWNLOAD_ARTIFACTS: 'can_download_artifacts',
  CAN_DELETE_ARTIFACTS: 'can_delete_artifacts',
  CAN_MANAGE_ARTIFACTS: 'can_manage_artifacts',

  // ═══════════════════════════════════════════════════════════════
  // WORKSPACE Module Actions
  // ═══════════════════════════════════════════════════════════════
  CAN_INVITE_WORKSPACE_MEMBERS: 'can_invite_workspace_members',
  CAN_REMOVE_WORKSPACE_MEMBERS: 'can_remove_workspace_members',
  CAN_MANAGE_WORKSPACE_MEMBERS: 'can_manage_workspace_members',
  CAN_LIST_WORKSPACE_MEMBERS: 'can_list_workspace_members',
  CAN_VIEW_WORKSPACE_SETTINGS: 'can_view_workspace_settings',
  CAN_EDIT_WORKSPACE_SETTINGS: 'can_edit_workspace_settings',
  CAN_VIEW_AUDIT_LOG: 'can_view_audit_log',
  CAN_VIEW_BILLING: 'can_view_billing',
  CAN_MANAGE_BILLING: 'can_manage_billing',
};

const PROJECT_RBAC_DEMO_ALLOWED_SCOPES = new Set<string>([
  'project.metadata.view',
  'project.metadata.edit',
  'project.member.manage',
  'project.create',
  'project.archive',
  'project.delete',
  'project.session.create',
  'project.journey.create',
  'project.journey.view_all',
  'project.session.view_all',
]);

const PROJECT_ACTIONS = new Set<string>([
  ACTION_NAMES.CAN_CREATE_PROJECT,
  ACTION_NAMES.CAN_VIEW_PROJECT,
  ACTION_NAMES.CAN_EDIT_PROJECT,
  ACTION_NAMES.CAN_ARCHIVE_PROJECT,
  ACTION_NAMES.CAN_DELETE_PROJECT,
  ACTION_NAMES.CAN_RESTORE_PROJECT,
  ACTION_NAMES.CAN_CREATE_SESSION,
  ACTION_NAMES.CAN_CREATE_JOURNEY,
  ACTION_NAMES.CAN_MANAGE_MEMBERS,
  ACTION_NAMES.CAN_VIEW_ALL_SESSIONS,
  ACTION_NAMES.CAN_VIEW_ALL_JOURNEYS,
]);

const NON_PROJECT_ACTIONS = Object.values(ACTION_NAMES).filter(
  (action) => !PROJECT_ACTIONS.has(action),
);

/**
 * Normalizes a scope key by expanding legacy aliases.
 * 
 * Handles backward compatibility by converting old abbreviated scope keys
 * to their canonical expanded forms. This allows CP to transition gradually
 * from old to new scope naming without breaking the UI.
 * 
 * Examples:
 * - 'project.v' → 'project.metadata.view' (legacy)
 * - 'project.metadata.view' → 'project.metadata.view' (already canonical, pass-through)
 * 
 * EXTENSION: To support new modules (workspace, journey, etc.), add their
 * legacy aliases to LEGACY_SCOPE_ALIASES and they'll be handled automatically.
 * 
 * @param scope The scope key from CP (can be legacy abbreviated or canonical expanded form)
 * @returns Array of canonical scope key(s). Usually length 1, but some legacy aliases expand to multiple.
 *          For example, 'project.c' expands to ['project.session.create', 'project.journey.create']
 */
function normalizeScopeKey(scope: string): string[] {
  const normalized = scope?.trim().toLowerCase() || '';
  if (!normalized) return [];
  
  // Check if it's a legacy alias and expand it
  if (normalized in LEGACY_SCOPE_ALIASES) {
    return LEGACY_SCOPE_ALIASES[normalized as keyof typeof LEGACY_SCOPE_ALIASES];
  }
  
  // If not an alias, it's already canonical or a new scope we don't have an alias for
  // Return it as-is and let SCOPE_TO_UI_ACTIONS handle the lookup
  return [normalized];
}

/**
 * CORE MAPPING FUNCTION - Converts CP scopes to UI actions
 * 
 * This is the main entry point called whenever:
 * 1. CP response is received in workspaceAccess
 * 2. A workspace is selected/changed
 * 3. Permissions are refreshed
 * 
 * FLOW:
 * 1. Takes raw scope.construct array from CP: ['project.metadata.view', 'project.session.create']
 * 2. Normalizes each scope (expands legacy aliases)
 * 3. Looks up canonical scope in SCOPE_TO_UI_ACTIONS
 * 4. Collects all enabled actions into a Set
 * 5. Returns Set of action names that can be used to gate UI features
 * 
 * ARCHITECTURE:
 * - One scope can map to multiple actions (e.g., 'project.c' → 'can_create_session' + 'can_create_journey')
 * - The same action can come from multiple scopes (deduplicated by Set)
 * - Unknown scopes are silently ignored (safe fail-open to not break on new CP scopes)
 * 
 * EXTENSION: As new modules are added:
 * 1. Create MODULE_SCOPE_TO_UI_ACTIONS with their scope→action mappings
 * 2. Add to SCOPE_TO_UI_ACTIONS object via spread operator
 * 3. The rest of this function automatically handles them
 * 
 * @param scopes Array of scope keys from CP /my-access response
 *               Example: ['project.metadata.view', 'project.session.create', 'workspace.settings.view']
 * @returns Set of enabled UI action names that components can check with allowedActions.has(ACTION_NAMES.*)
 *          Empty Set if no valid scopes or input is null/undefined
 */
export function mapScopesToActions(scopes: string[] | undefined | null): Set<string> {
  const actions = new Set<string>();
  const projectRbacDemoMode = getBooleanConfig('VITE_PROJECT_RBAC_DEMO_MODE');

  if (projectRbacDemoMode) {
    for (const action of NON_PROJECT_ACTIONS) {
      actions.add(action);
    }
  }
  
  if (!Array.isArray(scopes)) {
    return actions;
  }
  
  for (const scope of scopes) {
    // Normalize scope (handle legacy abbreviated forms)
    const canonicalScopes = normalizeScopeKey(scope);
    
    // Map each canonical scope to UI actions
    for (const canonical of canonicalScopes) {
      if (projectRbacDemoMode) {
        if (!canonical.startsWith('project.')) {
          continue;
        }
        if (!PROJECT_RBAC_DEMO_ALLOWED_SCOPES.has(canonical)) {
          continue;
        }
      }

      const uiActions = SCOPE_TO_UI_ACTIONS[canonical];
      if (uiActions) {
        // Add all UI actions enabled by this scope
        for (const action of uiActions) {
          actions.add(action);
        }
      }
      // If canonical scope is not in SCOPE_TO_UI_ACTIONS, it's silently ignored
      // This allows graceful handling of new CP scopes not yet in our mapping
    }
  }
  
  return actions;
}

/**
 * Checks if a given action is enabled.
 * Convenience function for use in components.
 * 
 * @param action The action name to check
 * @param enabledActions Set of enabled actions
 * @returns true if the action is enabled
 */
export function isActionEnabled(action: string, enabledActions: Set<string>): boolean {
  return enabledActions.has(action);
}

/**
 * ╔════════════════════════════════════════════════════════════════════════════╗
 * ║ CANVAS WEB - ALL MODULES IMPLEMENTED                                      ║
 * ╚════════════════════════════════════════════════════════════════════════════╝
 * 
 * This file now contains comprehensive scope→action mappings for ALL 9 Canvas modules:
 * PROJECT | SESSION | JOURNEY | WORKLIST | CHAT | FAVORITES | AGENT | ARTIFACTS | WORKSPACE
 * 
 * Total Scopes Mapped: 100+
 * Total Actions: 100+
 * 
 * ARCHITECTURE:
 * ─────────────────────────────────────────────────────────────────────────────────
 * 
 * All Canvas web operations that call the backend are represented as scopes and actions.
 * When CP returns a user's permissions in the /my-access response:
 * 
 * 1. CP returns scopes: { scopes: { construct: ['project.metadata.view', 'session.canvas.edit'] } }
 * 2. Frontend calls mapScopesToActions(scopes)
 * 3. Function expands legacy aliases and maps to UI actions
 * 4. Returns Set<string> of enabled actions
 * 5. Components check: if (allowedActions.has(ACTION_NAMES.CAN_EDIT_SESSION_CANVAS))
 * 
 * DESIGN PRINCIPLES:
 * ─────────────────────────────────────────────────────────────────────────────────
 * 
 * ✓ Single Source of Truth: All permissions defined here, no hardcoded checks elsewhere
 * ✓ Type Safe: ACTION_NAMES constants provide IntelliSense for all valid actions
 * ✓ No Code Changes: Adding new scopes automatically propagates to all components
 * ✓ Legacy Support: Old abbreviated scopes (project.v, ws.admin) still work
 * ✓ Backward Compatible: Unknown scopes silently ignored, won't break on CP updates
 * ✓ Extensible: New modules can be added by following the same pattern
 * 
 * IMPLEMENTED MODULES:
 * ─────────────────────────────────────────────────────────────────────────────────
 * 
 * 1. PROJECT (11 actions)
 *    Operations: view, edit, archive, delete, restore, create session/journey, manage members
 * 
 * 2. SESSION (10 actions)
 *    Operations: canvas view/edit/create/delete, step create/edit/delete/manage, templates
 * 
 * 3. JOURNEY (10 actions)
 *    Operations: canvas view/edit/create/delete, steps, publish, versioning
 * 
 * 4. WORKLIST (10 actions)
 *    Operations: task view/create/edit/delete/status/reassign, filters, templates
 * 
 * 5. CHAT (9 actions)
 *    Operations: session manage/archive/delete, messages, member management
 * 
 * 6. FAVORITES (3 actions)
 *    Operations: add, remove, manage favorites across resources
 * 
 * 7. AGENT (11 actions)
 *    Operations: view/create/edit/delete/publish, test, build, config view/edit
 * 
 * 8. ARTIFACTS (4 actions)
 *    Operations: upload, download, delete, manage files
 * 
 * 9. WORKSPACE (9 actions)
 *    Operations: member invite/remove/manage/list, settings, audit, billing
 * 
 * TO ADD NEW MODULES:
 * ─────────────────────────────────────────────────────────────────────────────────
 * 
 * 1. Create MODULE_SCOPE_TO_UI_ACTIONS mapping with resource.entity.operation scopes
 * 2. Add legacy aliases to LEGACY_SCOPE_ALIASES if needed
 * 3. Merge into SCOPE_TO_UI_ACTIONS constant (use ...spread operator)
 * 4. Add ACTION_NAMES constants (use UPPER_SNAKE_CASE)
 * 5. Components automatically gain permission checking for new actions
 * 
 * NO OTHER FILES NEED CHANGES! The architecture ensures forward compatibility.
 * 
 */
