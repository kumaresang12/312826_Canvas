/**
 * McpFocusAreaSidebar — left panel for the Focus Area canvas component.
 *
 * Renders focus-area section headers and their capability items.
 * Active capability is highlighted with a purple indicator bar.
 */

import React from "react";

import type { Capability, FocusArea } from "../focus-area/types";

export interface McpFocusAreaSidebarProps {
  focusAreas: FocusArea[];
  selectedCapabilityId: string | null;
  onSelectCapability: (focusArea: FocusArea, capability: Capability) => void;
}

const McpFocusAreaSidebar: React.FC<McpFocusAreaSidebarProps> = ({
  focusAreas,
  selectedCapabilityId,
  onSelectCapability,
}) => {
  return (
    <aside
      className="w-64 shrink-0 border-r border-border-default bg-bg-white flex flex-col overflow-y-auto"
      aria-label="Focus Areas"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-border-default">
        <h2 className="text-sm font-semibold text-text-secondary tracking-wide">
          Focus Areas
        </h2>
        <button
          type="button"
          className="text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
          aria-label="Filter focus areas"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
        </button>
      </div>

      {/* Focus area list */}
      <nav className="flex-1 py-3 px-3">
        {focusAreas.map((fa) => (
          <div key={fa.id} className="mb-4">
            {/* Section header */}
            <div className="px-2 pt-1 pb-1.5">
              <span className="text-xs font-semibold text-text-tertiary uppercase tracking-wide leading-tight">
                {fa.displayName}
              </span>
            </div>

            {/* Capability items */}
            {fa.capabilityList.length === 0 ? (
              <p className="px-2 py-1 text-xs text-text-secondary italic">
                No capabilities available
              </p>
            ) : (
              fa.capabilityList.map((cap) => {
                const isActive = cap.id === selectedCapabilityId;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => onSelectCapability(fa, cap)}
                    aria-current={isActive ? "true" : undefined}
                    className={[
                      "w-full text-left px-3 py-2 text-sm rounded-lg transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus relative",
                      isActive
                        ? "bg-bg-hover-light text-primary font-medium"
                        : "text-text-primary hover:bg-bg-hover-light font-normal",
                    ].join(" ")}
                  >
                    {isActive && (
                      <span
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-3/5 rounded-r-full bg-primary"
                        aria-hidden="true"
                      />
                    )}
                    {cap.name}
                  </button>
                );
              })
            )}
          </div>
        ))}
      </nav>
    </aside>
  );
};

export default McpFocusAreaSidebar;
