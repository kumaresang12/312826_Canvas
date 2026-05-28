/**
 * Mock GenWizard ITSM Incident Notification Generator
 *
 * Usage in browser console:
 * ```
 * import { createMockGenWizardNotification } from './utils/mockGenWizardNotification';
 *
 * // Basic usage
 * createMockGenWizardNotification({
 *   chatId: 'f04fb2ae-caa7-483a-8aef-602ad0c25db6',
 *   journeyId: '1f971418-33e7-40ec-a368-34f68a7e6e38',
 *   stepId: '14375341-0d35-46d4-a859-c56ead151760',
 * });
 *
 * // With full details
 * createMockGenWizardNotification({
 *   chatId: 'f04fb2ae-caa7-483a-8aef-602ad0c25db6',
 *   journeyId: '1f971418-33e7-40ec-a368-34f68a7e6e38',
 *   stepId: '14375341-0d35-46d4-a859-c56ead151760',
 *   incidentId: 'INC0009002',
 *   stepName: 'Confirm Fix Execution',
 *   projectName: 'IT Service Management',
 *   description: 'Custom step output message',
 * });
 * ```
 */

import type { Notification } from '../types/notifications';
import { useNotificationStore } from '../stores/notificationStore';

interface MockGenWizardInput {
  /** Chat session ID */
  chatId: string;
  /** Journey ID */
  journeyId: string;
  /** Step ID */
  stepId: string;
  /** Optional: Incident ID (e.g., "INC0009002") */
  incidentId?: string;
  /** Optional: Step name (e.g., "Confirm Fix Execution") */
  stepName?: string;
  /** Optional: Project name */
  projectName?: string;
  /** Optional: Custom description */
  description?: string;
}

/**
 * Create and add a mock GenWizard ITSM incident notification to the store.
 * Call this from browser console to test the notification flow.
 */
export function createMockGenWizardNotification(input: MockGenWizardInput): Notification {
  const {
    chatId,
    journeyId,
    stepId,
    incidentId = 'INC0009002',
    stepName = 'Confirm Fix Execution',
    projectName = 'IT Service Management',
    description = 'Output for your step is ready to review.',
  } = input;

  // Build the action_url with query parameters (primary method for ID extraction)
  const actionUrl = `/canvas/playground?chat_id=${chatId}&journey_id=${journeyId}&step_id=${stepId}`;

  // Construct the mock notification
  const mockNotification: Notification = {
    id: `mock-genwizard-${Date.now()}`,
    type: 'genwizard_step_output_received',
    title: 'Step output received',
    description,
    detailBody: `Your ITSM incident step "${stepName}" has completed and output is ready for review.`,
    priority: 'High',
    status: 'unread',
    createdAt: new Date().toISOString(),
    icon: 'notification_bell',
    projectId: `project-mock-${Math.random().toString(36).substr(2, 9)}`,
    relatedObject: {
      kind: 'step',
      id: stepId,
      name: stepName,
      projectName,
    },
    keyDetails: [
      { label: 'Incident', value: `${incidentId} - Critical Security Patch` },
      { label: 'Journey ID', value: journeyId },
      { label: 'Step', value: stepName },
    ],
    raw: {
      action_url: actionUrl,
      action_label: 'Open step',
      chat_id: chatId,
      journey_id: journeyId,
      step_id: stepId,
      incident_id: incidentId,
    },
  };

  // Add to store by updating notifications array directly
  useNotificationStore.setState((state) => ({
    notifications: [mockNotification, ...state.notifications],
    unreadCount: state.unreadCount + 1,
  }));

  console.log('✅ Mock GenWizard notification created and added to store:', mockNotification);
  return mockNotification;
}

/**
 * Create and add multiple mock notifications for testing.
 */
export function createMockGenWizardNotifications(count: number = 3): Notification[] {
  const notifications: Notification[] = [];

  for (let i = 0; i < count; i++) {
    const notification = createMockGenWizardNotification({
      chatId: `chat-${i}-${Math.random().toString(36).substr(2, 9)}`,
      journeyId: `journey-${i}-${Math.random().toString(36).substr(2, 9)}`,
      stepId: `step-${i}-${Math.random().toString(36).substr(2, 9)}`,
      incidentId: `INC000${9000 + i}`,
      stepName: ['Confirm Fix Execution', 'Validate Deployment', 'Monitor System Health'][i % 3],
      description: [
        'Output for your step is ready to review.',
        'Validation results are available.',
        'System health check complete.',
      ][i % 3],
    });

    notifications.push(notification);
  }

  console.log(`✅ Created ${count} mock GenWizard notifications`);
  return notifications;
}

/**
 * Console helper to export to window for easy access
 */
if (typeof window !== 'undefined') {
  (window as any).MockGenWizard = {
    createNotification: createMockGenWizardNotification,
    createMultiple: createMockGenWizardNotifications,
  };
  console.log('💡 Use window.MockGenWizard.createNotification() or window.MockGenWizard.createMultiple()');
}
