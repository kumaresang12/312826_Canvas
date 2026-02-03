# Dynamic Right Panel System

The right panel is implemented as a **container/slot pattern** that allows
different content to be rendered without causing layout shifts.

## Architecture

### Components

1. **RightPanelContext** (`contexts/RightPanelContext.tsx`)
   - Single source of truth for right panel content state
   - Provides `useRightPanel()` hook for accessing/controlling panel content

2. **RightPanel** (`components/RightPanel.tsx`)
   - Container component that renders different content based on context state
   - Fixed dimensions (423px width) to prevent layout shifts
   - Acts as a slot for any panel content

3. **RightPanelUrlSync** (`components/RightPanelUrlSync.tsx`)
   - Renders nothing; runs `useSyncRightPanelToUrl()` inside the provider
   - Keeps URL search params and panel context in sync for
     shareable/bookmarkable links
   - Must be mounted inside both `RightPanelProvider` and the Router (e.g. in
     AppShell)

4. **useSyncRightPanelToUrl** (`hooks/useSyncRightPanelToUrl.ts`)
   - **URL → context:** When `panel`, `stepId`, or `phaseId` in the URL change,
     calls `openStepConfig(...)` or `showChat()`
   - **Context → URL:** When panel content changes from UI, updates search
     params so the URL reflects the panel
   - Preserves other params (e.g. `sessionId`, `journeyId`)

5. **Panel Content Components**
   - `ChatPanel` - Chat interface (default)
   - `StepConfigPanel` - Step configuration (when `contentType === 'step'`)
   - Additional panel components can be added as needed

## URL Sync

The right panel state can be driven by and written to the URL so links are
shareable.

**Search params:**

| Param     | Values | Description                                   |
| --------- | ------ | --------------------------------------------- |
| `panel`   | `step` | Show step config panel                        |
| `stepId`  | string | Step to configure (required for `panel=step`) |
| `phaseId` | string | Optional phase scope                          |

**Examples:**

- `/strategy` → Chat panel (default)
- `/strategy?panel=step&stepId=step-1` → Step Configuration panel for `step-1`
- `/strategy?panel=step&stepId=step-1&phaseId=phase-1` → Step panel with phase

**Flow:** The hook syncs URL ↔ context; the Right Panel only reads context. When
the user opens a link with `panel=step&stepId=...`, the panel shows Step
Configuration. When UI calls `openStepConfig()` or `showChat()`, the URL updates
to match.

## Usage

### Basic Usage

```tsx
import { useRightPanel } from '../contexts/RightPanelContext';

function MyComponent() {
  const { showChat, hidePanel, openStepConfig } = useRightPanel();

  return (
    <div>
      <button onClick={showChat}>Show Chat</button>
      <button
        onClick={() => openStepConfig({ stepId: 'step-1', phaseId: 'phase-1' })}
      >
        Open Step Config
      </button>
      <button onClick={hidePanel}>Hide Panel</button>
    </div>
  );
}
```

### Adding a New Panel Type

1. **Add the content type to the context:**

```tsx
// In RightPanelContext.tsx
export type RightPanelContentType =
  | 'chat'
  | 'my-new-panel' // Add your new type
  | null;
```

2. **Create your panel component:**

```tsx
// components/MyNewPanel.tsx
const MyNewPanel: React.FC = () => {
  return (
    <div className="app-right-panel__my-new-panel">
      <div className="app-right-panel__header">
        <h2 className="app-right-panel__title">My New Panel</h2>
      </div>
      <div className="app-right-panel__body">{/* Your content here */}</div>
    </div>
  );
};
```

3. **Register it in RightPanel:**

```tsx
// In RightPanel.tsx
import MyNewPanel from './MyNewPanel';

const RightPanel: React.FC<RightPanelProps> = ({ chatProps }) => {
  const { contentType } = useRightPanel();

  const renderContent = () => {
    switch (contentType) {
      // ... existing cases
      case 'my-new-panel':
        return <MyNewPanel />;
      // ...
    }
  };
  // ...
};
```

4. **Add helper method to context (optional):**

```tsx
// In RightPanelContext.tsx
const showMyNewPanel = useCallback(() => {
  setContentType('my-new-panel');
}, []);

const value: RightPanelContextValue = {
  contentType,
  setContentType,
  showChat,
  showMyNewPanel, // Add your new method
  hidePanel,
};
```

## Key Features

✅ **Fixed Layout** - Right panel width (423px) never changes  
✅ **No Layout Shift** - Content changes don't affect layout  
✅ **Single Source of Truth** - Context manages all panel state  
✅ **URL Sync** - Panel state synced with URL params (`panel`, `stepId`,
`phaseId`) for shareable links  
✅ **Easy to Extend** - Add new panels by following the pattern  
✅ **Type Safe** - TypeScript ensures correct content types

## Layout Structure

```
┌─────────────────────────────────────────┐
│              Header (73px)               │
├──────┬──────────────────────┬───────────┤
│      │                      │           │
│ Side │      Canvas          │  Right    │
│ bar  │      (flexible)      │  Panel    │
│(64px)│                      │  (423px)  │
│      │                      │  fixed    │
│      │                      │           │
└──────┴──────────────────────┴───────────┘
```

The right panel container maintains fixed dimensions regardless of content.
