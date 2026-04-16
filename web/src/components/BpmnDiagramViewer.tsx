import React, { useEffect, useRef, useState } from "react";
import BpmnViewer from "bpmn-js/lib/NavigatedViewer";

import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";

type BpmnCanvasService = {
  zoom: (mode: string) => void;
  getRootElement?: () => unknown;
};

function safeFitViewport(viewer: InstanceType<typeof BpmnViewer>): void {
  const canvas = viewer.get("canvas") as BpmnCanvasService;
  // Some payloads/import timings briefly have no root element; skip fit until ready.
  if (typeof canvas.getRootElement === "function" && !canvas.getRootElement()) {
    return;
  }
  canvas.zoom("fit-viewport");
}

export interface BpmnDiagramViewerProps {
  /** BPMN 2.0 XML string to render */
  xml: string;
  /** Optional className for the wrapper */
  className?: string;
}

/**
 * BpmnDiagramViewer – renders a BPMN 2.0 XML diagram using bpmn-js.
 * Uses NavigatedViewer for pan + zoom support.
 * Fits the diagram to the viewport on mount and on XML change.
 */
const BpmnDiagramViewer: React.FC<BpmnDiagramViewerProps> = ({
  xml,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<InstanceType<typeof BpmnViewer> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    let isCancelled = false;

    // Create viewer
    const viewer = new BpmnViewer({
      container: containerRef.current,
    });
    viewerRef.current = viewer;

    // Import the XML
    void (async () => {
      try {
        setError(null);
        await viewer.importXML(xml);
        if (isCancelled || viewerRef.current !== viewer) return;
        // Fit diagram to viewport after import settles.
        requestAnimationFrame(() => {
          if (isCancelled || viewerRef.current !== viewer) return;
          try {
            safeFitViewport(viewer);
          } catch {
            // Ignore transient fit timing issues; ResizeObserver will retry.
          }
        });
      } catch (err) {
        if (isCancelled) return;
        console.error(
          "[BpmnDiagramViewer] Failed to render BPMN diagram:",
          err,
        );
        setError(
          err instanceof Error ? err.message : "Failed to render BPMN diagram",
        );
      }
    })();

    return () => {
      isCancelled = true;
      viewer.destroy();
      viewerRef.current = null;
    };
  }, [xml]);

  // Handle resize — re-fit when container dimensions change
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => {
      if (!viewerRef.current) return;
      try {
        safeFitViewport(viewerRef.current);
      } catch {
        /* viewer may not be ready yet */
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (error) {
    return (
      <div className={`bpmn-viewer bpmn-viewer--error ${className ?? ""}`}>
        <p>Failed to render BPMN diagram</p>
        <p style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
          {error}
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`bpmn-viewer ${className ?? ""}`} />
  );
};

export default BpmnDiagramViewer;
