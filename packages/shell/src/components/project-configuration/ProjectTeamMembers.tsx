import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
    />
  );
};

export default ProjectTeamMembers;
