import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';
import type { ProjectRoleName } from '../../utils/projectRbac';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
  canManageMembers?: boolean;
  userRole?: ProjectRoleName;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
  canManageMembers = true,
  userRole,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
      canManageMembers={canManageMembers}
      userRole={userRole}
    />
  );
};

export default ProjectTeamMembers;
