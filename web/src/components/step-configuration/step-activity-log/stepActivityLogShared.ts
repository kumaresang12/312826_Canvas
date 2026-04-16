import type { ActivityLogFilterCategory } from '../../project-configuration/ProjectActivityLogHeader';

export interface StepActivityLogEntry {
  id: string;
  message: string;
  timestamp: string;
  username: string | null;
  category: ActivityLogFilterCategory;
  activityType: StepActivityType;
  eventType: string;
  resourceType: string;
}

export interface StepActivityLogGroup {
  category: ActivityLogFilterCategory;
  entries: StepActivityLogEntry[];
}

export type StepActivityUser = {
  username: string;
  active: boolean;
};

export type StepActivityType = 'Execution' | 'Configuration';

export const STEP_ACTIVITY_TYPE_OPTIONS: Array<{ value: StepActivityType; label: string }> = [
  { value: 'Execution', label: 'Execution' },
  { value: 'Configuration', label: 'Configuration' },
];

export const ALL_FILTER_CATEGORIES: ActivityLogFilterCategory[] = [
  'General',
  'Context',
  'Team Members',
  'Chat Sessions',
  'Policies',
];

export const MOCK_USERS: StepActivityUser[] = [
  { username: 'David Kirubakaran', active: true },
  { username: 'Nisha Patel', active: true },
  { username: 'Marcus Lim', active: false },
  { username: 'Ariana Gomez', active: true },
];

export const MOCK_ACTIVITIES: StepActivityLogEntry[] = [
  {
    id: 'step-activity-1',
    message: 'Execution checklist updated for stakeholder review.',
    timestamp: '2026-04-16T09:35:00.000Z',
    username: 'David Kirubakaran',
    category: 'General',
    activityType: 'Execution',
    eventType: 'step_updated',
    resourceType: 'step',
  },
  {
    id: 'step-activity-2',
    message: 'Source attachment for pricing assumptions was replaced.',
    timestamp: '2026-04-16T08:10:00.000Z',
    username: 'Nisha Patel',
    category: 'Context',
    activityType: 'Configuration',
    eventType: 'attachment_replaced',
    resourceType: 'context',
  },
  {
    id: 'step-activity-3',
    message: 'Marcus Lim was added as approver for this step.',
    timestamp: '2026-04-15T17:40:00.000Z',
    username: 'David Kirubakaran',
    category: 'Team Members',
    activityType: 'Configuration',
    eventType: 'member_added',
    resourceType: 'assignment',
  },
  {
    id: 'step-activity-4',
    message: 'Step discussion thread reopened after design feedback.',
    timestamp: '2026-04-15T14:20:00.000Z',
    username: 'Ariana Gomez',
    category: 'Chat Sessions',
    activityType: 'Execution',
    eventType: 'chat_reopened',
    resourceType: 'chat-session',
  },
  {
    id: 'step-activity-5',
    message: 'Region guardrail updated from Global to EU-only.',
    timestamp: '2026-04-14T11:05:00.000Z',
    username: 'Nisha Patel',
    category: 'Policies',
    activityType: 'Configuration',
    eventType: 'policy_updated',
    resourceType: 'policy',
  },
  {
    id: 'step-activity-6',
    message: 'Fallback prompt instructions were refined for exception handling.',
    timestamp: '2026-04-13T16:25:00.000Z',
    username: 'Marcus Lim',
    category: 'General',
    activityType: 'Execution',
    eventType: 'prompt_updated',
    resourceType: 'step',
  },
  {
    id: 'step-activity-7',
    message: 'Journey context now links to the revised onboarding template.',
    timestamp: '2026-04-12T10:00:00.000Z',
    username: 'Ariana Gomez',
    category: 'Context',
    activityType: 'Configuration',
    eventType: 'context_linked',
    resourceType: 'journey-context',
  },
  {
    id: 'step-activity-8',
    message: 'Inactive reviewer retained for audit traceability.',
    timestamp: '2026-04-11T13:15:00.000Z',
    username: 'Marcus Lim',
    category: 'Team Members',
    activityType: 'Execution',
    eventType: 'member_retained',
    resourceType: 'assignment',
  },
];

export const getDisplayUsername = (username: string | null): string => {
  if (typeof username === 'string' && username.trim().length > 0) {
    return username.trim();
  }

  return 'Current Users';
};

export const getDisplayMessage = (activity: StepActivityLogEntry): string => {
  if (activity.message.trim().length > 0) {
    return activity.message;
  }

  return `${activity.category} updated`;
};

export const getCategoryBadgeClassName = (category: ActivityLogFilterCategory): string => {
  if (category === 'General') {
    return 'bg-[#EEE9FF] text-[#49416D]';
  }

  if (category === 'Context') {
    return 'bg-[#FDECEF] text-[#6F4754]';
  }

  if (category === 'Policies') {
    return 'bg-[#F9F1DE] text-[#62543A]';
  }

  return 'bg-[#E6F7FC] text-[#2E5560]';
};

export const formatActivityDateOnly = (value: string): string => {
  if (!value) return 'Unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Unavailable';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};