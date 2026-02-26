# LLM System Event Documentation

## Overview

The `llm-system-event` is a global browser event emitted by the stream handler
when the backend sends a `system_generated` message type. This event allows
components throughout the application to react to system-level events (like
journey creation, workflow completion, etc.) without coupling them to the chat
UI.

## Event Details

**Event Name:** `llm-system-event`  
**Type:** `CustomEvent`  
**Emitted From:** Stream handler (`useSSE.ts`, `useSession.ts`)  
**When:** When backend sends `{ type: "system_generated", metadata: {...} }` in
the SSE stream

## Event Payload Structure

The event detail contains the metadata object from the backend:

```typescript
interface SystemEventMetadata {
  event?: string; // Event type identifier (e.g., "journey_created")
  journey_id?: string; // Journey identifier (if applicable)
  message?: string; // Human-readable message
  [key: string]: unknown; // Additional metadata fields
}
```

### Example Payloads

**Journey Created:**

```typescript
{
  event: "journey_created",
  journey_id: "abc-123-def-456",
  message: "Journey created successfully"
}
```

**Workflow Complete:**

```typescript
{
  event: "workflow_complete",
  workflow_id: "workflow-789",
  message: "Workflow execution completed"
}
```

**Save Project (from IH):**

```typescript
{
  event: "save_project",
  message: "User initiated project save"
}
```

In the current stream implementation, this metadata is emitted as
`llm-system-event` and also triggers a `project-configuration` custom event with
`{ action: 'show' }`, which opens the Project Configuration panel in canvas.

## Usage

### Basic Subscription

Subscribe to the event in any React component using `useEffect`:

```typescript
import { useEffect } from 'react';

function MyComponent() {
  useEffect(() => {
    const handleSystemEvent = (event: CustomEvent) => {
      const metadata = event.detail;
      console.log('📥 LLM SYSTEM EVENT RECEIVED:', metadata);

      // Handle the event based on type
      if (metadata.event === 'journey_created') {
        // Navigate to journey page
        navigate(`/journey/${metadata.journey_id}`);
      }
    };

    window.addEventListener('llm-system-event', handleSystemEvent as EventListener);

    // Cleanup: Remove listener on unmount
    return () => {
      window.removeEventListener('llm-system-event', handleSystemEvent as EventListener);
    };
  }, []); // Empty deps - listener is stable

  return <div>My Component</div>;
}
```

### TypeScript Type Safety

For better type safety, define the event type:

```typescript
interface SystemEventMetadata {
  event?: string;
  journey_id?: string;
  message?: string;
  [key: string]: unknown;
}

interface SystemEvent extends CustomEvent {
  detail: SystemEventMetadata;
}

function MyComponent() {
  useEffect(() => {
    const handleSystemEvent = (event: Event) => {
      const systemEvent = event as SystemEvent;
      const metadata = systemEvent.detail;

      // Type-safe access to metadata
      if (metadata.event === 'journey_created' && metadata.journey_id) {
        navigate(`/journey/${metadata.journey_id}`);
      }
    };

    window.addEventListener('llm-system-event', handleSystemEvent);
    return () => {
      window.removeEventListener('llm-system-event', handleSystemEvent);
    };
  }, []);
}
```

### Custom Hook (Recommended)

Use the provided `useSystemEvent` hook for cleaner code:

```typescript
import { useSystemEvent } from '../hooks/useSystemEvent';
import { useNavigate } from 'react-router-dom';

function JourneyManager() {
  const navigate = useNavigate();

  useSystemEvent((metadata) => {
    console.log('📥 LLM SYSTEM EVENT RECEIVED:', metadata);

    if (metadata.event === 'journey_created' && metadata.journey_id) {
      navigate(`/journey/${metadata.journey_id}`);
    }
  });

  return <div>Journey Manager</div>;
}
```

**Hook Location:** `packages/canvas/web/src/hooks/useSystemEvent.ts`

## Common Use Cases

### 1. Navigation After Journey Creation

```typescript
useSystemEvent((metadata) => {
  if (metadata.event === 'journey_created' && metadata.journey_id) {
    navigate(`/playground/${metadata.journey_id}`);
    // Optionally show success notification
    showNotification('Journey created successfully!');
  }
});
```

### 2. Refresh Component State

```typescript
const [journeys, setJourneys] = useState([]);

useSystemEvent((metadata) => {
  if (metadata.event === 'journey_created') {
    // Refresh journeys list
    fetchJourneys().then(setJourneys);
  }
});
```

### 3. Update Sidebar/Canvas State

```typescript
const { updateCanvasState } = useCanvas();

useSystemEvent((metadata) => {
  if (metadata.event === 'workflow_complete') {
    updateCanvasState({
      status: 'completed',
      completedAt: new Date(),
    });
  }
});
```

