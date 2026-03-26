# Tailwind CSS Usage Guide

## Introduction

This React application uses **Tailwind CSS** as its primary styling system. We
intentionally use Tailwind's defaults to maintain consistency, reduce
configuration overhead, and leverage the framework's battle-tested design
decisions.

**Key Principles:**

- Tailwind utility classes are the primary way to style components
- Default Tailwind values are used intentionally (not over-configured)
- **Graphik** is configured as the default sans-serif font via `font-sans`
- **Color tokens** are sourced from Figma and defined as CSS variables (see
  [COLOR_TOKENS_GUIDE.md](./COLOR_TOKENS_GUIDE.md))
- Custom CSS/Sass should be minimal and only for complex cases

## Tailwind Defaults Available Out of the Box

Tailwind provides a comprehensive set of default utilities that cover most
styling needs. Here are commonly used categories with examples:

### Font Sizes

```tsx
<p className="text-xs">Extra small text</p>
<p className="text-sm">Small text</p>
<p className="text-base">Base text (default)</p>
<p className="text-lg">Large text</p>
<p className="text-xl">Extra large text</p>
<h1 className="text-2xl">2XL heading</h1>
<h1 className="text-3xl">3XL heading</h1>
<h1 className="text-4xl">4XL heading</h1>
```

### Font Weights

```tsx
<p className="font-normal">Normal weight (400)</p>
<p className="font-medium">Medium weight (500)</p>
<p className="font-semibold">Semibold weight (600)</p>
<p className="font-bold">Bold weight (700)</p>
```

### Colors

Tailwind includes a full color palette. Common usage:

```tsx
{/* Text colors */}
<p className="text-gray-700">Gray text</p>
<p className="text-blue-600">Blue text</p>
<p className="text-red-500">Red text</p>

{/* Background colors */}
<div className="bg-blue-500">Blue background</div>
<div className="bg-gray-100">Light gray background</div>
<div className="bg-red-300">Light red background</div>

{/* Border colors */}
<div className="border border-red-300">Red border</div>
<div className="border-2 border-blue-500">Thick blue border</div>
```

### Spacing

```tsx
{/* Padding */}
<div className="p-4">Padding all sides</div>
<div className="px-4 py-2">Padding X and Y</div>
<div className="pt-6 pb-4">Padding top and bottom</div>

{/* Margin */}
<div className="m-2">Margin all sides</div>
<div className="mt-6 mb-4">Margin top and bottom</div>
<div className="mx-auto">Center horizontally</div>

{/* Gap (for flex/grid) */}
<div className="flex gap-3">
  <div>Item 1</div>
  <div>Item 2</div>
</div>
```

### Line Height

```tsx
<p className="leading-tight">Tight line height</p>
<p className="leading-normal">Normal line height</p>
<p className="leading-relaxed">Relaxed line height</p>
<p className="leading-loose">Loose line height</p>
```

### Complete Example

```tsx
<div className="bg-white p-6 rounded-lg shadow-md">
  <h2 className="text-2xl font-bold text-gray-900 mb-4">Card Title</h2>
  <p className="text-base text-gray-700 leading-relaxed mb-4">
    Card content with proper spacing and typography.
  </p>
  <button className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
    Action Button
  </button>
</div>
```

## Default Font Setup

**Graphik** is configured as the default sans-serif font family. It's registered
via `@font-face` declarations in `src/styles/fonts.scss` and automatically
applied globally.

### Usage

Simply use `font-sans` (or rely on the default, as `font-sans` is already
applied globally):

```tsx
{
  /* Explicit usage */
}
<p className="font-sans text-base">Text using Graphik font</p>;

{
  /* Default (already applied globally) */
}
<p className="text-base">Text automatically uses Graphik</p>;
```

### Font Weights Available

Graphik supports the following weights:

- `font-normal` (400) - Regular
- `font-medium` (500) - Medium
- `font-semibold` (600) - Semibold
- `font-bold` (700) - Bold

```tsx
<p className="font-normal">Regular Graphik</p>
<p className="font-medium">Medium Graphik</p>
<p className="font-semibold">Semibold Graphik</p>
<p className="font-bold">Bold Graphik</p>
```

## When to Extend Tailwind

### ??? When to Add Custom Tokens

Extend Tailwind configuration when:

1. **Design tokens are finalized** - After design system decisions are made and
   stable
2. **Semantic naming is required** - When you need tokens like `text-body`,
   `text-headline`, `bg-primary`
3. **Brand colors are defined** - When specific brand colors need to be
   standardized
4. **Consistent spacing scale** - When a custom spacing system is required

### ??? When NOT to Extend Tailwind

Do NOT extend Tailwind when:

