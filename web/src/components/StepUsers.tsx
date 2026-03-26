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
          role: (user as TeamMember).role || 'Editor',
          email: (user as TeamMember).email,
        }))
      : undefined;

  return <TeamMembersManager initialMembers={initialMembers} onMembersChange={onUpdateUsers} />;
};

export default StepUsers;
