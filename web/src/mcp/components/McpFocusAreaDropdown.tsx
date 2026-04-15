/**
 * McpFocusAreaDropdown — Chat-panel component.
 *
 * Shows a flat Dropdown listing every focus area name (first-hierarchy only,
 * no nesting). When the user selects an item the corresponding full-screen view
 * is opened as a NEW tab in the canvas panel.
 */

import { Dropdown, type DropdownOption } from '@reinvention-ai/canvas-core';
import React, { useMemo, useState } from 'react';

import { useCanvasSessionStore } from '../../stores/canvasSessionStore';
import { useCanvasTabStore } from '../../stores/useCanvasTabStore';
import { FOCUS_AREA_MOCK_DATA } from '../focus-area/data';
import McpFocusArea, { type McpFocusAreaData } from './McpFocusArea';

const McpFocusAreaDropdown: React.FC = () => {
  const [selectedValue, setSelectedValue] = useState<string>('');

  const chatId = useCanvasSessionStore((s) => s.chatId);
  const openNewTab = useCanvasTabStore((s) => s.openNewTab);

  // Build flat options: one entry per focus area (first hierarchy only), excluding unmapped
  const options: DropdownOption[] = useMemo(
    () =>
      FOCUS_AREA_MOCK_DATA.focusAreaList
        .filter((fa) => fa.name.trim().toLowerCase() !== 'unmapped')
        .map((fa) => ({
          id: fa.id,
          label: fa.displayName,
          value: fa.id,
        })),
    []
  );

  const handleChange = (value: string) => {
    setSelectedValue(value);

    if (!chatId) return;

    const focusArea = FOCUS_AREA_MOCK_DATA.focusAreaList.find((fa) => fa.id === value);
    if (!focusArea) return;

    openNewTab(chatId, {
      id: `focus-area-${focusArea.id}`,
      title: focusArea.displayName,
      uiKind: 'focus-area',
      component: McpFocusArea,
      data: { focusAreaId: focusArea.id } satisfies McpFocusAreaData,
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
