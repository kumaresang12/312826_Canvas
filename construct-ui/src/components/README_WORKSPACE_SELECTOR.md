# WorkspaceTenantSelector Component

A header-integrated dropdown component for selecting and switching between tenant and workspace contexts in the Canvas UI.

## Features

- **Tenant & Workspace Switching**: Dropdown menu showing available tenants and workspaces
- **Status Indicators**: Visual status dot (green for active)
- **API Integration**: Fetches workspace/tenant data from Control Plane backend
- **Context Management**: Selected workspace is stored in React context for app-wide access
- **Graceful Degradation**: Returns nothing if API is not configured; errors are logged
- **Accessibility**: Full ARIA labels and semantic HTML

## Architecture

### Components

- **`WorkspaceTenantSelector`** — Header dropdown button and menu
  - Location: `src/components/WorkspaceTenantSelector.tsx`
  - Handles UI, dropdown state, selection
  - Integrates with `WorkspaceContext` to broadcast selected workspace

### Hooks

- **`useWorkspace()`** — Context hook for accessing current workspace
  - Location: `src/hooks/useWorkspace.ts`
  - Exports: `WorkspaceProvider`, `useWorkspace()`
  - Allows any component to read/write the selected workspace

### API

- **`fetchMyWorkspaces()`** — Control Plane API client
  - Location: `src/api/workspaces.ts`
  - Calls `GET {VITE_CP_API_BASE_URL}/v1/workspaces/my`
  - Returns array of workspaces/tenants grouped by type

## Setup

### 1. Environment Configuration

Add to your `.env` or `.env.local`:

```bash
# Control Plane Superadmin API base URL
# Local dev (Control Plane on :5175):
VITE_CP_API_BASE_URL=http://localhost:5175/riai/cp-backend

# Production:
VITE_CP_API_BASE_URL=https://dev01.riai-le.accenture.com/riai/cp-backend
```

If `VITE_CP_API_BASE_URL` is not set, the component silently disables itself.

### 2. Provider Setup

The `WorkspaceProvider` is already integrated in `src/App.tsx` at the top level, wrapping the entire application. No additional setup is needed.

### 3. Component Usage

The `WorkspaceTenantSelector` is already integrated in `src/components/AppLayout.tsx` and positioned in the header. To use it elsewhere:

```tsx
import { WorkspaceTenantSelector } from '../components/WorkspaceTenantSelector';

export function MyComponent() {
  const handleSelect = (workspace) => {
    console.log('Selected:', workspace);
  };

  return (
    <WorkspaceTenantSelector onSelect={handleSelect} />
  );
}
```

### 4. Accessing Selected Workspace

Use the `useWorkspace()` hook in any component to read the currently selected workspace:

```tsx
import { useWorkspace } from '../hooks/useWorkspace';

export function MyComponent() {
  const { currentWorkspace, setCurrentWorkspace } = useWorkspace();

  return (
    <div>
      Current workspace: {currentWorkspace?.name}
    </div>
  );
}
```

## API Response Format

The Control Plane API returns:

```json
{
  "workspaces": [
    {
      "id": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      "name": "Master Tenant",
      "description": "master tenant for client",
      "workspace_type": "tenant",
      "status": "active",
      "owners": [],
      "created_at": "2026-07-21T12:09:59.034940Z"
    },
    {
      "id": "ffffffff-gggg-5ddd-9eee-ffffffffffff",
      "name": "Takeda Supply Chain",
      "description": "supply chain workspace",
      "workspace_type": "workspace",
      "status": "active",
      "owners": [],
      "created_at": "2026-07-21T12:09:59.034940Z"
    }
  ]
}
```

### Workspace Types

- **`tenant`** — Organization-level container (e.g., "Master Tenant")
- **`workspace`** — Project/workspace under a tenant (e.g., "Takeda Supply Chain")

## Styling

The component uses CSS custom properties from the Canvas design tokens:

- `--color-border-default` — Border color
- `--color-background` — Button background
- `--color-background-hover` — Hover state
- `--color-background-popover` — Dropdown background
- `--color-text-default` — Text color
- `--color-text-secondary` — Secondary text color

Status indicators use hardcoded RGB values matching the design:
- Active: `rgb(33, 196, 93)` (green)
- Inactive: `rgb(107, 114, 128)` (gray)

## Testing

Run the test suite:

```bash
pnpm test src/components/WorkspaceTenantSelector.test.tsx
```

Tests cover:
- Rendering with selected workspace
- Dropdown open/close behavior
- Tenant/workspace grouping
- Selection callbacks
- API error handling

## Integration with Canvas Shell

The component is positioned in the header using absolute positioning (`fixed top-3 right-20`). For a cleaner integration, consider:

1. Extending the Canvas shell to provide a header slot/customization API
2. Using a portal to inject the component into the shell's header DOM
3. Creating a header wrapper component that includes the selector

Current implementation uses an overlay approach to avoid modifying the Canvas shell's internals.

## Troubleshooting

### Component not showing in header

1. Verify `VITE_CP_API_BASE_URL` is configured in `.env`
2. Check browser console for API errors
3. Ensure `WorkspaceProvider` is wrapping the app (it is by default in `App.tsx`)

### API returns empty workspaces

1. Verify the Control Plane API is running and accessible
2. Check network tab in DevTools for the `/v1/workspaces/my` request
3. Ensure the user is authenticated (uses cookie-based BFF auth)

### Styling issues

1. Verify Canvas design tokens are loaded (check `<html>` element for CSS variables)
2. Check for CSS conflicts with other components
3. Use DevTools to inspect the computed styles

## Migration Notes

- Initially positioned with `fixed` positioning; CSS changes may be needed if the Canvas shell's header structure changes
- The component safely degrades if the Control Plane API is unavailable
- No breaking changes to existing Canvas components or APIs
