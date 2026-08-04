import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BsChevronDown,
  BsLightningCharge,
  BsArrowUpRight,
  BsCheckCircle,
} from 'react-icons/bs';
import type { LinkItem } from '../../hooks/sessionTypes';

export interface ReasoningEntry {
  id?: string;
  subject: string;
  content: string;
  kind?: 'journey_source';
  mode?: string;
  model?: string;
  reason?: string;
  links?: LinkItem[];
  eventSource?: string | null;
}

interface ThinkingThreadProps {
  entries: ReasoningEntry[];
}

export default function ThinkingThread({ entries }: ThinkingThreadProps) {
  const { t } = useTranslation('chat');
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(new Set());
  const [innerExpanded, setInnerExpanded] = useState<Set<string>>(new Set());

  const toggle = (index: number) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleInner = (key: string) => {
    setInnerExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  if (!entries || entries.length === 0) return null;

  return (
    <div
      className="thinking-thread"
      aria-label={t('thinkingThread.ariaLabel', { keySeparator: '.' })}
    >
      {entries.map((entry, index) => {
        const isExpanded = expandedIndices.has(index);
        const isLast = index === entries.length - 1;

        if (entry.kind === 'journey_source') {
          const links = entry.links ?? [];
          const hasLinks = links.length > 0;
          const hasMeta = !!(entry.mode || entry.model || entry.reason);
          const hasExpanded = hasMeta || hasLinks;

          return (
            <div key={index} className="thinking-thread__sources">
              <button
                type="button"
                className="thinking-thread__sources-header"
                onClick={() => hasExpanded && toggle(index)}
                aria-expanded={hasExpanded ? isExpanded : undefined}
                disabled={!hasExpanded}
              >
                <span className="thinking-thread__sources-title">
                  {t('thinkingThread.sources', { keySeparator: '.' })}
                </span>
                {hasExpanded && (
                  <BsChevronDown
                    className={`thinking-thread__chevron ${isExpanded ? 'thinking-thread__chevron--open' : ''}`}
                  />
                )}
              </button>

              {isExpanded && hasExpanded && (
                <div className="thinking-thread__sources-panel">
                  {/* Mode / Model / Reason rows */}
                  {(hasMeta || entry.eventSource) && (
                    <>
                      <div className="thinking-thread__sources-divider" />
                      <div className="thinking-thread__source-meta">
                        {(entry.mode || entry.model) && (
                          <div className="thinking-thread__meta-row">
                            {entry.mode && (
                              <div className="thinking-thread__meta-item">
                                <strong>{t('thinkingThread.mode', { keySeparator: '.' })}</strong>{' '}
                                {entry.mode}
                              </div>
                            )}
                            {entry.model && (
                              <div
                                className="thinking-thread__meta-item thinking-thread__meta-item--model"
                                title={entry.model}
                              >
                                <strong>{t('thinkingThread.model', { keySeparator: '.' })}</strong>{' '}
                                <span className="thinking-thread__meta-value thinking-thread__meta-value--truncate">
                                  {entry.model}
                                </span>
                              </div>
                            )}

                          </div>
                        )}
                        {entry.eventSource && (
                          <div className="thinking-thread__meta-item" style={{ lineHeight: '10px' }}>
                            <strong>{t('thinkingThread.origin', { keySeparator: '.' })}</strong>{' '}
                            {entry.eventSource.trim().toLowerCase() === 'method1'
                              ? t('thinkingThread.methodOne', { keySeparator: '.' })
                              : entry.eventSource}
                          </div>
                        )}
                        {entry.reason && (
                          <div className="thinking-thread__meta-row">
                            <div className="thinking-thread__meta-item">
                              <strong>{t('thinkingThread.reason', { keySeparator: '.' })}</strong>{' '}
                              {entry.reason}
                            </div>
                          </div>
                        )}
                      </div>
                      {/* Bottom divider after meta — always shown */}
                      <div className="thinking-thread__sources-divider" />
                    </>
                  )}

                  {/* Links section — bullet-thread item that expands to show link list */}
                  {hasLinks && (
                    <div className="thinking-thread__sources-items">
                      {(() => {
                        const innerKey = `links-${index}`;
                        const linksOpen = innerExpanded.has(innerKey);
                        return (
                          <div className="thinking-thread__sources-item">
                            <div className="thinking-thread__sources-item-icon-col">
                              <span className="thinking-thread__sources-bullet" aria-hidden="true" />
                              <div className="thinking-thread__sources-item-connector" />
                            </div>
                            <div className="thinking-thread__sources-item-body">
                              <button
                                type="button"
                                className="thinking-thread__sources-item-header"
                                onClick={() => toggleInner(innerKey)}
                                aria-expanded={linksOpen}
                              >
                                <span className="thinking-thread__sources-item-text">
                                  {entry.eventSource === "LLM"
                                    ? t('thinkingThread.searchedWeb', { keySeparator: '.' })
                                    : t('thinkingThread.searchedInternal', { keySeparator: '.' })}{' '}
                                  {t('thinkingThread.sourcesCount', {
                                    count: links.length,
                                    keySeparator: '.',
                                  })}
                                </span>
                                <BsChevronDown
                                  className={`thinking-thread__chevron ${linksOpen ? 'thinking-thread__chevron--open' : ''}`}
                                />
                              </button>
                              {linksOpen && (
                                <ul className="thinking-thread__link-cards">
                                  {links.map((link, li) => (
                                    <li key={li}>
                                      <a
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="thinking-thread__link-card"
                                        aria-label={link.label || link.url}
                                        title={link.label || link.url}
                                      >
                                        <span
                                          className="thinking-thread__link-card-bullet"
                                          aria-hidden="true"
                                        />
                                        <div className="thinking-thread__link-card-body">
                                          <div className="thinking-thread__link-card-title-row">
                                            <span className="thinking-thread__link-card-title" title={link.label || link.url}>
                                              {link.label || link.url}
                                            </span>
                                            {link.badge && (
                                              <span className="thinking-thread__link-card-badge">
                                                {link.badge}
                                              </span>
                                            )}
                                          </div>
                                          {link.description && (
                                            <p className="thinking-thread__link-card-desc">
                                              {link.description}
                                            </p>
                                          )}
                                        </div>
                                        <span
                                          className="thinking-thread__link-card-arrow"
                                          aria-hidden="true"
                                        >
                                          <BsArrowUpRight />
                                        </span>
                                      </a>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        }

        const hasContent = !!entry.content;
        const isDone = entry.subject?.trim().toLowerCase() === 'done';

        // Hide "Done" unless the nearest preceding journey_source entry both
        // has links AND is expanded. Keeps the completion marker tied to the
        // Sources dropdown state and only shown when there are sources/links.
        if (isDone) {
          let sourceIdx = -1;
          for (let i = index - 1; i >= 0; i--) {
            if (entries[i].kind === 'journey_source') {
              sourceIdx = i;
              break;
            }
          }
          if (sourceIdx === -1) return null;
          const sourceEntry = entries[sourceIdx];
          const sourceHasLinks = (sourceEntry.links?.length ?? 0) > 0;
          if (!sourceHasLinks) return null;
          if (!expandedIndices.has(sourceIdx)) return null;
        }

        return (
          <div key={index} className="thinking-thread__entry">
            {/* Icon column with vertical connector line */}
            <div className="thinking-thread__icon-col">
              <div
                className={`thinking-thread__icon-box ${isDone ? 'thinking-thread__icon-box--done' : ''
                  }`}
              >
                {isDone ? (
                  <BsCheckCircle className="thinking-thread__icon thinking-thread__icon--done" />
                ) : (
                  <BsLightningCharge className="thinking-thread__icon" />
                )}
              </div>
              {!isLast && <div className="thinking-thread__connector" />}
            </div>

            {/* Content column */}
            <div className="thinking-thread__body">
              <button
                type="button"
                className="thinking-thread__header"
                onClick={() => hasContent && toggle(index)}
                aria-expanded={hasContent ? isExpanded : undefined}
                disabled={!hasContent}
              >
                <span className="thinking-thread__subject">{entry.subject}</span>
                {hasContent && (
                  <BsChevronDown
                    className={`thinking-thread__chevron ${isExpanded ? 'thinking-thread__chevron--open' : ''}`}
                  />
                )}
              </button>

              {isExpanded && hasContent && (
                <div className="thinking-thread__content">
                  <p className="thinking-thread__detail-text">{entry.content}</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
