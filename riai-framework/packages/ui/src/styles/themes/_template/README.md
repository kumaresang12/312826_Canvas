# Adding a New Client Theme

This template provides the structure for adding a new client/tenant theme to `@riai/canvas-ui`.

## Quick Start (7 Steps)

### 1. Copy this template folder

```bash
cd src/styles/themes/
cp -r _template/ {client-name}
```

Use lowercase kebab-case for the folder name (e.g., `acme-corp`, `big-bank`).

### 2. Edit `{client-name}/light.css`

- Replace `{CLIENT_NAME}` with your theme ID
- Generate a 12-shade palette from the client's brand color
- Tools: [uicolors.app](https://uicolors.app) or [tints.dev](https://www.tints.dev)
- Put the primary brand color at `--color-brand-600`

### 3. Edit `{client-name}/dark.css`

- Replace `{CLIENT_NAME}` with your theme ID
- Usually leave empty (semantic-dark.css handles it)
- Only add overrides if specific brand shades need tweaking in dark mode

### 4. Add imports to `src/styles/globals.css`

Add these lines in the "Client theme brand palettes" section:

```css
@import "./themes/{client-name}/light.css";
@import "./themes/{client-name}/dark.css";
```

### 5. Register in `src/theme/registry.ts`

```typescript
export const themes: Record<string, ThemeConfig> = {
  // ... existing themes
  "{client-name}": {
    id: "{client-name}",
    name: "Client Display Name",
    defaultMode: "light",
  },
};
```

### 6. Rebuild

```bash
pnpm build
```

### 7. Test in Storybook

```bash
pnpm storybook
```

Switch themes using the theme selector to verify the brand colors apply correctly.

---

## Color Palette Guidelines

- **-25 to -100**: Very light tints (backgrounds, subtle accents)
- **-200 to -400**: Mid-light tones (borders, secondary elements)
- **-500 to -600**: Core brand colors (primary buttons, links) ← **-600 is usually the primary**
- **-700 to -900**: Dark shades (hover states, text on light backgrounds)
- **-950**: Darkest shade (rare use)

The semantic token system automatically maps these to appropriate use cases (buttons, borders, text, etc.).

---

## What NOT to do

- ❌ Do NOT modify `base/untitled-ui.css` (vendor file)
- ❌ Do NOT add new token names to semantic-light.css (it's shared)
- ❌ Do NOT create CSS variable injection code in TypeScript
- ❌ Do NOT import component-specific styles here (only brand colors)

---

## Troubleshooting

**Theme not switching?**

- Check that ThemeProvider is setting `data-theme` attribute on `<html>`
- Verify the theme ID in registry.ts matches the CSS selector exactly
- Inspect DevTools → check `data-theme` value on `<html>`

**Colors not applying?**

- Check browser DevTools → Computed styles → verify CSS vars resolve
- Ensure imports in globals.css are in the correct order
- Brand palette imports must come AFTER semantic tokens

**Dark mode not working?**

- Verify `.dark-mode` class is toggled on `<html>`
- Check that `[data-mode="dark"]` attribute is present
- Semantic-dark.css must be imported BEFORE brand palettes
