# Canvas Web - React Application

> Web-based AI Canvas React Application for visual collaboration and workflow
> design

## Overview

Canvas Web is a complete React application that provides a browser-based
interface for Reinvention.AI's visual workflow builder. It enables teams to
design AI-driven workflows through an intuitive drag-and-drop interface with
real-time collaboration.

## Features

- ?????? **React 18** - Modern React with hooks and functional components
- ???? **Vite** - Lightning-fast development server and build tool
- ???? **React Router** - Client-side routing for navigation
- ???? **Tailwind CSS** - Utility-first CSS framework
- ???? **SASS/SCSS** - CSS preprocessor for advanced styling
- ???? **Real-Time Collaboration** - Work together in real-time
- ???? **Visual Workflow Builder** - Intuitive drag-and-drop interface
- ???? **AI-Native Nodes** - Pre-built nodes for AI operations
- ?????? **Undo/Redo** - Full history support

## Tech Stack

- **Framework**: React 18
- **Build Tool**: Vite 5
- **Routing**: React Router v6
- **Styling**: Tailwind CSS + SASS/SCSS
- **TypeScript**: Full type safety
- **State Management**: React Hooks + Canvas Engine

## Design System

This application uses a **shared design system** from
`@reinvention-ai/canvas-core`.

- **Design tokens** (colors, spacing, typography) are defined in the shared core
  package
- **Tailwind CSS** is the developer-facing API for using tokens
- **Screens/pages** can use Tailwind classes directly without imports
- **Reusable components** are available from `@reinvention-ai/canvas-core`

**Display scaling:** The UI adapts to different system scale and resolution
(e.g. your machine vs a colleague???s). The root uses `font-size: 100%` so the
browser follows OS text size, and layout uses **rem-based tokens** (e.g.
`--size-sidebar-collapsed`, `--size-right-panel-width`). Sizing in rem scales
with the user???s display and browser zoom, so the app looks consistent across
devices.

For comprehensive documentation, see:

- **[TAILWIND_GUIDE.md](../../docs/technical/TAILWIND_GUIDE.md)** - Tailwind
  usage guidelines
- **[SHARED_DESIGN_SYSTEM_ARCHITECTURE.md](../../docs/technical/SHARED_DESIGN_SYSTEM_ARCHITECTURE.md)** -
  Shared design system architecture
- **[COLOR_TOKENS_GUIDE.md](../../docs/technical/COLOR_TOKENS_GUIDE.md)** -
  Color token reference

## Getting Started

### Prerequisites

- Node.js >= 20.0.0
- pnpm >= 9.0.0

### Installation

This package is part of the Reinvention.AI monorepo. Install dependencies from
the root:

```bash
pnpm install
```

### Development

Start the development server:

```bash
# From the root
pnpm nx run @reinvention-ai/canvas-web:dev

# Or from this directory
cd packages/canvas/web
pnpm dev
```

The app will be available at `http://localhost:3000` (or next available port).

## Testing

To run tests across the monorepo:

```bash
pnpm test

pnpm test:watch

pnpm --filter @reinvention-ai/canvas-web test

pnpm test:coverage
```

### Package-Specific Testing

For the Canvas Web package:

```bash
cd packages/canvas/web
pnpm test
```

Tests are configured using Vitest with React Testing Library and include custom
matchers from `@testing-library/jest-dom`.

### Building

Build the application for production:

```bash
pnpm build
```

The production build will be in the `dist/` directory.

### Preview Production Build

Preview the production build locally:

```bash
pnpm preview
```

## Project Structure

```
packages/canvas/web/
????????? src/
???   ????????? main.tsx          # Application entry point
???   ????????? App.tsx           # Main app component with routing
???   ????????? components/       # Reusable React components
???   ???   ????????? CanvasView.tsx
???   ????????? pages/           # Page components
???   ???   ????????? HomePage.tsx
???   ???   ????????? CanvasPage.tsx
???   ????????? hooks/           # Custom React hooks
???   ???   ????????? use-canvas.ts
???   ???   ????????? use-websocket.ts
???   ????????? api/             # API clients
???   ???   ????????? canvas-client.ts
???   ????????? styles/          # Stylesheets
???       ????????? index.css    # Tailwind imports
???       ????????? app.scss     # Main SASS styles
???       ????????? variables.scss # SASS variables
????????? index.html           # HTML entry point
????????? vite.config.ts       # Vite configuration
????????? tailwind.config.js   # Tailwind CSS configuration
????????? postcss.config.js    # PostCSS configuration
????????? package.json
```

## Styling

This application uses both **Tailwind CSS** and **SASS/SCSS**:

- **Tailwind CSS**: For utility-first styling and rapid UI development
- **SASS/SCSS**: For custom styles, variables, mixins, and complex styling logic

### SASS Variables

Global SASS variables are defined in `src/styles/variables.scss` and are
automatically imported in all SCSS files via Vite configuration.

### Using Styles

```tsx
// Tailwind classes
<div className="flex items-center justify-center p-4 bg-gray-100">

// SASS classes
<div className="card">
  <h2 className="card-title">Title</h2>
  <p className="card-content">Content</p>
</div>
```

## Scripts

- `pnpm dev` - Start development server
- `pnpm build` - Build for production
- `pnpm preview` - Preview production build
- `pnpm typecheck` - Type check TypeScript
- `pnpm lint` - Lint code
- `pnpm test` - Run tests
- `pnpm clean` - Clean build artifacts

## Dependencies

### Runtime Dependencies

- `react` & `react-dom` - React framework
- `react-router-dom` - Routing
- `@reinvention-ai/canvas-core` - Canvas engine (workspace dependency)

### Development Dependencies

- `vite` - Build tool
- `@vitejs/plugin-react` - React plugin for Vite
- `typescript` - TypeScript compiler
- `tailwindcss` - CSS framework
- `sass` - SASS preprocessor
- `postcss` & `autoprefixer` - CSS processing

## Development Tips

1. **Hot Module Replacement**: Changes to components will hot-reload
   automatically
2. **Type Safety**: TypeScript will catch errors during development
3. **Styling**: Use Tailwind for quick styling, SASS for complex custom styles
4. **Routing**: Add new routes in `App.tsx` using React Router

## License

UNLICENSED - Proprietary software of Reinvention.AI
