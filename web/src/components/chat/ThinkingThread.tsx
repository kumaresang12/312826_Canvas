import React, { useState } from 'react';
import { BsChevronDown, BsLightningCharge } from 'react-icons/bs';
import { LuGlobe } from 'react-icons/lu';

export interface ReasoningEntry {
  subject: string;
  content: string;
  kind?: 'journey_source';
}

interface ThinkingThreadProps {
  entries: ReasoningEntry[];
}

export default function ThinkingThread({ entries }: ThinkingThreadProps) {
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(new Set());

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

  if (!entries || entries.length === 0) return null;

  return (
    <div className="thinking-thread" aria-label="Reasoning steps">
      {entries.map((entry, index) => {
        const isExpanded = expandedIndices.has(index);
        const hasContent = !!entry.content;
        const isLast = index === entries.length - 1;

        return (
          <div key={index} className="thinking-thread__entry">
            {/* Icon column with vertical connector line */}
            <div className="thinking-thread__icon-col">
              <div className="thinking-thread__icon-box">
                {entry.kind === 'journey_source' ? (
                  <LuGlobe className="thinking-thread__icon" />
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
