/**
 * Canvas Core Types - Shared across all Canvas platforms
 */

// ═══════════════════════════════════════════════════════════════════════════
// Core Types
// ═══════════════════════════════════════════════════════════════════════════

export interface Position {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Bounds extends Position, Size {}

export interface CanvasNode {
  id: string;
  type: string;
  position: Position;
  size: Size;
  data: Record<string, unknown>;
  metadata: NodeMetadata;
}

export interface NodeMetadata {
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  version: number;
}

export interface Connection {
  id: string;
  sourceNodeId: string;
  sourcePortId: string;
  targetNodeId: string;
  targetPortId: string;
  metadata: ConnectionMetadata;
}

export interface ConnectionMetadata {
  createdAt: Date;
  label?: string;
  style?: ConnectionStyle;
}

export interface ConnectionStyle {
  strokeColor: string;
  strokeWidth: number;
  animated: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// Canvas State Types
// ═══════════════════════════════════════════════════════════════════════════

export interface CanvasState {
  nodes: Map<string, CanvasNode>;
  connections: Map<string, Connection>;
  viewport: Viewport;
  selection: Selection;
}

export interface Viewport {
  position: Position;
  zoom: number;
  minZoom: number;
  maxZoom: number;
}

export interface Selection {
  nodeIds: Set<string>;
  connectionIds: Set<string>;
}

// ═══════════════════════════════════════════════════════════════════════════
// Event Types
// ═══════════════════════════════════════════════════════════════════════════

export type CanvasEventType =
  | 'node:created'
  | 'node:updated'
  | 'node:deleted'
  | 'node:selected'
  | 'node:deselected'
  | 'connection:created'
  | 'connection:deleted'
  | 'viewport:changed'
  | 'canvas:saved'
  | 'canvas:loaded';

export interface CanvasEvent<T = unknown> {
  type: CanvasEventType;
  payload: T;
  timestamp: Date;
}

// ═══════════════════════════════════════════════════════════════════════════
// Configuration Types
// ═══════════════════════════════════════════════════════════════════════════

export interface CanvasConfig {
  enableGrid: boolean;
  gridSize: number;
  snapToGrid: boolean;
  enableMinimap: boolean;
  enableHistory: boolean;
  maxHistorySize: number;
}

export const DEFAULT_CANVAS_CONFIG: CanvasConfig = {
  enableGrid: true,
  gridSize: 20,
  snapToGrid: true,
  enableMinimap: true,
  enableHistory: true,
  maxHistorySize: 100,
};

// ═══════════════════════════════════════════════════════════════════════════
// API Types (for backend communication)
// ═══════════════════════════════════════════════════════════════════════════

export interface CanvasDocument {
  id: string;
  name: string;
  description?: string;
  nodes: CanvasNode[];
  connections: Connection[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  version: number;
}

export interface CreateCanvasRequest {
  name: string;
  description?: string;
}

export interface UpdateCanvasRequest {
  name?: string;
  description?: string;
  nodes?: CanvasNode[];
  connections?: Connection[];
}

export interface CanvasListResponse {
  items: CanvasDocument[];
  total: number;
  page: number;
  pageSize: number;
}

