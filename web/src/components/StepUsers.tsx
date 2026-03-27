import type { FC } from 'react';

import type { StrategyFlowStep } from '../utils/journeyFlowTypes';

import TeamMembersManager, { type TeamMember } from './TeamMembersManager';

interface StepUsersProps {
  step?: StrategyFlowStep | null;
  onUpdateUsers?: (users: TeamMember[]) => void;
}

const StepUsers: FC<StepUsersProps> = ({ step, onUpdateUsers }) => {
  // Convert step users to team members format
  const initialMembers =
    step?.users && step.users.length > 0
      ? step.users.map((user) => ({
          ...user,
          first_name: (() => {
            const source = user as Record<string, unknown>;
            if (typeof source.first_name === 'string') return source.first_name;
            const parts = typeof source.name === 'string' ? source.name.trim().split(/\s+/) : [];
            return parts[0] ?? '';
          })(),
          last_name: (() => {
            const source = user as Record<string, unknown>;
            if (typeof source.last_name === 'string') return source.last_name;
            const parts = typeof source.name === 'string' ? source.name.trim().split(/\s+/) : [];
            return parts.length > 1 ? parts.slice(1).join(' ') : '';
          })(),
          role: (((user as Record<string, unknown>).role as TeamMember['role'] | undefined) ?? 'Reviewer'),
          email: typeof (user as Record<string, unknown>).email === 'string'
            ? ((user as Record<string, unknown>).email as string)
            : undefined,
        }))
      : [];

  return <TeamMembersManager initialMembers={initialMembers} onMembersChange={onUpdateUsers} />;
};

export default StepUsers;
