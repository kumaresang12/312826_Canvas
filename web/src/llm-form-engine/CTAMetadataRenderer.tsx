/**
 * CTA Metadata Renderer
 *
 * Renders CTA buttons; click sends value via onSendMessage (same as typing and sending).
 * Future: Backend can send <metadata type="CTA"><cta label="..." value="..." /></metadata>
 */

import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { CTAButton } from './types';

export interface CTAMetadataRendererProps {
  /** Buttons to render; when omitted, demo buttons are used */
  buttons?: CTAButton[];
  /** Called when a button is clicked — same as typing value in input and sending */
  onSendMessage?: (value: string) => Promise<void>;
}

export const CTAMetadataRenderer: React.FC<CTAMetadataRendererProps> = ({
  buttons,
  onSendMessage,
}) => {
  const { t } = useTranslation('chat');

  const demoButtons = useMemo<CTAButton[]>(
    () => [
      { label: t('cta?.downloadPdf'), value: 'Download as PDF' },
      { label: t('cta?.sharePresentation'), value: 'Share Presentation with team' },
      { label: t('cta?.preview'), value: 'Preview' },
    ],
    [t],
  );

  const resolvedButtons = buttons ?? demoButtons;

  const handleClick = useCallback(
    async (value: string) => {
      if (!onSendMessage) return;
      try {
        await onSendMessage(value);
      } catch (error) {
        console.error('Failed to send CTA message:', error);
      }
    },
    [onSendMessage],
  );

  if (resolvedButtons.length === 0) return null;

  return (
    <div className="app-chat__cta-wrapper" role="group" aria-label={t('cta?.quickActionsAria')}>
      {resolvedButtons.map((btn, index) => (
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
