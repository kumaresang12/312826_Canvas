# Color Design Tokens

## Overview

This document describes the color design token system for the Canvas Web
application. All colors are extracted from the Figma design and defined as CSS
custom properties (variables), which serve as the single source of truth.

**Source:** Figma Design - `AI-Reinvention-UIUX` (node-id: 6:6823)

## Architecture

```
Figma Design
    ???
CSS Variables (tokens.scss)
    ???
Tailwind Config (theme.extend.colors)
    ???
Tailwind Utilities (used in components)
```

### Key Principles

1. **CSS Variables are the source of truth** - All color values are defined in
   `src/styles/tokens.scss`
2. **No raw hex values in components** - Always use Tailwind utilities
3. **Semantic naming** - Colors are named by intent, not appearance
4. **Single source of truth** - Update colors in one place (tokens.scss)

### Static assets (SVGs, images)

SVGs and other static assets cannot use CSS variables. When editing them, use
the **canonical hex values** from `tokens.scss` so they stay consistent with the
design system:

| Token                      | Hex       | Use in assets                        |
| -------------------------- | --------- | ------------------------------------ |
| `--color-brand-teal`       | `#46afb8` | Primary teal (icons, strokes, fills) |
| `--color-brand-teal-hover` | `#38a3a5` | Hover/darker teal                    |
| `--color-brand-teal-pale`  | `#9fdce1` | Light teal (backgrounds, gradients)  |

Update both `packages/canvas/library/styles/tokens.scss` and any SVG/asset files
if the brand color changes.

## Token Structure

### Brand Colors

```scss
--color-primary          // Main brand color
--color-primary-hover    // Primary hover state
--color-primary-light    // Lighter variant
--color-secondary        // Secondary brand color
--color-secondary-hover  // Secondary hover state
```

### Text Colors

```scss
--color-text-primary     // Main text content
--color-text-secondary   // Supporting text
--color-text-tertiary    // Muted/disabled text
--color-text-inverse     // Text on dark backgrounds
```

### Background / Surface Colors

```scss
--color-bg-default       // Main app background
--color-bg-muted        // Subtle sections
--color-bg-elevated      // Modals, dropdowns
--color-bg-overlay      // Backdrop overlays
```

### Border Colors

```scss
--color-border-default   // Standard borders
--color-border-muted     // Subtle dividers
--color-border-focus     // Focus states
```

### Status Colors

```scss
--color-success          // Success states
--color-success-light    // Success background
--color-success-text     // Success text
--color-warning          // Warning states
--color-warning-light    // Warning background
--color-warning-text     // Warning text
--color-danger           // Error/destructive states
--color-danger-light     // Danger background
--color-danger-text      // Danger text
--color-info             // Informational states
--color-info-light       // Info background
--color-info-text        // Info text
```

## Usage Examples

### Brand Colors

```tsx
{
  /* Primary button */
}
<button className="bg-primary text-white hover:bg-primary-hover">
  Primary Action
</button>;

{
  /* Secondary button */
}
<button className="bg-secondary text-white hover:bg-secondary-hover">
  Secondary Action
</button>;
```

### Text Colors

```tsx
{
  /* Primary text */
}
<h1 className="text-text-primary">Main Heading</h1>;

{
  /* Secondary text */
}
<p className="text-text-secondary">Supporting description</p>;

{
  /* Tertiary text */
}
<span className="text-text-tertiary">Muted information</span>;

{
  /* Inverse text on dark background */
}
<div className="bg-primary">
  <p className="text-text-inverse">White text on primary</p>
</div>;
```

### Background Colors

```tsx
{
  /* Default background */
}
<div className="bg-bg-default">Main content area</div>;

{
  /* Muted background */
}
<div className="bg-bg-muted">Subtle section</div>;

{
  /* Elevated surface */
}
<div className="bg-bg-elevated shadow-lg">Modal or dropdown</div>;

{
  /* Overlay */
}
<div className="bg-bg-overlay">Backdrop</div>;
```

### Border Colors

```tsx
{
  /* Default border */
}
<div className="border border-border-default">Card with border</div>;

{
  /* Muted border */
}
<hr className="border-t border-border-muted" />;

{
  /* Focus border */
}
<input className="border border-border-default focus:border-border-focus" />;
```

