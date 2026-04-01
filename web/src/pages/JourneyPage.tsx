import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { useCreateChatSession, useGetProject } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import AppShell from '../components/AppShell';
import { ROUTE_PATHS } from '../router/routes';
import { useCanvasSessionStore } from '@/stores';

/**
 * Strategy Page (Playground)
 *
 * Renders the AppShell layout.
 * On /playground, creates a chat session and sets it as active.
 * On /playground/:chatSessionId, validates and uses that chat session as active.
 * Maintains an in-memory list of active/created playground chat sessions.
 * Initial message from Home is sent once via location state.
 */
const JourneyPage: React.FC = () => {
  const { chatSessionId: chatSessionIdParam } = useParams<{ chatSessionId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const getProject = useGetProject();
  const { user: currentUser } = useAuth();
  const currentUserRef = useRef(currentUser);

  const [currentChatID, setCurrentChatID] = useState<string | null>(null);
  const [playgroundChatSessions, setPlaygroundChatSessions] = useState<string[]>([]);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const locationStateRef = useRef(location.state);
  const createChatSessionRef = useRef(createChatSession);
  const navigateRef = useRef(navigate);
  const initInFlightRef = useRef(false);
  const initKeyRef = useRef<string | null>(null);
  const createdSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    locationStateRef.current = location.state;
  }, [location.state]);

  useEffect(() => {
    createChatSessionRef.current = createChatSession;
  }, [createChatSession]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  const trackPlaygroundChatSession = useCallback((sessionId: string) => {
    if (!sessionId) return;
    setPlaygroundChatSessions((prev) => (prev.includes(sessionId) ? prev : [...prev, sessionId]));
  }, []);

  // Initialize active chat session for playground route.
  // - /playground: create chat session
  // - /playground/:chatSessionId: validate existing session
  // Also normalize location state to always include sessionId once available.
  useEffect(() => {
    const state = locationStateRef.current as {
      sessionId?: string;
      conversationTitle?: string;
      initialMessage?: string;
      initialFiles?: File[];
      combinedUserMessage?: boolean;
      chatInitiator?: 'home' | 'new-tab' | 'journey-page';
      openProjectConfiguration?: boolean;
      projectConfigMode?: 'save' | 'view';
    } | null;
    const stateSessionId = state?.sessionId;
    const requestedSessionId = chatSessionIdParam || stateSessionId || null;
    const initKey = requestedSessionId || '__create__';

    if (requestedSessionId && requestedSessionId === currentChatID) {
      setIsPageLoading(false);
      return;
    }

    if (initInFlightRef.current && initKeyRef.current === initKey) {
      return;
    }

    //   const initializePlayground = async () => {
    // setIsPageLoading(true);
    // setError(null);
    // hasInitializedRef.current = true;

    // const currentInitialMessage =
    //   initialMessageRef.current ||
    //   ((locationStateRef.current as { initialMessage?: string } | null)?.initialMessage ??
    //     undefined);

    // const stateSessionId = (locationStateRef.current as { sessionId?: string } | null)?.sessionId;
    // const stateInitialMessage = (locationStateRef.current as { initialMessage?: string } | null)
    //   ?.initialMessage;
    // const stateCombinedUserMessage = (
    //   locationStateRef.current as { combinedUserMessage?: boolean } | null
    // )?.combinedUserMessage;
    // const stateJourneyIds = (locationStateRef.current as { journey_ids?: string[] } | null)
    //   ?.journey_ids;
    // const stateProjectId = (locationStateRef.current as { project_id?: string | null } | null)
    //   ?.project_id;
    // const filesToPass = initialFilesRef.current?.length ? initialFilesRef.current : undefined;
    // const preservedState = {
    //   sessionId: chatSessionIdParam,
    //   initialMessage: currentInitialMessage,
    //   initialFiles: filesToPass,
    //   combinedUserMessage: stateCombinedUserMessage,
    //   journey_ids: stateJourneyIds,
    //   project_id: stateProjectId,
    // };
    // if (
    //   stateSessionId === chatSessionIdParam ||
    //   (stateInitialMessage !== undefined && stateInitialMessage !== null) ||
    //   (filesToPass && filesToPass.length > 0)
    // ) {
    //   setChatSessionId(chatSessionIdParam);
    //   // Only pass initialMessage/initialFiles when we actually came from home with them (so useSession bootstraps).
    //   // When opening from sidebar (no stateInitialMessage, no files), omit them so useSession calls history API.
    //   const hasNewChatPayload =
    //     stateInitialMessage !== undefined &&
    //     stateInitialMessage !== null &&
    //     stateInitialMessage !== '';
    //   navigateRef.current(`/playground/${chatSessionIdParam}`, {
    //     replace: true,
    //     state: {
    //       sessionId: chatSessionIdParam,
    //       projectId: (locationStateRef.current as { projectId?: string } | null)?.projectId ?? stateProjectId ?? undefined,
    //       project_id: stateProjectId,
    //       journey_ids: stateJourneyIds,
    //       ...(hasNewChatPayload || (filesToPass && filesToPass.length > 0)
    //         ? {
    //             initialMessage: currentInitialMessage,
    //             initialFiles: filesToPass,
    //             combinedUserMessage: stateCombinedUserMessage,
    //           }
    //         : {}),
    //     },
    //   });
    //   setIsPageLoading(false);
    //   return;
    // }

    const initializePlayground = async () => {
      initInFlightRef.current = true;
      initKeyRef.current = initKey;
      setIsPageLoading(true);
      setError(null);

      try {
        let resolvedSessionId = requestedSessionId || createdSessionIdRef.current;

        if (!resolvedSessionId) {
          // Pass project_id when creating the session (e.g. when user selected a project from the home chat panel)
          const stateProjectId = (locationStateRef.current as { projectId?: string } | null)
            ?.projectId;
          const created = await createChatSessionRef.current(
            stateProjectId ? { project_id: stateProjectId } : undefined,
          );
          resolvedSessionId = created.chat_id;
          createdSessionIdRef.current = resolvedSessionId;
        }

        if (!resolvedSessionId) {
          throw new Error('Unable to resolve active chat session id');
        }

        setCurrentChatID(resolvedSessionId);
        trackPlaygroundChatSession(resolvedSessionId);

        const latestState = locationStateRef.current as {
          conversationTitle?: string;
          initialMessage?: string;
          initialFiles?: File[];
          combinedUserMessage?: boolean;
          chatInitiator?: 'home' | 'new-tab' | 'journey-page';
          openProjectConfiguration?: boolean;
          projectConfigMode?: 'save' | 'view';
        } | null;

        const chatInitiator = latestState?.chatInitiator
          ? latestState.chatInitiator
          : latestState?.initialMessage || (latestState?.initialFiles?.length ?? 0) > 0
            ? 'home'
            : 'journey-page';

        navigateRef.current(ROUTE_PATHS.PLAYGROUND, {
          replace: true,
          state: {
            sessionId: resolvedSessionId,
            conversationTitle: latestState?.conversationTitle,
            initialMessage: latestState?.initialMessage,
            initialFiles: latestState?.initialFiles,
            combinedUserMessage: latestState?.combinedUserMessage,
            chatInitiator,
            openProjectConfiguration: latestState?.openProjectConfiguration,
            projectConfigMode: latestState?.projectConfigMode,
            projectId: (locationStateRef.current as { projectId?: string } | null)?.projectId,
            project_id: (locationStateRef.current as { project_id?: string } | null)?.project_id,
            journey_ids: (locationStateRef.current as { journey_ids?: string[] } | null)
              ?.journey_ids,
            model: (locationStateRef.current as { model?: string } | null)?.model,
          },
        });

        setIsPageLoading(false);
      } catch (err) {
        if (!requestedSessionId) {
          createdSessionIdRef.current = null;
        }
        console.error('Failed to initialize playground chat session:', err);
        setError(
          err instanceof Error
            ? err
            : new Error('Unable to initialize chat session. Please try again.')
        );
        setIsPageLoading(false);
      } finally {
        initInFlightRef.current = false;
      }
    };

    initializePlayground();
  }, [chatSessionIdParam, currentChatID, location.state, trackPlaygroundChatSession]);

  // Clear cached project team members when leaving the playground page so
  // AssignMembers falls back to /users when appropriate.
  useEffect(() => {
    return () => {
      try {
        useCanvasSessionStore.getState().setCachedUsers([]);
      } catch (_err) {
        // ignore
      }
    };
  }, []);

  // On mount (or refresh), if we have a projectId in the session store but no
  // cached users, fetch the project once to populate `cachedUsers` from
  // GET /v1/projects/{projectId} -> team_members. This avoids calling /users
  // repeatedly and ensures AssignMembers can search project team members.
  useEffect(() => {
    let inFlight = false;
    const tryLoadProjectTeam = async () => {
      try {
        const state = useCanvasSessionStore.getState();
        const projectId = state.projectId;
        const cached = state.cachedUsers;
        if (!projectId) return;
        if (cached && cached.length > 0) return;
        if (inFlight) return;
        inFlight = true;
        const project = await getProject(projectId);
        const team = project.team_members ?? [];
        const mapped = team
          .map((m) => {
            const user_id = (m.id ?? m.user_id ?? '') as string;
            const first = (m.first_name ?? '').toString();
            const last = (m.last_name ?? '').toString();
            const name = `${first} ${last}`.trim() || (m.email ?? '') || user_id;
            return user_id ? { user_id, name, email: m.email ?? '' } : null;
          })
          .filter((x): x is { user_id: string; name: string; email: string } => x !== null);
        if (mapped.length > 0) {
          useCanvasSessionStore.getState().setCachedUsers(mapped);
          // Derive and save the logged-in user's backend user_id so AssignMembers
          // can exclude them from search results and assigned member list.
          const authId = currentUserRef.current?.id;
          const selfEntry = team.find(
            (m) => (m.id ?? m.user_id) === authId
          );
          const selfId = selfEntry
            ? String(selfEntry.user_id ?? selfEntry.id ?? '')
            : null;
          if (selfId) {
            useCanvasSessionStore.getState().setSelfUserId(selfId);
          }
        }
      } catch (err) {
        console.error('Failed to load project team members for playground:', err);
      } finally {
        inFlight = false;
      }
    };

    tryLoadProjectTeam();
    // run only once on mount / refresh
  }, [getProject]);

  // When a project is saved/updated from within the playground (ProjectConfigurationTabs),
  // the Canvas dispatches a `project-saved` event. Listen for that and refresh the
  // project's team members into the canvas session store so AssignMembers sees the
  // latest `team_members` immediately.
  useEffect(() => {
    const onProjectSaved = async (ev: Event) => {
      const custom = ev as CustomEvent<{ projectId?: string } | undefined>;
      const projectId = custom?.detail?.projectId ?? useCanvasSessionStore.getState().projectId;
      if (!projectId) return;

      try {
        const project = await getProject(projectId);
        const team = project.team_members ?? [];
        const mapped = team
          .map((m) => {
            const user_id = (m.id ?? m.user_id ?? '') as string;
            const first = (m.first_name ?? '').toString();
            const last = (m.last_name ?? '').toString();
            const name = `${first} ${last}`.trim() || (m.email ?? '') || user_id;
            return user_id ? { user_id, name, email: m.email ?? '' } : null;
          })
          .filter((x): x is { user_id: string; name: string; email: string } => x !== null);

        if (mapped.length > 0) {
          useCanvasSessionStore.getState().setCachedUsers(mapped);

          // Derive and save the logged-in user's backend user_id so AssignMembers
          // can exclude them from search results and assigned member list.
          const authId = currentUserRef.current?.id;
          const selfEntry = team.find((m) => (m.id ?? m.user_id) === authId);
          const selfId = selfEntry ? String(selfEntry.user_id ?? selfEntry.id ?? '') : null;
          if (selfId) {
            useCanvasSessionStore.getState().setSelfUserId(selfId);
          }
        }
      } catch (err) {
        // non-fatal; leave existing cachedUsers as-is
        // eslint-disable-next-line no-console
        console.error('Failed to refresh project after save:', err);
      }
    };

    window.addEventListener('project-saved', onProjectSaved as EventListener);
    return () => {
      window.removeEventListener('project-saved', onProjectSaved as EventListener);
    };
  }, [getProject]);

  const handleCurrentChatCreated = useCallback(
    (chatId: string, initiator: 'new-tab' | 'home' | 'journey-page' = 'new-tab') => {
      if (!chatId) return;
      setCurrentChatID(chatId);
      trackPlaygroundChatSession(chatId);

      navigateRef.current(ROUTE_PATHS.PLAYGROUND, {
        replace: true,
        state: {
          sessionId: chatId,
          conversationTitle: undefined,
          initialMessage: undefined,
          initialFiles: undefined,
          combinedUserMessage: undefined,
          chatInitiator: initiator,
        },
      });
    },
    [trackPlaygroundChatSession]
  );

  // Show fullscreen loader only before the first session is resolved.
  // During chat-to-chat switches keep AppShell mounted so canvas tabs are preserved.
  if (!currentChatID) {
    return (
      <div
        className="fixed top-0 left-0 right-0 bottom-0 w-full h-screen-dynamic z-[9999] flex flex-col items-center justify-center bg-bg-default"
        aria-busy="true"
        role="status"
        aria-label="Loading playground..."
      >
        <EllipseLoader />
        <Typography variant="body-lg" className="mt-4">
          Loading playground...
        </Typography>
      </div>
    );
  }

  // Show non-blocking error UI if API calls failed
  // Error is shown as overlay, but UI remains accessible for retry
  return (
    <div className="h-full min-h-screen-dynamic w-full flex flex-col overflow-hidden">
      {error && !isPageLoading && (
        <div className="fixed top-spacing-16 left-1/2 transform -translate-x-1/2 z-[10000] bg-red-50 border border-red-200 rounded-lg p-spacing-16 shadow-lg max-w-md">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-red-800 mb-spacing-4">Error</h3>
              <p className="text-sm text-red-600 mb-spacing-12">{error.message}</p>
              <button
                onClick={() => {
                  setError(null);
                  setCurrentChatID(null);
                  window.location.reload();
                }}
                className="text-sm px-spacing-12 py-spacing-6 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Retry
              </button>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-spacing-16 text-red-600 hover:text-red-800"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <AppShell
        currentChatID={currentChatID}
        activeChatIDs={playgroundChatSessions}
        onCurrentChatCreated={handleCurrentChatCreated}
      />
    </div>
  );
};

export default JourneyPage;
