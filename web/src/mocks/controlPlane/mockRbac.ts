import {
  Tower,
  TowerModule,
  ModuleFeature,
  FeatureAction,
  Role,
  RolePermission,
  AccessGroup,
  GroupRoleAssignment,
  UserAssignment,
  WorkflowItem,
} from '../../types/rbac';

// ─── Towers ──────────────────────────────────────────────────────────────────
// NOTE: Canvas was renamed to Construct. The 4 towers are:
//   EM · Construct · IH · Marketplace

export const MOCK_TOWERS: Tower[] = [
  {
    id: 'tower-em',
    code: 'EM',
    name: 'Enterprise Memory',
    description: 'Centralized document storage, AI-powered retrieval, and knowledge management for clinical and regulatory content.',
    status: 'active',
    adGroup: 'RAI-EM-Users',
  },
  {
    id: 'tower-construct',
    code: 'Construct',
    name: 'Construct',
    description: 'Journey orchestration, template management, project planning, and AI model lifecycle management for omnichannel communications.',
    status: 'active',
    adGroup: 'RAI-Construct-Users',
  },
  {
    id: 'tower-ih',
    code: 'IH',
    name: 'Intelligent Hub',
    description: 'Central AI orchestration hub providing unified model routing, agent coordination, and inference management.',
    status: 'active',
    adGroup: 'RAI-IH-Users',
  },
  {
    id: 'tower-mp',
    code: 'MP',
    name: 'Marketplace',
    description: 'AI asset marketplace for discovering, publishing, and consuming reusable agents, prompts, and model packages across the enterprise.',
    status: 'active',
    adGroup: 'RAI-MP-Users',
  },
];

// ─── Modules ─────────────────────────────────────────────────────────────────

export const MOCK_MODULES: TowerModule[] = [
  // EM
  { id: 'mod-em-docs',    towerId: 'tower-em',       name: 'Documents',        code: 'DOCS',   description: 'Document ingestion, storage, and retrieval' },
  { id: 'mod-em-dash',    towerId: 'tower-em',       name: 'Dashboard',        code: 'DASH',   description: 'EM analytics and overview dashboards' },
  { id: 'mod-em-admin',   towerId: 'tower-em',       name: 'Administration',   code: 'ADMIN',  description: 'AI model config, vector DB, and retention policies' },
  // Construct
  { id: 'mod-cn-project', towerId: 'tower-construct', name: 'Projects',        code: 'PROJ',   description: 'AI project lifecycle management — create, configure, team, context, archive' },
  { id: 'mod-cn-journey', towerId: 'tower-construct', name: 'Journey',         code: 'JRNY',   description: 'Journey canvas — phases, steps, execution, collaboration' },
  { id: 'mod-cn-agent',   towerId: 'tower-construct', name: 'Agent',           code: 'AGNT',   description: 'Agent creation, publishing, assignment to steps' },
  { id: 'mod-cn-tmpl',    towerId: 'tower-construct', name: 'Template',        code: 'TMPL',   description: 'Prompt library and reusable journey templates' },
  { id: 'mod-cn-hitl',    towerId: 'tower-construct', name: 'HITL',            code: 'HITL',   description: 'Human-in-the-loop task queue, worklist, and decisions' },
  { id: 'mod-cn-collab',  towerId: 'tower-construct', name: 'Collaboration',   code: 'COLLAB', description: 'Real-time collaborative editing and session sharing' },
  // IH
  { id: 'mod-ih-routing', towerId: 'tower-ih',       name: 'Model Routing',    code: 'ROUTE',  description: 'Intelligent model selection and routing' },
  // Marketplace
  { id: 'mod-mp-catalog', towerId: 'tower-mp',       name: 'Catalog',          code: 'CAT',    description: 'Browse and discover AI assets' },
  { id: 'mod-mp-publish', towerId: 'tower-mp',       name: 'Publishing',       code: 'PUB',    description: 'Publish and manage AI assets' },
];

// ─── Features ─────────────────────────────────────────────────────────────────

