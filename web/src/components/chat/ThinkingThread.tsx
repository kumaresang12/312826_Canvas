import React, { useState } from 'react';
import { BsChevronDown, BsChevronUp, BsLightningChargeFill } from 'react-icons/bs';

export interface ReasoningEntry {
  subject: string;
  content: string;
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
        return (
          <div key={index} className="thinking-thread__entry">
            <button
              type="button"
              className="thinking-thread__header"
              onClick={() => hasContent && toggle(index)}
              aria-expanded={hasContent ? isExpanded : undefined}
              disabled={!hasContent}
            >
              <span className="thinking-thread__icon-wrapper" aria-hidden="true">
                <BsLightningChargeFill className="thinking-thread__icon" />
              </span>
              <span className="thinking-thread__subject">{entry.subject}</span>
              {hasContent && (
                <span className="thinking-thread__chevron" aria-hidden="true">
                  {isExpanded ? <BsChevronUp /> : <BsChevronDown />}
                </span>
              )}
            </button>
            {isExpanded && hasContent && (
              <div className="thinking-thread__content" role="region">
                {entry.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
