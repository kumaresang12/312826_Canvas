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

3. **Panel Content Components**
   - `ChatPanel` - Chat interface (default)
   - Additional panel components can be added as needed

## Usage

### Basic Usage

```tsx
import { useRightPanel } from '../contexts/RightPanelContext';

function MyComponent() {
  const { showChat, hidePanel } = useRightPanel();

  return (
    <div>
      <button onClick={showChat}>Show Chat</button>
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
