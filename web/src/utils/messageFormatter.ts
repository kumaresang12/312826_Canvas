import React from 'react';

/**
 * Message formatting utilities
 * Safely formats assistant messages with structured content (headings, lists, emphasis)
 */

export interface FormattedContent {
  type: 'text' | 'heading' | 'list' | 'phase';
  content: string;
  level?: number; // For headings (1-6)
  items?: string[]; // For lists
  phaseNumber?: number; // For phases
}

/**
 * Parse message content into structured format
 * Handles headings, lists, and phase markers safely
 */
export function parseMessageContent(content: string): FormattedContent[] {
  const parts: FormattedContent[] = [];
  const lines = content.split('\n');
  let currentList: string[] = [];
  let currentText = '';

  const flushList = () => {
    if (currentList.length > 0) {
      parts.push({
        type: 'list',
        content: '',
        items: [...currentList],
      });
      currentList = [];
    }
  };

  const flushText = () => {
    if (currentText.trim()) {
      parts.push({
        type: 'text',
        content: currentText.trim(),
      });
      currentText = '';
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Check for phase markers (Phase 1, Phase 2, Phase 3, etc.)
    const phaseMatch = line.match(/^Phase\s+(\d+)[:.]?\s*(.*)$/i);
    if (phaseMatch) {
      flushList();
      flushText();
      const phaseNumber = parseInt(phaseMatch[1], 10);
      const phaseTitle = phaseMatch[2] || `Phase ${phaseNumber}`;
      parts.push({
        type: 'phase',
        content: phaseTitle,
        phaseNumber,
      });
      continue;
    }

    // Check for headings (# Heading or ## Heading)
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      flushText();
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      parts.push({
        type: 'heading',
        content: headingText,
        level: Math.min(level, 6), // Cap at h6
      });
      continue;
    }

    // Check for list items (- item or * item)
    const listMatch = line.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      flushText();
      currentList.push(listMatch[1].trim());
      continue;
    }

    // Regular text line
    if (line) {
      flushList();
      currentText += (currentText ? '\n' : '') + line;
    } else {
      // Empty line - flush current accumulators
      flushList();
      flushText();
    }
  }

  // Flush any remaining content
  flushList();
  flushText();

  return parts.length > 0 ? parts : [{ type: 'text', content }];
}

/**
 * Safely render formatted content to React elements
 * XSS-safe rendering
 */
export function renderFormattedContent(parts: FormattedContent[]): React.ReactNode[] {
  return parts.map((part, index) => {
    switch (part.type) {
      case 'heading': {
        const level = Math.min(part.level || 2, 6);
        const headingTag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
        return React.createElement(
          headingTag,
          {
            key: `heading-${index}`,
            className: 'app-chat__message-heading',
          },
          part.content
        );
      }

      case 'list':
        return React.createElement(
          'ul',
          {
            key: `list-${index}`,
            className: 'app-chat__message-list',
          },
          part.items?.map((item, itemIndex) =>
            React.createElement(
              'li',
              {
                key: `item-${itemIndex}`,
                className: 'app-chat__message-list-item',
              },
              item
            )
          )
        );

      case 'phase':
        return React.createElement(
          'div',
          {
            key: `phase-${index}`,
            className: `app-chat__message-phase app-chat__message-phase--${part.phaseNumber}`,
          },
          React.createElement(
            'span',
            { className: 'app-chat__message-phase-label' },
            `Phase ${part.phaseNumber}`
          ),
          part.content &&
            React.createElement(
              'span',
              { className: 'app-chat__message-phase-title' },
              part.content
            )
        );

      case 'text':
      default:
        // Simple text rendering - can be enhanced to support bold/italic if needed
        return React.createElement(
          'p',
          {
            key: `text-${index}`,
            className: 'app-chat__message-text',
          },
          part.content
        );
    }
  });
}
