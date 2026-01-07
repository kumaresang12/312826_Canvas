/**
 * Canvas State Management (shared)
 */

import type { CanvasState, CanvasNode, Connection } from '../types';

export interface StateSnapshot {
  timestamp: Date;
  state: CanvasState;
  description: string;
}

export class CanvasStateManager {
  private history: StateSnapshot[] = [];
  private currentIndex: number = -1;
  private maxHistorySize: number;

  constructor(maxHistorySize: number = 100) {
    this.maxHistorySize = maxHistorySize;
  }

  pushState(state: CanvasState, description: string): void {
    this.history = this.history.slice(0, this.currentIndex + 1);
    const snapshot: StateSnapshot = {
      timestamp: new Date(),
      state: this.cloneState(state),
      description,
    };
    this.history.push(snapshot);
    this.currentIndex = this.history.length - 1;

    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
      this.currentIndex--;
    }
  }

  undo(): StateSnapshot | null {
    if (!this.canUndo()) return null;
    this.currentIndex--;
    return this.history[this.currentIndex];
  }

  redo(): StateSnapshot | null {
    if (!this.canRedo()) return null;
    this.currentIndex++;
    return this.history[this.currentIndex];
  }

  canUndo(): boolean {
    return this.currentIndex > 0;
  }

  canRedo(): boolean {
    return this.currentIndex < this.history.length - 1;
  }

  getCurrentSnapshot(): StateSnapshot | null {
    if (this.currentIndex < 0) return null;
    return this.history[this.currentIndex];
  }

  getHistoryLength(): number {
    return this.history.length;
  }

  clearHistory(): void {
    this.history = [];
    this.currentIndex = -1;
  }

  private cloneState(state: CanvasState): CanvasState {
    const clonedNodes = new Map<string, CanvasNode>();
    state.nodes.forEach((node, key) => {
      clonedNodes.set(key, { ...node, data: { ...node.data } });
    });

    const clonedConnections = new Map<string, Connection>();
    state.connections.forEach((connection, key) => {
      clonedConnections.set(key, { ...connection });
    });

    return {
      nodes: clonedNodes,
      connections: clonedConnections,
      viewport: { ...state.viewport },
      selection: {
        nodeIds: new Set(state.selection.nodeIds),
        connectionIds: new Set(state.selection.connectionIds),
      },
    };
  }
}

