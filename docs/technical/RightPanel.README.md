# Dynamic Right Panel System

The right panel is implemented as a **container/slot pattern** that allows
different content to be rendered without causing layout shifts.

## Architecture

### Components

1. **RightPanelContext** (`contexts/RightPanelContext.tsx`)
   - Single source of truth for right panel content state
   - Provides `useRightPanel()` hook for accessing/controlling panel content
   - Chat vs step config is driven entirely by state (no URL sync)

2. **RightPanel** (`components/RightPanel.tsx`)
   - Container component that renders different content based on context state
   - Fixed dimensions (423px width) to prevent layout shifts
   - Acts as a slot for any panel content

3. **Panel Content Components**
   - `ChatPanel` - Chat interface (default)
   - `StepConfigPanel` - Step configuration (when `contentType === 'step'`)
   - Additional panel components can be added as needed

## State Management

The right panel is controlled solely via **RightPanelContext**. There is no URL
sync: opening a step config or showing chat is done by calling
`openStepConfig(...)` or `showChat()` from the UI. The panel state is held
in-memory and does not persist in the URL; rely on the context hooks instead of
reading or writing search params to avoid layout shifts.

**Flow:** Components call `useRightPanel()` and use `openStepConfig()`,
`showChat()`, or `hidePanel()` to change what the panel shows. RightPanel reads
`contentType` and `contentProps` from context and renders the appropriate
content.

**Acceptance:** No code updates the browser URL to open/close the right panel.
All UI flows that open the panel (Add Step, Chat icon, step edit buttons) use
`useRightPanel()` APIs only.

### Share / deep-linking

For shareable links, use the explicit **serializePanelState()** API (no
automatic URL syncing). A "Share" action can call it to build a canonical URL:

- **In context:** `const { serializePanelState } = useRightPanel();` then
  `const query = serializePanelState();` and build the full URL from
  `origin + pathname + (query ? '?' + query : '')` (merge with existing params
  if needed).
- **Standalone:**
  `import { serializePanelStateToQuery } from '../contexts/RightPanelContext';`
  and call `serializePanelStateToQuery(contentType, contentProps)` to get the
  query string from known state.

_Tip:_ `serializePanelStateToQuery` only produces `panel=step` plus ids when the
step config is open; when the chat panel is active or the panel is hidden it
returns an empty string so URLs stay clean.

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

??? **Fixed Layout** - Right panel width (423px) never changes  
??? **No Layout Shift** - Content changes don't affect layout  
??? **Single Source of Truth** - Context manages all panel state (state-only, no
URL)  
??? **No URL updates for panel** - Panel open/close never writes to the URL;
Share uses `serializePanelState()` explicitly  
??? **Easy to Extend** - Add new panels by following the pattern  
??? **Type Safe** - TypeScript ensures correct content types

## Layout Structure

```
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???              Header (73px)               ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???      ???                      ???           ???
??? Side ???      Canvas          ???  Right    ???
??? bar  ???      (flexible)      ???  Panel    ???
???(64px)???                      ???  (423px)  ???
???      ???                      ???  fixed    ???
???      ???                      ???           ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
```

The right panel container maintains fixed dimensions regardless of content.