export const MOCK_FEATURES: ModuleFeature[] = [
  // EM Documents
  { id: 'feat-em-doc',      moduleId: 'mod-em-docs',    name: 'Documents',         code: 'doc' },
  // EM Dashboard
  { id: 'feat-em-dash',     moduleId: 'mod-em-dash',    name: 'Dashboard',         code: 'dashboard' },
  // EM Administration
  { id: 'feat-em-aimodel',  moduleId: 'mod-em-admin',   name: 'AI Model Config',   code: 'ai_model_config' },
  { id: 'feat-em-vdb',      moduleId: 'mod-em-admin',   name: 'Vector DB Config',  code: 'vector_db_config' },
  { id: 'feat-em-retain',   moduleId: 'mod-em-admin',   name: 'Retention Policy',  code: 'retention_policy' },
  // Construct — Projects
  { id: 'feat-cn-proj-list',    moduleId: 'mod-cn-project', name: 'Project List',        code: 'project_list' },
  { id: 'feat-cn-proj-detail',  moduleId: 'mod-cn-project', name: 'Project Detail',      code: 'project_detail' },
  { id: 'feat-cn-proj-context', moduleId: 'mod-cn-project', name: 'Project Context',     code: 'project_context' },
  { id: 'feat-cn-proj-team',    moduleId: 'mod-cn-project', name: 'Team Members',        code: 'project_team' },
  { id: 'feat-cn-proj-log',     moduleId: 'mod-cn-project', name: 'Activity Log',        code: 'project_activity_log' },
  // Construct — Journey
  { id: 'feat-cn-jrny-canvas',  moduleId: 'mod-cn-journey', name: 'Journey Canvas',      code: 'journey_canvas' },
  { id: 'feat-cn-jrny-phase',   moduleId: 'mod-cn-journey', name: 'Phase Management',    code: 'phase_management' },
  { id: 'feat-cn-jrny-step',    moduleId: 'mod-cn-journey', name: 'Step Management',     code: 'step_management' },
  { id: 'feat-cn-jrny-exec',    moduleId: 'mod-cn-journey', name: 'Journey Execution',   code: 'journey_execution' },
  // Construct — Agent
  { id: 'feat-cn-agent-list',   moduleId: 'mod-cn-agent',   name: 'Agent List',          code: 'agent_list' },
  { id: 'feat-cn-agent-build',  moduleId: 'mod-cn-agent',   name: 'Agent Builder',       code: 'agent_builder' },
  { id: 'feat-cn-agent-assign', moduleId: 'mod-cn-agent',   name: 'Agent Assignment',    code: 'agent_assignment' },
  // Construct — Template
  { id: 'feat-cn-tmpl',         moduleId: 'mod-cn-tmpl',    name: 'Prompt Library',      code: 'prompt_library' },
  // Construct — HITL
  { id: 'feat-cn-hitl-queue',   moduleId: 'mod-cn-hitl',    name: 'Worklist',            code: 'worklist' },
  { id: 'feat-cn-hitl-decision',moduleId: 'mod-cn-hitl',    name: 'HITL Decision',       code: 'hitl_decision' },
  // Construct — Collaboration
  { id: 'feat-cn-collab',       moduleId: 'mod-cn-collab',  name: 'Collaborative View',  code: 'collaborative_view' },
  // IH
  { id: 'feat-ih-routing',  moduleId: 'mod-ih-routing', name: 'Model Router',      code: 'model_router' },
  // Marketplace
  { id: 'feat-mp-catalog',  moduleId: 'mod-mp-catalog', name: 'Asset Catalog',     code: 'asset_catalog' },
  { id: 'feat-mp-publish',  moduleId: 'mod-mp-publish', name: 'Asset Publishing',  code: 'asset_publishing' },
];

// ─── Actions ─────────────────────────────────────────────────────────────────

