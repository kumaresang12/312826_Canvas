# Reinvention.AI Canvas

> AI-powered interactive canvas for visual collaboration and workflow design

Canvas is a core product of Reinvention.AI that enables teams to create,
visualize, and iterate on complex AI-driven workflows through intuitive visual
interfaces.

## Structure

Canvas is organized into four sub-packages:

```
canvas/
├── library/            # @reinvention-ai/canvas-core
│   └── ...            # Shared TypeScript core library
│
├── web/               # @reinvention-ai/canvas-web
│   └── ...            # React web application
│
├── vscode-fork/       # @reinvention-ai/canvas-vscode
│   └── ...            # VS Code fork with embedded Canvas
│
└── backend/           # reinvention-ai-canvas-backend
    └── ...            # Python FastAPI backend
```

## Packages

### Canvas Core (`@reinvention-ai/canvas-core`)

The shared TypeScript core library containing:

- Canvas engine logic
- Node and connection types
- State management
- Event system

Used by both web and vscode-fork packages.

### Canvas Web (`@reinvention-ai/canvas-web`)

The React-based web frontend featuring:

- 🌐 Browser-based access
- 🔄 Real-time collaboration via WebSocket
- ☁️ Cloud-native architecture
- 🎨 Modern React components

### Canvas VS Code Fork (`@reinvention-ai/canvas-vscode`)

A customized VS Code fork with Canvas integration:

- 🖥️ Native desktop performance
- 📝 Code-first workflow design
- 🔌 Extension ecosystem
- 💾 Local-first with cloud sync

### Canvas Backend (`reinvention-ai-canvas-backend`)

The Python FastAPI backend providing:

- 🚀 REST API for canvas operations
- 🔄 WebSocket for real-time collaboration
- 💾 PostgreSQL persistence
- ⚡ Redis caching

## Development

### Frontend (React)

```bash
# Install dependencies
cd web && pnpm install

# Start development server
pnpm dev

# Or from root
pnpm canvas:web:dev
```

### Backend (Python)

```bash
# Install dependencies
cd backend && uv sync

# Start development server
uv run uvicorn reinvention_ai_canvas_backend.main:app --reload --port 8000

# Or from root using nx
pnpm nx run reinvention-ai-canvas-backend:dev
```

### VS Code Fork

```bash
cd vscode-fork && pnpm install
pnpm dev
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Clients                               │
├─────────────────┬─────────────────┬─────────────────────────┤
│   Canvas Web    │   VS Code Fork  │      Other Clients      │
│    (React)      │   (Electron)    │                         │
└────────┬────────┴────────┬────────┴─────────────────────────┘
         │                 │
         │  Uses shared    │
         │  canvas-core    │
         │                 │
         ▼                 ▼
┌─────────────────────────────────────────────────────────────┐
│                   Canvas Backend (Python)                    │
│                      FastAPI + WebSocket                     │
├─────────────────────────────────────────────────────────────┤
│     REST API      │    WebSocket    │      Auth (JWT)       │
└─────────┬─────────┴────────┬────────┴───────────────────────┘
          │                  │
          ▼                  ▼
┌─────────────────┐  ┌─────────────────┐
│   PostgreSQL    │  │      Redis      │
│   (Documents)   │  │    (Sessions)   │
└─────────────────┘  └─────────────────┘
```

## License

UNLICENSED - Proprietary software of Reinvention.AI
