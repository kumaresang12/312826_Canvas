/**
 * Canvas VS Code Fork Types
 */

// ═══════════════════════════════════════════════════════════════════════════
// Extension Types
// ═══════════════════════════════════════════════════════════════════════════

export interface ExtensionConfig {
  canvasAutoOpen: boolean;
  syncWithEditor: boolean;
  defaultZoom: number;
  theme: 'light' | 'dark' | 'auto';
}

export const DEFAULT_EXTENSION_CONFIG: ExtensionConfig = {
  canvasAutoOpen: true,
  syncWithEditor: true,
  defaultZoom: 1,
  theme: 'auto',
};

// ═══════════════════════════════════════════════════════════════════════════
// Panel Types
// ═══════════════════════════════════════════════════════════════════════════

export interface PanelState {
  isVisible: boolean;
  isPinned: boolean;
  position: PanelPosition;
}

export type PanelPosition = 'left' | 'right' | 'bottom' | 'floating';

// ═══════════════════════════════════════════════════════════════════════════
// Sync Types
// ═══════════════════════════════════════════════════════════════════════════

export interface EditorSyncState {
  activeFile: string | null;
  cursorPosition: CursorPosition | null;
  linkedNodes: string[];
}

export interface CursorPosition {
  line: number;
  column: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// Command Types
// ═══════════════════════════════════════════════════════════════════════════

export interface CanvasCommand {
  id: string;
  title: string;
  category: string;
  keybinding?: string;
}

export const CANVAS_COMMANDS: CanvasCommand[] = [
  { id: 'canvas.open', title: 'Open Canvas', category: 'Canvas', keybinding: 'ctrl+shift+c' },
  { id: 'canvas.close', title: 'Close Canvas', category: 'Canvas' },
  { id: 'canvas.toggle', title: 'Toggle Canvas', category: 'Canvas', keybinding: 'ctrl+shift+x' },
  { id: 'canvas.zoomIn', title: 'Zoom In', category: 'Canvas', keybinding: 'ctrl+=' },
  { id: 'canvas.zoomOut', title: 'Zoom Out', category: 'Canvas', keybinding: 'ctrl+-' },
  { id: 'canvas.fitView', title: 'Fit to View', category: 'Canvas', keybinding: 'ctrl+0' },
  { id: 'canvas.addNode', title: 'Add Node', category: 'Canvas', keybinding: 'ctrl+n' },
  { id: 'canvas.deleteSelected', title: 'Delete Selected', category: 'Canvas', keybinding: 'delete' },
  { id: 'canvas.undo', title: 'Undo', category: 'Canvas', keybinding: 'ctrl+z' },
  { id: 'canvas.redo', title: 'Redo', category: 'Canvas', keybinding: 'ctrl+shift+z' },
];