export const MOCK_ACTIONS: FeatureAction[] = [
  // EM Documents
  { id: 'act-doc-view',     featureId: 'feat-em-doc',     name: 'View Document',             code: 'view_document' },
  { id: 'act-doc-upload',   featureId: 'feat-em-doc',     name: 'Upload Document',           code: 'upload_document' },
  { id: 'act-doc-download', featureId: 'feat-em-doc',     name: 'Download Document',         code: 'download_document' },
  { id: 'act-doc-delete',   featureId: 'feat-em-doc',     name: 'Delete Document',           code: 'delete_document' },
  { id: 'act-doc-metadata', featureId: 'feat-em-doc',     name: 'Manage Metadata',           code: 'manage_metadata' },
  // EM Dashboard
  { id: 'act-dash-view',    featureId: 'feat-em-dash',    name: 'View Dashboard',            code: 'view_dashboard' },
  // EM AI Model Config
  { id: 'act-aimodel-view', featureId: 'feat-em-aimodel', name: 'View AI Model Config',      code: 'view_ai_model_config' },
  { id: 'act-aimodel-cfg',  featureId: 'feat-em-aimodel', name: 'Configure AI Model',        code: 'configure_ai_model' },
  // EM Vector DB Config
  { id: 'act-vdb-view',     featureId: 'feat-em-vdb',     name: 'View Vector DB Config',     code: 'view_vector_db_config' },
  { id: 'act-vdb-cfg',      featureId: 'feat-em-vdb',     name: 'Configure Vector DB',       code: 'configure_vector_db' },
  // EM Retention Policy
  { id: 'act-retain-view',  featureId: 'feat-em-retain',  name: 'View Retention Policy',     code: 'view_retention_policy' },
  { id: 'act-retain-cfg',   featureId: 'feat-em-retain',  name: 'Configure Retention Policy', code: 'configure_retention_policy' },
  // Construct — Project List
  { id: 'act-proj-view-list',    featureId: 'feat-cn-proj-list',    name: 'View Projects',           code: 'view_projects' },
  { id: 'act-proj-create',       featureId: 'feat-cn-proj-list',    name: 'Create Project',          code: 'create_project' },
  { id: 'act-proj-search',       featureId: 'feat-cn-proj-list',    name: 'Search Projects',         code: 'search_projects' },
  { id: 'act-proj-filter',       featureId: 'feat-cn-proj-list',    name: 'Filter Projects',         code: 'filter_projects' },
  // Construct — Project Detail
  { id: 'act-proj-view',         featureId: 'feat-cn-proj-detail',  name: 'View Project Detail',     code: 'view_project_detail' },
  { id: 'act-proj-edit',         featureId: 'feat-cn-proj-detail',  name: 'Edit Project',            code: 'edit_project' },
  { id: 'act-proj-archive',      featureId: 'feat-cn-proj-detail',  name: 'Archive Project',         code: 'archive_project' },
  { id: 'act-proj-restore',      featureId: 'feat-cn-proj-detail',  name: 'Restore Project',         code: 'restore_project' },
  { id: 'act-proj-favorite',     featureId: 'feat-cn-proj-detail',  name: 'Favourite Project',       code: 'favourite_project' },
  // Construct — Project Context
  { id: 'act-ctx-view',          featureId: 'feat-cn-proj-context', name: 'View Context',            code: 'view_context' },
  { id: 'act-ctx-add',           featureId: 'feat-cn-proj-context', name: 'Add Context',             code: 'add_context' },
  { id: 'act-ctx-edit',          featureId: 'feat-cn-proj-context', name: 'Edit Context',            code: 'edit_context' },
  { id: 'act-ctx-upload',        featureId: 'feat-cn-proj-context', name: 'Upload Context File',     code: 'upload_context_file' },
  { id: 'act-ctx-delete',        featureId: 'feat-cn-proj-context', name: 'Delete Context',          code: 'delete_context' },
  // Construct — Team Members
  { id: 'act-team-view',         featureId: 'feat-cn-proj-team',    name: 'View Team Members',       code: 'view_team_members' },
  { id: 'act-team-add',          featureId: 'feat-cn-proj-team',    name: 'Add Team Member',         code: 'add_team_member' },
  { id: 'act-team-remove',       featureId: 'feat-cn-proj-team',    name: 'Remove Team Member',      code: 'remove_team_member' },
  { id: 'act-team-role',         featureId: 'feat-cn-proj-team',    name: 'Change Member Role',      code: 'change_member_role' },
  // Construct — Activity Log
  { id: 'act-log-view',          featureId: 'feat-cn-proj-log',     name: 'View Activity Log',       code: 'view_activity_log' },
  { id: 'act-log-filter',        featureId: 'feat-cn-proj-log',     name: 'Filter Activity Log',     code: 'filter_activity_log' },
  // Construct — Journey Canvas
  { id: 'act-jrny-view',         featureId: 'feat-cn-jrny-canvas',  name: 'View Journey',            code: 'view_journey' },
  { id: 'act-jrny-create',       featureId: 'feat-cn-jrny-canvas',  name: 'Create Journey Session',  code: 'create_journey' },
  { id: 'act-jrny-rename',       featureId: 'feat-cn-jrny-canvas',  name: 'Rename Journey Session',  code: 'rename_journey' },
  { id: 'act-jrny-delete',       featureId: 'feat-cn-jrny-canvas',  name: 'Delete Journey Session',  code: 'delete_journey' },
  { id: 'act-jrny-save',         featureId: 'feat-cn-jrny-canvas',  name: 'Save Journey',            code: 'save_journey' },
  // Construct — Phase Management
  { id: 'act-phase-add',         featureId: 'feat-cn-jrny-phase',   name: 'Add Phase',               code: 'add_phase' },
  { id: 'act-phase-rename',      featureId: 'feat-cn-jrny-phase',   name: 'Rename Phase',            code: 'rename_phase' },
  { id: 'act-phase-delete',      featureId: 'feat-cn-jrny-phase',   name: 'Delete Phase',            code: 'delete_phase' },
  { id: 'act-phase-reorder',     featureId: 'feat-cn-jrny-phase',   name: 'Reorder Phase',           code: 'reorder_phase' },
  // Construct — Step Management
  { id: 'act-step-add',          featureId: 'feat-cn-jrny-step',    name: 'Add Step',                code: 'add_step' },
  { id: 'act-step-configure',    featureId: 'feat-cn-jrny-step',    name: 'Configure Step',          code: 'configure_step' },
  { id: 'act-step-assign',       featureId: 'feat-cn-jrny-step',    name: 'Assign Members to Step',  code: 'assign_members_to_step' },
  { id: 'act-step-delete',       featureId: 'feat-cn-jrny-step',    name: 'Delete Step',             code: 'delete_step' },
  { id: 'act-step-move',         featureId: 'feat-cn-jrny-step',    name: 'Move Step',               code: 'move_step' },
  // Construct — Journey Execution
  { id: 'act-exec-run',          featureId: 'feat-cn-jrny-exec',    name: 'Run Journey',             code: 'run_journey' },
  { id: 'act-exec-approve',      featureId: 'feat-cn-jrny-exec',    name: 'Approve Journey Plan',    code: 'approve_journey_plan' },
  { id: 'act-exec-deliverables', featureId: 'feat-cn-jrny-exec',    name: 'View Deliverables',       code: 'view_deliverables' },
  { id: 'act-exec-rerun',        featureId: 'feat-cn-jrny-exec',    name: 'Re-run Journey',          code: 'rerun_journey' },
  // Construct — Agent List
  { id: 'act-agent-view',        featureId: 'feat-cn-agent-list',   name: 'View Agents',             code: 'view_agents' },
  { id: 'act-agent-search',      featureId: 'feat-cn-agent-list',   name: 'Search Agents',           code: 'search_agents' },
  { id: 'act-agent-delete',      featureId: 'feat-cn-agent-list',   name: 'Delete Agent',            code: 'delete_agent' },
  // Construct — Agent Builder
  { id: 'act-agent-create',      featureId: 'feat-cn-agent-build',  name: 'Create Agent',            code: 'create_agent' },
  { id: 'act-agent-publish',     featureId: 'feat-cn-agent-build',  name: 'Publish Agent',           code: 'publish_agent' },
  { id: 'act-agent-rebuild',     featureId: 'feat-cn-agent-build',  name: 'Rebuild Agent',           code: 'rebuild_agent' },
  { id: 'act-agent-update',      featureId: 'feat-cn-agent-build',  name: 'Update Agent',            code: 'update_agent' },
  // Construct — Agent Assignment
  { id: 'act-agent-assign',      featureId: 'feat-cn-agent-assign', name: 'Assign Agent to Step',    code: 'assign_agent_to_step' },
  { id: 'act-agent-view-cfg',    featureId: 'feat-cn-agent-assign', name: 'View Agent Configuration',code: 'view_agent_configuration' },
  // Construct — Template / Prompt Library
  { id: 'act-tmpl-view',         featureId: 'feat-cn-tmpl',         name: 'View Prompt Library',     code: 'view_prompt_library' },
  { id: 'act-tmpl-use',          featureId: 'feat-cn-tmpl',         name: 'Use Prompt Template',     code: 'use_prompt_template' },
  { id: 'act-tmpl-filter',       featureId: 'feat-cn-tmpl',         name: 'Filter Prompt Library',   code: 'filter_prompt_library' },
  // Construct — Worklist
  { id: 'act-wl-view',           featureId: 'feat-cn-hitl-queue',   name: 'View Worklist',           code: 'view_worklist' },
  { id: 'act-wl-search',         featureId: 'feat-cn-hitl-queue',   name: 'Search Worklist',         code: 'search_worklist' },
  { id: 'act-wl-filter',         featureId: 'feat-cn-hitl-queue',   name: 'Filter Worklist',         code: 'filter_worklist' },
  { id: 'act-wl-complete',       featureId: 'feat-cn-hitl-queue',   name: 'Complete Task',           code: 'complete_task' },
  { id: 'act-wl-open',           featureId: 'feat-cn-hitl-queue',   name: 'Open Task in Journey',    code: 'open_task_in_journey' },
  // Construct — HITL Decision
  { id: 'act-hitl-view',         featureId: 'feat-cn-hitl-decision',name: 'View HITL Request',       code: 'view_hitl_request' },
  { id: 'act-hitl-decide',       featureId: 'feat-cn-hitl-decision',name: 'Make HITL Decision',      code: 'make_hitl_decision' },
  // Construct — Collaboration
  { id: 'act-collab-view',       featureId: 'feat-cn-collab',       name: 'View Collaborative Mode', code: 'view_collab_mode' },
  { id: 'act-collab-share',      featureId: 'feat-cn-collab',       name: 'Share Journey',           code: 'share_journey' },
  // IH
  { id: 'act-route-view',   featureId: 'feat-ih-routing', name: 'View Router Config',        code: 'view_router_config' },
  { id: 'act-route-cfg',    featureId: 'feat-ih-routing', name: 'Configure Router',          code: 'configure_router' },
  // Marketplace Catalog
  { id: 'act-mp-browse',    featureId: 'feat-mp-catalog', name: 'Browse Catalog',            code: 'browse_catalog' },
  { id: 'act-mp-install',   featureId: 'feat-mp-catalog', name: 'Install Asset',             code: 'install_asset' },
  // Marketplace Publishing
  { id: 'act-mp-publish',   featureId: 'feat-mp-publish', name: 'Publish Asset',             code: 'publish_asset' },
  { id: 'act-mp-unpublish', featureId: 'feat-mp-publish', name: 'Unpublish Asset',           code: 'unpublish_asset' },
  { id: 'act-mp-review',    featureId: 'feat-mp-publish', name: 'Review Asset Submission',   code: 'review_asset' },
];

