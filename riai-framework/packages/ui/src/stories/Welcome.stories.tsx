import React from "react";
import type { Meta, StoryObj } from "@storybook/react";

const meta: Meta = {
  title: "Welcome",
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj;

function WelcomePage() {
  return (
    <div
      style={{
        padding: "48px 64px",
        maxWidth: "900px",
        margin: "0 auto",
        fontFamily: "var(--font-family-primary, system-ui, sans-serif)",
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: "48px" }}>
        <h1
          style={{
            fontSize: "2rem",
            fontWeight: 700,
            color: "var(--color-text-primary)",
            margin: "0 0 8px 0",
          }}
        >
          @riai/canvas-ui
        </h1>
        <div
          style={{
            height: "3px",
            width: "120px",
            background:
              "var(--gradient-reinvent, linear-gradient(90deg, var(--color-brand-500, #7c3aed), var(--color-brand-700, #5b21b6)))",
            borderRadius: "2px",
            marginBottom: "16px",
          }}
        />
        <p
          style={{
            fontSize: "1.125rem",
            color: "var(--color-text-secondary)",
            margin: "0 0 12px 0",
          }}
        >
          The RIAI Canvas design system — Untitled UI Pro + Tailwind v4 + React Aria
        </p>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: "24px",
            paddingInline: "10px",
            fontSize: "var(--text-sm, 0.875rem)",
            fontWeight: 500,
            backgroundColor: "var(--color-bg-brand-primary)",
            color: "var(--color-text-brand-primary)",
            borderRadius: "var(--radius-full, 9999px)",
            border: "1px solid var(--color-border-brand)",
          }}
        >
          v0.0.1-alpha.0
        </span>
      </div>

      {/* Cards grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "16px",
          marginBottom: "48px",
        }}
      >
        {[
          {
            title: "Foundation",
            description:
              "Color tokens, typography scale, and icon library from Untitled UI Pro.",
            items: ["Color Tokens", "Typography", "Icons"],
          },
          {
            title: "Primitives",
            description:
              "Accessible atomic controls built on React Aria Components.",
            items: [
              "Button",
              "TextField",
              "Checkbox",
              "Toggle",
              "Badge",
              "Alert",
              "RadioGroup",
            ],
          },
          {
            title: "Components",
            description:
              "Composed blocks combining primitives into reusable UI patterns.",
            items: ["Dropdown Menu", "Tooltip", "Featured Icon", "Avatar"],
          },
          {
            title: "Patterns",
            description:
              "Shell-level compositions: navigation, headers, and layout scaffolding.",
            items: ["Header Bar"],
          },
        ].map((card) => (
          <div
            key={card.title}
            style={{
              padding: "24px",
              background: "var(--color-bg-secondary)",
              border: "1px solid var(--color-border-primary)",
              borderRadius: "var(--radius-lg, 12px)",
            }}
          >
            <h2
              style={{
                fontSize: "var(--text-md, 1rem)",
                fontWeight: 600,
                color: "var(--color-text-primary)",
                margin: "0 0 8px 0",
              }}
            >
              {card.title}
            </h2>
            <p
              style={{
                fontSize: "var(--text-sm, 0.875rem)",
                color: "var(--color-text-secondary)",
                margin: "0 0 12px 0",
                lineHeight: 1.5,
              }}
            >
              {card.description}
            </p>
            <ul
              style={{
                margin: 0,
                padding: "0 0 0 16px",
                fontSize: "var(--text-sm, 0.875rem)",
                color: "var(--color-text-tertiary)",
                lineHeight: 1.8,
              }}
            >
              {card.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Quick start */}
      <div>
        <h3
          style={{
            fontSize: "var(--text-md, 1rem)",
            fontWeight: 600,
            color: "var(--color-text-primary)",
            margin: "0 0 12px 0",
          }}
        >
          Quick Start
        </h3>
        <pre
          style={{
            background: "var(--color-bg-secondary)",
            border: "1px solid var(--color-border-primary)",
            borderRadius: "var(--radius-md, 8px)",
            padding: "20px 24px",
            fontFamily: "monospace",
            fontSize: "0.875rem",
            color: "var(--color-text-primary)",
            overflow: "auto",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {`import { Button, TextField, Badge, Alert } from "@riai/canvas-ui";

// Wrap your app with ThemeProvider
import { ThemeProvider } from "@riai/canvas-ui";

export function App() {
  return (
    <ThemeProvider>
      <Button variant="primary">Get started</Button>
    </ThemeProvider>
  );
}`}
        </pre>
      </div>
    </div>
  );
}

export const Intro: Story = {
  name: "Introduction",
  render: () => <WelcomePage />,
};
