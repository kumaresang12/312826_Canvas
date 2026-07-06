import React from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';
import { HeroBackground } from '../header-bar/HeroBackground';

/**
 * Built-in content-area page styles. A route picks one via
 * RouteDefinition.layout; the shell wraps the page in the matching component.
 *
 *  - 'standard'   white rounded "card" panel floating on the app background
 *                 (the RIAI dashboard/marketplace look) — DEFAULT
 *  - 'centered'   content centred in a max-width column, hero image behind
 *                 (home / landing)
 *  - 'full-bleed' edge-to-edge, hero image behind (canvases, maps, embeds)
 *
 * NOTE: this union is mirrored by RouteDefinition.layout in @riai/canvas-contracts.
 * Keep the two in sync (the dependency law forbids @riai/canvas-ui importing
 * @riai/canvas-contracts, so they can't share the type directly).
 */
export type PageLayoutVariant = 'standard' | 'centered' | 'full-bleed';

export interface PageLayoutProps {
  variant?: PageLayoutVariant;
  children?: React.ReactNode;
  className?: string;
  /** Max-width for the 'centered' variant (any CSS length). Defaults to a token. */
  maxWidth?: string;
}

/**
 * ─── Overriding a page style ────────────────────────────────────────────────
 * Every layout here is core but replaceable via the componentOverrideRegistry.
 * To override ONE full-page style across the whole app (shell + all plugins):
 *
 *   import { componentOverrideRegistry } from '@riai/canvas-ui';
 *   componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'my-app');
 *
 * Override names:
 *   'StandardPageLayout' | 'CenteredPageLayout' | 'FullBleedPageLayout'
 *   'PageLayout'  → replaces the dispatcher itself (override ALL variants)
 *
 * Your replacement receives PageLayoutProps and just needs to render
 * `props.children` (plus whatever chrome/scroll/padding you want).
 * ────────────────────────────────────────────────────────────────────────────
 */

function useOverride(name: string): React.ComponentType<PageLayoutProps> | null {
  return componentOverrideRegistry.resolve<Record<string, unknown>>(
    name,
  ) as React.ComponentType<PageLayoutProps> | null;
}

/** Standard white card panel (default). Override name: 'StandardPageLayout'. */
export const StandardPageLayout: React.FC<PageLayoutProps> = (props) => {
  const Override = useOverride('StandardPageLayout');
  if (Override) return <Override {...props} />;
  return (
    <div style={{ paddingRight: '32px', paddingLeft: '12px', display: 'contents'}}className={[props.className].filter(Boolean).join(' ')}>
      {props.children}
    </div>
  );
};

/** Centred max-width column with the hero backdrop. Override: 'CenteredPageLayout'. */
export const CenteredPageLayout: React.FC<PageLayoutProps> = (props) => {
  const Override = useOverride('CenteredPageLayout');
  if (Override) return <Override {...props} />;
  return (
    <div className={['canvas-page', 'canvas-page--centered', props.className].filter(Boolean).join(' ')}>
      <HeroBackground />
      <div
        className="canvas-page__inner"
        style={props.maxWidth ? ({ maxWidth: props.maxWidth } as React.CSSProperties) : undefined}
      >
        {props.children}
      </div>
    </div>
  );
};

/** Edge-to-edge with the hero backdrop. Override name: 'FullBleedPageLayout'. */
export const FullBleedPageLayout: React.FC<PageLayoutProps> = (props) => {
  const Override = useOverride('FullBleedPageLayout');
  if (Override) return <Override {...props} />;
  return (
    <div className={['canvas-page', 'canvas-page--full-bleed', props.className].filter(Boolean).join(' ')}>
      <HeroBackground />
      <div className="canvas-page__content">{props.children}</div>
    </div>
  );
};

const VARIANT_COMPONENTS: Record<PageLayoutVariant, React.FC<PageLayoutProps>> = {
  standard: StandardPageLayout,
  centered: CenteredPageLayout,
  'full-bleed': FullBleedPageLayout,
};

/**
 * Dispatches to the page-style component for `variant`. The shell wraps each
 * route's page in this. Override 'PageLayout' to replace the dispatcher (and
 * thus every variant) at once; override an individual variant by its own name.
 */
export const PageLayout: React.FC<PageLayoutProps> = (props) => {
  const Override = useOverride('PageLayout');
  if (Override) return <Override {...props} />;

  const Variant = VARIANT_COMPONENTS[props.variant ?? 'standard'] ?? StandardPageLayout;
  return <Variant {...props} />;
};
