/**
 * Value Drivers Flow Chart using React Flow (@xyflow/react).
 * Displays Value Drivers → Value Levers → Processes in a hierarchical flow.
 * Edges are hidden by default and shown only when hovering on a value driver.
 */

import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';

import '@xyflow/react/dist/style.css';

// ============ Types ============

export interface ProcessItem {
  id: string;
  name: string;
}

export interface ValueLever {
  id: string;
  name: string;
  kpi: string;
  processes: ProcessItem[];
}

export interface ValueDriver {
  id: string;
  name: string;
  metric: string;
  valueLevers: ValueLever[];
}

export interface ValueDriversData {
  valueDrivers: ValueDriver[];
}

// ============ Node Data Types ============

interface ValueDriverNodeData extends Record<string, unknown> {
  type: 'valueDriver';
  id: string;
  name: string;
  metric: string;
  isSelected?: boolean;
}

interface ValueLeverNodeData extends Record<string, unknown> {
  type: 'valueLever';
  id: string;
  name: string;
  kpi: string;
  parentId: string;
  isHighlighted?: boolean;
}

interface ProcessNodeData extends Record<string, unknown> {
  type: 'process';
  id: string;
  name: string;
  parentId: string;
  valueDriverIds?: string[]; // Can be connected to multiple value drivers
  isHighlighted?: boolean;
}

type FlowNodeData = ValueDriverNodeData | ValueLeverNodeData | ProcessNodeData;

// ============ Global handlers (to avoid re-renders) ============
let globalHoverHandler: ((id: string | null) => void) | null = null;
let globalSelectionHandler: ((id: string, name: string) => void) | null = null;

export function setGlobalHoverHandler(handler: ((id: string | null) => void) | null) {
  globalHoverHandler = handler;
}

export function setGlobalSelectionHandler(handler: ((id: string, name: string) => void) | null) {
  globalSelectionHandler = handler;
}

// ============ Layout Constants ============

const VALUE_DRIVER_WIDTH = 200;
const VALUE_DRIVER_HEIGHT = 80;
const VALUE_LEVER_WIDTH = 280;
const VALUE_LEVER_HEIGHT = 70;
const PROCESS_WIDTH = 180;
const PROCESS_HEIGHT = 50;

const COLUMN_GAP = 150;
const ROW_GAP = 30;

const VALUE_DRIVER_X = 50;
const VALUE_LEVER_X = VALUE_DRIVER_X + VALUE_DRIVER_WIDTH + COLUMN_GAP;
const PROCESS_X = VALUE_LEVER_X + VALUE_LEVER_WIDTH + COLUMN_GAP;

// ============ Custom Node Components ============

const ValueDriverNode: React.FC<NodeProps> = memo(({ data }) => {
  const d = data as unknown as ValueDriverNodeData;
  const isSelected = d.isSelected === true;
  
  const handleMouseEnter = useCallback(() => {
    globalHoverHandler?.(d.id);
  }, [d.id]);
  
  const handleMouseLeave = useCallback(() => {
    globalHoverHandler?.(null);
  }, []);
  
  const handleCheckboxChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    globalSelectionHandler?.(d.id, d.name);
  }, [d.id, d.name]);
  
  const handleCheckboxClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  return (
    <div
      className="value-driver-node"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        width: VALUE_DRIVER_WIDTH,
        minHeight: VALUE_DRIVER_HEIGHT,
        background: isSelected 
          ? 'linear-gradient(135deg, #48bb78 0%, #38a169 100%)' 
          : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        borderRadius: '12px',
        padding: '16px',
        color: '#fff',
        boxShadow: isSelected 
          ? '0 4px 12px rgba(72, 187, 120, 0.5)' 
          : '0 4px 12px rgba(102, 126, 234, 0.4)',
        cursor: 'pointer',
        transition: 'all 0.3s ease',
      }}
    >
      <Handle type="source" position={Position.Right} style={{ background: isSelected ? '#48bb78' : '#667eea' }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <input
          type="checkbox"
          checked={isSelected}
          onChange={handleCheckboxChange}
          onClick={handleCheckboxClick}
          style={{
            width: '16px',
            height: '16px',
            marginTop: '2px',
            cursor: 'pointer',
            accentColor: '#fff',
          }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '6px' }}>{d.name}</div>
          <div style={{ fontSize: '11px', opacity: 0.9 }}>
            <span style={{ fontWeight: 500 }}>Metric:</span> {d.metric}
          </div>
        </div>
      </div>
    </div>
  );
});

