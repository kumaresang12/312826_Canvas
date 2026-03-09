/**
 * Canvas Engine - Core orchestration layer (shared)
 */

import type {
  CanvasConfig,
  CanvasNode,
  CanvasState,
  Connection,
  Position,
  Viewport,
} from '../types';
import { DEFAULT_CANVAS_CONFIG } from '../types';

/**
 * Main Canvas Engine class that orchestrates all canvas operations
 * This is the shared core used by both web and VS Code platforms
 */
export class CanvasEngine {
  private state: CanvasState;
  private config: CanvasConfig;
  private eventListeners: Map<string, Set<(...args: unknown[]) => void>>;

  constructor(config: Partial<CanvasConfig> = {}) {
    this.config = { ...DEFAULT_CANVAS_CONFIG, ...config };
    this.eventListeners = new Map();
    this.state = this.createInitialState();
  }

  private createInitialState(): CanvasState {
    return {
      nodes: new Map(),
      connections: new Map(),
      viewport: {
        position: { x: 0, y: 0 },
        zoom: 1,
        minZoom: 0.1,
        maxZoom: 4,
      },
      selection: {
        nodeIds: new Set(),
        connectionIds: new Set(),
      },
    };
  }

  getState(): Readonly<CanvasState> {
    return this.state;
  }

  getConfig(): Readonly<CanvasConfig> {
    return this.config;
  }

  addNode(node: CanvasNode): void {
    const position = this.config.snapToGrid ? this.snapToGrid(node.position) : node.position;

    const newNode: CanvasNode = { ...node, position };
    this.state.nodes.set(node.id, newNode);
    this.emit('node:created', newNode);
  }

  removeNode(nodeId: string): boolean {
    const node = this.state.nodes.get(nodeId);
    if (!node) return false;

    this.state.connections.forEach((connection, connectionId) => {
      if (connection.sourceNodeId === nodeId || connection.targetNodeId === nodeId) {
        this.state.connections.delete(connectionId);
        this.emit('connection:deleted', connection);
      }
    });

    this.state.nodes.delete(nodeId);
    this.state.selection.nodeIds.delete(nodeId);
    this.emit('node:deleted', node);
    return true;
  }

  updateNode(nodeId: string, updates: Partial<CanvasNode>): boolean {
    const node = this.state.nodes.get(nodeId);
    if (!node) return false;

    const updatedNode: CanvasNode = {
      ...node,
      ...updates,
      metadata: {
        ...node.metadata,
        updatedAt: new Date(),
        version: node.metadata.version + 1,
      },
    };

    this.state.nodes.set(nodeId, updatedNode);
    this.emit('node:updated', updatedNode);
    return true;
  }

  addConnection(connection: Connection): void {
    this.state.connections.set(connection.id, connection);
    this.emit('connection:created', connection);
  }

  removeConnection(connectionId: string): boolean {
    const connection = this.state.connections.get(connectionId);
    if (!connection) return false;

    this.state.connections.delete(connectionId);
    this.state.selection.connectionIds.delete(connectionId);
    this.emit('connection:deleted', connection);
    return true;
  }

  setViewport(viewport: Partial<Viewport>): void {
    this.state.viewport = { ...this.state.viewport, ...viewport };
    this.emit('viewport:changed', this.state.viewport);
  }

  selectNodes(nodeIds: string[]): void {
    nodeIds.forEach((id) => this.state.selection.nodeIds.add(id));
    this.emit('node:selected', nodeIds);
  }

  clearSelection(): void {
    const previousSelection = {
      nodeIds: [...this.state.selection.nodeIds],
      connectionIds: [...this.state.selection.connectionIds],
    };
    this.state.selection.nodeIds.clear();
    this.state.selection.connectionIds.clear();
    this.emit('node:deselected', previousSelection);
  }

  private snapToGrid(position: Position): Position {
    const { gridSize } = this.config;
    return {
      x: Math.round(position.x / gridSize) * gridSize,
      y: Math.round(position.y / gridSize) * gridSize,
    };
  }

  on(event: string, callback: (...args: unknown[]) => void): () => void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.add(callback);
    }
    return () => this.eventListeners.get(event)?.delete(callback);
  }

  private emit(event: string, payload: unknown): void {
    this.eventListeners.get(event)?.forEach((callback) => callback(payload));
  }

  toJSON(): string {
    return JSON.stringify({
      nodes: Array.from(this.state.nodes.entries()),
      connections: Array.from(this.state.connections.entries()),
      viewport: this.state.viewport,
      config: this.config,
    });
  }

  fromJSON(json: string): void {
    const data = JSON.parse(json);
    this.state = {
      nodes: new Map(data.nodes),
      connections: new Map(data.connections),
      viewport: data.viewport,
      selection: { nodeIds: new Set(), connectionIds: new Set() },
    };
    this.config = { ...DEFAULT_CANVAS_CONFIG, ...data.config };
    this.emit('canvas:loaded', this.state);
  }
}
