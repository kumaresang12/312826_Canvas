# @reinvention-ai/canvas-web

> Web-based AI Canvas for visual collaboration and workflow design

## Overview

Canvas Web is the browser-based version of Reinvention.AI's visual workflow builder, enabling teams to design AI-driven workflows through an intuitive drag-and-drop interface.

## Features

- 🌐 **Browser-Based** - Access from any modern browser
- 🔄 **Real-Time Collaboration** - Work together in real-time
- 🎨 **Visual Workflow Builder** - Intuitive drag-and-drop interface
- 🧠 **AI-Native Nodes** - Pre-built nodes for AI operations
- ↩️ **Undo/Redo** - Full history support

## Installation

```bash
pnpm add @reinvention-ai/canvas-web
```

## Quick Start

```typescript
import { CanvasEngine, createNode, AI_PROMPT_NODE } from '@reinvention-ai/canvas-web';

const engine = new CanvasEngine({
  enableGrid: true,
  snapToGrid: true,
});

const promptNode = createNode(AI_PROMPT_NODE, { x: 100, y: 100 });
engine.addNode(promptNode);
```

## License

UNLICENSED - Proprietary software of Reinvention.AI

