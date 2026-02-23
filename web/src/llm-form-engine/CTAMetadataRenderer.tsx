/**
 * CTA Metadata Renderer
 *
 * Renders CTA buttons; click sends value via onSendMessage (same as typing and sending).
 * Future: Backend can send <metadata type="CTA"><cta label="..." value="..." /></metadata>
 */

import React, { useCallback } from 'react';

import type { CTAButton } from './types';
/** Demo-phase default buttons (always shown when no CTA part from backend) */
const DEMO_CTA_BUTTONS: CTAButton[] = [
    { label: 'Download as PDF', value: 'Download as PDF' },
    { label: 'Share Presentation with team', value: 'Share Presentation with team' },
    { label: 'Preview', value: 'Preview' },
  ];
  
  export interface CTAMetadataRendererProps {
    /** Buttons to render; when omitted, demo buttons are used */
    buttons?: CTAButton[];
    /** Called when a button is clicked — same as typing value in input and sending */
    onSendMessage?: (value: string) => Promise<void>;
  }
  
  export const CTAMetadataRenderer: React.FC<CTAMetadataRendererProps> = ({
    buttons = DEMO_CTA_BUTTONS,
    onSendMessage,
  }) => {
    const handleClick = useCallback(
      async (value: string) => {
        if (!onSendMessage) return;
        try {
          await onSendMessage(value);
        } catch (error) {
          console.error('Failed to send CTA message:', error);
        }
      },
      [onSendMessage]
    );
  
    if (buttons.length === 0) return null;
  
    return (
      <div className="app-chat__cta-wrapper" role="group" aria-label="Quick actions">
        {buttons.map((btn, index) => (
          <button
            key={`${btn.value}-${index}`}
            type="button"
            className="app-chat__cta-button"
            onClick={() => handleClick(btn.value)}
            disabled={!onSendMessage}
          >
            {btn.label}
          </button>
        ))}
      </div>
    );
  };