const ValueLeverNode: React.FC<NodeProps> = memo(({ data }) => {
  const d = data as unknown as ValueLeverNodeData;
  const isHighlighted = d.isHighlighted === true;
  
  return (
    <div
      className="value-lever-node"
      style={{
        width: VALUE_LEVER_WIDTH,
        minHeight: VALUE_LEVER_HEIGHT,
        background: '#fff',
        borderRadius: '10px',
        padding: '14px',
        border: isHighlighted ? '2px solid #764ba2' : '2px solid #e2e8f0',
        boxShadow: isHighlighted ? '0 4px 12px rgba(118, 75, 162, 0.3)' : '0 2px 8px rgba(0, 0, 0, 0.08)',
        opacity: isHighlighted ? 1 : 0.5,
        transition: 'all 0.3s ease',
      }}
    >
      <Handle type="target" position={Position.Left} style={{ background: '#764ba2' }} />
      <Handle type="source" position={Position.Right} style={{ background: '#38b2ac' }} />
      <div style={{ fontWeight: 600, fontSize: '12px', color: '#2d3748', marginBottom: '6px', lineHeight: 1.3 }}>
        {d.name}
      </div>
      <div style={{ fontSize: '10px', color: '#718096' }}>
        <span style={{ fontWeight: 500, color: '#38b2ac' }}>KPI:</span> {d.kpi}
      </div>
    </div>
  );
});

const ProcessNode: React.FC<NodeProps> = memo(({ data }) => {
  const d = data as unknown as ProcessNodeData;
  const isHighlighted = d.isHighlighted === true;
  
  return (
    <div
      className="process-node"
      style={{
        width: PROCESS_WIDTH,
        minHeight: PROCESS_HEIGHT,
        background: 'linear-gradient(135deg, #38b2ac 0%, #319795 100%)',
        borderRadius: '8px',
        padding: '12px',
        color: '#fff',
        boxShadow: isHighlighted ? '0 4px 12px rgba(56, 178, 172, 0.5)' : '0 2px 8px rgba(56, 178, 172, 0.3)',
        display: 'flex',
        alignItems: 'center',
        opacity: isHighlighted ? 1 : 0.5,
        transition: 'all 0.3s ease',
      }}
    >
      <Handle type="target" position={Position.Left} style={{ background: '#38b2ac' }} />
      <div style={{ fontWeight: 500, fontSize: '11px' }}>{d.name}</div>
    </div>
  );
});

const nodeTypes = {
  valueDriver: ValueDriverNode,
  valueLever: ValueLeverNode,
  process: ProcessNode,
};

// ============ Convert Data to React Flow Nodes & Edges ============

interface ConvertOptions {
  hoveredDriverId: string | null;
  selectedDriverIds: Set<string>;
}

// Structure to track process -> value lever connections
interface ProcessConnection {
  processKey: string; // Normalized name used as key
  processName: string;
  valueLeverIds: string[];
  valueDriverIds: string[]; // Which value drivers this process belongs to
}

// Normalize process name to use as a unique key
function normalizeProcessName(name: string): string {
  return name.trim().toLowerCase();
}

