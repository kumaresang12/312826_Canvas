/**
 * Canvas Provider - Manages Canvas instances in VS Code
 */

import { CanvasPanel, type CanvasPanelOptions } from './canvas-panel';

export class CanvasProvider {
  private panels: Map<string, CanvasPanel> = new Map();
  private activePanel: string | null = null;

  createPanel(id: string, options?: Partial<CanvasPanelOptions>): CanvasPanel {
    if (this.panels.has(id)) {
      throw new Error(`Panel with id "${id}" already exists`);
    }

    const panel = new CanvasPanel(options);
    this.panels.set(id, panel);

    if (!this.activePanel) {
      this.activePanel = id;
    }

    return panel;
  }

  getPanel(id: string): CanvasPanel | undefined {
    return this.panels.get(id);
  }

  getActivePanel(): CanvasPanel | undefined {
    if (!this.activePanel) return undefined;
    return this.panels.get(this.activePanel);
  }

  setActivePanel(id: string): boolean {
    if (!this.panels.has(id)) return false;
    this.activePanel = id;
    return true;
  }

  removePanel(id: string): boolean {
    const panel = this.panels.get(id);
    if (!panel) return false;

    panel.dispose();
    this.panels.delete(id);

    if (this.activePanel === id) {
      this.activePanel = this.panels.size > 0 ? this.panels.keys().next().value ?? null : null;
    }

    return true;
  }

  getAllPanels(): CanvasPanel[] {
    return Array.from(this.panels.values());
  }

  getPanelIds(): string[] {
    return Array.from(this.panels.keys());
  }

  dispose(): void {
    this.panels.forEach((panel) => panel.dispose());
    this.panels.clear();
    this.activePanel = null;
  }
}

export const canvasProvider = new CanvasProvider();

