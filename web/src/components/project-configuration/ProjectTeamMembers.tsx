import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
  currentUserProjectRole?: string | null;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
  currentUserProjectRole,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
      currentUserProjectRole={currentUserProjectRole}
    />
  );
};

export default ProjectTeamMembers;
