/**
 * Canvas Panel - WebView panel for Canvas in VS Code
 */

import type { PanelState, PanelPosition } from '../types';

export interface CanvasPanelOptions {
  title: string;
  position: PanelPosition;
  preserveFocus: boolean;
}

export const DEFAULT_PANEL_OPTIONS: CanvasPanelOptions = {
  title: 'Reinvention.AI Canvas',
  position: 'right',
  preserveFocus: true,
};

export class CanvasPanel {
  private state: PanelState;
  private options: CanvasPanelOptions;
  private messageHandlers: Map<string, (data: unknown) => void> = new Map();

  constructor(options: Partial<CanvasPanelOptions> = {}) {
    this.options = { ...DEFAULT_PANEL_OPTIONS, ...options };
    this.state = {
      isVisible: false,
      isPinned: false,
      position: this.options.position,
    };
  }

  show(): void {
    this.state.isVisible = true;
  }

  hide(): void {
    this.state.isVisible = false;
  }

  toggle(): void {
    this.state.isVisible = !this.state.isVisible;
  }

  pin(): void {
    this.state.isPinned = true;
  }

  unpin(): void {
    this.state.isPinned = false;
  }

  setPosition(position: PanelPosition): void {
    this.state.position = position;
  }

  getState(): Readonly<PanelState> {
    return { ...this.state };
  }

  onMessage(type: string, handler: (data: unknown) => void): () => void {
    this.messageHandlers.set(type, handler);
    return () => this.messageHandlers.delete(type);
  }

  postMessage(type: string, data: unknown): void {
    // In real implementation, this would post to webview
    console.info(`[CanvasPanel] Posting message: ${type}`, data);
  }

  handleMessage(message: { type: string; data: unknown }): void {
    const handler = this.messageHandlers.get(message.type);
    if (handler) {
      handler(message.data);
    }
  }

  getHtmlContent(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${this.options.title}</title>
        <style>
          body { margin: 0; padding: 0; overflow: hidden; }
          #canvas-root { width: 100vw; height: 100vh; }
        </style>
      </head>
      <body>
        <div id="canvas-root"></div>
        <script>
          const vscode = acquireVsCodeApi();
          // Canvas initialization code here
        </script>
      </body>
      </html>
    `;
  }

  dispose(): void {
    this.messageHandlers.clear();
    this.state.isVisible = false;
  }
}

