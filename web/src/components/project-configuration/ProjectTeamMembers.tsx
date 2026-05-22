import type { FC } from 'react';

import TeamMembersManager, { type TeamMember } from '../TeamMembersManager';
import type { RbacRoleOption, ProjectRbacRole } from '../../api/rbac-api';

interface ProjectTeamMembersProps {
  teamMembers?: TeamMember[];
  onTeamMembersChange?: (members: TeamMember[]) => void;
  rbacRoleOptions?: RbacRoleOption[];
  currentUserProjectRole?: ProjectRbacRole | null;
}

const ProjectTeamMembers: FC<ProjectTeamMembersProps> = ({
  teamMembers: initialTeamMembers,
  onTeamMembersChange,
  rbacRoleOptions,
  currentUserProjectRole,
}) => {
  return (
    <TeamMembersManager
      initialMembers={initialTeamMembers}
      onMembersChange={onTeamMembersChange}
      variant="project"
      rbacRoleOptions={rbacRoleOptions}
      currentUserProjectRole={currentUserProjectRole}
    />
  );
};

export default ProjectTeamMembers;
