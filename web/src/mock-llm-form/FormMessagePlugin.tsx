/**
 * Form Message Plugin
 *
 * Plugin wrapper that injects form rendering into assistant messages.
 * Works alongside existing message rendering without modification.
 */

import React from 'react';

import type { ChatMessage } from '../hooks/useSession';

import { DynamicFormRenderer } from './DynamicFormRenderer';
import { extractMetadataFromText } from './formMetadataParser';
import { GlobalMetadataSubmit } from './GlobalMetadataSubmit';
import { useMockForm } from './MockFormContext';
import type { FormWithId } from './types';

interface FormMessagePluginProps {
  message: ChatMessage;
  children: React.ReactNode; // Original message content
  postMetadataText?: string; // Text that appears after metadata (renders after forms)
  renderedPostContent?: React.ReactNode; // Pre-rendered post-metadata content
  onFormResponse?: (responseText: string) => void; // Callback for form response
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
}) => {
  const { state, getFormsForMessage, getMetadataBlockCount } = useMockForm();

  // Only process assistant messages
  if (message.role !== 'assistant') {
    return <React.Fragment>{children}</React.Fragment>;
  }

  // Check if message has metadata
  // Also check preMetadataText and postMetadataText for metadata tags
  const contentToCheck = message.content || '';
  const preText = message.preMetadataText || '';
  const postText = message.postMetadataText || '';
  const allText = [contentToCheck, preText, postText].join(' ');
  const { metadata } = extractMetadataFromText(allText);
  const hasMetadata = metadata?.success && metadata.metadata;

  // Get all forms associated with this message
  const messageForms = getFormsForMessage(message.id);

  // Also check for active form (backward compatibility)
  const activeForm = state.activeForm;

  // If no forms found and no metadata, don't render anything
  if (!hasMetadata && messageForms.length === 0 && !activeForm) {
    return <React.Fragment>{children}</React.Fragment>;
  }

  // Collect all forms to render
  const formsToRender: FormWithId[] = [];

  // Add forms from array (multiple forms per message)
  messageForms.forEach((form) => {
    formsToRender.push(form);
  });

  // Add metadata from message content if present
  if (hasMetadata && metadata.metadata) {
    const formId = `form-${message.id}`;
    formsToRender.push({
      ...metadata.metadata,
      formId,
      messageId: message.id,
    });
  }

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

  // If no forms to render, return children only
  if (formsToRender.length === 0) {
    return <React.Fragment>{children}</React.Fragment>;
  }

  // Check if we should show global CTA
  // Show CTA when we have at least one form (changed from requiring 3 blocks)
  // Use a small delay to ensure all async chunks are processed
  const [showGlobalCTA, setShowGlobalCTA] = React.useState(false);
  const metadataBlockCount = getMetadataBlockCount(message.id);

  React.useEffect(() => {
    // Show CTA if we have at least one form
    // Wait a bit to ensure forms are fully rendered
    if (formsToRender.length > 0) {
      const timer = setTimeout(() => {
        setShowGlobalCTA(true);
      }, 100);
      return () => clearTimeout(timer);
    }
    setShowGlobalCTA(false);
    return undefined;
  }, [metadataBlockCount, formsToRender.length]);

  return (
    <React.Fragment>
      {children}
      {/* Render all forms for this message */}
      {formsToRender.map((formToRender) => {
        const formId = formToRender.formId || `form-${message.id}`;
        return (
          <div key={formId} className="app-chat__message-form-wrapper">
            <DynamicFormRenderer
              formId={formId}
              onFormSubmit={(responseText) => {
                if (onFormResponse) {
                  onFormResponse(responseText);
                }
              }}
            />
          </div>
        );
      })}
      {/* Render global CTA after last metadata block */}
      {showGlobalCTA && (
        <div key={`global-cta-${message.id}`} className="app-chat__message-form-wrapper">
          <GlobalMetadataSubmit
            allForms={formsToRender}
            onFormSubmit={(responseText) => {
              if (onFormResponse) {
                onFormResponse(responseText);
              }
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
