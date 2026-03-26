/**
 * Editor Sync - Synchronization between editor and canvas
 */

import type { EditorSyncState, CursorPosition } from '../types';

export type SyncEventType = 'file:changed' | 'cursor:moved' | 'selection:changed' | 'node:linked';

export interface SyncEvent {
  type: SyncEventType;
  data: unknown;
  timestamp: Date;
}

export class EditorSync {
  private state: EditorSyncState;
  private listeners: Map<SyncEventType, Set<(event: SyncEvent) => void>> = new Map();
  private isEnabled = true;

  constructor() {
    this.state = {
      activeFile: null,
      cursorPosition: null,
      linkedNodes: [],
    };
  }

  enable(): void {
    this.isEnabled = true;
  }

  disable(): void {
    this.isEnabled = false;
  }

  isActive(): boolean {
    return this.isEnabled;
  }

  setActiveFile(filePath: string | null): void {
    this.state.activeFile = filePath;
    this.emit('file:changed', { filePath });
  }

  setCursorPosition(position: CursorPosition | null): void {
    this.state.cursorPosition = position;
    this.emit('cursor:moved', { position });
  }

  linkNode(nodeId: string): void {
    if (!this.state.linkedNodes.includes(nodeId)) {
      this.state.linkedNodes.push(nodeId);
      this.emit('node:linked', { nodeId, linked: true });
    }
  }

  unlinkNode(nodeId: string): void {
    const index = this.state.linkedNodes.indexOf(nodeId);
    if (index > -1) {
      this.state.linkedNodes.splice(index, 1);
      this.emit('node:linked', { nodeId, linked: false });
    }
  }

  getState(): Readonly<EditorSyncState> {
    return { ...this.state, linkedNodes: [...this.state.linkedNodes] };
  }

  on(eventType: SyncEventType, handler: (event: SyncEvent) => void): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(handler);
    return () => this.listeners.get(eventType)?.delete(handler);
  }

  private emit(type: SyncEventType, data: unknown): void {
    if (!this.isEnabled) return;

    const event: SyncEvent = { type, data, timestamp: new Date() };
    this.listeners.get(type)?.forEach((handler) => handler(event));
  }

  dispose(): void {
    this.listeners.clear();
    this.state = { activeFile: null, cursorPosition: null, linkedNodes: [] };
  }
}

export const editorSync = new EditorSync();

