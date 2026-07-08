import type { GeneratedTheme, ThemeId, ThemeMode } from './types';

/**
 * generateTheme — compile a client brand palette into an injectable CSS theme.
 *
 * A client theme (e.g. Takeda) is a **primitives palette** authored in Figma
 * (`riai-framework/tokens/primitives/<client>.json`). The semantic + dimension
 * layers are universal and already ship in @riai/canvas-ui, so a client only
 * supplies raw brand/neutral values. This flattens that JSON into a
 * `[data-theme="<id>"] { --color-…: … }` block matching the naming the build
 * uses, so it drops straight into the existing cascade.
 *
 * Usage:
 * ```ts
 * import takedaTokens from './takeda.tokens.json';
 * const takeda = generateTheme('takeda', takedaTokens);
 * <ThemeProvider initialTheme="takeda" customThemes={[takeda]}>…</ThemeProvider>
 * ```
 *
 * The client theme is NEVER bundled into the library — that's the whole point:
 * designers share the `.json`, the consumer compiles it at runtime, and other
 * clients' apps stay clean. See spec/design-tokens-figma-pipeline.md.
 *
 * @param id      theme id, used for `data-theme="<id>"` and the default selector
 * @param tokens  parsed Tokens Studio JSON (DTCG `$value` or legacy `value`)
 * @param options name/defaultMode metadata + optional selector override
 */
export interface GenerateThemeOptions {
  name?: string;
  defaultMode?: ThemeMode;
  /** Override the CSS selector (default `[data-theme="<id>"]`). */
  selector?: string;
}

type TokenNode = Record<string, unknown>;

export function generateTheme(
  id: ThemeId,
  tokens: TokenNode,
  options: GenerateThemeOptions = {},
): GeneratedTheme {
  const selector = options.selector ?? `[data-theme="${String(id)}"]`;
  const decls: string[] = [];

  const walk = (node: TokenNode, path: string[]) => {
    for (const [key, val] of Object.entries(node)) {
      if (key.startsWith('$')) continue; // DTCG metadata ($description, $type at group level)
      if (!val || typeof val !== 'object') continue;
      const record = val as TokenNode;
      const path2 = [...path, key];
      if ('$value' in record || 'value' in record) {
        const raw = '$value' in record ? record.$value : record.value;
        const cssValue = toCssValue(raw);
        if (cssValue != null) decls.push(`  --${path2.join('-')}: ${cssValue};`);
      } else {
        walk(record, path2);
      }
    }
  };
  walk(tokens, []);

  const css = `${selector} {\n${decls.join('\n')}\n}\n`;
  return {
    id,
    name: options.name ?? String(id),
    defaultMode: options.defaultMode ?? 'light',
    css,
  };
}

/** Resolve a token value to CSS: passthrough strings, `{refs}` → var(), numbers, Figma colour objects. */
function toCssValue(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const ref = raw.match(/^\{(.+)\}$/); // Tokens Studio reference {color.brand.600}
    if (ref) return `var(--${ref[1].split('.').join('-')})`;
    return raw;
  }
  if (typeof raw === 'number') return String(raw);
  // Defensive: Figma-native colour object ({ hex, components, … })
  if (raw && typeof raw === 'object' && 'hex' in (raw as Record<string, unknown>)) {
    return String((raw as { hex: unknown }).hex);
  }
  return null;
}
