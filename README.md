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
# Welcome to the Canvas Module of ReInvention.AI Platform

ReInvention.AI Canvas is an enterprise-grade hybrid authoring workspace delivered as:
•	A web application for broad enterprise usability
•	A VSCode-fork desktop client for advanced authoring, performance, developer-centric workflows, and local caching
•	A Canvas backend implementing BFF + core services to centralize policy enforcement, tenancy, residency, audit, collaboration, exports, and LLM-safe actions
Canvas is a standalone product: it can be sold and supported independently, and optionally composes into the broader ReInvention.AI platform via integration packs (Hub runs, Tools artifact viewing, Marketplace assets).

## Repository Overview
This repository is structured to ensure seamless navigation and quick access to relevant production code. It is maintained with a focus on clarity, organization, and adherence to best practices.

### Key Features:
- **Source Code Only**: This repository is dedicated to source code. Please refrain from committing any artifacts.
- **Branching Strategy**: We follow a structured branching model with the following branches ([DevOps principles](https://acn-reinvention-ai.atlassian.net/wiki/spaces/RIAI/pages/51183640/DevOps+principles)):
  - `dev`: For ongoing development.
  - `release`: For preparing production-ready releases.
  - `main`: The stable branch for production.
  - Additional version-related branches may be introduced post-General Availability (GA).
- **Code Ownership**: The `CODEOWNERS` file defines the responsible individuals or teams for maintaining the repository and ensuring compliance with established rules.
- **Dynamic Application Scans**: Bruno collections are maintained in a dedicated folder to support dynamic application scanning needs.

## Development Guidelines
- Always adhere to the [DevOps principles of the ReInvention.AI platform](DevOps principles - Reinvention_AI - Confluence).
- Ensure that the repository remains clean and organized for efficient collaboration.
- Utilize templates and actions from the following resources:
  - [Architecture Blueprints](https://github.com/Accenture-NEU/312826_architecture_blueprints)
  - [CI/CD Actions](https://github.com/Accenture-NEU/312826_ci-cd)

## Pre-commit Linting

This repository uses `pre-commit` to block commits that have lint/format issues in:

- Python backend code under `backend/` (Ruff lint + format check)
- React/TypeScript frontend code under `web/` (ESLint)

Setup and usage instructions for Windows, Linux, and macOS are documented here:

- [docs/PRE_COMMIT_SETUP.md](docs/PRE_COMMIT_SETUP.md)

## Continuous Integration (CI) Pipeline
As a contributor, you are responsible for the CI pipeline. Ensure that all changes are matching the guidelines in each static branch. Inform the `neu.riai.devops` team about any newly added artifacts that require deployment pipelines into environments.

---

Thank you for contributing to the Canvas Module! Together, we can build innovative solutions that drive the future of technology.
