import React, { useState } from 'react';
import './ThinkingThread.css';
import { Button } from '@riai/canvas-ui';
import { ChevronDown, Zap } from '@untitledui/icons';

import type { LinkItem } from '../../chatTypes';

export interface ReasoningEntry {
  id?: string;
  subject: string;
  content: string;
  kind?: 'journey_source';
  mode?: string;
  model?: string;
  links?: LinkItem[];
  eventSource?: string;
}

interface ThinkingThreadProps {
  entries: ReasoningEntry[];
}

/**
 * Renders the assistant's reasoning/thinking thread with collapsible entries.
 * journey_source entries render as a "Sources" accordion with link cards.
 * Regular entries render as step entries with a lightning icon.
 */
export const ThinkingThread: React.FC<ThinkingThreadProps> = ({ entries }) => {
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(new Set());
  const [innerExpanded, setInnerExpanded] = useState<Set<string>>(new Set());

  const toggleIndex = (i: number) =>
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });

  const toggleInner = (key: string) =>
    setInnerExpanded((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  if (!entries.length) return null;

  return (
    <div className="thinking-thread" aria-label="Reasoning steps">
      {entries.map((entry, i) => {
        const isExpanded = expandedIndices.has(i);

        if (entry.kind === 'journey_source') {
          const key = `src-${i}`;
          const isInner = innerExpanded.has(key);
          return (
            <div key={i} className="thinking-thread__sources">
              <Button
                color="tertiary"
                size="xs"
                iconTrailing={
                  <ChevronDown
                    aria-hidden
                    className={[
                      'thinking-thread__chevron',
                      isInner ? 'thinking-thread__chevron--open' : '',
                    ].filter(Boolean).join(' ')}
                  />
                }
                onPress={() => toggleInner(key)}
                aria-expanded={isInner}
                className="thinking-thread__sources-toggle"
              >
                <span className="thinking-thread__sources-label">Sources</span>
              </Button>

              {isInner && (
                <div className="thinking-thread__sources-panel">
                  {entry.mode && (
                    <div className="thinking-thread__meta-row">
                      <span className="thinking-thread__meta-label">Mode</span>
                      <span className="thinking-thread__meta-value">{entry.mode}</span>
                    </div>
                  )}
                  {entry.model && (
                    <div className="thinking-thread__meta-row">
                      <span className="thinking-thread__meta-label">Model</span>
                      <span className="thinking-thread__meta-value">{entry.model}</span>
                    </div>
                  )}
                  {entry.eventSource && (
                    <div className="thinking-thread__meta-row">
                      <span className="thinking-thread__meta-label">Origin</span>
                      <span className="thinking-thread__meta-value">{entry.eventSource}</span>
                    </div>
                  )}
                  {entry.links && entry.links.length > 0 && (
                    <ul className="thinking-thread__link-cards">
                      {entry.links.map((link, li) => (
                        <li key={li}>
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="thinking-thread__link"
                          >
                            <span className="thinking-thread__link-label">{link.label}</span>
                            {link.badge && (
                              <span className="thinking-thread__link-badge">{link.badge}</span>
                            )}
                            {link.description && (
                              <span className="thinking-thread__link-desc">{link.description}</span>
                            )}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        }

        // Regular reasoning step
        return (
          <div key={i} className="thinking-thread__entry">
            <Zap aria-hidden className="thinking-thread__entry-icon" />
            <div className="thinking-thread__entry-body">
              <Button
                color="tertiary"
                size="xs"
                onPress={() => toggleIndex(i)}
                aria-expanded={isExpanded}
                className="thinking-thread__entry-toggle"
              >
                <span className="thinking-thread__entry-subject">{entry.subject}</span>
              </Button>
              {isExpanded && (
                <p className="thinking-thread__entry-content">{entry.content}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
