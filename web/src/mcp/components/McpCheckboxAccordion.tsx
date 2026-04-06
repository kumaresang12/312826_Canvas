import React, { useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';

/** Nested group inside an accordion panel (e.g. "Value Levers", "Processes") */
export interface AccordionChildGroup {
  category: string;
  items: string[];
}

/** A single accordion section representing a selected value driver */
export interface AccordionOption {
  label: string;
  children?: AccordionChildGroup[];
}

export interface McpCheckboxAccordionProps {
  /** Heading above the accordion list */
  label?: string;
  name?: string;
  /** The accordion sections to render (each = one selected value driver) */
  options: AccordionOption[];
}

/**
 * McpCheckboxAccordion – read-only accordion list that renders value levers
 * and processes for each selected value driver. Shown as the IH response
 * after the user selects checkboxes and clicks Continue.
 */
export const McpCheckboxAccordion: React.FC<McpCheckboxAccordionProps> = ({
  label = '',
  name,
  options,
}) => {
  const fieldLabel = label || name || '';
  // All accordions start expanded
  const [expandedSet, setExpandedSet] = useState<Set<string>>(
    () => new Set(options.map((o) => o.label)),
  );

  const groupId = `mcp-cba-${(name ?? fieldLabel).replace(/\s/g, '-')}`;

  const handleToggleExpand = (optLabel: string) => {
    setExpandedSet((prev) => {
      const n = new Set(prev);
      if (n.has(optLabel)) n.delete(optLabel);
      else n.add(optLabel);
      return n;
    });
  };

  return (
    <div className="mcp-cba" aria-labelledby={fieldLabel ? groupId : undefined}>
      {fieldLabel && (
        <div id={groupId} className="mcp-field__group-heading">
          {fieldLabel}
        </div>
      )}

      <div className="mcp-cba__list">
        {options.map((opt) => {
          const isExpanded = expandedSet.has(opt.label);
          const hasChildren = opt.children && opt.children.length > 0;

          return (
            <div key={opt.label} className="mcp-cba__item">
              {hasChildren ? (
                <div className="mcp-cba__accordion">
                  <button
                    type="button"
                    className="mcp-cba__accordion-header"
                    onClick={() => handleToggleExpand(opt.label)}
                    aria-expanded={isExpanded}
                  >
                    <span className="mcp-cba__accordion-title">{opt.label}</span>
                    <FiChevronDown
                      className={`mcp-cba__chevron${isExpanded ? ' mcp-cba__chevron--open' : ''}`}
                      aria-hidden
                    />
                  </button>

                  {isExpanded && (
                    <div className="mcp-cba__accordion-body">
                      {opt.children!.map((group) => (
                        <div key={group.category} className="mcp-cba__group">
                          <div className="mcp-cba__group-title">{group.category}</div>
                          <ul className="mcp-cba__group-items">
                            {group.items.map((item) => (
                              <li key={item} className="mcp-cba__group-item">
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mcp-cba__accordion">
                  <div className="mcp-cba__accordion-header mcp-cba__accordion-header--static">
                    <span className="mcp-cba__accordion-title">{opt.label}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
