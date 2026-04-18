/**
 * McpFocusArea — canvas-panel MCP component for the Focus Area feature.
 *
 * Registered in mcpComponentRegistry under uiKind: 'focus-area'.
 * CanvasMcpPanel renders this component and passes the MCP data array through props.
 * Falls back to mock data if data is not provided or not in expected format.
 *
 * Layout: fixed-width sidebar (McpFocusAreaSidebar) + flexible upload panel (McpFocusAreaUpload).
 */

import React, { useEffect, useMemo, useState } from "react";

import { FOCUS_AREA_MOCK_DATA } from "../focus-area/data";
import { normalizeFocusArea } from "../focus-area/types";
import type { FocusArea, Capability, McpPayloadProcess } from "../focus-area/types";
import McpFocusAreaSidebar from "./McpFocusAreaSidebar";
import McpFocusAreaUpload, { type HitlUploadFields } from "./McpFocusAreaUpload";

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
  /**
   * MCP data — two accepted shapes:
   *   1. Legacy: a plain array of McpPayloadProcess (direct `data` field from mcp-ui)
   *   2. Current: the full parsed mcp-ui object `{ uiKind, data: [...], workflow_id, step_id, ... }`
   *      useSession.ts now passes the full object for focus-area so workflow_id is not lost.
   */
  data?: unknown;
  uiKind?: string;
  title?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const McpFocusArea: React.FC<McpFocusAreaProps> = ({ data, title }) => {
  // Resolve the raw items array from either shape:
  //   - plain array  (legacy)
  //   - full parsed object { data: [...], workflow_id, ... }  (current)
  const rawItems: unknown[] | null = useMemo(() => {
    if (Array.isArray(data)) return data as unknown[];
    if (data && typeof data === "object") {
      const inner = (data as Record<string, unknown>).data;
      if (Array.isArray(inner)) return inner as unknown[];
    }
    return null;
  }, [data]);

  // Extract workflow_id from the full parsed object (present when useSession passes the
  // complete mcp-ui payload instead of just the inner data array).
  const workflowId = useMemo<string | undefined>(() => {
    if (!data || Array.isArray(data) || typeof data !== "object") return undefined;
    return (data as Record<string, unknown>).workflow_id as string | undefined;
  }, [data]);

  const stepId = useMemo<string | undefined>(() => {
    if (!data || Array.isArray(data) || typeof data !== "object") return undefined;
    return (data as Record<string, unknown>).step_id as string | undefined;
  }, [data]);

  // Convert data to internal FocusArea type and filter out unmapped
  const focusAreas = useMemo(() => {
    let areas: FocusArea[];

    if (rawItems) {
      areas = rawItems.map((item) => normalizeFocusArea(item as McpPayloadProcess));
    } else {
      // Fallback to mock data if data is not provided or not in expected format
      areas = FOCUS_AREA_MOCK_DATA.focusAreaList;
    }

    return areas.filter((fa) => fa.name.trim().toLowerCase() !== "unmapped");
  }, [rawItems]);

  const [selectedCapabilityId, setSelectedCapabilityId] = useState<
    string | null
  >(null);
  const [selectedCapability, setSelectedCapability] =
    useState<Capability | null>(null);

  // ── HITL upload correlation fields ────────────────────────────────────────
  // Lifted here so they survive capability switches (McpFocusAreaUpload is
  // remounted when the selected capability changes, so a listener inside it
  // would miss events that fired before the new instance mounted).
  const [hitlUploadFields, setHitlUploadFields] = useState<HitlUploadFields>({
    workflow_id: workflowId,
    step_id:     stepId,
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<HitlUploadFields>).detail;
      if (detail) setHitlUploadFields((prev) => ({ ...prev, ...detail }));
    };
    window.addEventListener("hitl-file-upload-request", handler);
    return () => window.removeEventListener("hitl-file-upload-request", handler);
  }, []);

  // Auto-select first capability on mount
  useEffect(() => {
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
            workflowId={hitlUploadFields.workflow_id}
            stepId={hitlUploadFields.step_id}
            hitlUploadFields={hitlUploadFields}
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
