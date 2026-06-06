import { ActivityLogFilterCategory } from "@/components/project-configuration/ProjectActivityLogHeader";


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

export const STEP_FILTER_OPTIONS: ActivityLogFilterCategory[] = [
  'Overview',
  'Agent',
  'Team Members',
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
  if (category === 'Overview') {
    return 'bg-[#EEE9FF] text-[#49416D]';
  }

  if (category === 'Agent') {
    return 'bg-[#FDECEF] text-[#6F4754]';
  }

  if (category === 'Team Members') {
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