// ─── Roles ───────────────────────────────────────────────────────────────────

export const MOCK_ROLES: Role[] = [
  // EM
  { id: 'role-em-viewer',   towerId: 'tower-em',       name: 'EM Viewer',              description: 'Read-only access to EM documents and dashboard.',                status: 'published', version: 3, createdBy: 'a.patel@takeda.com',  createdAt: '2025-01-15T09:00:00Z' },
  { id: 'role-em-uploader', towerId: 'tower-em',       name: 'EM Uploader',            description: 'Can view, upload, and download documents.',                       status: 'published', version: 2, createdBy: 'a.patel@takeda.com',  createdAt: '2025-01-20T11:00:00Z' },
  { id: 'role-em-manager',  towerId: 'tower-em',       name: 'EM Manager',             description: 'Full document management including delete and metadata.',          status: 'approved',  version: 1, createdBy: 'j.kim@takeda.com',    createdAt: '2025-03-01T14:00:00Z' },
  { id: 'role-em-auditor',  towerId: 'tower-em',       name: 'EM Auditor',             description: 'View-only across all EM modules for compliance auditing.',         status: 'review',    version: 1, createdBy: 's.jones@takeda.com',  createdAt: '2025-04-10T08:30:00Z' },
  // Construct
  { id: 'role-cn-viewer',   towerId: 'tower-construct', name: 'Construct Viewer',      description: 'Read-only access to journeys, templates, and projects.',          status: 'published', version: 2, createdBy: 'l.garcia@takeda.com', createdAt: '2025-02-05T10:00:00Z' },
  { id: 'role-cn-creator',  towerId: 'tower-construct', name: 'Construct Creator',     description: 'Create and edit journeys, templates, and projects.',               status: 'published', version: 4, createdBy: 'l.garcia@takeda.com', createdAt: '2025-02-10T10:00:00Z' },
  { id: 'role-cn-publisher', towerId: 'tower-construct', name: 'Construct Publisher',  description: 'Full Construct access including template publishing.',              status: 'draft',     version: 1, createdBy: 'm.brown@takeda.com',  createdAt: '2025-05-20T16:00:00Z' },
  { id: 'role-cn-engineer', towerId: 'tower-construct', name: 'Construct Engineer',    description: 'Create and run projects and experiments.',                          status: 'approved',  version: 2, createdBy: 'r.white@takeda.com',  createdAt: '2025-03-15T12:00:00Z' },
  // IH
  { id: 'role-ih-viewer',   towerId: 'tower-ih',       name: 'IH Viewer',              description: 'View model routing configuration.',                                status: 'published', version: 1, createdBy: 'a.patel@takeda.com',  createdAt: '2025-02-01T09:00:00Z' },
  { id: 'role-ih-admin',    towerId: 'tower-ih',       name: 'IH Admin',               description: 'Configure model routing and agent orchestration.',                  status: 'published', version: 1, createdBy: 'j.kim@takeda.com',    createdAt: '2025-02-15T10:00:00Z' },
  // Marketplace
  { id: 'role-mp-consumer', towerId: 'tower-mp',       name: 'MP Consumer',            description: 'Browse and install assets from the marketplace.',                  status: 'published', version: 1, createdBy: 'a.patel@takeda.com',  createdAt: '2025-06-01T09:00:00Z' },
  { id: 'role-mp-publisher', towerId: 'tower-mp',      name: 'MP Publisher',           description: 'Publish and manage AI assets in the marketplace.',                  status: 'published', version: 1, createdBy: 'j.kim@takeda.com',    createdAt: '2025-06-05T10:00:00Z' },
  { id: 'role-mp-reviewer', towerId: 'tower-mp',       name: 'MP Reviewer',            description: 'Review and approve asset submissions before publishing.',           status: 'review',    version: 1, createdBy: 'm.brown@takeda.com',  createdAt: '2025-06-10T11:00:00Z' },
];

