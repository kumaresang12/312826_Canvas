/**
 * McpFocusArea — canvas-panel MCP component for the Focus Area feature.
 *
 * Registered in mcpComponentRegistry under uiKind: 'focus-area'.
 * CanvasMcpPanel renders this component and passes { data: { focusAreaId? } }.
 *
 * Layout: fixed-width sidebar (McpFocusAreaSidebar) + flexible upload panel (McpFocusAreaUpload).
 */

import React, { useEffect, useMemo, useState } from 'react';

import { FOCUS_AREA_MOCK_DATA } from '../focus-area/data';
import type { Capability, FocusArea, FocusAreaListResponse } from '../focus-area/types';
import McpFocusAreaSidebar from './McpFocusAreaSidebar';
import McpFocusAreaUpload from './McpFocusAreaUpload';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getDefaultSelection(
  focusAreas: FocusArea[]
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

/** Payload shape stored in CanvasTab.data and forwarded by CanvasMcpPanel as the `data` prop. */
export interface McpFocusAreaData {
  /** When provided, auto-selects the first capability of the matching focus area on mount. */
  focusAreaId?: string;
  /** Focus area list from the API. Falls back to mock data when not provided. */
  focusAreaList?: FocusAreaListResponse['focusAreaList'];
  faults?: FocusAreaListResponse['faults'];
  cachekey?: FocusAreaListResponse['cachekey'];
}

export interface McpFocusAreaProps {
  /** Forwarded by CanvasMcpPanel from CanvasTab.data. */
  data?: McpFocusAreaData;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const McpFocusArea: React.FC<McpFocusAreaProps> = ({ data }) => {
  const focusAreaId = data?.focusAreaId;

  const focusAreas = useMemo(
    () =>
      (data?.focusAreaList ?? FOCUS_AREA_MOCK_DATA.focusAreaList).filter(
        (fa) => fa.name.trim().toLowerCase() !== 'unmapped'
      ),
    [data?.focusAreaList]
  );

  const [selectedCapabilityId, setSelectedCapabilityId] = useState<string | null>(null);
  const [selectedCapability, setSelectedCapability] = useState<Capability | null>(null);

  // Auto-select on mount or when focusAreaId changes
  useEffect(() => {
    let defaultSelection: { focusArea: FocusArea; capability: Capability } | null = null;

    if (focusAreaId) {
      const targeted = focusAreas.find((fa) => fa.id === focusAreaId);
      if (targeted && targeted.capabilityList.length > 0) {
        defaultSelection = { focusArea: targeted, capability: targeted.capabilityList[0] };
      }
    }

    if (!defaultSelection) {
      defaultSelection = getDefaultSelection(focusAreas);
    }

    if (defaultSelection) {
      setSelectedCapabilityId(defaultSelection.capability.id);
      setSelectedCapability(defaultSelection.capability);
    }
  }, [focusAreaId, focusAreas]);

  const handleSelectCapability = (_fa: FocusArea, cap: Capability) => {
    setSelectedCapabilityId(cap.id);
    setSelectedCapability(cap);
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-[#f8fafc]">
      {/* Left sidebar */}
      <McpFocusAreaSidebar
        focusAreas={focusAreas}
        selectedCapabilityId={selectedCapabilityId}
        onSelectCapability={handleSelectCapability}
      />

      {/* Right panel — keyed by capability id so upload state fully resets on selection change */}
      {selectedCapability ? (
        <McpFocusAreaUpload key={selectedCapability.id} capability={selectedCapability} />
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-gray-400">
          Select a capability to get started.
        </div>
      )}
    </div>
  );
};

export default McpFocusArea;