### Status Colors

```tsx
{
  /* Success message */
}
<div className="bg-success-light text-success-text p-4 rounded">
  Operation successful
</div>;

{
  /* Warning message */
}
<div className="bg-warning-light text-warning-text p-4 rounded">
  Warning message
</div>;

{
  /* Error message */
}
<div className="bg-danger-light text-danger-text p-4 rounded">
  Error occurred
</div>;

{
  /* Info message */
}
<div className="bg-info-light text-info-text p-4 rounded">
  Informational message
</div>;
```

### Complete Component Example

```tsx
const Card = ({ title, description, status }) => (
  <div className="bg-bg-elevated border border-border-default rounded-lg p-6">
    <h2 className="text-text-primary text-xl font-semibold mb-2">{title}</h2>
    <p className="text-text-secondary mb-4">{description}</p>
    {status === 'success' && (
      <div className="bg-success-light text-success-text px-3 py-1 rounded text-sm">
        Success
      </div>
    )}
    <button className="bg-primary text-white px-4 py-2 rounded hover:bg-primary-hover mt-4">
      Action
    </button>
  </div>
);
```

## Adding New Colors from Figma

When the Figma design is updated, follow these steps:

### Step 1: Extract Colors from Figma

1. Open the Figma file: `AI-Reinvention-UIUX`
2. Select the design node (6:6823) or relevant screen
3. Inspect all elements:
   - **Text layers** ??? Check fill colors
   - **Shape layers** ??? Check fill and stroke colors
   - **Background layers** ??? Check background colors
   - **Component instances** ??? Check component styles
4. Check if colors use **Figma Styles** (preferred - these are design tokens)
5. If no styles exist, extract raw hex values
6. Deduplicate colors and group by semantic meaning

### Step 2: Update tokens.scss

1. Open `src/styles/tokens.scss`
2. Add or update CSS variables in the appropriate section:
   ```scss
   :root {
     /* New color */
     --color-new-token: #hexvalue;
   }
   ```
3. Use semantic naming (intent-based, not visual)
4. Group related colors together

### Step 3: Update Tailwind Config

1. Open `tailwind.config.js`
2. Add the color to `theme.extend.colors`:
   ```js
   colors: {
     newToken: 'var(--color-new-token)',
   }
   ```
3. Use nested objects for related colors:
   ```js
   colors: {
     category: {
       variant: 'var(--color-category-variant)',
     },
   }
   ```

### Step 4: Verify Usage

1. Use the new token in components via Tailwind utilities
2. Test in the application
3. Update this documentation if needed

## Rules & Best Practices

### ??? Do

- **Always use Tailwind utilities** that reference CSS variables
- **Use semantic token names** (primary, text-primary, not blue-500)
- **Group related colors** in nested Tailwind objects
- **Update tokens.scss first**, then Tailwind config
- **Document new tokens** in this file

### ??? Don't

- **Don't use raw hex values** in components: `bg-[#4f46e5]` ???
- **Don't hardcode colors** in component styles
- **Don't create tokens preemptively** - wait until needed
- **Don't use visual names** like `blue-500`, `gray-700`
- **Don't bypass the token system** - always go through CSS variables

## File Locations

- **CSS Variables**: `src/styles/tokens.scss`
- **Tailwind Config**: `tailwind.config.js`
- **Documentation**: `COLOR_TOKENS_GUIDE.md` (this file)

## Current Token Status

?????? **Note**: The current token values in `tokens.scss` are placeholders based on
common design patterns.

**Action Required**: Extract actual colors from Figma design (node 6:6823) and
update the hex values in `src/styles/tokens.scss`.

To extract colors:

1. Use Figma's inspect panel to view color values
2. Check for Figma Styles (design tokens) first
3. Extract raw hex values if styles don't exist
4. Update `tokens.scss` with actual values
5. Verify colors match the design

## Questions?

If you need to add a new color:

1. Extract it from Figma first
2. Determine its semantic purpose
3. Add to `tokens.scss` with appropriate name
4. Map to Tailwind config
5. Use via Tailwind utilities in components
