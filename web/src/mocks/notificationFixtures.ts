/**
 * Mock notification data for development and UI alignment with API response structure.
 * Content is aligned with Reinvention.AI: strategy flows, journey steps, and human-in-the-loop reviews.
 *
 * View Task uses the same pattern as Sidebar "Recent Sessions":
 * - taskContext.projectId = chat_id (session id) so navigate(PLAYGROUND, { state: { sessionId, journey_ids, ... } }) resumes that session.
 * - taskContext.journeyId, stepId (step_uuid) restore journey and step context.
 * - projectId on each notification = chat_id for filtering; MOCK_PROJECT_OPTIONS use the same ids.
 *
 * Replace with real API calls in notifications-api.ts when backend is ready.
 */

import type { Notification } from '../types/notifications';

const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
const sevenMinsAgo = new Date(Date.now() - 7 * 60 * 1000).toISOString();
const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

/** Session/journey IDs for testing View Task navigation (aligned with Reinvention.AI strategy flows) */
const GTM_STRATEGY_CHAT = {
  chatId: '5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033',
  journeyId: '2343db9f-6c3c-48e8-8d7c-914b64882a0c',
  steps: [
    { step_uuid: 'e5dc85c9-0850-473a-858c-2866aa0412e4', step_name: 'Market & Segment Analysis' },
    { step_uuid: 'e55e7f02-d4eb-47ec-b711-9da21801a961', step_name: 'Buyer Persona Definition' },
    { step_uuid: 'd5552910-e87b-4179-98f3-0ea48c7e1a01', step_name: 'Channel & Motion Prioritization' },
    { step_uuid: '3e97ed8a-b991-4b98-99f3-83f4ad726279', step_name: 'Value Proposition Design' },
    { step_uuid: 'a40b8647-f108-43ac-ae3c-66040fa71251', step_name: 'GTM Playbook & Launch Plan' },
  ],
};
const ENTERPRISE_REINVENTION_CHAT = {
  chatId: 'e86522fe-6fb4-4772-9157-484a1f0da0e1',
  journeyId: '45958be0-940c-44ab-9cfa-5d04113e13e6',
  steps: [
    { step_uuid: '3375b697-6d99-4827-9273-32bdf7e77f89', step_name: 'Current State Assessment' },
    { step_uuid: '7c0f3b9a-129c-4604-9d09-67deda2fb8cf', step_name: 'Stakeholder & Impact Mapping' },
    { step_uuid: 'c1b84a27-570e-43e4-8a46-39261e7bd444', step_name: 'Transformation Roadmap' },
    { step_uuid: '364517fa-c241-4135-96c6-2788a89f88c5', step_name: 'Value Proposition Design' },
    { step_uuid: 'c9e19253-28d5-478d-a31d-ae3c54c8f6bc', step_name: 'Execution & Change Plan' },
  ],
};
const CUSTOMER_JOURNEY_CHAT = {
  chatId: '47620ca7-7aa2-42d8-8e71-af340b0eea84',
  journeyId: '7a51e33c-395a-4b77-ad2e-f25a622d81eb',
  steps: [
    { step_uuid: '2cbe09ff-7dda-4271-8980-fbe719b203a1', step_name: 'Journey Mapping & Touchpoint Audit' },
    { step_uuid: '97bb1833-0ccf-4557-bb48-70ea7e42e5f7', step_name: 'Reinvention Opportunity Identification' },
  ],
};

