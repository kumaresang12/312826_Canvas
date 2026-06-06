/**
 * Form Message Plugin
 *
 * Plugin wrapper that injects form rendering into assistant messages.
 * Works alongside existing message rendering without modification.
 */

import React from 'react';

import type { ChatMessage } from '../hooks/useSession';
import { useConversationTitleStore, useStrategyFlowStore } from '../stores';
import { getInitializingJourneyDocument } from '../utils/journeyFlowTypes';

import { DynamicFormRenderer } from './DynamicFormRenderer';
import { GlobalMetadataSubmit } from './GlobalMetadataSubmit';
import { useLLMForm } from './LLMFormContext';
import type { FormWithId } from './types';

interface FormMessagePluginProps {
  message: ChatMessage;
  children: React.ReactNode; // Original message content
  postMetadataText?: string; // Text that appears after metadata (renders after forms)
  renderedPostContent?: React.ReactNode; // Pre-rendered post-metadata content
  onFormResponse?: (responseText: string) => void; // Callback for form response
  onMetadataSubmit?: (messageId: string) => void; // Callback when metadata form is submitted
  projectId?: string;
  chatSessionId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  onAddUserMessageOnly?: (content: string) => void;
  /** Session-level handler for ConversationTitle; when provided, avoids per-message overwrites. */
  onConversationTitleDetected?: (title: string) => void;
  /** Tool lock: activate when GeneratePPT metadata renders */
  onActivateGeneratePPTLock?: (messageId: string) => void;
  /** Tool lock: release when GeneratePPT button is clicked */
  onReleaseToolLock?: () => void;
}

/**
 * Form Message Plugin Component
 *
 * Wraps assistant messages and conditionally renders forms if metadata is detected.
 * Does not modify the original message rendering.
 */
