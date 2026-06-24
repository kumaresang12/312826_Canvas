import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import GridLayout from 'react-grid-layout';
import type { Layout, LayoutItem } from 'react-grid-layout';

import { verticalCompactor } from 'react-grid-layout';

import { useControlPlaneStore } from '../../../stores/useControlPlaneStore';
import type { Widget } from '../../../types/controlPlane';
import WidgetWrapper from '../widgets/WidgetWrapper';

interface DashboardGridProps {
  widgets: Widget[];
  dashboardId: string;
  onRemoveWidget?: (widgetId: string) => void;
}

export default function DashboardGrid({ widgets, dashboardId, onRemoveWidget }: DashboardGridProps) {
  const { updateWidget, updateWidgetLayouts } = useControlPlaneStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const measureWidth = useCallback(() => {
    if (containerRef.current) {
      const w = containerRef.current.getBoundingClientRect().width;
      if (w > 0) setContainerWidth(w);
    }
  }, []);

  useEffect(() => {
    measureWidth();
    const observer = new ResizeObserver(measureWidth);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [measureWidth]);

  const layout: LayoutItem[] = widgets.map((w) => ({
    i: w.id,
    x: w.layout.x,
    y: w.layout.y,
    w: w.layout.w,
    h: w.layout.h,
  }));

  // Save layout only on drag/resize STOP — not on every move.
  // Updating the store mid-drag would push a new layout prop back into the grid,
  // causing it to reset its internal drag state and snap the widget back.
  function saveLayout(finalLayout: Layout) {
    updateWidgetLayouts(
      dashboardId,
      finalLayout.map((item) => ({
        id: item.i,
        layout: { x: item.x, y: item.y, w: item.w, h: item.h },
      })),
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', padding: '16px' }}
    >
      {containerWidth > 0 && (
        <GridLayout
          layout={layout}
          width={containerWidth}
          gridConfig={{ cols: 12, rowHeight: 80, containerPadding: [0, 0], margin: [8, 8] }}
          dragConfig={{
            enabled: true,
            handle: '.rgl-drag-handle', // drag only from widget title bar
          }}
          resizeConfig={{ enabled: true }}
          compactor={verticalCompactor}
          onDragStop={(fl) => saveLayout(fl)}
          onResizeStop={(fl) => saveLayout(fl)}
        >
          {widgets.map((widget) => (
            <div key={widget.id} style={{ overflow: 'visible' }}>
              <WidgetWrapper
                widget={widget}
                onRemove={onRemoveWidget ? () => onRemoveWidget(widget.id) : undefined}
                onUpdate={(patch) => updateWidget(dashboardId, widget.id, patch)}
              />
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  );
}
