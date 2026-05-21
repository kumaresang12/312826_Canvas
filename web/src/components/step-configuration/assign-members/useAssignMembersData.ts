import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { useAuth } from '../../../auth/hooks/useAuth';
import type {
  CreateWorklistTaskAssignee,
  ProjectTeamMemberItem,
} from '../../../api/session-api';
import {
  useCreateWorklistTask,
  useGetChatSessionById,
  useGetProject,
  useListWorklistAssignees,
} from '../../../api/session-api';
import { useCanvasSessionStore } from '@/stores';
import type { AssignMembersProps, LooseMember, Member, MemberRole } from './shared';
import { toEndOfDayISO } from './shared';

type ResolvedUser = { id: string; name: string; email: string };
type WorklistAssigneeWithIds = {
  task_id?: string;
  assignment_id?: string;
};

const resolveUsers = (
  projectMembers: Array<ProjectTeamMemberItem | LooseMember>,
  excludedUserId?: string | null,
  currentUserId?: string | null
): ResolvedUser[] => {
  const source = projectMembers.map((user) => {
    const projectUser = user as ProjectTeamMemberItem & LooseMember;
    const id = projectUser.user_id ?? projectUser.id ?? '';
    const nameFromProject =
      projectUser.name ??
      (projectUser.first_name || projectUser.last_name
        ? `${projectUser.first_name ?? ''} ${projectUser.last_name ?? ''}`.trim()
        : undefined);

    return {
      id,
      name: nameFromProject ?? '',
      email: projectUser.email ?? '',
    };
  });

  return source.filter(
    (user) =>
      user.id &&
      (!excludedUserId || user.id !== excludedUserId) &&
      (!currentUserId || user.id !== currentUserId)
  );
};