export const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: 'n1',
    type: 'human_in_the_loop_review',
    title: 'Task Ready for Review',
    description: "Sarah Chen completed the 'Value Proposition Design' step in Q1 GTM Strategy and it's ready for your review.",
    createdAt: twoMinsAgo,
    priority: 'High',
    status: 'unread',
    relatedObject: { kind: 'project', id: GTM_STRATEGY_CHAT.chatId, name: 'Q1 GTM Strategy', projectName: 'Q1 GTM Strategy' },
    taskContext: {
      projectId: GTM_STRATEGY_CHAT.chatId,
      projectName: 'Q1 GTM Strategy',
      journeyId: GTM_STRATEGY_CHAT.journeyId,
      journeyName: 'Q1 GTM Strategy',
      stepId: GTM_STRATEGY_CHAT.steps[3].step_uuid,
      stepName: GTM_STRATEGY_CHAT.steps[3].step_name,
      taskStatus: 'pending',
    },
    actor: 'Sarah Chen',
    projectId: GTM_STRATEGY_CHAT.chatId,
    icon: 'task',
  },
  {
    id: 'n2',
    type: 'resource_conflict',
    title: 'Resource Conflict',
    description: 'Same facilitator assigned to two strategy workshops next week in Enterprise Reinvention Playbook.',
    createdAt: twoMinsAgo,
    priority: 'Medium',
    status: 'unread',
    relatedObject: { kind: 'project', id: ENTERPRISE_REINVENTION_CHAT.chatId, name: 'Enterprise Reinvention Playbook', projectName: 'Enterprise Reinvention Playbook' },
    projectId: ENTERPRISE_REINVENTION_CHAT.chatId,
    icon: 'people',
  },
  {
    id: 'n3',
    type: 'resource_conflict',
    title: 'Resource Conflict',
    description: 'Stakeholder availability overlap for GTM Strategy review sessions.',
    createdAt: sevenMinsAgo,
    priority: 'Low',
    status: 'read',
    relatedObject: { kind: 'project', id: GTM_STRATEGY_CHAT.chatId, name: 'Q1 GTM Strategy', projectName: 'Q1 GTM Strategy' },
    projectId: GTM_STRATEGY_CHAT.chatId,
    icon: 'people',
  },
  {
    id: 'n4',
    type: 'delivery_blocker',
    title: 'Delivery Blocker',
    description: 'Waiting on stakeholder sign-off for Current State Assessment before moving to next phase.',
    createdAt: oneHourAgo,
    priority: 'High',
    status: 'read',
    relatedObject: { kind: 'project', id: ENTERPRISE_REINVENTION_CHAT.chatId, name: 'Enterprise Reinvention Playbook', projectName: 'Enterprise Reinvention Playbook' },
    projectId: ENTERPRISE_REINVENTION_CHAT.chatId,
    icon: 'clock',
  },
  {
    id: 'n5',
    type: 'phase_review_complete',
    title: 'Phase Review Complete',
    description: "GTM Playbook & Launch Plan step completed in Q1 GTM Strategy. Ready to move to next phase.",
    createdAt: sevenMinsAgo,
    priority: 'Low',
    status: 'read',
    relatedObject: { kind: 'project', id: GTM_STRATEGY_CHAT.chatId, name: 'Q1 GTM Strategy', projectName: 'Q1 GTM Strategy' },
    taskContext: {
      projectId: GTM_STRATEGY_CHAT.chatId,
      projectName: 'Q1 GTM Strategy',
      journeyId: GTM_STRATEGY_CHAT.journeyId,
      journeyName: 'Q1 GTM Strategy',
      stepId: GTM_STRATEGY_CHAT.steps[4].step_uuid,
      stepName: GTM_STRATEGY_CHAT.steps[4].step_name,
      taskStatus: 'completed',
    },
    projectId: GTM_STRATEGY_CHAT.chatId,
    icon: 'task',
  },
  {
    id: 'n6',
    type: 'task_assigned',
    title: 'Task Assigned',
    description: "You've been assigned to 'Reinvention Opportunity Identification' in Customer Journey Reinvention.",
    createdAt: oneHourAgo,
    priority: 'Medium',
    status: 'read',
    relatedObject: { kind: 'project', id: CUSTOMER_JOURNEY_CHAT.chatId, name: 'Customer Journey Reinvention', projectName: 'Customer Journey Reinvention' },
    taskContext: {
      projectId: CUSTOMER_JOURNEY_CHAT.chatId,
      projectName: 'Customer Journey Reinvention',
      journeyId: CUSTOMER_JOURNEY_CHAT.journeyId,
      journeyName: 'Customer Journey Reinvention',
      stepId: CUSTOMER_JOURNEY_CHAT.steps[1].step_uuid,
      stepName: CUSTOMER_JOURNEY_CHAT.steps[1].step_name,
      taskStatus: 'pending',
    },
    projectId: CUSTOMER_JOURNEY_CHAT.chatId,
    icon: 'task',
  },
  {
    id: 'n7',
    type: 'human_in_the_loop_review',
    title: 'Step Ready for Review',
    description: "Current State Assessment (first step) in Enterprise Reinvention Playbook is ready for your review.",
    createdAt: twoMinsAgo,
    priority: 'High',
    status: 'unread',
    relatedObject: { kind: 'project', id: ENTERPRISE_REINVENTION_CHAT.chatId, name: 'Enterprise Reinvention Playbook', projectName: 'Enterprise Reinvention Playbook' },
    taskContext: {
      projectId: ENTERPRISE_REINVENTION_CHAT.chatId,
      projectName: 'Enterprise Reinvention Playbook',
      journeyId: ENTERPRISE_REINVENTION_CHAT.journeyId,
      journeyName: 'Enterprise Reinvention Playbook',
      stepId: ENTERPRISE_REINVENTION_CHAT.steps[0].step_uuid,
      stepName: ENTERPRISE_REINVENTION_CHAT.steps[0].step_name,
      taskStatus: 'pending',
    },
    projectId: ENTERPRISE_REINVENTION_CHAT.chatId,
    icon: 'task',
  },
  {
    id: 'n8',
    type: 'document_ready_for_download',
    title: 'Document Ready for Download',
    description: 'Your Q1 GTM Strategy executive briefing PPT is ready for download.',
    createdAt: twoMinsAgo,
    priority: 'High',
    status: 'unread',
    relatedObject: { kind: 'project', id: GTM_STRATEGY_CHAT.chatId, name: 'Q1 GTM Strategy', projectName: 'Q1 GTM Strategy' },
    exportContext: {
      artifactId: 'artifact://acme/structured_json/angular-to-react-migration-executive-briefing-04052026-134454-1795a1dbe857',
      fileName: 'Q1-GTM-Strategy-Executive-Briefing.ppt',
      fileSize: 443018,
      exportFormat: 'ppt',
    },
    detailBody: 'The document includes watermarking and metadata as per policy requirements. The download link expires in 24 hours.',
    projectId: GTM_STRATEGY_CHAT.chatId,
    icon: 'task',
  },
];

/** Project options for filter dropdown; id = chat_id so it matches notification.projectId for filtering */
export const MOCK_PROJECT_OPTIONS = [
  { id: GTM_STRATEGY_CHAT.chatId, name: 'Q1 GTM Strategy' },
  { id: ENTERPRISE_REINVENTION_CHAT.chatId, name: 'Enterprise Reinvention Playbook' },
  { id: CUSTOMER_JOURNEY_CHAT.chatId, name: 'Customer Journey Reinvention' },
];
