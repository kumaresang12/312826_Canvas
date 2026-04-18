/**
 * McpFocusArea — canvas-panel MCP component for the Focus Area feature.
 *
 * Registered in mcpComponentRegistry under uiKind: 'focus-area'.
 * CanvasMcpPanel renders this component and passes the MCP data array through props.
 * Falls back to mock data if data is not provided or not in expected format.
 *
 * Layout: fixed-width sidebar (McpFocusAreaSidebar) + flexible upload panel (McpFocusAreaUpload).
 */

import React, { useMemo, useState } from "react";

import { FOCUS_AREA_MOCK_DATA } from "../focus-area/data";
import type { FocusArea, Capability } from "../focus-area/types";
import { normalizeFocusArea, FocusAreaListResponse } from "../focus-area/types";
import McpFocusAreaSidebar from "./McpFocusAreaSidebar";
import McpFocusAreaUpload from "./McpFocusAreaUpload";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getDefaultSelection(
  focusAreas: FocusArea[],
): { focusArea: FocusArea; capability: Capability } | null {
  for (const fa of focusAreas) {
    if (fa.capabilityList.length > 0) {
      return { focusArea: fa, capability: fa.capabilityList[0] };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface McpFocusAreaProps {
  /** MCP data: Array of processes from the new MCP payload format. */
  data?: unknown;
  uiKind?: string;
  title?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const McpFocusArea: React.FC<McpFocusAreaProps> = ({ data, title }) => {
  // Convert data to internal FocusArea type and filter out unmapped
  const focusAreas = useMemo(() => {
    let areas: FocusArea[];

    // Check if data is an array (new MCP format)
    if (Array.isArray(data)) {
      areas = data.map(normalizeFocusArea);
    } else {
      // Fallback to mock data if data is not provided or not in expected format
      areas = FOCUS_AREA_MOCK_DATA.focusAreaList;
    }

    return areas.filter((fa) => fa.name.trim().toLowerCase() !== "unmapped");
  }, [data]);

  const [selectedCapabilityId, setSelectedCapabilityId] = useState<
    string | null
  >(null);
  const [selectedCapability, setSelectedCapability] =
    useState<Capability | null>(null);

  // Auto-select first capability on mount
  React.useEffect(() => {
    const defaultSelection = getDefaultSelection(focusAreas);
    if (defaultSelection) {
      setSelectedCapabilityId(defaultSelection.capability.id);
      setSelectedCapability(defaultSelection.capability);
    }
  }, [focusAreas]);

  const handleSelectCapability = (_fa: FocusArea, cap: Capability) => {
    setSelectedCapabilityId(cap.id);
    setSelectedCapability(cap);
  };

  return (
    <div className="h-full min-h-0 bg-bg-default flex flex-col">
      {title ? (
        <div className="px-6 pt-4 pb-3 border-b border-border-default bg-bg-white">
          <h1 className="text-lg font-semibold text-text-primary">{title}</h1>
        </div>
      ) : null}

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left sidebar */}
        <McpFocusAreaSidebar
          focusAreas={focusAreas}
          selectedCapabilityId={selectedCapabilityId}
          onSelectCapability={handleSelectCapability}
        />

        {/* Right panel — keyed by capability id so upload state fully resets on selection change */}
        {selectedCapability ? (
          <McpFocusAreaUpload
            key={selectedCapability.id}
            capability={selectedCapability}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-text-secondary">
            Select a capability to get started.
          </div>
        )}
      </div>
    </div>
  );
};

export default McpFocusArea;