export const useAssignMembersData = ({
  onMembersChange,
  taskMeta,
  onSaveSuccess,
  onRegisterSave,
}: AssignMembersProps) => {
  const { user: currentUser } = useAuth();
  const createWorklistTask = useCreateWorklistTask();
  const getChatSessionById = useGetChatSessionById();
  const getProject = useGetProject();
  const listWorklistAssignees = useListWorklistAssignees();
  const inputId = useId();
  const journeyId = useCanvasSessionStore((state) => state.journeyId ?? state.journeyIds?.[0] ?? null);
  const chatId = useCanvasSessionStore((state) => state.chatId);
  const storedProjectId = useCanvasSessionStore((state) => state.projectId);
  const storedProjectName = useCanvasSessionStore((state) => state.projectName);
  const cachedAssignees = useCanvasSessionStore((state) => state.cachedAssignees);
  const selfUserId = useCanvasSessionStore((state) => state.selfUserId);
  const projectTeamMembers = useCanvasSessionStore((state) => state.projectTeamMembers);

  const [members, setMembers] = useState<Member[]>([]);

  const resolvedProjectId =
    (taskMeta?.project_id as string | undefined) ??
    (taskMeta?.projectId as string | undefined) ??
    storedProjectId;
  const resolvedProjectName =
    (taskMeta?.project_name as string | undefined) ??
    (taskMeta?.projectName as string | undefined) ??
    storedProjectName;
  const hasProjectContext = Boolean(resolvedProjectId && resolvedProjectName);

  const openCreateProjectConfiguration = useCallback(() => {
    window.dispatchEvent(
      new CustomEvent('project-configuration', {
        detail: {
          action: 'show',
          mode: 'save',
        },
      })
    );
  }, []);

  const getPersistedAssigneeId = (assignee: object): string | undefined => {
    const candidate = assignee as WorklistAssigneeWithIds;
    return candidate.task_id ?? candidate.assignment_id ?? undefined;
  };
  const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

  const phaseId = useMemo(() => {
    if (!taskMeta) return null;
    const phase = taskMeta.phase as { phase_id?: string } | undefined;
    return phase?.phase_id ?? (taskMeta.phase_id as string | undefined) ?? (taskMeta.phaseId as string | undefined) ?? null;
  }, [taskMeta]);

  const stepId = useMemo(() => {
    if (!taskMeta) return null;
    return (taskMeta.step_id as string | undefined) ?? (taskMeta.stepId as string | undefined) ?? null;
  }, [taskMeta]);

  const stepName = useMemo(() => {
    if (!taskMeta) return null;
    return (taskMeta.step_name as string | undefined) ?? (taskMeta.stepName as string | undefined) ?? null;
  }, [taskMeta]);

  const prevStepRef = useRef<{ stepId: string | null; stepName: string | null }>({
    stepId: null,
    stepName: null,
  });
  const fetchedProjectMembersRef = useRef<Set<string>>(new Set());

  const availableUsers = useMemo(() => {
    const projectMembers = storedProjectId ? projectTeamMembers?.[storedProjectId] ?? [] : [];
    return resolveUsers(projectMembers, selfUserId, currentUser?.id ?? null);
  }, [currentUser?.id, projectTeamMembers, selfUserId, storedProjectId]);

  const updateMembers = useCallback(
    (updater: Member[] | ((currentMembers: Member[]) => Member[])) => {
      setMembers((currentMembers) => {
        const nextMembers = typeof updater === 'function' ? updater(currentMembers) : updater;
        onMembersChange?.(nextMembers);
        return nextMembers;
      });
    },
    [onMembersChange]
  );

  useEffect(() => {
    if (journeyId || !chatId) return;

    getChatSessionById(chatId)
      .then((session) => {
        const ids = session.journey_ids ?? [];
        const primary = ids[0] ?? null;
        useCanvasSessionStore.getState().setSessionIds({ journeyId: primary, journeyIds: ids });
      })
      .catch((error) => {
        console.error('[AssignMembers] failed to fetch journeyId from chat session:', error);
      });
  }, [chatId, getChatSessionById, journeyId]);

  useEffect(() => {
    if (!storedProjectId) return;

    const projectMembers = storedProjectId ? projectTeamMembers?.[storedProjectId] ?? [] : [];
    if (projectMembers.length > 0 || fetchedProjectMembersRef.current.has(storedProjectId)) return;

    getProject(storedProjectId)
      .then((project) => {
        const incoming = (project.team_members ?? []).reduce(
          (accumulator, member) => {
            const id = member.user_id ?? member.id ?? '';
            if (!id) return accumulator;

            accumulator.push({
              user_id: id,
              role: member.role ?? undefined,
              name: `${member.first_name ?? ''} ${member.last_name ?? ''}`.trim(),
              email: member.email ?? undefined,
            });
            return accumulator;
          },
          [] as { user_id: string; role?: string; name?: string; email?: string }[]
        );

        useCanvasSessionStore.getState().setProjectTeamMembers(storedProjectId, incoming);
        fetchedProjectMembersRef.current.add(storedProjectId);
      })
      .catch((error) => {
        console.error('[AssignMembers] failed to load project team members', error);
      });
  }, [getProject, projectTeamMembers, storedProjectId]);

  useEffect(() => {
    if (!phaseId || !stepId) return;

    const stepChanged =
      prevStepRef.current.stepId !== stepId || prevStepRef.current.stepName !== stepName;

    prevStepRef.current = { stepId, stepName };

    const cached = cachedAssignees[stepId];
    const projectMembersForProject = storedProjectId ? projectTeamMembers?.[storedProjectId] ?? [] : [];
    const resolvedUsers = resolveUsers(projectMembersForProject, selfUserId, currentUser?.id ?? null).map((user) => ({
      user_id: user.id,
      name: user.name,
      email: user.email,
    }));

    const applyAssignees = (assignees: typeof cached) => {
      if (!assignees) return;
      if (resolvedUsers.length === 0) {
        setMembers([]);
        return;
      }

      const userMap = new Map(resolvedUsers.map((user) => [user.user_id, user]));
      const seen = new Set<string>();
      const deduped = assignees.filter((assignee) => {
        if (seen.has(assignee.user_id)) return false;
        seen.add(assignee.user_id);
        return true;
      });

      const allowed = deduped.filter(
        (assignee) => userMap.has(assignee.user_id) && (!selfUserId || assignee.user_id !== selfUserId)
      );

      setMembers(
        allowed.map((assignee) => {
          const user = userMap.get(assignee.user_id)!;
          return {
            id: assignee.user_id,
            name: user?.name ?? assignee.name ?? '',
            email: user?.email ?? assignee.email ?? '',
            role: (assignee.task_type as MemberRole) ?? 'Review',
            due_date: assignee.due_date,
            task_id: getPersistedAssigneeId(assignee),
          };
        })
      );
    };

    if (cached && !stepChanged) {
      applyAssignees(cached);
      return;
    }

    listWorklistAssignees(phaseId, stepId)
      .then((assignees) => {
        useCanvasSessionStore.getState().setCachedAssignees(stepId, assignees);
        applyAssignees(assignees);
      })
      .catch((error) => {
        console.error('[AssignMembers] failed to load assignees', error);
      });
  }, [
    cachedAssignees,
    currentUser?.id,
    listWorklistAssignees,
    phaseId,
    projectTeamMembers,
    selfUserId,
    stepId,
    stepName,
    storedProjectId,
  ]);

  useEffect(() => {
    if (!stepId) return;
    const assignees = cachedAssignees[stepId];
    if (!assignees) return;

    const projectMembersForProject = storedProjectId ? projectTeamMembers?.[storedProjectId] ?? [] : [];
    if (projectMembersForProject.length === 0) return;

    const resolvedUsers = resolveUsers(projectMembersForProject, selfUserId, currentUser?.id ?? null).map((user) => ({
      user_id: user.id,
      name: user.name,
      email: user.email,
    }));
    const userMap = new Map(resolvedUsers.map((user) => [user.user_id, user]));
    const seen = new Set<string>();
    const deduped = assignees.filter((assignee) => {
      if (seen.has(assignee.user_id)) return false;
      seen.add(assignee.user_id);
      return true;
    });

    const allowed = deduped.filter(
      (assignee) => userMap.has(assignee.user_id) && (!selfUserId || assignee.user_id !== selfUserId)
    );

    setMembers(
      allowed.map((assignee) => {
        const user = userMap.get(assignee.user_id)!;
        return {
          id: assignee.user_id,
          name: user?.name ?? assignee.name ?? '',
          email: user?.email ?? assignee.email ?? '',
          role: (assignee.task_type as MemberRole) ?? 'Review',
          due_date: assignee.due_date,
          task_id: getPersistedAssigneeId(assignee),
        };
      })
    );
  }, [cachedAssignees, currentUser?.id, projectTeamMembers, selfUserId, stepId, storedProjectId]);

  const buildPayload = useCallback(
    (meta: Record<string, unknown>, activeMembers: Member[]) => {
      const rawDue = meta.due_date ?? meta.dueDate ?? activeMembers.find((member) => member.due_date)?.due_date;
      const computedDueDate = toEndOfDayISO(rawDue as string | undefined);
      const phaseMeta = meta.phase as { phase_id?: unknown; phase_name?: unknown } | undefined;

      return {
        project_id: asString(meta.project_id ?? meta.projectId ?? storedProjectId),
        project_name: asString(meta.project_name ?? meta.projectName ?? storedProjectName),
        journey_id: asString(journeyId ?? meta.journey_id ?? meta.journeyId),
        phase: {
          phase_id: asString(phaseMeta?.phase_id ?? meta.phase_id ?? meta.phaseId),
          phase_name: asString(phaseMeta?.phase_name ?? meta.phase_name ?? meta.phaseName),
        },
        step_id: asString(meta.step_id ?? meta.stepId),
        chat_id: '',
        step_name: asString(meta.step_name ?? meta.stepName),
        due_date: computedDueDate,
        assignees: activeMembers.map((member) => {
          const assignee: CreateWorklistTaskAssignee = {
            user_id: member.id,
            task_type: member.role,
            status: 'active',
            due_date: toEndOfDayISO((member.due_date ?? rawDue) as string | undefined),
            message: '',
            completed: false,
            completed_at: null,
          };

          if (member.task_id) assignee.task_id = member.task_id;
          return assignee;
        }),
      };
    },
    [journeyId, storedProjectId, storedProjectName]
  );

  const handleSave = useCallback(async () => {
    if (!resolvedProjectId || !resolvedProjectName) {
      openCreateProjectConfiguration();
      return;
    }

    if (!taskMeta) {
      console.warn('[AssignMembers] taskMeta not provided; skipping save');
      return;
    }

    const payload = buildPayload(taskMeta, members);
    try {
      await createWorklistTask(payload);
      onSaveSuccess?.();
    } catch (error) {
      console.error('[AssignMembers] save error', error);
    }
  }, [
    buildPayload,
    createWorklistTask,
    members,
    onSaveSuccess,
    openCreateProjectConfiguration,
    resolvedProjectId,
    resolvedProjectName,
    taskMeta,
  ]);

  useEffect(() => {
    onRegisterSave?.(handleSave);
    return () => {
      onRegisterSave?.(async () => {});
    };
  }, [handleSave, onRegisterSave]);

  const handleRoleChange = useCallback(
    (memberId: string, newRole: MemberRole) => {
      updateMembers((currentMembers) =>
        currentMembers.map((member) =>
          member.id === memberId ? { ...member, role: newRole } : member
        )
      );
    },
    [updateMembers]
  );

  const handleRemove = useCallback(
    (memberId: string) => {
      updateMembers((currentMembers) => currentMembers.filter((member) => member.id !== memberId));
    },
    [updateMembers]
  );

  return {
    inputId,
    members,
    availableUsers,
    hasProjectContext,
    openCreateProjectConfiguration,
    updateMembers,
    handleRoleChange,
    handleRemove,
  };
};