function convertToReactFlow(data: ValueDriversData, options: ConvertOptions): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [];
  const edges: Edge[] = [];
  const { hoveredDriverId, selectedDriverIds } = options;
  const anyDriverHovered = hoveredDriverId !== null;

  // Step 1: Collect all unique processes by NAME and their connections
  const processMap = new Map<string, ProcessConnection>();
  // Map original process ID to normalized key for edge creation
  const processIdToKey = new Map<string, string>();
  
  data.valueDrivers.forEach((vd) => {
    vd.valueLevers.forEach((vl) => {
      vl.processes.forEach((p) => {
        const processKey = normalizeProcessName(p.name);
        processIdToKey.set(p.id, processKey);
        
        const existing = processMap.get(processKey);
        if (existing) {
          // Process already exists, add this value lever and driver connection
          if (!existing.valueLeverIds.includes(vl.id)) {
            existing.valueLeverIds.push(vl.id);
          }
          if (!existing.valueDriverIds.includes(vd.id)) {
            existing.valueDriverIds.push(vd.id);
          }
        } else {
          // New process (using original name for display)
          processMap.set(processKey, {
            processKey,
            processName: p.name,
            valueLeverIds: [vl.id],
            valueDriverIds: [vd.id],
          });
        }
      });
    });
  });

  // Step 2: Create unique process nodes (positioned in a single column)
  const uniqueProcesses = Array.from(processMap.values());
  
  let processY = 50;
  uniqueProcesses.forEach((proc) => {
    // Process is highlighted if any of its connected value drivers is hovered, or no driver is hovered
    const isProcessHighlighted = !anyDriverHovered || proc.valueDriverIds.includes(hoveredDriverId!);
    
    nodes.push({
      id: `process-${proc.processKey}`,
      type: 'process',
      position: { x: PROCESS_X, y: processY },
      data: {
        type: 'process',
        id: proc.processKey,
        name: proc.processName,
        parentId: proc.valueLeverIds[0], // Primary parent
        valueDriverIds: proc.valueDriverIds,
        isHighlighted: isProcessHighlighted,
      },
    });
    
    processY += PROCESS_HEIGHT + ROW_GAP;
  });

  // Step 3: Create Value Driver and Value Lever nodes
  let currentY = 50;

  data.valueDrivers.forEach((vd) => {
    const vdStartY = currentY;
    const isThisDriverHovered = hoveredDriverId === vd.id;
    
    // Calculate total height needed for this value driver's levers
    const totalLeversHeight = vd.valueLevers.length * (VALUE_LEVER_HEIGHT + ROW_GAP) - ROW_GAP;
    
    // Add Value Driver node (centered vertically relative to its levers)
    const vdCenterY = vdStartY + totalLeversHeight / 2 - VALUE_DRIVER_HEIGHT / 2;
    nodes.push({
      id: vd.id,
      type: 'valueDriver',
      position: { x: VALUE_DRIVER_X, y: vdCenterY },
      data: {
        type: 'valueDriver',
        id: vd.id,
        name: vd.name,
        metric: vd.metric,
        isSelected: selectedDriverIds.has(vd.id),
      },
    });

    // Add Value Levers
    let leverY = vdStartY;
    vd.valueLevers.forEach((vl) => {
      const isLeverHighlighted = !anyDriverHovered || isThisDriverHovered;
      
      nodes.push({
        id: vl.id,
        type: 'valueLever',
        position: { x: VALUE_LEVER_X, y: leverY },
        data: {
          type: 'valueLever',
          id: vl.id,
          name: vl.name,
          kpi: vl.kpi,
          parentId: vd.id,
          isHighlighted: isLeverHighlighted,
        },
      });

      // Edge from Value Driver to Value Lever
      edges.push({
        id: `${vd.id}-${vl.id}`,
        source: vd.id,
        target: vl.id,
        type: 'smoothstep',
        style: { 
          stroke: '#764ba2', 
          strokeWidth: 2,
          opacity: isThisDriverHovered ? 1 : 0,
          transition: 'opacity 0.3s ease',
        },
        animated: isThisDriverHovered,
      });

      // Create edges from this Value Lever to its connected Processes (using normalized key)
      vl.processes.forEach((p) => {
        const processKey = processIdToKey.get(p.id) ?? normalizeProcessName(p.name);
        edges.push({
          id: `${vl.id}-${p.id}`,
          source: vl.id,
          target: `process-${processKey}`,
          type: 'smoothstep',
          style: { 
            stroke: '#38b2ac', 
            strokeWidth: 2,
            opacity: isThisDriverHovered ? 1 : 0,
            transition: 'opacity 0.3s ease',
          },
        });
      });

      leverY += VALUE_LEVER_HEIGHT + ROW_GAP;
    });

    currentY = leverY + 40; // Gap between value drivers
  });

  return { nodes, edges };
}

// ============ Main Component ============

export interface ValueDriversFlowProps {
  data: ValueDriversData;
  title?: string;
}