// ─── Role Permissions ─────────────────────────────────────────────────────────

export const MOCK_ROLE_PERMISSIONS: RolePermission[] = [
  // EM Viewer
  { roleId: 'role-em-viewer',   actionId: 'act-doc-view',     effect: 'allow' },
  { roleId: 'role-em-viewer',   actionId: 'act-dash-view',    effect: 'allow' },
  // EM Uploader
  { roleId: 'role-em-uploader', actionId: 'act-doc-view',     effect: 'allow' },
  { roleId: 'role-em-uploader', actionId: 'act-doc-upload',   effect: 'allow' },
  { roleId: 'role-em-uploader', actionId: 'act-doc-download', effect: 'allow' },
  { roleId: 'role-em-uploader', actionId: 'act-dash-view',    effect: 'allow' },
  { roleId: 'role-em-uploader', actionId: 'act-doc-delete',   effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-doc-metadata', effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-aimodel-view', effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-aimodel-cfg',  effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-vdb-view',     effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-vdb-cfg',      effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-retain-view',  effect: 'deny' },
  { roleId: 'role-em-uploader', actionId: 'act-retain-cfg',   effect: 'deny' },
  // EM Manager
  { roleId: 'role-em-manager',  actionId: 'act-doc-view',     effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-doc-upload',   effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-doc-download', effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-doc-delete',   effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-doc-metadata', effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-dash-view',    effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-aimodel-view', effect: 'allow' },
  { roleId: 'role-em-manager',  actionId: 'act-aimodel-cfg',  effect: 'allow' },
  // Construct Creator
  { roleId: 'role-cn-creator',  actionId: 'act-jrny-view',    effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-jrny-create',  effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-jrny-edit',    effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-tmpl-view',    effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-tmpl-create',  effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-proj-view',    effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-proj-create',  effect: 'allow' },
  { roleId: 'role-cn-creator',  actionId: 'act-jrny-delete',  effect: 'deny' },
  { roleId: 'role-cn-creator',  actionId: 'act-tmpl-publish', effect: 'deny' },
  // Construct Viewer
  { roleId: 'role-cn-viewer',   actionId: 'act-jrny-view',    effect: 'allow' },
  { roleId: 'role-cn-viewer',   actionId: 'act-tmpl-view',    effect: 'allow' },
  { roleId: 'role-cn-viewer',   actionId: 'act-proj-view',    effect: 'allow' },
  { roleId: 'role-cn-viewer',   actionId: 'act-exp-view',     effect: 'allow' },
  // Construct Publisher
  { roleId: 'role-cn-publisher', actionId: 'act-jrny-view',   effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-jrny-create', effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-jrny-edit',   effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-jrny-delete', effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-tmpl-view',   effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-tmpl-create', effect: 'allow' },
  { roleId: 'role-cn-publisher', actionId: 'act-tmpl-publish', effect: 'allow' },
  // Construct Engineer
  { roleId: 'role-cn-engineer', actionId: 'act-proj-view',    effect: 'allow' },
  { roleId: 'role-cn-engineer', actionId: 'act-proj-create',  effect: 'allow' },
  { roleId: 'role-cn-engineer', actionId: 'act-exp-view',     effect: 'allow' },
  { roleId: 'role-cn-engineer', actionId: 'act-exp-run',      effect: 'allow' },
  // IH Viewer
  { roleId: 'role-ih-viewer',   actionId: 'act-route-view',   effect: 'allow' },
  // IH Admin
  { roleId: 'role-ih-admin',    actionId: 'act-route-view',   effect: 'allow' },
  { roleId: 'role-ih-admin',    actionId: 'act-route-cfg',    effect: 'allow' },
  // MP Consumer
  { roleId: 'role-mp-consumer', actionId: 'act-mp-browse',    effect: 'allow' },
  { roleId: 'role-mp-consumer', actionId: 'act-mp-install',   effect: 'allow' },
  // MP Publisher
  { roleId: 'role-mp-publisher', actionId: 'act-mp-browse',   effect: 'allow' },
  { roleId: 'role-mp-publisher', actionId: 'act-mp-install',  effect: 'allow' },
  { roleId: 'role-mp-publisher', actionId: 'act-mp-publish',  effect: 'allow' },
  { roleId: 'role-mp-publisher', actionId: 'act-mp-unpublish', effect: 'allow' },
  // MP Reviewer
  { roleId: 'role-mp-reviewer', actionId: 'act-mp-browse',    effect: 'allow' },
  { roleId: 'role-mp-reviewer', actionId: 'act-mp-review',    effect: 'allow' },
];

// ─── Access Groups (multi-role) ───────────────────────────────────────────────
// Each group is scoped to one Tower. roleIds lists all assigned roles —
// all must belong to the same tower. Effective permissions = union of all role permissions.

export const MOCK_ACCESS_GROUPS: AccessGroup[] = [
  {
    id: 'grp-em-upload',
    towerId: 'tower-em',
    name: 'EM Upload Team',
    description: 'Team responsible for uploading clinical trial documents.',
    roleIds: ['role-em-uploader'],
    roleNames: ['EM Uploader'],
    memberCount: 12,
    status: 'published',
  },
  {
    id: 'grp-em-dash',
    towerId: 'tower-em',
    name: 'EM Dashboard Team',
    description: 'Stakeholders with read-only dashboard access.',
    roleIds: ['role-em-viewer'],
    roleNames: ['EM Viewer'],
    memberCount: 8,
    status: 'published',
  },
  {
    id: 'grp-em-admin',
    towerId: 'tower-em',
    name: 'EM Admin Team',
    description: 'Platform administrators with full EM access.',
    roleIds: ['role-em-manager'],
    roleNames: ['EM Manager'],
    memberCount: 5,
    status: 'approved',
  },
  {
    id: 'grp-em-ops',
    towerId: 'tower-em',
    name: 'EM Operations Team',
    description: 'Cross-functional operations team with document upload, dashboard, and metadata management capabilities.',
    roleIds: ['role-em-uploader', 'role-em-viewer', 'role-em-manager'],
    roleNames: ['EM Uploader', 'EM Viewer', 'EM Manager'],
    memberCount: 7,
    status: 'published',
  },
  {
    id: 'grp-cn-po',
    towerId: 'tower-construct',
    name: 'Construct PO Team',
    description: 'Product owners managing journeys, templates, and publishing workflows.',
    roleIds: ['role-cn-creator', 'role-cn-viewer'],
    roleNames: ['Construct Creator', 'Construct Viewer'],
    memberCount: 6,
    status: 'published',
  },
  {
    id: 'grp-cn-eng',
    towerId: 'tower-construct',
    name: 'Construct Engineers',
    description: 'ML engineers running model experiments and projects.',
    roleIds: ['role-cn-engineer'],
    roleNames: ['Construct Engineer'],
    memberCount: 9,
    status: 'review',
  },
  {
    id: 'grp-ih-ops',
    towerId: 'tower-ih',
    name: 'IH Operations',
    description: 'Operations team managing intelligent hub routing and agent configuration.',
    roleIds: ['role-ih-admin'],
    roleNames: ['IH Admin'],
    memberCount: 4,
    status: 'published',
  },
  {
    id: 'grp-mp-contributors',
    towerId: 'tower-mp',
    name: 'MP Contributors',
    description: 'Teams that build and publish AI assets to the marketplace.',
    roleIds: ['role-mp-publisher', 'role-mp-consumer'],
    roleNames: ['MP Publisher', 'MP Consumer'],
    memberCount: 11,
    status: 'published',
  },
  {
    id: 'grp-mp-reviewers',
    towerId: 'tower-mp',
    name: 'MP Review Board',
    description: 'Asset quality reviewers who approve submissions before publishing.',
    roleIds: ['role-mp-reviewer'],
    roleNames: ['MP Reviewer'],
    memberCount: 3,
    status: 'review',
  },
];

// ─── Group → Role assignments (mirrors DB group_roles join table) ─────────────
// Derived from MOCK_ACCESS_GROUPS — the canonical many-to-many record.

export const MOCK_GROUP_ROLE_ASSIGNMENTS: GroupRoleAssignment[] = MOCK_ACCESS_GROUPS.flatMap((g) =>
  g.roleIds.map((roleId) => ({ groupId: g.id, roleId }))
);

// ─── User Assignments ─────────────────────────────────────────────────────────

export const MOCK_USER_ASSIGNMENTS: UserAssignment[] = [
  {
    userId: 'user-001',
    userName: 'John Smith',
    email: 'j.smith@takeda.com',
    adGroups: ['RAI-EM-Users', 'RAI-Construct-Users'],
    assignedGroups: [
      { groupId: 'grp-em-upload', groupName: 'EM Upload Team',    towerId: 'tower-em',       towerCode: 'EM' },
      { groupId: 'grp-em-dash',   groupName: 'EM Dashboard Team', towerId: 'tower-em',       towerCode: 'EM' },
      { groupId: 'grp-cn-po',     groupName: 'Construct PO Team', towerId: 'tower-construct', towerCode: 'Construct' },
    ],
  },
  {
    userId: 'user-002',
    userName: 'Mary Johnson',
    email: 'm.johnson@takeda.com',
    adGroups: ['RAI-EM-Users'],
    assignedGroups: [
      { groupId: 'grp-em-admin', groupName: 'EM Admin Team', towerId: 'tower-em', towerCode: 'EM' },
    ],
  },
  {
    userId: 'user-003',
    userName: 'Alex Chen',
    email: 'a.chen@takeda.com',
    adGroups: ['RAI-Construct-Users', 'RAI-MP-Users'],
    assignedGroups: [
      { groupId: 'grp-cn-po',          groupName: 'Construct PO Team', towerId: 'tower-construct', towerCode: 'Construct' },
      { groupId: 'grp-mp-contributors', groupName: 'MP Contributors',   towerId: 'tower-mp',        towerCode: 'MP' },
    ],
  },
  {
    userId: 'user-004',
    userName: 'Sarah Williams',
    email: 's.williams@takeda.com',
    adGroups: ['RAI-EM-Users', 'RAI-Construct-Users'],
    assignedGroups: [
      { groupId: 'grp-em-upload', groupName: 'EM Upload Team',     towerId: 'tower-em',       towerCode: 'EM' },
      { groupId: 'grp-cn-eng',    groupName: 'Construct Engineers', towerId: 'tower-construct', towerCode: 'Construct' },
    ],
  },
  {
    userId: 'user-005',
    userName: 'Raj Patel',
    email: 'r.patel@takeda.com',
    adGroups: ['RAI-IH-Users', 'RAI-MP-Users'],
    assignedGroups: [
      { groupId: 'grp-ih-ops',      groupName: 'IH Operations', towerId: 'tower-ih', towerCode: 'IH' },
      { groupId: 'grp-mp-reviewers', groupName: 'MP Review Board', towerId: 'tower-mp', towerCode: 'MP' },
    ],
  },
];

// ─── Workflow Items ────────────────────────────────────────────────────────────

export const MOCK_WORKFLOW_ITEMS: WorkflowItem[] = [
  {
    id: 'wf-001',
    entityType: 'role',
    entityId: 'role-em-auditor',
    entityName: 'EM Auditor',
    status: 'review',
    submittedBy: 's.jones@takeda.com',
    submittedAt: '2025-04-10T08:30:00Z',
    reviewedBy: 'j.kim@takeda.com',
    changesSummary: 'New role granting view-only access across all EM modules for compliance auditing.',
  },
  {
    id: 'wf-002',
    entityType: 'role',
    entityId: 'role-cn-publisher',
    entityName: 'Construct Publisher',
    status: 'draft',
    submittedBy: 'm.brown@takeda.com',
    submittedAt: '2025-05-20T16:00:00Z',
    changesSummary: 'New role allowing full Construct access including template publishing capabilities.',
  },
  {
    id: 'wf-003',
    entityType: 'group',
    entityId: 'grp-em-admin',
    entityName: 'EM Admin Team',
    status: 'approved',
    submittedBy: 'a.patel@takeda.com',
    submittedAt: '2025-03-10T11:00:00Z',
    reviewedBy: 'j.kim@takeda.com',
    approvedBy: 'c.director@takeda.com',
    changesSummary: 'Updated group membership — added 2 new platform administrators.',
  },
  {
    id: 'wf-004',
    entityType: 'group',
    entityId: 'grp-cn-eng',
    entityName: 'Construct Engineers',
    status: 'review',
    submittedBy: 'r.white@takeda.com',
    submittedAt: '2025-05-28T09:15:00Z',
    reviewedBy: 'j.kim@takeda.com',
    changesSummary: 'New group for ML engineers assigned to Construct Engineer role.',
  },
  {
    id: 'wf-005',
    entityType: 'role',
    entityId: 'role-em-uploader',
    entityName: 'EM Uploader',
    status: 'published',
    submittedBy: 'a.patel@takeda.com',
    submittedAt: '2025-01-20T11:00:00Z',
    reviewedBy: 'j.kim@takeda.com',
    approvedBy: 'c.director@takeda.com',
    publishedAt: '2025-01-25T14:00:00Z',
    changesSummary: 'Version 2 — added Download Document permission, clarified deny list for admin actions.',
  },
  {
    id: 'wf-006',
    entityType: 'user_assignment',
    entityId: 'user-004',
    entityName: 'Sarah Williams',
    status: 'approved',
    submittedBy: 'a.patel@takeda.com',
    submittedAt: '2025-04-01T10:00:00Z',
    reviewedBy: 'j.kim@takeda.com',
    approvedBy: 'c.director@takeda.com',
    changesSummary: 'Assigned Sarah Williams to EM Upload Team and Construct Engineers group.',
  },
  {
    id: 'wf-007',
    entityType: 'role',
    entityId: 'role-mp-reviewer',
    entityName: 'MP Reviewer',
    status: 'review',
    submittedBy: 'm.brown@takeda.com',
    submittedAt: '2025-06-10T11:00:00Z',
    reviewedBy: 'j.kim@takeda.com',
    changesSummary: 'New Marketplace role for asset quality reviewers.',
  },
  {
    id: 'wf-008',
    entityType: 'group',
    entityId: 'grp-mp-reviewers',
    entityName: 'MP Review Board',
    status: 'review',
    submittedBy: 'a.patel@takeda.com',
    submittedAt: '2025-06-12T14:00:00Z',
    changesSummary: 'New review board group for Marketplace asset approval process.',
  },
];
