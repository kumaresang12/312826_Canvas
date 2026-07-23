import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
  /** Hide "Team Members" / "Project Owner" chrome (e.g. Agent Studio Description). */
  hideHeaders?: boolean;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
  hideHeaders = false,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
      hideHeaders={hideHeaders}
    />
  );
};

export default ProjectTeamMembers;
