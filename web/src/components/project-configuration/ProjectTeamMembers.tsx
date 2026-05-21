import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
  canManageMembers?: boolean;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
  canManageMembers = true,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
      canManageMembers={canManageMembers}
    />
  );
};

export default ProjectTeamMembers;
