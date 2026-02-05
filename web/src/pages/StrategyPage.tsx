import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { useCreateChatSession, useGetProject, type GetProjectResponse } from '../api/session-api';
import AppShell from '../components/AppShell';
import Loader from '../components/Loader';

/**
 * Strategy Page (Playground)
 *
 * Main application page that renders the AppShell layout.
 * Handles project and session initialization with proper loading states.
 *
 * Flow:
 * 1. Show full-page loader immediately on mount
 * 2. Fetch project (GET /v1/project/{project_id})
 * 3. Check if chat_session_id exists
 *    - If exists: stop loader, render UI, trigger chatbot if initial message exists
 *    - If null: keep loader, create session (POST /v1/chat-session), then reconcile project state, stop loader
 * 4. First chatbot message must be the user's input from Home page (only once, not on refresh)
 */
const StrategyPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const getProject = useGetProject();
  const createChatSession = useCreateChatSession();

  // State management
  const [project, setProject] = useState<GetProjectResponse | null>(null);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [initialMessage, setInitialMessage] = useState<string | null>(null);

  // Ref to track if initial message has been consumed (prevents re-trigger on refresh)
  const initialMessageConsumedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const currentProjectIdRef = useRef<string | null>(null);

  // Extract initial message from navigation state (only on first mount, not on refresh)
  useEffect(() => {
    const stateMessage = (location.state as { initialMessage?: string } | null)?.initialMessage;
    if (stateMessage && !initialMessageConsumedRef.current) {
      setInitialMessage(stateMessage);
      initialMessageConsumedRef.current = true;
    }
  }, [location.state]);

  // Soft refresh synchronization: sync chatSessionId when project changes
  useEffect(() => {
    if (project?.chat_session_id && project.chat_session_id !== chatSessionId) {
      setChatSessionId(project.chat_session_id);
      if (isPageLoading) {
        setIsPageLoading(false);
      }
    }
  }, [project, chatSessionId, isPageLoading]);

  // Step 1: Fetch project on mount
  // Always call GET on mount (handles hard refresh)
  // Soft refresh: if project already has session_id in local state, skip creation
  useEffect(() => {
    if (!projectId) {
      return;
    }

    // Reset initialization flag when projectId changes (handles navigation to different project)
    if (currentProjectIdRef.current !== projectId) {
      hasInitializedRef.current = false;
      currentProjectIdRef.current = projectId;
    }

    // Soft refresh guard: if project already has session_id, no need to re-fetch or create
    if (project?.project_id === projectId && project.chat_session_id) {
      // Project already loaded with session - just ensure chatSessionId is set
      if (!chatSessionId) {
        setChatSessionId(project.chat_session_id);
      }
      if (isPageLoading) {
        setIsPageLoading(false);
      }
      return;
    }

    // Guard: prevent duplicate initialization for the same project
    if (hasInitializedRef.current) {
      return;
    }

    // Hard refresh or first load: always fetch project
    const initializePlayground = async () => {
      try {
        setIsPageLoading(true);
        setError(null);
        hasInitializedRef.current = true;

        // Step 1: Fetch project (always call GET - backend is source of truth)
        const projectData = await getProject(projectId);

        // Store project state (immutable update)
        setProject(projectData);

        // Step 2: Session Decision Logic
        if (projectData.chat_session_id) {
          // Case A: Session exists
          setChatSessionId(projectData.chat_session_id);
          setIsPageLoading(false);

          // Store session ID in navigation state (not URL)
          navigate(`/playground/${projectId}`, {
            replace: true,
            state: {
              sessionId: projectData.chat_session_id,
              ...(initialMessage ? { initialMessage } : {}),
            },
          });
        } else {
          // Case B: Session is null - create it
          // Guard: hasInitializedRef prevents duplicate creation
          try {
            // Do NOT stop loader here - keep it ON
            const sessionResponse = await createChatSession(projectId);

            // 3️⃣ MANDATORY local reconciliation after session creation
            // Reconcile project state as if GET had returned the session id
            // Use immutable update pattern
            setProject((prevProject) => {
              if (!prevProject || prevProject.project_id !== projectId) {
                // If project state is stale, use the fetched projectData
                return {
                  ...projectData,
                  chat_session_id: sessionResponse.chat_session_id,
                };
              }
              // Otherwise, update existing project state
              return {
                ...prevProject,
                chat_session_id: sessionResponse.chat_session_id,
              };
            });

            setChatSessionId(sessionResponse.chat_session_id);

            // Store session ID in navigation state (not URL)
            navigate(`/playground/${projectId}`, {
              replace: true,
              state: {
                sessionId: sessionResponse.chat_session_id,
                ...(initialMessage ? { initialMessage } : {}),
              },
            });

            // Stop full-page loader only after reconciliation is complete
            setIsPageLoading(false);
          } catch (sessionError) {
            console.error('Failed to create chat session:', sessionError);
            setError(
              sessionError instanceof Error
                ? sessionError
                : new Error('Failed to create chat session')
            );
            setIsPageLoading(false);
          }
        }
      } catch (err) {
        console.error('Failed to initialize playground:', err);
        setError(err instanceof Error ? err : new Error('Failed to initialize playground'));
        setIsPageLoading(false);
        hasInitializedRef.current = false; // Allow retry on error
      }
    };

    initializePlayground();
  }, [projectId]); // Only depend on projectId - other values accessed via refs/state

  // Show full-page loader until:
  // - project is fetched AND
  // - chat_session_id exists (from GET or after reconciliation)
  // Loader stays ON during session creation
  if (isPageLoading || !chatSessionId) {
    return <Loader text="Loading playground..." />;
  }

  // Show error state if API calls failed
  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Error</h2>
          <p className="text-gray-600 mb-4">{error.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-accent-teal text-white rounded-lg hover:bg-accent-teal-dark"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Render AppShell once session is ready
  // AppShell will read sessionId from URL params and initialMessage from location state
  // The initial message will be automatically sent to chatbot via useSession hook
  return <AppShell />;
};

export default StrategyPage;
