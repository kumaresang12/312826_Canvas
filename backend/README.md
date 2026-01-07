# @reinvention-ai/canvas-backend

> Python backend API for Canvas - FastAPI server with REST & WebSocket support

## Overview

Canvas Backend is the Python FastAPI server that powers the Canvas frontend applications. It provides REST APIs for canvas management and WebSocket support for real-time collaboration.

## Features

- 🚀 **FastAPI** - High-performance async Python web framework
- 🔄 **Real-time Collaboration** - WebSocket support for live updates
- 📦 **RESTful APIs** - Full CRUD for canvas, nodes, and connections
- 🔐 **Authentication** - JWT-based authentication
- 💾 **Persistence** - PostgreSQL with SQLAlchemy async
- ⚡ **Caching** - Redis for session and cache management

## Installation

```bash
cd packages/canvas/backend
uv sync
```

## Development

```bash
# Start development server
uv run uvicorn reinvention_ai_canvas_backend.main:app --reload --port 8000

# Or using nx
pnpm nx run reinvention-ai-canvas-backend:dev
```

## API Documentation

When running in debug mode, API documentation is available at:
- Swagger UI: http://localhost:8000/api/docs
- ReDoc: http://localhost:8000/api/redoc

## API Endpoints

### Canvas

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/canvas` | List all canvas documents |
| POST | `/api/canvas` | Create a new canvas |
| GET | `/api/canvas/{id}` | Get a canvas by ID |
| PUT | `/api/canvas/{id}` | Update a canvas |
| DELETE | `/api/canvas/{id}` | Delete a canvas |
| POST | `/api/canvas/{id}/duplicate` | Duplicate a canvas |

### Nodes

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/nodes/{canvas_id}` | Create a node |
| PUT | `/api/nodes/{canvas_id}/{node_id}` | Update a node |
| DELETE | `/api/nodes/{canvas_id}/{node_id}` | Delete a node |

### Connections

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/connections/{canvas_id}` | Create a connection |
| DELETE | `/api/connections/{canvas_id}/{id}` | Delete a connection |

### WebSocket

Connect to `/ws/canvas/{canvas_id}` for real-time collaboration.

**Message Types:**
- `node_created` / `node_updated` / `node_deleted`
- `connection_created` / `connection_deleted`
- `cursor_move` - Track other users' cursors
- `selection_change` - Track selections
- `ping` / `pong` - Keep-alive

## Environment Variables

```bash
CANVAS_DEBUG=true
CANVAS_DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/canvas
CANVAS_REDIS_URL=redis://localhost:6379/0
CANVAS_JWT_SECRET=your-secret-key
```

## Testing

```bash
uv run pytest tests/ -v
```

## License

UNLICENSED - Proprietary software of Reinvention.AI

