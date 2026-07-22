import type { DropdownOption } from '@reinvention-ai/canvas-core';

export type MemberRole = 'Review' | 'Approve' | 'Provide Input';

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  due_date?: string;
  task_id?: string;
  [key: string]: unknown;
}

export type LooseMember = {
  user_id?: string;
  id?: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;
};

export interface AssignMembersProps {
  onMembersChange?: (members: Member[]) => void;
  taskMeta?: Record<string, unknown>;
  onSaveSuccess?: () => void;
  onRegisterSave?: (saveFn: () => Promise<void>) => void;
  isTemplateReadOnly?: boolean;
  /** Templates never get a project context, even when their creator may edit the journey. */
  isTemplateProjectRestricted?: boolean;
}

export const ROLE_OPTIONS: DropdownOption[] = [
  { id: 'review', label: 'Review', value: 'Review' },
  { id: 'approve', label: 'Approve', value: 'Approve' },
  { id: 'provide-input', label: 'Provide Input', value: 'Provide Input' },
];

const AVATAR_COLOR_CYCLE = [
  'bg-purple-600',
  'bg-teal-500',
  'bg-pink-500',
  'bg-amber-500',
  'bg-blue-500',
  'bg-green-600',
  'bg-indigo-500',
  'bg-rose-500',
];

export const getInitial = (name: string) =>
  name?.trim() ? name.trim()[0].toUpperCase() : '';

export const getAvatarColor = (id: string) => {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = id.charCodeAt(index) + ((hash << 5) - hash);
  }
  return AVATAR_COLOR_CYCLE[Math.abs(hash) % AVATAR_COLOR_CYCLE.length];
};

export const isoToDateInput = (iso?: string) => {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const toEndOfDayISO = (input?: string): string => {
  if (!input) {
    const date = new Date();
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
        23,
        59,
        59
      )
    ).toISOString();
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month, day] = input.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day, 23, 59, 59)).toISOString();
  }

  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? toEndOfDayISO(undefined) : parsed.toISOString();
};
