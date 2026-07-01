/** RIAI-specific notification types extending the generic shell notification shape. */

export type RiaiNotificationType =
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
  | 'tool_completed';

/** Capitalised priority — matches backend payload values ('High' / 'Medium' / 'Low'). */
export type RiaiNotificationPriority = 'High' | 'Medium' | 'Low';

export type RiaiNotificationStatus = 'read' | 'unread';

export type RelatedObjectKind = 'project' | 'journey' | 'step' | 'task';

export type RiaiNotificationSortOption = 'newest_first' | 'oldest_first';

export const NOTIFICATIONS_PAGE_SIZE = 20;

/** Context for "Go to Task" navigation — maps to Playground deep link. */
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
  taskStatus?: 'pending' | 'in_progress' | 'completed' | 'reassigned' | 'cancelled';
}

/** Context for artifact export / download notifications. */
export interface NotificationExportContext {
  artifactId: string;
  fileName?: string;
  fileSize?: number;
  exportFormat?: 'pdf' | 'markdown' | 'json' | 'yaml' | 'csv' | 'zip' | 'ppt' | 'pptx' | 'doc' | 'docx';
  /** Storage bucket from key_details — used for canvas-backend presigned URL download. */
  bucket?: string;
  /** Object key from key_details — used for canvas-backend presigned URL download. */
  storageKey?: string;
}

export interface NotificationKeyDetail {
  label: string;
  value: string;
}

/** Full RIAI notification as stored in the shell store after mapping from backend. */
export interface RiaiNotification {
  id: string;
  type: RiaiNotificationType;
  title: string;
  description: string;
  createdAt: string | number;
  priority: RiaiNotificationPriority;
  status: RiaiNotificationStatus;
  relatedObject: {
    kind: RelatedObjectKind;
    id: string;
    name: string;
    projectName?: string;
  };
  taskContext?: NotificationTaskContext;
  exportContext?: NotificationExportContext;
  actor?: string;
  detailBody?: string;
  keyDetails?: NotificationKeyDetail[];
  projectId: string;
  icon?: string;
  raw?: Record<string, unknown>;
}

export interface RiaiNotificationsListResponse {
  items: RiaiNotification[];
  total: number;
  pageSize: number;
  nextCursor?: string;
  nextPage?: number;
}

export interface RiaiNotificationsListParams {
  search?: string;
  projectIds?: string[];
  types?: RiaiNotificationType[];
  priorities?: RiaiNotificationPriority[];
  status?: RiaiNotificationStatus;
  sortBy?: RiaiNotificationSortOption;
  pageSize?: number;
  cursor?: string;
  page?: number;
}

export interface NotificationProjectOption {
  id: string;
  name: string;
}
