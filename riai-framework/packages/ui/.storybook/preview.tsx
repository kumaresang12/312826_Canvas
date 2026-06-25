import React, { useEffect } from "react";
import type { Preview } from "@storybook/react";
import { ThemeProvider, useTheme } from "../src/theme";

// Decorator that wires Storybook theme/mode controls to ThemeProvider
const ThemeWrapper = ({ children, context }: any) => {
  const storybookTheme = context.globals.theme || "reinvention";
  const storybookMode = context.globals.mode || "light";
  const isFullscreen = context.parameters?.layout === "fullscreen";

  return (
    <ThemeProvider initialTheme={storybookTheme} initialMode={storybookMode}>
      <ThemeSynchronizer theme={storybookTheme} mode={storybookMode}>
        <div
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
