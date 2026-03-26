import type { FC } from 'react';

import type { StrategyFlowStep } from '../utils/journeyFlowTypes';

import TeamMembersManager, { type TeamMember } from './TeamMembersManager';

interface StepUsersProps {
  step?: StrategyFlowStep | null;
  onUpdateUsers?: (users: TeamMember[]) => void;
}

const StepUsers: FC<StepUsersProps> = ({ step, onUpdateUsers }) => {
  // Convert step users to team members format
  const initialMembers: TeamMember[] | undefined =
    step?.users && step.users.length > 0
      ? step.users.map((user): TeamMember => {
          const userAny = user as any;
          return {
            id: user.id,
            name: user.name,
            first_name: userAny.first_name || '',
            last_name: userAny.last_name || '',
            role: userAny.role,
            email: userAny.email,
          };
        })
      : undefined;

  return <TeamMembersManager initialMembers={initialMembers} onMembersChange={onUpdateUsers} />;
};

export default StepUsers;
