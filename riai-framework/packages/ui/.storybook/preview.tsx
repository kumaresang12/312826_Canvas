import { useEffect } from "react";
import type { Preview } from "@storybook/react";
// @ts-ignore — storybook/internal/* are Storybook 8's internal barrel exports
import { useGlobals } from "storybook/internal/preview-api";
import { ThemeProvider, useTheme } from "../src/theme";

// ─── Brand palette generator ─────────────────────────────────────────────────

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

const BRAND_SHADES = ["25","50","100","200","300","400","500","600","700","800","900","950"] as const;

function generateBrandPalette(hex: string): Record<string, string> {
  const [h, s] = hexToHsl(hex);
  const steps: Array<[string, number]> = [
    ["25", 97], ["50", 95], ["100", 90], ["200", 82],
    ["300", 68], ["400", 55], ["500", 44], ["600", 36],
    ["700", 28], ["800", 21], ["900", 15], ["950", 10],
  ];
  return Object.fromEntries(
    steps.map(([key, lightness]) => [`--color-brand-${key}`, hslToHex(h, s, lightness)])
  );
}

// ─── Brand injector ───────────────────────────────────────────────────────────
// Receives brandColor as a plain prop (set by the decorator, which owns the
// useGlobals call). Writes to document.documentElement — not a React-managed
// element — so nothing clobbers the vars between renders.

const BrandInjector = ({ brandColor }: { brandColor: string }) => {
  useEffect(() => {
    const root = document.documentElement;
    if (brandColor) {
      const vars = generateBrandPalette(brandColor);
      for (const [key, val] of Object.entries(vars)) {
        root.style.setProperty(key, val);
      }
    } else {
      for (const shade of BRAND_SHADES) {
        root.style.removeProperty(`--color-brand-${shade}`);
      }
    }
  }, [brandColor]);
  return null;
};

// ─── Theme synchronizer ───────────────────────────────────────────────────────

const ThemeSynchronizer = ({ children, theme, mode }: any) => {
  const { setTheme, setMode } = useTheme();
  useEffect(() => { setTheme(theme); }, [theme, setTheme]);
  useEffect(() => { setMode(mode); }, [mode, setMode]);
  return <>{children}</>;
};

// ─── Preview config ───────────────────────────────────────────────────────────

const preview: Preview = {
  decorators: [
    // useGlobals is a Storybook hook — valid only at decorator-function level,
    // NOT inside nested React components (that's what caused the prior error).
    (Story, context) => {
      const [globals] = useGlobals();
      const brandColor = (globals.brandColor as string) || "";
      const storybookTheme = (globals.theme as string) || "reinvention";
      const storybookMode = ((globals.mode as string) || "light") as "light" | "dark";
      const isFullscreen = context.parameters?.layout === "fullscreen";

      return (
        <ThemeProvider initialTheme={storybookTheme} initialMode={storybookMode}>
          <ThemeSynchronizer theme={storybookTheme} mode={storybookMode}>
            <BrandInjector brandColor={brandColor} />
            <div
              style={{
                padding: isFullscreen ? 0 : "2rem",
                minHeight: "100vh",
                background: "var(--color-bg-primary)",
                color: "var(--color-text-primary)",
                fontFamily: "var(--font-body)",
              }}
            >
              <Story />
            </div>
          </ThemeSynchronizer>
        </ThemeProvider>
      );
    },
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
          "Foundation", ["Color Tokens", "Typography", "Icons", "Scales", "Gradients", "Custom Themes"],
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
