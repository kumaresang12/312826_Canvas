/**
 * Notification types and API response structure for the Notification Center.
 * Use this shape when integrating with the backend notification service.
 */

/** Supported notification types (initial scope) */
export type NotificationType =
  | 'task_assigned'
  | 'task_unassigned'
  | 'human_in_the_loop_review'
  | 'step_failed_or_blocked'
  | 'journey_blocked'
  | 'project_on_hold'
  | 'project_completed'
  | 'project_cancelled'
  | 'step_waiting_for_input'
  | 'step_on_hold'
  | 'step_resumed'
  | 'phase_review_complete'
  | 'resource_conflict'
  | 'delivery_blocker'
  | 'mention_or_collaboration'
  | 'collaboration_invited'
  | 'tool_completed'
  | 'genwizard_step_output_received'
  | 'template_approval_requested'
  | 'template_submitted'
  | 'template_submission_failed'
  | 'template_approved'
  | 'template_rejected'
  | 'template_disabled'
  | 'template_removal_requested'
  | 'template_removal_submitted'
  | 'template_removal_denied'
  | 'template_reenabled';

/** Priority for display and sorting */
export type NotificationPriority = 'High' | 'Medium' | 'Low';

/** Read/unread state */
export type NotificationStatus = 'read' | 'unread';

/** Related entity level */
export type RelatedObjectKind = 'project' | 'journey' | 'step' | 'task';

/** Context for "Go to Task" navigation */
export interface NotificationTaskContext {
  projectId: string;
  chatId?: string;
  projectName?: string;
  journeyId?: string;
  journeyName?: string;
  phaseId?: string;
  phaseName?: string;
  stepId?: string;
  stepName?: string;
  taskId?: string;
  /** If task is completed or reassigned, backend can set this so UI shows status instead of action */
  taskStatus?: 'pending' | 'in_progress' | 'completed' | 'reassigned' | 'cancelled';
}

/** Context for document/artifact export and download */
export interface NotificationExportContext {
  artifactId: string;
  fileName?: string;
  fileSize?: number;
  exportFormat?: 'pdf' | 'markdown' | 'json' | 'yaml' | 'csv' | 'zip' | 'ppt' | 'pptx' | 'doc' | 'docx';
  /** Storage bucket from notification key_details — used for canvas-backend presigned URL download */
  bucket?: string;
  /** Object key from notification key_details — used for canvas-backend presigned URL download */
  storageKey?: string;
}

export interface NotificationKeyDetail {
  label: string;
  value: string;
}

/**
 * Single notification item as returned by the API / stored in state.
 * Notifications are scoped to projects the user has access to.
 */
export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  /** Brief description, max 2 lines in UI */
  description: string;
  /** ISO 8601 or Unix ms; used for ordering and relative time display */
  createdAt: string | number;
  /** Priority for badge and sort */
  priority: NotificationPriority;
  status: NotificationStatus;
  /** Related project/journey/step for display and filtering */
  relatedObject: {
    kind: RelatedObjectKind;
    id: string;
    name: string;
    /** Optional parent names for breadcrumb e.g. "Acme Org" */
    projectName?: string;
  };
  /** Present for task-related notifications; enables "Go to Task" and context restore */
  taskContext?: NotificationTaskContext;
  /** Present for document/artifact export notifications; enables "Download Now" and export workflow */
  exportContext?: NotificationExportContext;
  /** Optional actor (e.g. "Sarah Chen") for display */
  actor?: string;
  /** Extended detail text from backend event payload. */
  detailBody?: string;
  /** Structured key-value details for rich event context. */
  keyDetails?: NotificationKeyDetail[];
  /** Optional metadata for filtering (e.g. projectId for filter by project) */
  projectId: string;
  /** Icon key from API for display (e.g. "task", "people", "clock", "alert"). Frontend maps key to icon component. */
  icon?: string;
  /** Present for template-related notifications; enables "View Template" action */
  templateContext?: {
    templateId: string;
    templateName?: string;
  };
  /** Full backend payload passed through untouched for UI screens that need raw fields. */
  raw?: Record<string, unknown>;
}

/**
 * API response for listing notifications (paginated).
 * Backend should only return notifications for projects the user has access to.
 * If user loses access to a project, those notifications should be excluded.
 */
export interface NotificationsListResponse {
  items: Notification[];
  /** Total count matching current filters (for pagination) */
  total: number;
  /** Page size used */
  pageSize: number;
  /** Cursor or page number for next page; absent if no more */
  nextCursor?: string;
  nextPage?: number;
}

/**
 * Request params for fetching notifications (filter, sort, pagination).
 */
export interface NotificationsListParams {
  /** Search in title/description */
  search?: string;
  /** Filter by project IDs (user's accessible projects) */
  projectIds?: string[];
  /** Filter by notification type */
  types?: NotificationType[];
  /** Filter by priority (UI may label as "Type": High / Medium / Low) */
  priorities?: NotificationPriority[];
  /** Filter by status */
  status?: NotificationStatus;
  sortBy?: NotificationSortOption;
  pageSize?: number;
  cursor?: string;
  page?: number;
}

/** Sort options shown in UI; only Newest First and Oldest First per design. */
export type NotificationSortOption = 'newest_first' | 'oldest_first';

/** Default page size for notification list requests. */
export const NOTIFICATIONS_PAGE_SIZE = 20;