### 4. Show Notifications

```typescript
import { toast } from 'react-toastify';

useSystemEvent((metadata) => {
  if (metadata.message) {
    toast.success(metadata.message);
  }
});
```

### 5. Open Project Configuration on Save

```typescript
useSystemEvent((metadata) => {
  if (metadata.event === 'save_project') {
    console.info('💾 SAVE PROJECT EVENT MESSAGE:', metadata.message);
    window.dispatchEvent(
      new CustomEvent('project-configuration', {
        detail: { action: 'show' },
      })
    );
  }
});
```

## Debug Logging

The stream handler automatically logs when events are emitted:

```
🚀 LLM SYSTEM EVENT EMITTED: {event: "journey_created", journey_id: "abc-123"}
```

You can add logging in your component to confirm receipt:

```typescript
useSystemEvent((metadata) => {
  console.log('📥 LLM SYSTEM EVENT RECEIVED:', metadata);
  // Handle event...
});
```

## Important Notes

### Event Timing

- Events are emitted **immediately** when `system_generated` is received in the
  stream
- Events are **NOT** queued or delayed
- Multiple events can be emitted in a single stream

### Event Isolation

- `system_generated` events **do NOT** appear in chat UI
- They **do NOT** modify chat message state
- They **do NOT** affect streaming state
- They are completely separate from chat messages

### Multiple Listeners

- Multiple components can subscribe to the same event
- Each listener receives all events
- Order of execution is not guaranteed
- Use event handlers that are idempotent when possible

## Backend Contract

The backend must send events in this format:

```json
{
  "type": "system_generated",
  "metadata": {
    "event": "journey_created",
    "journey_id": "abc-123",
    "message": "Journey created successfully"
  }
}
```

## Troubleshooting

### Event Not Received

1. **Check console for emit log:**

   ```
   🚀 LLM SYSTEM EVENT EMITTED: {...}
   ```

   If this appears, the event is being emitted correctly.

2. **Verify listener is registered:**
   - Check that `useEffect` runs (component mounted)
   - Verify `addEventListener` is called
   - Check that cleanup function isn't removing listener prematurely

3. **Check event name:**
   - Must be exactly `'llm-system-event'` (case-sensitive)

### Event Received But Not Handling

1. **Check event detail structure:**

   ```typescript
   useSystemEvent((metadata) => {
     console.log('Full metadata:', metadata);
     console.log('Event type:', metadata.event);
   });
   ```

2. **Verify event type matching:**
   ```typescript
   if (metadata.event === 'journey_created') {
     // Handle...
   }
   ```

## Example: Complete Component

```typescript
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSystemEvent } from '../hooks/useSystemEvent';

interface Journey {
  id: string;
  name: string;
}

export function JourneySidebar() {
  const navigate = useNavigate();
  const [journeys, setJourneys] = useState<Journey[]>([]);

  // Subscribe to system events
  useSystemEvent((metadata) => {
    console.log('📥 LLM SYSTEM EVENT RECEIVED:', metadata);

    switch (metadata.event) {
      case 'journey_created':
        if (metadata.journey_id) {
          // Navigate to new journey
          navigate(`/playground/${metadata.journey_id}`);
          // Refresh journeys list
          fetchJourneys().then(setJourneys);
        }
        break;

      case 'journey_updated':
        // Refresh journeys list
        fetchJourneys().then(setJourneys);
        break;

      case 'workflow_complete':
        // Show completion notification
        if (metadata.message) {
          alert(metadata.message);
        }
        break;

      default:
        console.log('Unknown system event:', metadata.event);
    }
  });

  return (
    <div>
      <h2>Journeys</h2>
      {journeys.map((journey) => (
        <div key={journey.id}>{journey.name}</div>
      ))}
    </div>
  );
}

async function fetchJourneys(): Promise<Journey[]> {
  // Implementation...
  return [];
}
```

## Best Practices

1. **Always cleanup listeners** - Remove event listeners in `useEffect` cleanup
2. **Use custom hooks** - Create `useSystemEvent` for reusable logic
3. **Type safety** - Define TypeScript interfaces for metadata
4. **Idempotent handlers** - Make handlers safe to call multiple times
5. **Error handling** - Wrap event handling in try-catch if needed
6. **Logging** - Add debug logs during development
7. **Single responsibility** - Each listener should handle one concern

## Related Files

- **Event Emitter:** `packages/canvas/web/src/hooks/useSSE.ts` (line 196)
- **Event Emitter (Safety):** `packages/canvas/web/src/hooks/useSession.ts`
  (line 713)
- **Event Type Definition:** `packages/canvas/web/src/hooks/useSSE.ts` (line
  9-12)
- **Reusable Hook:** `packages/canvas/web/src/hooks/useSystemEvent.ts`
