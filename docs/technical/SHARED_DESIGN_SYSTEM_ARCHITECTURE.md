# Shared Design System Architecture

## Overview

This document explains how the shared design system works across the Canvas
monorepo, enabling consistent styling between reusable UI components and
application screens.

## Architecture

```
┌─────────────────────────────────────────────┐
│   @reinvention-ai/canvas-core                │
│   (Shared Core Library & Design System)       │
│                                              │
│   • src/styles/tokens.scss                  │
│     → CSS variables (single source of truth) │
│   • src/styles/fonts.scss                   │
│     → Graphik font definitions               │
│   • tailwind.config.js                       │
│     → Tailwind theme extensions (preset)     │
│   • src/components/Button.tsx                │
│     → Reusable React components              │
└─────────────────────────────────────────────┘
              │                    │
              │                    │
    ┌─────────┘                    └─────────┐
    │                                          │
┌───▼──────────────────────┐    ┌─────────────▼───┐
│   packages/canvas/web    │    │  Other Apps     │
│   (React Application)    │    │                 │
│                          │    │                 │
│   • Screens/Pages        │    │  • Screens      │
│   • Uses Tailwind        │    │  • Uses         │
│     classes directly     │    │    Tailwind     │
│   • No style imports     │    │    classes      │
│     needed               │    │                 │
└──────────────────────────┘    └─────────────────┘
```

## Key Concepts

### 1. Single Source of Truth

**Design tokens** are defined once in
`packages/canvas/library/styles/tokens.scss` as CSS custom properties:

```scss
:root {
  --color-primary: #4f46e5;
  --color-text-primary: #1f2937;
  --color-bg-default: #ffffff;
  /* ... */
}
```

### 2. Tailwind Preset

The shared Tailwind config (`packages/canvas/library/tailwind.config.js`) maps
CSS variables to Tailwind utilities:

```js
colors: {
  primary: 'var(--color-primary)',
  text: {
    primary: 'var(--color-text-primary)',
  },
  // ...
}
```

Applications consume this via **Tailwind presets**:

```js
// packages/canvas/web/tailwind.config.js
import sharedTailwindConfig from '../library/tailwind.config.js';

export default {
  presets: [sharedTailwindConfig],
  content: [
    './src/**/*.{js,ts,jsx,tsx}',
    '../library/components/**/*.{js,ts,jsx,tsx}',
  ],
};
```

### 3. Global Styles Import

Applications import the shared styles once in their main CSS file:

```css
/* packages/canvas/web/src/styles/index.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

/* Import shared design system (tokens + fonts) */
@import '@reinvention-ai/canvas-core/styles';
```

## Usage Patterns

### Screens/Pages (Application Code)

Screens written directly in the React app can use Tailwind classes **without any
imports**:

```tsx
// packages/canvas/web/src/pages/ExampleScreen.tsx
const ExampleScreen = () => {
  return (
    <div className="bg-bg-default">
      <h1 className="text-text-primary font-sans">Title</h1>
      <p className="text-text-secondary">Description</p>
      <button className="bg-primary text-text-inverse px-4 py-2 rounded">
        Action
      </button>
    </div>
  );
};
```

**Key Points:**

- ✅ No style imports needed
- ✅ Tailwind classes work directly
- ✅ All design tokens available via Tailwind utilities
- ✅ Graphik font applied automatically via `font-sans`

### Reusable Components (Shared Package)

Components in `packages/canvas/library` use the same Tailwind utilities:

```tsx
// packages/canvas/library/components/Button.tsx
export const Button = ({ variant = 'primary', children }) => {
  return (
    <button
      className={`
      bg-primary 
      text-text-inverse 
      hover:bg-primary-hover
      px-4 py-2 rounded
    `}
    >
      {children}
    </button>
  );
};
```

**Key Points:**

- ✅ Uses Tailwind utilities (no hex values)
- ✅ References CSS variables via Tailwind
- ✅ Automatically uses the same design system
- ✅ Can be imported and used in any app

## Design System Rules

### ✅ Do

1. **Use Tailwind utilities** for all styling:

   ```tsx
   <div className="bg-primary text-text-inverse">Content</div>
   ```

2. **Import shared components** when you need reusable UI:

   ```tsx
   import { Button } from '@reinvention-ai/canvas-core';
   ```

3. **Add new tokens** to `packages/canvas/library/styles/tokens.scss`:

   ```scss
   :root {
     --color-new-token: #hexvalue;
   }
   ```

4. **Map new tokens** in `packages/canvas/library/tailwind.config.js`:
   ```js
   colors: {
     newToken: 'var(--color-new-token)',
   }
   ```

### ❌ Don't

1. **Don't use raw hex values**:

   ```tsx
   // ❌ Bad
   <div className="bg-[#4f46e5]">Content</div>

   // ✅ Good
   <div className="bg-primary">Content</div>
   ```

2. **Don't duplicate tokens** in application code:

   ```tsx
   // ❌ Bad - don't define colors in app
   const primaryColor = '#4f46e5';

   // ✅ Good - use Tailwind utility
   <div className="bg-primary">Content</div>;
   ```

3. **Don't create custom CSS** for colors:

   ```css
   /* ❌ Bad */
   .custom-button {
     background-color: #4f46e5;
   }

   /* ✅ Good - use Tailwind */
   <button className="bg-primary">Button</button>
   ```

4. **Don't bypass the design system** - always use tokens

## When to Create Reusable Components vs Inline Markup

### Create Reusable Component When:

- ✅ Component is used in **multiple places**
- ✅ Component has **complex logic or state**
- ✅ Component needs to be **tested independently**
- ✅ Component represents a **design system element** (Button, Input, Card,
  etc.)

**Example:** `Button`, `Input`, `Dropdown`, `Modal`

### Use Inline Markup When:

- ✅ Markup is **specific to one screen/page**
- ✅ No complex logic or state
- ✅ Simple layout/styling only
- ✅ Unlikely to be reused

**Example:** Page headers, screen-specific layouts, one-off UI patterns

## File Locations

### Design System Files

- **Tokens**: `packages/canvas/library/styles/tokens.scss`
- **Fonts**: `packages/canvas/library/styles/fonts.scss`
- **Tailwind Config**: `packages/canvas/library/tailwind.config.js`
- **Components**: `packages/canvas/library/components/`

### Application Files

- **App Tailwind Config**: `packages/canvas/web/tailwind.config.js`
- **App Styles**: `packages/canvas/web/src/styles/index.css`
- **Screens/Pages**: `packages/canvas/web/src/pages/`

## Adding New Tokens

1. **Add CSS variable** to `packages/canvas/library/styles/tokens.scss`:

   ```scss
   :root {
     --color-new-token: #hexvalue;
   }
   ```

2. **Map to Tailwind** in `packages/canvas/library/tailwind.config.js`:

   ```js
   colors: {
     newToken: 'var(--color-new-token)',
   }
   ```

3. **Use in components/screens**:
   ```tsx
   <div className="bg-newToken">Content</div>
   ```

## Summary

- **Single source of truth**: All tokens in
  `packages/canvas/library/styles/tokens.scss`
- **Tailwind utilities**: Developer-facing API for using tokens
- **No duplication**: Tokens defined once, used everywhere via Tailwind
- **Screens use Tailwind directly**: No imports needed for styling
- **Components use Tailwind**: Same utilities, automatically consistent
- **Graphik font**: Applied globally via `font-sans`

Both application screens and shared components consume the same design system
through Tailwind utilities, ensuring consistency across the entire codebase.
