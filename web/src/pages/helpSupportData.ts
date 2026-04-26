import { useEffect, useRef, useState } from 'react';

import {
  getHelpAssetPreviewUrl,
  getHelpAssetStreamUrl,
  getHelpVideoThumbnail,
  listHelpAssets,
} from '../api/help-assets-api';
import stepActivityLogPdf from '../assets/step-activity-log_20260422.pdf';
import sampleWalkthroughVideo from '../assets/video.mp4';

export type SupportTabId = 'user-guide' | 'product-walkthrough' | 'training';
export type FaqCategoryId =
  | 'getting-started'
  | 'chat'
  | 'projects'
  | 'journeys'
  | 'agent-mapping-execution'
  | 'human-in-the-loop-hitl'
  | 'execution-history-audit'
  | 'marketplace-favorites'
  | 'what-is-coming-after-mvp';

export interface ResourceCard {
  id: string;
  title: string;
  date: string;
  label: string;
  previewKind?: 'document' | 'video';
  objectKey?: string;
  contentType?: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  downloadUrl?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const SUPPORT_RESOURCES: Record<SupportTabId, ResourceCard[]> = {
  'user-guide': [
    {
      id: 'ug-overview',
      title: 'User Guide Overview',
      date: 'APR 20, 2024',
      label: 'User Guide',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'ug-detailed-1',
      title: 'User Guide Detailed',
      date: 'APR 20, 2024',
      label: 'User Guide',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'ug-detailed-2',
      title: 'User Guide Detailed',
      date: 'APR 20, 2024',
      label: 'User Guide',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
  ],
  'product-walkthrough': [
    {
      id: 'pw-getting-started',
      title: 'Platform Walkthrough',
      date: 'APR 18, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-api-fallback-sample',
      title: 'Walkthrough API Fallback Sample',
      date: 'APR 21, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
    },
    {
      id: 'pw-journey',
      title: 'Journey Workspace Tour',
      date: 'APR 18, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-admin',
      title: 'Project Admin Basics',
      date: 'APR 18, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-onboarding',
      title: 'Platform Onboarding & Access',
      date: 'APR 20, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-canvas',
      title: 'Canvas Navigation Demo',
      date: 'APR 19, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-prompts',
      title: 'Prompt Library Tour',
      date: 'APR 19, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-worklist',
      title: 'Worklist Walkthrough',
      date: 'APR 18, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
    {
      id: 'pw-favorites',
      title: 'Favorites & Collections Tour',
      date: 'APR 18, 2024',
      label: 'Walkthrough',
      previewKind: 'video',
      previewUrl: sampleWalkthroughVideo,
      downloadUrl: sampleWalkthroughVideo,
    },
  ],
  training: [
    {
      id: 'tr-foundations',
      title: 'Platform Foundations',
      date: 'APR 16, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-authoring',
      title: 'Journey Authoring Training',
      date: 'APR 16, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-collaboration',
      title: 'Team Collaboration Training',
      date: 'APR 16, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-onboarding',
      title: 'New User Onboarding',
      date: 'APR 15, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-deliverables',
      title: 'Deliverables Training',
      date: 'APR 15, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-governance',
      title: 'Governance & Review Training',
      date: 'APR 14, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-advanced',
      title: 'Advanced Workspace Training',
      date: 'APR 14, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
    {
      id: 'tr-admins',
      title: 'Admin Enablement Session',
      date: 'APR 13, 2024',
      label: 'Training',
      previewKind: 'document',
      previewUrl: stepActivityLogPdf,
      downloadUrl: stepActivityLogPdf,
    },
  ],
};

export const FAQ_CONTENT: Record<FaqCategoryId, FaqItem[]> = {
  'getting-started': [
    {
      id: 'getting-started-access',
      question: 'How do I access Reinvention.AI?',
      answer:
        'Open the Reinvention.AI application URL in your browser, click Login with SSO, and authenticate with your enterprise credentials. You may be prompted for additional verification such as OTP or MFA. Once authenticated, you are redirected to your home page based on your assigned role and permissions.',
    },
    {
      id: 'getting-started-who-can-use',
      question: 'Who can use Reinvention.AI?',
      answer:
        'The platform is available to Accenture internal teams including sales, consulting, engineering, security, and operations, as well as client organizations where the platform has been deployed and configured. Access is role-based; what you can see and do depends on the permissions your administrator has assigned.',
    },
    {
      id: 'getting-started-login-trouble',
      question: 'What happens if I have trouble logging in?',
      answer:
        'Use the Contact IT Support option on the login screen. Ensure you have valid enterprise credentials and that access permissions for Reinvention.AI have been enabled for your account.',
    },
    {
      id: 'getting-started-landing-screen',
      question: 'What is on the landing screen after I log in?',
      answer:
        'The landing screen gives you quick access to Chat as your primary starting point, prompt suggestions to help you get started, a navigation panel for all platform features, a notifications panel showing tasks by priority, and your profile in the bottom-left corner. You can also switch between light and dark mode.',
    },
  ],
  chat: [
    {
      id: 'chat-primary-entry-point',
      question: 'What is Chat and why should I start there?',
      answer:
        'Chat is the primary entry point for all work in Reinvention.AI. It captures your intent in natural language and immediately grounds it in enterprise and project context, so you can move quickly from an idea to insight, planning, or full execution without switching tools.',
    },
    {
      id: 'chat-three-modes',
      question: 'What are the three Chat modes and when should I use each?',
      answer:
        'Ask mode is for quick questions, clarifications, and exploration and returns contextual answers without triggering any workflow. Plan mode is for strategy and structured thinking and generates a draft journey or execution plan for review. Agent mode is for end-to-end execution and interprets your intent, creates or selects a journey, maps agents to activities, and drives the work forward. You select the mode from the mode selector before submitting your input.',
    },
    {
      id: 'chat-automatic-execution',
      question: 'Does Chat automatically execute work when I submit a prompt?',
      answer:
        'No. Even in Agent mode, nothing executes automatically. Responses and proposed workflows are presented for your review first. Execution only begins when you explicitly promote an output into a project or journey and approve it.',
    },
    {
      id: 'chat-session-context',
      question: 'Does Chat remember context from my previous sessions?',
      answer:
        'Chat maintains session-specific context within a single conversation. If you are working inside a project, the project-level context such as client, industry, and description is automatically applied to new sessions under that project. However, individual chat histories remain private to each session and are not shared across sessions.',
    },
    {
      id: 'chat-structured-forms',
      question: 'What are structured forms in Chat?',
      answer:
        'In Plan or Agent mode, the system may present a structured form within the chat to collect required inputs such as objectives, parameters, or constraints. Submitting a form does not trigger execution. It simply improves the completeness and quality of the response the system generates.',
    },
    {
      id: 'chat-model-selection',
      question: 'Can I switch the AI model used in a Chat session?',
      answer:
        'Yes. In Auto mode the system selects the most appropriate model. In Manual mode you can explicitly choose the model for the session. The selected model applies to the entire session unless you change it.',
    },
  ],
  projects: [
    {
      id: 'projects-what-is-project',
      question: 'What is a Project and when do I need one?',
      answer:
        'A project is a structured container that groups related chat sessions, journeys, execution activities, contextual information such as client, industry, and description, and team members. You need a project any time you want to persist and share work across multiple sessions, collaborate with others, or maintain governance and traceability over an initiative.',
    },
    {
      id: 'projects-work-without-project',
      question: 'Can I work without creating a project?',
      answer:
        'Yes, for simple or exploratory work. Standalone chat sessions work fine for one-off tasks. However, if your work grows in complexity, if you want to collaborate with others, or if you want journeys and outputs to persist beyond a single session, a project is required. The system will recommend creating one when it detects that complexity has increased.',
    },
    {
      id: 'projects-how-created',
      question: 'How can a Project be created?',
      answer:
        'There are three ways: manually by selecting Projects from the navigation panel and clicking Create Project; by accepting a system recommendation that appears mid-chat when your session grows complex; or by converting an existing chat session into a project using the Create Project option in the active session view.',
    },
    {
      id: 'projects-team-members',
      question: 'Is a project required before I can add team members?',
      answer:
        'Yes. The system enforces project creation whenever collaboration is introduced. If you try to assign a team member to a journey activity without a project, you will be prompted to create one first. This ensures that all collaborative execution happens within a governed, auditable boundary.',
    },
    {
      id: 'projects-chat-history-access',
      question: 'Does adding someone to a project give them access to my chat history?',
      answer:
        'No. Project membership gives team members access to shared project context, journeys, and outputs, not to individual chat histories. Individual chat conversations remain private to each session.',
    },
    {
      id: 'projects-removed-member-work',
      question: 'What happens to work that is assigned to a team member who is removed from the project?',
      answer:
        'When you remove a user, the system identifies any active work they own and prompts you to reassign it or leave it unassigned. Their access is revoked immediately.',
    },
  ],
  journeys: [
    {
      id: 'journeys-what-is-journey',
      question: 'What is a Journey?',
      answer:
        'A journey is the blueprint of execution that turns a business objective into structured, traceable, and governable work. It is composed of phases, activities, dependencies, and execution configuration. Where Chat captures your intent and Projects organize your work, Journeys are how work actually gets done.',
    },
    {
      id: 'journeys-how-created',
      question: 'How is a Journey created?',
      answer:
        'Journeys can be generated by the system based on your Chat input, selected from pre-built templates in the Journey Library, or created manually. You can also browse and filter a unified Prompt Library to quickly start structured workflows.',
    },
    {
      id: 'journeys-lifecycle-states',
      question: 'What are the lifecycle states a journey Activity goes through?',
      answer:
        'Each activity follows a defined lifecycle: Draft, where it has a name only and is not runnable; Defined, where a description is added and it becomes eligible for agent mapping; Ready for Review, where an agent is mapped and it is awaiting governance approval; Approved for Execution, where it is cleared to run once triggers and dependencies are met; Executing, where it is actively running; and finally Completed or Failed.',
    },
    {
      id: 'journeys-modify-after-start',
      question: 'Can I modify a journey after it has started?',
      answer:
        'You can modify activities that have not yet started by reordering them, splitting them, changing descriptions, or updating assignments. Activities that are already executed or completed cannot be modified. This preserves the integrity and auditability of the execution record.',
    },
    {
      id: 'journeys-execution-triggers',
      question: 'What execution triggers are available for journey Activities?',
      answer:
        'Automatic means an activity runs as soon as it is approved and dependencies are met. Manual means an activity runs only when you explicitly start it. Scheduled means an activity runs at a defined date and time, with optional recurrence. Triggers apply to future executions only.',
    },
    {
      id: 'journeys-parallel-activities',
      question: 'Can Activities in a journey run at the same time?',
      answer:
        'Yes. Journeys support serial sequencing where activities run one after another, parallel sequencing where activities with no dependencies on each other run simultaneously, and branching where different execution paths are taken based on outcomes or decisions.',
    },
  ],
  'agent-mapping-execution': [
    {
      id: 'agent-mapping-what-is',
      question: 'What is agent mapping?',
      answer:
        'Agent mapping is the process of assigning an executable capability, an agent, to a journey activity, which is what transforms an activity from a plan into something that can run. An agent can perform analysis, invoke tools or systems, interact with users, or generate structured outputs.',
    },
    {
      id: 'agent-mapping-how',
      question: 'How does the system map agents to Activities?',
      answer:
        'Mapping can happen in two ways. System-driven mapping is where the platform automatically recommends and assigns a suitable agent based on the activity type and intent, which is what advances an activity toward Ready for Review. User-driven mapping is where you explicitly select and assign an agent yourself, giving you flexibility when the automatic recommendation does not fit.',
    },
    {
      id: 'agent-mapping-sources',
      question: 'Where do agents come from? Can I bring my own?',
      answer:
        'Agents can come from the platform itself, from Accenture-built or enterprise-built libraries, from partner and ecosystem providers, or, where enabled, from user-created agents. All agents must be installed from the Marketplace into the Registry before they can be mapped to an activity.',
    },
    {
      id: 'agent-mapping-marketplace-vs-registry',
      question: 'What is the difference between the Marketplace and the Registry?',
      answer:
        'The Marketplace shows all agents and capabilities available to your tenant. The Registry contains only the agents that have already been installed and are ready to use in journeys. An agent must exist in the Registry before it can be assigned to an activity. Not all users have permission to install agents, because this is governed by your tenant configuration.',
    },
    {
      id: 'agent-mapping-execution-modes',
      question: 'What execution modes are available?',
      answer:
        'Agent-led is fully automated and the agent executes the activity independently. Human-led is manual execution by a user with no agent mapped. Hybrid or HITL means the agent executes but pauses for human checkpoints, approvals, or inputs at defined points.',
    },
    {
      id: 'agent-mapping-failure',
      question: 'What happens if an Activity fails during execution?',
      answer:
        'The activity transitions to a Failed state. Failure details are recorded and visible on the journey canvas. The journey pauses at the failed activity. Depending on your permissions and the activity configuration, you may be able to correct inputs, re-run the activity, or continue the journey without restarting from the beginning. All retry attempts are preserved in the execution history.',
    },
  ],
  'human-in-the-loop-hitl': [
    {
      id: 'hitl-what-is-task',
      question: 'What is a HITL task and when is one created?',
      answer:
        'A Human-in-the-Lead task is created when an activity requires explicit human input or a decision before execution can continue. This can be triggered when an activity requires approval or validation, when an agent needs user input to proceed, when confidence thresholds or business rules require human oversight, or when the assigned user is offline during an interaction-dependent execution.',
    },
    {
      id: 'hitl-how-will-i-know',
      question: 'How will I know I have a HITL task waiting for me?',
      answer:
        'The platform sends a notification with a direct link to the exact activity and task context. Opening the task shows you the activity details, relevant inputs and outputs, the required action such as approve, reject, or provide input, and the context and history of the activity.',
    },
    {
      id: 'hitl-journey-while-pending',
      question: 'What happens to the journey while a HITL task is pending?',
      answer:
        'The journey pauses at the activity waiting for human input. Once you complete the HITL task, your action is recorded, the activity lifecycle is updated, and journey execution resumes automatically where appropriate, with no manual orchestration needed.',
    },
  ],
  'execution-history-audit': [
    {
      id: 'execution-history-where-to-see',
      question: 'Where can I see what has been executed?',
      answer:
        'Execution history is available at both the activity level, including individual attempts, inputs used, outputs generated, errors, and human actions, and the journey level, including the end-to-end sequence, overall elapsed time, and final outcomes. You do not need to enable any logging because it is captured automatically as part of normal platform operation.',
    },
    {
      id: 'execution-history-full-audit-trail',
      question: 'Is there a full audit trail of who did what?',
      answer:
        'Yes. Reinvention.AI maintains an immutable audit trail that records who initiated execution, which agents ran and when, what approvals or reviews were performed, what changes were made before or during execution, and when retries or re-runs occurred. The audit trail is preserved even when journeys are modified after the fact.',
    },
    {
      id: 'execution-history-monitor-running',
      question: 'Can I monitor a journey while it is running?',
      answer:
        'Yes. Activity states update dynamically on the journey canvas in real time. Active activities display animated indicators, completed and failed activities are visually distinguished, and HITL pauses are clearly marked. You can monitor progress directly without relying on any external tool or report.',
    },
    {
      id: 'execution-history-output-lineage',
      question: 'Are outputs traceable back to their origin?',
      answer:
        'Yes. Every output retains its full lineage: the originating chat session, the associated journey and activity, the agent or human action that produced it, and the execution timestamp. This lineage is preserved even as content is edited, reviewed, or reused.',
    },
  ],
  'marketplace-favorites': [
    {
      id: 'marketplace-what-is',
      question: 'What is the Marketplace?',
      answer:
        'The Marketplace is a curated catalog of agents and capabilities available to your tenant. It works like an application store where you browse, evaluate, and install what you need. Only installed assets appear in the Registry and become available for agent mapping. This separation ensures governance and prevents uncontrolled execution.',
    },
    {
      id: 'favorites-how-to-save',
      question: 'How do I save items I use frequently?',
      answer:
        'Use Favorites. You can mark projects and chat sessions as favorites from the project list, the details page, or the Favorites view. Favorites appear in your personal Favorites workspace and are private to your account. They are not visible to or shared with other users, and they do not affect project configuration or journey execution.',
    },
  ],
  'what-is-coming-after-mvp': [
    {
      id: 'coming-after-mvp-dashboard',
      question: 'Will there be a Dashboard with visibility across all my projects and journeys? [Coming Soon]',
      answer:
        'Yes. A dedicated Dashboard view is planned for a post-MVP release. It will surface execution status, performance metrics, and KPI tracking across projects in one place. For now, execution monitoring is available at the individual journey level.',
    },
    {
      id: 'coming-after-mvp-structured-content',
      question: 'Will Structured Content have richer editing capabilities? [Coming Soon]',
      answer:
        'The current MVP surfaces structured content such as documents, plans, and outputs generated through chat and journeys in a dedicated editor with lineage tracking. Richer collaborative editing features, including comments, suggestions, and multi-user co-editing, are planned for a future release.',
    },
    {
      id: 'coming-after-mvp-worklist',
      question: 'Will there be a Worklist view to manage my assigned tasks in one place? [Coming Soon]',
      answer:
        'A unified Worklist that surfaces all tasks assigned to you, including HITL actions, approvals, and activity assignments, across journeys and projects is planned for a post-MVP release.',
    },
  ],
};

export const SUPPORT_TAB_LABELS: Array<{ id: SupportTabId; label: string }> = [
  { id: 'user-guide', label: 'User Guide' },
  { id: 'product-walkthrough', label: 'Product Walkthrough' },
  { id: 'training', label: 'Training' },
];

const SUPPORT_TAB_LABEL_BY_ID: Record<SupportTabId, string> = SUPPORT_TAB_LABELS.reduce(
  (labels, tab) => {
    labels[tab.id] = tab.label;
    return labels;
  },
  {} as Record<SupportTabId, string>
);

export const FAQ_CATEGORY_LABELS: Array<{ id: FaqCategoryId; label: string }> = [
  { id: 'getting-started', label: 'Getting Started' },
  { id: 'chat', label: 'Chat' },
  { id: 'projects', label: 'Projects' },
  { id: 'journeys', label: 'Journeys' },
  { id: 'agent-mapping-execution', label: 'Agent Mapping & Execution' },
  { id: 'human-in-the-loop-hitl', label: 'Human-in-the-Lead (HITL)' },
  { id: 'execution-history-audit', label: 'Execution History & Audit' },
  { id: 'marketplace-favorites', label: 'Marketplace & Favorites' },
  { id: 'what-is-coming-after-mvp', label: 'What is Coming After MVP' },
];

export const BEST_PRACTICES_MESSAGE =
  'Best practices: Due to high resolution images in the online documents, please do a Refresh (Ctrl + F5 in Windows or Command + Option + R in Mac) and use Google Chrome for the best viewing experience.';

export const INITIAL_VISIBLE_RESOURCE_COUNT = 6;

const formatHelpAssetDate = (modified: string): string => {
  const parsedDate = new Date(modified);

  if (Number.isNaN(parsedDate.getTime())) {
    return modified;
  }

  return parsedDate
    .toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
    .toUpperCase();
};

const getPreviewKind = (contentType?: string): ResourceCard['previewKind'] =>
  contentType?.toLowerCase().startsWith('video/') ? 'video' : 'document';

const mapHelpAssetsToResources = (
  assets: Partial<Record<SupportTabId, Array<{
    key: string;
    name: string;
    modified: string;
    content_type: string;
  }>>>
): Record<SupportTabId, ResourceCard[]> => ({
  'user-guide': (assets['user-guide'] ?? []).map((asset) => ({
    id: asset.key,
    objectKey: asset.key,
    title: asset.name,
    date: formatHelpAssetDate(asset.modified),
    label: SUPPORT_TAB_LABEL_BY_ID['user-guide'],
    previewKind: getPreviewKind(asset.content_type),
    contentType: asset.content_type,
  })),
  'product-walkthrough': (assets['product-walkthrough'] ?? []).map((asset) => ({
    id: asset.key,
    objectKey: asset.key,
    title: asset.name,
    date: formatHelpAssetDate(asset.modified),
    label: SUPPORT_TAB_LABEL_BY_ID['product-walkthrough'],
    previewKind: getPreviewKind(asset.content_type),
    contentType: asset.content_type,
  })),
  training: (assets.training ?? []).map((asset) => ({
    id: asset.key,
    objectKey: asset.key,
    title: asset.name,
    date: formatHelpAssetDate(asset.modified),
    label: SUPPORT_TAB_LABEL_BY_ID.training,
    previewKind: getPreviewKind(asset.content_type),
    contentType: asset.content_type,
  })),
});

const isProductWalkthroughVideoResource = (resource: ResourceCard): boolean =>
  resource.previewKind === 'video' &&
  (resource.objectKey?.startsWith('product-walkthrough/') ||
    resource.label === SUPPORT_TAB_LABEL_BY_ID['product-walkthrough'] ||
    resource.id.startsWith('pw-'));

export interface UseHelpSupportDataResult {
  supportTabLabels: Array<{ id: SupportTabId; label: string }>;
  faqCategoryLabels: Array<{ id: FaqCategoryId; label: string }>;
  faqContent: Record<FaqCategoryId, FaqItem[]>;
  bestPracticesMessage: string;
  initialVisibleResourceCount: number;
  supportResources: Record<SupportTabId, ResourceCard[]>;
  isLoadingAssets: boolean;
  busyResourceId: string | null;
  resolveResourceUrl: (resource: ResourceCard, inline: boolean) => Promise<string | undefined>;
  openResourcePreview: (resource: ResourceCard) => Promise<ResourceCard>;
  handleResourceDownload: (resource: ResourceCard) => Promise<string | undefined>;
}

export function useHelpSupportData(): UseHelpSupportDataResult {
  const [supportResources, setSupportResources] = useState<Record<SupportTabId, ResourceCard[]>>(SUPPORT_RESOURCES);
  const [isLoadingAssets, setIsLoadingAssets] = useState<boolean>(true);
  const [busyResourceId, setBusyResourceId] = useState<string | null>(null);
  const previewUrlCacheRef = useRef<Map<string, string>>(new Map());
  const downloadUrlCacheRef = useRef<Map<string, string>>(new Map());
  const metadataThumbnailCacheRef = useRef<Map<string, string>>(new Map());

  const mergeResourceUpdate = (resourceId: string, updates: Partial<ResourceCard>) => {
    setSupportResources((currentGroups) => {
      let didUpdate = false;
      const nextGroups = { ...currentGroups };

      (Object.keys(currentGroups) as SupportTabId[]).forEach((tabId) => {
        const resourceIndex = currentGroups[tabId].findIndex((resource) => resource.id === resourceId);
        if (resourceIndex === -1) {
          return;
        }

        const nextResources = [...currentGroups[tabId]];
        nextResources[resourceIndex] = {
          ...nextResources[resourceIndex],
          ...updates,
        };
        nextGroups[tabId] = nextResources;
        didUpdate = true;
      });

      return didUpdate ? nextGroups : currentGroups;
    });
  };

  const resolveResourceUrl = async (
    resource: ResourceCard,
    inline: boolean
  ): Promise<string | undefined> => {
    if (inline && resource.objectKey && isProductWalkthroughVideoResource(resource)) {
      const streamUrl = getHelpAssetStreamUrl(resource.objectKey);
      previewUrlCacheRef.current.set(resource.objectKey, streamUrl);
      mergeResourceUpdate(resource.id, { previewUrl: streamUrl });
      return streamUrl;
    }

    if (inline && resource.previewUrl) {
      return resource.previewUrl;
    }

    if (!inline && resource.downloadUrl) {
      return resource.downloadUrl;
    }

    if (!resource.objectKey) {
      return inline ? resource.previewUrl : resource.downloadUrl;
    }

    const cache = inline ? previewUrlCacheRef.current : downloadUrlCacheRef.current;
    const cachedUrl = cache.get(resource.objectKey);
    if (cachedUrl) {
      return cachedUrl;
    }

    const resolvedUrl = await getHelpAssetPreviewUrl(resource.objectKey, { inline });
    cache.set(resource.objectKey, resolvedUrl);
    mergeResourceUpdate(resource.id, inline ? { previewUrl: resolvedUrl } : { downloadUrl: resolvedUrl });

    return resolvedUrl;
  };

  const openResourcePreview = async (resource: ResourceCard): Promise<ResourceCard> => {
    setBusyResourceId(resource.id);

    try {
      const previewUrl = await resolveResourceUrl(resource, true);

      if (resource.previewKind === 'video') {
        return {
          ...resource,
          previewUrl,
        };
      }

      const downloadUrl = await resolveResourceUrl(resource, false);

      return {
        ...resource,
        previewUrl,
        downloadUrl,
      };
    } finally {
      setBusyResourceId((current) => (current === resource.id ? null : current));
    }
  };

  const handleResourceDownload = async (resource: ResourceCard): Promise<string | undefined> => {
    setBusyResourceId(resource.id);

    try {
      return await resolveResourceUrl(resource, false);
    } finally {
      setBusyResourceId((current) => (current === resource.id ? null : current));
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const loadHelpAssets = async () => {
      setIsLoadingAssets(true);

      try {
        const assets = await listHelpAssets();
        if (isCancelled) {
          return;
        }

        setSupportResources(mapHelpAssetsToResources(assets));
      } catch (error) {
        if (!isCancelled) {
          console.error('Failed to load help assets, using static fallback', error);
          setSupportResources(SUPPORT_RESOURCES);
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingAssets(false);
        }
      }
    };

    void loadHelpAssets();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const resourcesNeedingThumbnails = (Object.values(supportResources) as ResourceCard[][])
      .flat()
      .filter(
        (resource) =>
          isProductWalkthroughVideoResource(resource) &&
          Boolean(resource.objectKey) &&
          !resource.thumbnailUrl
      );

    if (resourcesNeedingThumbnails.length === 0) {
      return;
    }

    const hydrateVideoThumbnails = async () => {
      const thumbnailResults = await Promise.allSettled(
        resourcesNeedingThumbnails.map(async (resource) => {
          if (!resource.objectKey) {
            return null;
          }

          const cachedThumbnail = metadataThumbnailCacheRef.current.get(resource.objectKey);
          if (cachedThumbnail) {
            return { resourceId: resource.id, thumbnailUrl: cachedThumbnail };
          }

          try {
            const thumbnailUrl = await getHelpVideoThumbnail(resource.objectKey);
            metadataThumbnailCacheRef.current.set(resource.objectKey, thumbnailUrl);
            return { resourceId: resource.id, thumbnailUrl };
          } catch {
            return null;
          }
        })
      );

      if (isCancelled) {
        return;
      }

      thumbnailResults.forEach((result) => {
        if (result.status !== 'fulfilled' || !result.value) {
          return;
        }

        mergeResourceUpdate(result.value.resourceId, { thumbnailUrl: result.value.thumbnailUrl });
      });
    };

    void hydrateVideoThumbnails();

    return () => {
      isCancelled = true;
    };
  }, [supportResources]);

  return {
    supportTabLabels: SUPPORT_TAB_LABELS,
    faqCategoryLabels: FAQ_CATEGORY_LABELS,
    faqContent: FAQ_CONTENT,
    bestPracticesMessage: BEST_PRACTICES_MESSAGE,
    initialVisibleResourceCount: INITIAL_VISIBLE_RESOURCE_COUNT,
    supportResources,
    isLoadingAssets,
    busyResourceId,
    resolveResourceUrl,
    openResourcePreview,
    handleResourceDownload,
  };
}