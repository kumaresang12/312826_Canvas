# Router Configuration

This directory contains the router setup for the Canvas Web application.

## Structure

```
router/
├── index.tsx       # Main router component using createBrowserRouter
├── routes.tsx      # Route definitions and path constants
└── types.ts        # Type definitions for routes
```

## Usage

### Adding a New Route

1. Create a new page component in `src/pages/`
2. Add the route to `routes.tsx`:

```tsx
import NewPage from '../pages/NewPage';

export const routes: RouteObject[] = [
  // ... existing routes
  {
    path: '/new-page',
    element: <NewPage />,
  },
];
```

3. Add the path constant to `ROUTE_PATHS`:

```tsx
export const ROUTE_PATHS = {
  // ... existing paths
  NEW_PAGE: '/new-page',
} as const;
```

### Using Navigation

#### Option 1: Using the `useNavigation` hook

```tsx
import { useNavigation } from '../hooks/use-navigation';

const MyComponent = () => {
  const { goTo, isActive, ROUTE_PATHS } = useNavigation();

  return <button onClick={() => goTo(ROUTE_PATHS.CANVAS)}>Go to Canvas</button>;
};
```

#### Option 2: Using React Router's `Link` component

```tsx
import { Link } from 'react-router-dom';
import { ROUTE_PATHS } from '../router/routes';

<Link to={ROUTE_PATHS.CANVAS}>Go to Canvas</Link>;
```

#### Option 3: Using React Router's `useNavigate` hook

```tsx
import { useNavigate } from 'react-router-dom';
import { ROUTE_PATHS } from '../router/routes';

const navigate = useNavigate();
navigate(ROUTE_PATHS.CANVAS);
```

## Route Structure

- **Layout**: All routes are wrapped in the `Layout` component which provides
  navigation
- **Nested Routes**: Use the `Outlet` component in Layout to render child routes
- **404 Handling**: The catch-all route (`*`) renders the `NotFoundPage`
  component

## Type Safety

All route paths are typed using `RoutePath` type, ensuring type-safe navigation
throughout the application.
