# @reinvention-ai/canvas-vscode

> VS Code fork with embedded AI Canvas for native desktop workflow design

## Overview

Canvas VS Code is a customized fork of Visual Studio Code with Reinvention.AI Canvas deeply integrated, providing a native desktop experience for workflow design with seamless code integration.

## Features

- ??????? **Native Desktop Performance** - Electron-based for optimal performance
- ???? **Code-First Design** - Design workflows directly alongside your code
- ???? **Extension Ecosystem** - Full VS Code extension compatibility
- ???? **Local-First** - Work offline with cloud sync when available
- ???? **Editor Sync** - Link canvas nodes to code locations

## Installation

Download the appropriate installer for your platform from the releases page.

## Development

```bash
pnpm install
pnpm dev
```

## Architecture

```
vscode-fork/
????????? src/
???   ????????? extension/    # VS Code extension activation
???   ????????? canvas/       # Canvas panel and provider
???   ????????? editor/       # Editor synchronization
???   ????????? types.ts      # Type definitions
????????? ...
```

## Commands

| Command | Keybinding | Description |
|---------|------------|-------------|
| `canvas.open` | `Ctrl+Shift+C` | Open Canvas panel |
| `canvas.toggle` | `Ctrl+Shift+X` | Toggle Canvas visibility |
| `canvas.addNode` | `Ctrl+N` | Add new node |
| `canvas.zoomIn` | `Ctrl+=` | Zoom in |
| `canvas.zoomOut` | `Ctrl+-` | Zoom out |
| `canvas.fitView` | `Ctrl+0` | Fit canvas to view |

## License

UNLICENSED - Proprietary software of Reinvention.AI