export const FormMessagePlugin: React.FC<FormMessagePluginProps> = ({
  message,
  children,
  postMetadataText,
  renderedPostContent,
  onFormResponse,
  onMetadataSubmit,
  projectId,
  chatSessionId,
  onAppendPPTArtifact,
  onGeneratePPTFailed,
  onAddUserMessageOnly,
  onConversationTitleDetected: onConversationTitleDetectedFromParent,
  onActivateGeneratePPTLock,
  onReleaseToolLock,
}) => {
  // All hooks must be called at the top level, before any conditional returns
  const { state, getFormsForMessage, getMetadataBlockCount } = useLLMForm();
  const setConversationTitle = useConversationTitleStore((s) => s.setConversationTitle);
  const storeDocument = useStrategyFlowStore((s) => s.document);
  const setDocument = useStrategyFlowStore((s) => s.setDocument);
  const updateDocument = useStrategyFlowStore((s) => s.updateDocument);
  const storeDocumentRef = React.useRef(storeDocument);
  storeDocumentRef.current = storeDocument;
  const [showGlobalCTA, setShowGlobalCTA] = React.useState(false);
  const [validationErrors, setValidationErrors] = React.useState<
    Record<string, Record<string, string>>
  >({});
  const [isSubmitted, setIsSubmitted] = React.useState(false);

  // Only process assistant messages
  if (message.role !== 'assistant') {
    return <React.Fragment>{children}</React.Fragment>;
  }

  // CRITICAL: Get all forms associated with this message (from event system ONLY)
  // Metadata must come from event system - stream handler dispatches events when metadata completes
  // Do NOT parse from text - text should never contain metadata tags
  const messageForms = getFormsForMessage(message.id);

  // Determine if we have metadata: only from event system (forms array)
  // Text parsing removed - metadata is extracted at stream layer, not UI layer
  const hasMetadata = messageForms.length > 0;

  // Also check for active form (backward compatibility)
  const activeForm = state.activeForm;

  // Collect all forms to render
  const formsToRender: FormWithId[] = [];

  // Add forms from array (multiple forms per message)
  messageForms.forEach((form) => {
    formsToRender.push(form);
  });

  // UI layer safety: Remove duplicates by instanceId (extra guard)
  // This ensures no duplicate forms are rendered even if deduplication at registration layer fails
  const removeDuplicatesByInstanceId = (forms: FormWithId[]): FormWithId[] => {
    const map = new Map<string, FormWithId>();
    forms.forEach((f) => {
      const key = f.instanceId || f.formId;
      if (!map.has(key)) {
        map.set(key, f);
      }
    });
    return Array.from(map.values());
  };

  // Deduplicate forms before rendering
  const uniqueForms = removeDuplicatesByInstanceId(formsToRender);

  // Session-level handler takes precedence (passed from ChatPanel); otherwise per-message fallback with same retention.
  const conversationTitleDetectedRef = React.useRef(false);
  const handleConversationTitleDetected = React.useMemo(() => {
    if (onConversationTitleDetectedFromParent) return onConversationTitleDetectedFromParent;
    return (title: string) => {
      if (conversationTitleDetectedRef.current) return;
      conversationTitleDetectedRef.current = true;
      setConversationTitle(title, chatSessionId);
      const current = storeDocumentRef.current;
      const hasCanvasData =
        current != null && (current.steps?.length > 0 || (current.phases?.length ?? 0) > 0);
      if (hasCanvasData) {
        updateDocument((prev) =>
          prev
            ? {
                ...prev,
                workflow: {
                  ...prev.workflow,
                  id: prev.workflow?.id ?? 'workflow',
                  title,
                },
              }
            : prev
        );
      } else {
        setDocument(getInitializingJourneyDocument(title));
      }
    };
  }, [
    onConversationTitleDetectedFromParent,
    setConversationTitle,
    chatSessionId,
    setDocument,
    updateDocument,
  ]);

  // Metadata must come ONLY from event system (stream handler dispatches events)
  // Text parsing fallback removed - metadata is extracted at stream layer

  // Add active form if it matches this message (backward compatibility)
  if (activeForm && activeForm.formId && activeForm.formId.startsWith(`form-${message.id}`)) {
    // Check if not already in array
    if (!formsToRender.find((f) => f.formId === activeForm.formId)) {
      formsToRender.push({
        ...activeForm,
        messageId: message.id,
      } as FormWithId);
    }
  }

  // Get metadata block count for effect dependency
  const metadataBlockCount = getMetadataBlockCount(message.id);

  // Effect to show global CTA when forms are available
  React.useEffect(() => {
    // Show CTA if we have at least one form
    // Wait a bit to ensure forms are fully rendered
    if (uniqueForms.length > 0) {
      const timer = setTimeout(() => {
        setShowGlobalCTA(true);
      }, 100);
      return () => clearTimeout(timer);
    }
    setShowGlobalCTA(false);
    return undefined;
  }, [metadataBlockCount, formsToRender.length]);

  // If no forms found and no metadata, don't render anything
  if (!hasMetadata && messageForms.length === 0 && !activeForm) {
    return <React.Fragment>{children}</React.Fragment>;
  }

  // If no forms to render, return children only
  if (uniqueForms.length === 0) {
    return <React.Fragment>{children}</React.Fragment>;
  }

  return (
    <React.Fragment>
      {children}
      {/* Render all unique forms for this message (deduplicated by instanceId) */}
      {uniqueForms.map((formToRender) => {
        const formId = formToRender.formId || `form-${message.id}`;
        return (
          <div key={formId} className="app-chat__message-form-wrapper">
            <DynamicFormRenderer
              formId={formId}
              messageId={message.id}
              onFormSubmit={(responseText) => {
                if (onFormResponse) {
                  onFormResponse(responseText);
                }
              }}
              onAddUserMessageOnly={onAddUserMessageOnly}
              validationErrors={validationErrors[formToRender.instanceId || formId]}
              isSubmitted={isSubmitted}
              onConversationTitleDetected={handleConversationTitleDetected}
              projectId={projectId}
              chatSessionId={chatSessionId}
              onAppendPPTArtifact={onAppendPPTArtifact}
              onGeneratePPTFailed={onGeneratePPTFailed}
              onActivateGeneratePPTLock={onActivateGeneratePPTLock}
              onReleaseToolLock={onReleaseToolLock}
            />
          </div>
        );
      })}
      {/* Render global CTA after last metadata block */}
      {showGlobalCTA && (
        <div key={`global-cta-${message.id}`} className="app-chat__message-form-wrapper">
          <GlobalMetadataSubmit
            allForms={uniqueForms}
            onFormSubmit={(responseText) => {
              if (onFormResponse) {
                onFormResponse(responseText);
              }
              // Mark metadata as submitted when form is successfully submitted
              if (onMetadataSubmit) {
                onMetadataSubmit(message.id);
              }
            }}
            onValidationErrorsChange={(errors) => {
              setValidationErrors(errors);
            }}
            onIsSubmittedChange={(submitted) => {
              setIsSubmitted(submitted);
            }}
          />
        </div>
      )}
      {/* Render post-metadata text after forms */}
      {postMetadataText && (
        <div className="app-chat__message-content app-chat__message-content--post-metadata">
          {message.isStreaming ? (
            <span>{postMetadataText || '\u00A0'}</span>
          ) : (
            renderedPostContent || postMetadataText || ''
          )}
        </div>
      )}
    </React.Fragment>
  );
};
