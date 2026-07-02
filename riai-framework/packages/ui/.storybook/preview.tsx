import React, { useEffect, useRef } from "react";
import type { Preview } from "@storybook/react";
import { ThemeProvider, useTheme } from "../src/theme";

// ─── Brand palette generator ────────────────────────────────────────────────
// Takes a single hex colour and maps it across the 12-shade UU Pro brand scale.
// CSS custom properties injected on the canvas wrapper override :root tokens
// for all children, so the full token cascade (semantic → component) reacts.

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6
    : max === g ? ((b - r) / d + 2) / 6
    : ((r - g) / d + 4) / 6;
  return [h * 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function generateBrandPalette(hex: string): React.CSSProperties {
  const [h, s] = hexToHsl(hex);
  // Lightness steps match the UU Pro brand scale (25 = lightest, 950 = darkest).
  // The picked colour maps to the 600 shade (the primary CTA level).
  const steps: Array<[string, number]> = [
    ["25", 97], ["50", 95], ["100", 90], ["200", 82],
    ["300", 68], ["400", 55], ["500", 44], ["600", 36],
    ["700", 28], ["800", 21], ["900", 15], ["950", 10],
  ];
  return Object.fromEntries(
    steps.map(([key, lightness]) => [`--color-brand-${key}`, hslToHex(h, s, lightness)])
  ) as React.CSSProperties;
}

// ─── Decorator ──────────────────────────────────────────────────────────────

const BRAND_SHADES = ["25","50","100","200","300","400","500","600","700","800","900","950"];

const ThemeWrapper = ({ children, context }: any) => {
  const storybookTheme = context.globals.theme || "reinvention";
  const storybookMode = context.globals.mode || "light";
  const isFullscreen = context.parameters?.layout === "fullscreen";
  const brandColor = context.globals.brandColor as string | undefined;
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (brandColor) {
      const vars = generateBrandPalette(brandColor);
      Object.entries(vars).forEach(([key, value]) => {
        el.style.setProperty(key, value as string);
      });
    } else {
      BRAND_SHADES.forEach(shade => el.style.removeProperty(`--color-brand-${shade}`));
    }
  }, [brandColor]);

  return (
    <ThemeProvider initialTheme={storybookTheme} initialMode={storybookMode}>
      <ThemeSynchronizer theme={storybookTheme} mode={storybookMode}>
        <div
          ref={canvasRef}
          style={{
            padding: isFullscreen ? 0 : "2rem",
            minHeight: "100vh",
            background: "var(--color-bg-primary)",
            color: "var(--color-text-primary)",
            fontFamily: "var(--font-body)",
          }}
        >
          {children}
        </div>
      </ThemeSynchronizer>
    </ThemeProvider>
  );
};

// Inner component that syncs Storybook controls → ThemeProvider
const ThemeSynchronizer = ({ children, theme, mode }: any) => {
  const { setTheme, setMode } = useTheme();

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    setMode(mode);
  }, [mode, setMode]);

  return <>{children}</>;
};

const preview: Preview = {
  decorators: [
    (Story, context) => (
      <ThemeWrapper context={context}>
        <Story />
      </ThemeWrapper>
    ),
  ],
  globalTypes: {
    brandColor: {
      name: "Brand Color",
      description: "Override brand palette across all stories",
      defaultValue: "",
    },
    theme: {
      name: "Client Theme",
      description: "Switch between client brand themes",
      defaultValue: "reinvention",
      toolbar: {
        icon: "paintbrush",
        items: [
          { value: "reinvention", title: "Reinvention AI", icon: "circle" },
          { value: "accenture", title: "Accenture", icon: "circlehollow" },
        ],
        showName: true,
        dynamicTitle: true,
      },
    },
    mode: {
      name: "Mode",
      description: "Switch between light and dark mode",
      defaultValue: "light",
      toolbar: {
        icon: "contrast",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        showName: true,
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    backgrounds: { disable: true },
    layout: "fullscreen",
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    options: {
      storySort: {
        order: [
          "Welcome",
          "Foundation", ["Color Tokens", "Typography", "Icons"],
          "Actions", ["Button"],
          "Inputs", ["Checkbox", "Radio Group", "Text Field", "Toggle"],
          "Display", ["Avatar", "Badge", "Featured Icon"],
          "Overlay", ["Dropdown Menu", "Tooltip"],
          "Feedback", ["Alert"],
          "Patterns", ["Header Bar", "Landing Page", "Sidebar"],
          "Error States",
          "Application",
        ],
      },
    },
  },
};

export default preview;
