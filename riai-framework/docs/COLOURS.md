# Colour System — @riai/canvas-ui

This guide explains how to add new colours to the design system and how they flow through the application.

---

## Quick Reference: Adding a New Colour

**Example: Adding "info" (blue) variants for alerts**

### Step 1: Add primitive palette (if needed)

Edit `src/styles/base/neutral-palette.css`:

```css
/* Blue palette — info states */
--color-blue-25: #f0f9ff;
--color-blue-50: #e0f2fe;
--color-blue-100: #bae6fd;
--color-blue-200: #7dd3fc;
--color-blue-300: #38bdf8;
--color-blue-400: #0ea5e9;
--color-blue-500: #0284c7;
--color-blue-600: #0369a1;
--color-blue-700: #075985;
--color-blue-800: #0c4a6e;
--color-blue-900: #0a3651;
--color-blue-950: #082f49;
```

### Step 2: Add semantic tokens (light mode)

Edit `src/styles/base/semantic-light.css`:

```css
/* Info — light mode */
--color-bg-info-primary: var(--color-blue-50);
--color-bg-info-secondary: var(--color-blue-100);
--color-bg-info-solid: var(--color-blue-600);
--color-fg-info-primary: var(--color-blue-600);
--color-fg-info-secondary: var(--color-blue-500);
--color-text-info-primary: var(--color-blue-700);
--color-border-info: var(--color-blue-300);
--color-border-info_subtle: var(--color-blue-200);
```

### Step 3: Add semantic tokens (dark mode)

Edit `src/styles/base/semantic-dark.css`:

```css
/* Info — dark mode */
--color-bg-info-primary: var(--color-blue-950);
--color-bg-info-secondary: var(--color-blue-900);
--color-bg-info-solid: var(--color-blue-500);
--color-fg-info-primary: var(--color-blue-400);
--color-fg-info-secondary: var(--color-blue-300);
--color-text-info-primary: var(--color-blue-300);
--color-border-info: var(--color-blue-700);
--color-border-info_subtle: var(--color-blue-800);
```

### Step 4: Expose to Tailwind utilities

Edit `src/styles/tailwind-theme.css`:

```css
@theme inline {
  /* ... existing tokens ... */

  /* Info tokens */
  --color-bg-info-primary: var(--color-bg-info-primary);
  --color-bg-info-secondary: var(--color-bg-info-secondary);
  --color-bg-info-solid: var(--color-bg-info-solid);
  --color-fg-info-primary: var(--color-fg-info-primary);
  --color-fg-info-secondary: var(--color-fg-info-secondary);
  --color-text-info-primary: var(--color-text-info-primary);
  --color-border-info: var(--color-border-info);
  --color-border-info_subtle: var(--color-border-info_subtle);
}
```

### Step 5: Use in components

```tsx
// Using Tailwind classes (recommended)
<div className="bg-bg-info-primary text-text-info-primary border border-border-info">

// Using CSS variables directly
<div style={{ background: 'var(--color-bg-info-primary)' }}>
```

---

## Naming Conventions

### CSS Variables

Names are **arbitrary but follow a consistent pattern**:

```
--color-{category}-{variant}[-{modifier}]

Categories:    bg, fg, text, border
Variants:      primary, secondary, tertiary, brand, error, warning, success, info, ...
Modifiers:     _hover, _alt, _subtle, _solid, _on-brand, ...
```

**Examples:**

- `--color-bg-error-primary` → background for error state
- `--color-fg-brand-primary_alt` → alternative brand icon colour
- `--color-text-primary_on-brand` → text when on brand background

### Tailwind Classes

Tailwind v4 generates classes by stripping `--color-` prefix:

| CSS Variable                 | Tailwind Class            |
| ---------------------------- | ------------------------- |
| `--color-bg-primary`         | `bg-bg-primary`           |
| `--color-text-error-primary` | `text-text-error-primary` |
| `--color-border-brand`       | `border-border-brand`     |

Yes, `bg-bg-*` looks redundant, but it's clear and consistent.

---

## Architecture: The Three Layers

```
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 1: Primitive Palettes                                    │
│  neutral-palette.css                                            │
│                                                                 │
│  Raw colour values. Theme-agnostic. Never used directly.        │
│  --color-blue-500: #0284c7;                                     │
│  --color-error-500: #ef4444;                                    │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 2: Semantic Tokens                                       │
│  semantic-light.css + semantic-dark.css                         │
│                                                                 │
│  Purpose-based names. Light/dark handled here.                  │
│  --color-bg-info-primary: var(--color-blue-50);    /* light */  │
│  --color-bg-info-primary: var(--color-blue-950);   /* dark */   │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 3: Tailwind Theme                                        │
│  tailwind-theme.css                                             │
│                                                                 │
│  Exposes tokens to Tailwind utility classes.                    │
│  @theme inline { --color-bg-info-primary: var(...); }           │
│  Generates: .bg-bg-info-primary { ... }                         │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  USAGE: Components                                              │
│                                                                 │
│  <Alert className="bg-bg-info-primary text-text-info-primary">  │
│  Dark mode works automatically via semantic layer.              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Special Cases

### Brand Colours (Theme-Specific)

Brand colours differ per tenant. Defined in theme files:

```
src/styles/themes/
  reinvention/
    light.css    ← --color-brand-500: teal
    dark.css
  accenture/
    light.css    ← --color-brand-500: purple
    dark.css
```

Components use `--color-brand-*` and get the right colour per theme.

### Gradients

```css
/* In theme file (e.g., reinvention/light.css) */
[data-theme="reinvention"] {
  --gradient-linear-01: linear-gradient(135deg, #46afb8 0%, #d9a439 100%);
}

/* Usage */
.icon-active {
  background: var(--gradient-linear-01);
}
```

### One-Off Client Colours (10+ special cards scenario)

For many unique colours that don't fit error/warning/success/info:

**Option A: Extend semantic tokens**

```css
/* If they represent distinct states */
--color-bg-category-finance: var(--color-purple-50);
--color-bg-category-health: var(--color-green-50);
--color-bg-category-tech: var(--color-blue-50);
```

**Option B: Use primitive palettes directly (escape hatch)**

```css
/* If purely decorative, not semantic */
--color-purple-100: #f3e8ff;
```

Then reference in component: `bg-purple-100`

For Option B, add the palette to `neutral-palette.css` and expose in `tailwind-theme.css`.

---

## Checklist: Adding New Colours

- [ ] Decide: Is this a **semantic state** (error, warning, info) or **decorative**?
- [ ] Add primitive palette to `neutral-palette.css` (if new hue needed)
- [ ] Add semantic tokens to `semantic-light.css`
- [ ] Add semantic tokens to `semantic-dark.css`
- [ ] Expose in `tailwind-theme.css`
- [ ] Update Storybook colour documentation (if applicable)
- [ ] Test in both light and dark modes

---

## Files Reference

| File                                  | Purpose                                    |
| ------------------------------------- | ------------------------------------------ |
| `src/styles/base/neutral-palette.css` | Primitive colour palettes (raw hex values) |
| `src/styles/base/semantic-light.css`  | Semantic tokens for light mode             |
| `src/styles/base/semantic-dark.css`   | Semantic tokens for dark mode              |
| `src/styles/themes/*/light.css`       | Per-tenant brand colours (light)           |
| `src/styles/themes/*/dark.css`        | Per-tenant brand colours (dark)            |
| `src/styles/tailwind-theme.css`       | Exposes tokens to Tailwind utilities       |
| `src/styles/globals.css`              | Imports all above in correct order         |