function ValueDriversFlowInner({ data, title }: ValueDriversFlowProps) {
  const [hoveredDriverId, setHoveredDriverId] = useState<string | null>(null);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(new Set());
  const [selectedDriverNames, setSelectedDriverNames] = useState<Map<string, string>>(new Map());

  // Set up global hover handler
  useEffect(() => {
    setGlobalHoverHandler(setHoveredDriverId);
    return () => setGlobalHoverHandler(null);
  }, []);
  
  // Set up global selection handler
  useEffect(() => {
    const handleSelection = (id: string, name: string) => {
      setSelectedDriverIds(prev => {
        const newSet = new Set(prev);
        if (newSet.has(id)) {
          newSet.delete(id);
        } else {
          newSet.add(id);
        }
        return newSet;
      });
      setSelectedDriverNames(prev => {
        const newMap = new Map(prev);
        if (newMap.has(id)) {
          newMap.delete(id);
        } else {
          newMap.set(id, name);
        }
        return newMap;
      });
    };
    
    setGlobalSelectionHandler(handleSelection);
    return () => setGlobalSelectionHandler(null);
  }, []);
  
  // Mock metrics data for each value driver
  const metricsRowMockData: Record<string, { metric: string; asIf: number; ambition: number }> = useMemo(() => ({
    'Digital Channels': {
      metric: 'Total Cost to Serve Banking Customers via Mobile Banking Channel (Including Web-Based and Mobile Applications) per Retail Banking Customer',
      asIf: 60,
      ambition: 40,
    },
    'Efficiency': {
      metric: 'Operational Cost Ratio of Automated vs Manual Processes Across Business Units',
      asIf: 70,
      ambition: 35,
    },
    'Scalability': {
      metric: 'Throughput Capacity per Node in Peak Hours for Enterprise Workloads',
      asIf: 45,
      ambition: 80,
    },
  }), []);

  // Handle save button click - open metrics table with selected value drivers
  const handleSave = useCallback(() => {
    const selectedNames = Array.from(selectedDriverNames.values());
    if (selectedNames.length > 0) {
      // Build metrics rows from selected value drivers
      const metricsRows = selectedNames
        .filter((name) => name in metricsRowMockData)
        .map((name) => ({
          metric: metricsRowMockData[name].metric,
          valueDriver: name,
          unitOptions: ['%', '#', '$', '€'],
          unit: '%',
          trendOptions: ['Increasing', 'Decreasing', 'Stable'],
          trend: name === 'Efficiency' || name === 'Digital Channels' ? 'Decreasing' : 'Increasing',
          asIfValue: metricsRowMockData[name].asIf,
          ambitionValue: metricsRowMockData[name].ambition,
        }));

      // Open metrics table in a new canvas tab
      if (metricsRows.length > 0) {
        window.dispatchEvent(
          new CustomEvent('open-metrics-table', {
            detail: {
              tabId: `metrics-table-${Date.now()}`,
              data: metricsRows,
              title: 'As If Values - Value Driver Metrics',
            },
          })
        );
      }
    }
  }, [selectedDriverNames, metricsRowMockData]);
  
  const { nodes, edges } = useMemo(
    () => convertToReactFlow(data, { hoveredDriverId, selectedDriverIds }),
    [data, hoveredDriverId, selectedDriverIds]
  );
  
  const hasSelections = selectedDriverIds.size > 0;
  
  return (
    <div className="value-drivers-flow" style={{ width: '100%', height: '100%' }}>
      {title && (
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1a202c' }}>
              {title}
            </h2>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button
                onClick={handleSave}
                disabled={!hasSelections}
                style={{
                  padding: '8px 20px',
                  fontSize: '14px',
                  fontWeight: 600,
                  color: hasSelections ? '#fff' : '#a0aec0',
                  background: hasSelections
                    ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
                    : '#e2e8f0',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: hasSelections ? 'pointer' : 'not-allowed',
                  boxShadow: hasSelections ? '0 2px 8px rgba(102, 126, 234, 0.4)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                Save Selection{hasSelections ? ` (${selectedDriverIds.size})` : ''}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '24px', marginTop: '12px', fontSize: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }} />
              <span style={{ color: '#4a5568' }}>Value Drivers</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', border: '2px solid #e2e8f0', background: '#fff' }} />
              <span style={{ color: '#4a5568' }}>Value Levers</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: 'linear-gradient(135deg, #38b2ac 0%, #319795 100%)' }} />
              <span style={{ color: '#4a5568' }}>Processes</span>
            </div>
          </div>
          <div style={{ marginTop: '8px', fontSize: '11px', color: '#718096', fontStyle: 'italic' }}>
            Select Value Drivers using checkboxes, then click Save to continue
          </div>
        </div>
      )}
      <div style={{ width: '100%', height: title ? 'calc(100% - 130px)' : '100%' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.3}
          maxZoom={1.5}
          defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e2e8f0" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}

export const ValueDriversFlow: React.FC<ValueDriversFlowProps> = (props) => {
  return (
    <ReactFlowProvider>
      <ValueDriversFlowInner {...props} />
    </ReactFlowProvider>
  );
};

export default ValueDriversFlow;
