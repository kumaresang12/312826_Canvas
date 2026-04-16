import React from "react";
import BpmnDiagramViewer from "../../components/BpmnDiagramViewer";

export interface McpBpmnFieldProps {
  /** BPMN 2.0 XML string to render */
  xml: string;
  /** Optional label/title for the diagram */
  label?: string;
}

/**
 * McpBpmnField – wrapper component that renders a BPMN diagram within MCP form flows.
 * Integrates BpmnDiagramViewer into the MCP field rendering system.
 */
export const McpBpmnField: React.FC<McpBpmnFieldProps> = ({ xml, label }) => {
  return (
    <div className="mcp-bpmn-field">
      {label && <label className="mcp-field-label">{label}</label>}
      <BpmnDiagramViewer xml={xml} className="mcp-bpmn-viewer" />
    </div>
  );
};