1. **"Just in case"** - Don't add tokens preemptively
2. **Overriding defaults unnecessarily** - Defaults work well for most cases
3. **One-off values** - Use arbitrary values instead: `text-[16px]`,
   `bg-[#custom-color]`
4. **Early in development** - Wait until patterns emerge

### Decision Flow

```
Need a custom value?
?????? Is it used once? ??? Use arbitrary value: text-[16px]
?????? Is it used 2-3 times? ??? Consider arbitrary or wait
?????? Is it used consistently? ??? Add to Tailwind config
```

## How to Add Custom Font Sizes

When you need semantic font size tokens, extend `fontSize` in
`tailwind.config.js`:

```js
// tailwind.config.js
export default {
  theme: {
    extend: {
      fontSize: {
        body: ['16px', { lineHeight: '24px' }],
        headline: ['20px', { lineHeight: '28px' }],
        caption: ['12px', { lineHeight: '16px' }],
      },
    },
  },
};
```

### Usage

```tsx
<p className="text-body">Body text with custom size</p>
<h2 className="text-headline">Headline with custom size</h2>
<span className="text-caption">Caption text</span>
```

## How to Add Custom Colors

When brand colors are finalized, extend `colors` in `tailwind.config.js`:

```js
// tailwind.config.js
export default {
  theme: {
    extend: {
      colors: {
        primary: '#2563eb',
        secondary: '#64748b',
        danger: '#dc2626',
        success: '#16a34a',
      },
    },
  },
};
```

### Usage

```tsx
<button className="bg-primary text-white">Primary Button</button>
<button className="bg-secondary text-white">Secondary Button</button>
<div className="text-danger">Error message</div>
<div className="bg-success text-white">Success message</div>
```

**Note:** Extending `colors` (not replacing) preserves all default Tailwind
colors while adding your custom ones.

## Design System Progression

Our design system follows a phased approach:

### Phase 1: Use Tailwind Defaults (Current State)

- ??? Rely on Tailwind's default utilities
- ??? Use arbitrary values for one-off needs: `text-[16px]`
- ??? Graphik font configured globally
- ??? Minimal custom configuration

### Phase 2: Add Semantic Tokens (As Designs Stabilize)

- Add custom font sizes: `text-body`, `text-headline`
- Add brand colors: `bg-primary`, `text-secondary`
- Add semantic spacing: Custom spacing scale if needed
- Document tokens in this README

### Phase 3: Lock Tokens and Restrict Arbitrary Values (Advanced)

- Lock design tokens (no new additions)
- Potentially restrict arbitrary values via ESLint
- Create component library with design tokens
- Full design system maturity

**We are currently in Phase 1.**

## Best Practices & Rules

### ??? Do

- **Always use Tailwind utility classes** in React components
- **Prefer composition** - Combine utilities:
  `className="flex items-center gap-4 p-6"`
- **Use semantic tokens** once they're added to the config
- **Keep Tailwind config as single source of truth** for design tokens
- **Use arbitrary values** for one-off styling needs

### ??? Don't

- **Don't use Sass variables directly in JSX** - Use Tailwind classes instead
- **Don't write custom CSS** unless absolutely necessary (complex animations,
  etc.)
- **Don't add tokens preemptively** - Wait until patterns emerge
- **Don't override Tailwind defaults** without good reason
- **Don't use inline styles** - Use Tailwind utilities

### Component Styling Pattern

```tsx
// ??? Good: Tailwind utilities
const Card = ({ title, children }) => (
  <div className="bg-white p-6 rounded-lg shadow-md">
    <h2 className="text-2xl font-bold text-gray-900 mb-4">{title}</h2>
    <div className="text-base text-gray-700">{children}</div>
  </div>
);

// ??? Bad: Custom CSS or inline styles
const Card = ({ title, children }) => (
  <div style={{ padding: '24px', borderRadius: '8px' }}>
    <h2 style={{ fontSize: '24px', fontWeight: 'bold' }}>{title}</h2>
    <div>{children}</div>
  </div>
);
```

### File Organization

- **Tailwind config**: `tailwind.config.js` - All design tokens
- **Global styles**: `src/styles/index.css` - Tailwind imports and base layer
- **Font definitions**: `src/styles/fonts.scss` - @font-face declarations
- **Custom styles**: `src/styles/app.scss` - Minimal custom Sass (use sparingly)

## Resources

- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [Tailwind Default Theme](https://tailwindcss.com/docs/theme)
- [Tailwind Arbitrary Values](https://tailwindcss.com/docs/adding-custom-styles#using-arbitrary-values)

## Questions?

If you're unsure whether to:

- Add a custom token ??? Ask the team lead or design system owner
- Use an arbitrary value ??? Generally fine for one-off cases
- Write custom CSS ??? Discuss with the team first

**Remember:** When in doubt, use Tailwind defaults. They're designed to work
well together.
