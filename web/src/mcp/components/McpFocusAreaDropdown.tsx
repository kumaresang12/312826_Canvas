/**
 * McpFocusAreaDropdown — Chat-panel component.
 *
 * Shows a flat Dropdown listing every focus area name (first-hierarchy only,
 * no nesting). When the user selects an item the corresponding full-screen view
 * is opened as a NEW tab in the canvas panel with the MCP data.
 */

import { Dropdown, type DropdownOption } from "@reinvention-ai/canvas-core";
import React, { useMemo, useState } from "react";

import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import { useCanvasTabStore } from "../../stores/useCanvasTabStore";
import { FOCUS_AREA_MOCK_DATA } from "../focus-area/data";
import type { FocusArea } from "../focus-area/types";
import {
  normalizeFocusArea,
  type McpPayloadProcess,
  type McpFocusAreaResponse,
} from "../focus-area/types";
import McpFocusArea from "./McpFocusArea";

export interface McpFocusAreaDropdownProps {
  /** MCP Payload: Full response data from API. Falls back to mock data if not provided. */
  payload?: McpFocusAreaResponse;
}

const McpFocusAreaDropdown: React.FC<McpFocusAreaDropdownProps> = ({
  payload,
}) => {
  const [selectedValue, setSelectedValue] = useState<string>("");

  const chatId = useCanvasSessionStore((s) => s.chatId);
  const openNewTab = useCanvasTabStore((s) => s.openNewTab);

  const resolvedList = focusAreaList ?? FOCUS_AREA_MOCK_DATA.focusAreaList;

  // Build flat options: one entry per focus area (first hierarchy only), excluding unmapped
  const options: DropdownOption[] = useMemo(() => {
    let focusAreas = FOCUS_AREA_MOCK_DATA.focusAreaList;

    if (payload?.data) {
      focusAreas = payload.data.map(normalizeFocusArea);
    }

    return focusAreas
      .filter((fa) => fa.name.trim().toLowerCase() !== "unmapped")
      .map((fa) => ({
        id: fa.id,
        label: fa.displayName,
        value: fa.id,
      }));
  }, [payload?.data]);

  const handleChange = (value: string) => {
    setSelectedValue(value);

    if (!chatId) return;

    let focusArea = FOCUS_AREA_MOCK_DATA.focusAreaList.find(
      (fa) => fa.id === value,
    );
    let payloadData: McpPayloadProcess[] =
      FOCUS_AREA_MOCK_DATA.focusAreaList.map((fa) => ({
        processName: fa.displayName,
        processId: fa.id,
        capablityList: fa.capabilityList.map((cap) => ({
          name: cap.name,
          id: cap.id,
        })),
      }));

    if (payload?.data) {
      const normalized = payload.data.map(normalizeFocusArea);
      focusArea = normalized.find((fa) => fa.id === value);
      payloadData = payload.data;
    }

    if (!focusArea) return;

    openNewTab(chatId, {
      id: `focus-area-${focusArea.id}`,
      title: focusArea.displayName,
      uiKind: "focus-area",
      component: McpFocusArea,
      data: payloadData,
      active: true,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="w-full py-2">
      <Dropdown
        options={options}
        value={selectedValue}
        placeholder="Select Focus Area…"
        onChange={handleChange}
      />
    </div>
  );
};

export default McpFocusAreaDropdown;
