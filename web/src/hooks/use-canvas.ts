/**
 * useCanvas Hook - React hook for Canvas engine
 */

import {
  CanvasEngine,
  type CanvasConfig,
  type CanvasNode,
  type Connection,
} from '@reinvention-ai/canvas-core';
import { useState, useCallback, useRef, useEffect } from 'react';

export interface UseCanvasOptions {
  config?: Partial<CanvasConfig>;
  onNodeCreated?: (node: CanvasNode) => void;
  onNodeDeleted?: (node: CanvasNode) => void;
  onConnectionCreated?: (connection: Connection) => void;
}

export type UseCanvasReturn = {
  engine: CanvasEngine;
  nodes: CanvasNode[];
  connections: Connection[];
  selectedNodeIds: string[];
  addNode: (node: CanvasNode) => void;
  removeNode: (nodeId: string) => void;
  updateNode: (nodeId: string, updates: Partial<CanvasNode>) => void;
  addConnection: (connection: Connection) => void;
  removeConnection: (connectionId: string) => void;
  selectNodes: (nodeIds: string[]) => void;
  clearSelection: () => void;
};

export function useCanvas(options: UseCanvasOptions = {}): UseCanvasReturn {
  const engineRef = useRef<CanvasEngine | null>(null);

  // Initialize engine
  if (!engineRef.current) {
    engineRef.current = new CanvasEngine(options.config);
  }

  const engine = engineRef.current;

  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);

  // Sync state from engine
  const syncState = useCallback(() => {
    const state = engine.getState();
    setNodes(Array.from(state.nodes.values()));
    setConnections(Array.from(state.connections.values()));
    setSelectedNodeIds(Array.from(state.selection.nodeIds));
  }, [engine]);

  // Set up event listeners
  useEffect(() => {
    const unsubscribers = [
      engine.on('node:created', (node) => {
        syncState();
        options.onNodeCreated?.(node as CanvasNode);
      }),
      engine.on('node:deleted', (node) => {
        syncState();
        options.onNodeDeleted?.(node as CanvasNode);
      }),
      engine.on('node:updated', syncState),
      engine.on('connection:created', (conn) => {
        syncState();
        options.onConnectionCreated?.(conn as Connection);
      }),
      engine.on('connection:deleted', syncState),
      engine.on('node:selected', syncState),
      engine.on('node:deselected', syncState),
    ];

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [engine, syncState, options]);

  const addNode = useCallback(
    (node: CanvasNode) => {
      engine.addNode(node);
    },
    [engine]
  );

  const removeNode = useCallback(
    (nodeId: string) => {
      engine.removeNode(nodeId);
    },
    [engine]
  );

  const updateNode = useCallback(
    (nodeId: string, updates: Partial<CanvasNode>) => {
      engine.updateNode(nodeId, updates);
    },
    [engine]
  );

  const addConnection = useCallback(
    (connection: Connection) => {
      engine.addConnection(connection);
    },
    [engine]
  );

  const removeConnection = useCallback(
    (connectionId: string) => {
      engine.removeConnection(connectionId);
    },
    [engine]
  );

  const selectNodes = useCallback(
    (nodeIds: string[]) => {
      engine.selectNodes(nodeIds);
    },
    [engine]
  );

  const clearSelection = useCallback(() => {
    engine.clearSelection();
  }, [engine]);

  return {
    engine,
    nodes,
    connections,
    selectedNodeIds,
    addNode,
    removeNode,
    updateNode,
    addConnection,
    removeConnection,
    selectNodes,
    clearSelection,
  };
}
