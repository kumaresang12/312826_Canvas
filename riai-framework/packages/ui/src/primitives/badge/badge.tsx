// TODO(figma-code-connect): Add figma.connect() mapping for "Badge" in the Re.AI UUI PRO library.
// Verify size (sm/md/lg) and color variant props match before wiring. Icon-dot variant exists in Figma.
// File key: YedwqNMLAzgFqbJvQRYhNU — see docs/figma-to-code.md for setup instructions.
import React from "react";

export interface BadgeProps {
  color?: "gray" | "brand" | "error" | "warning" | "success" | "blue";
  size?: "sm" | "md" | "lg";
  dot?: boolean;
  children: React.ReactNode;
}

const colorMap: Record<
  NonNullable<BadgeProps["color"]>,
  { bg: string; text: string; border: string }
> = {
  gray: {
    bg: "var(--color-bg-tertiary)",
    text: "var(--color-text-secondary)",
    border: "var(--color-border-secondary)",
  },
  brand: {
    bg: "var(--color-bg-brand-primary)",
    text: "var(--color-text-brand-primary)",
    border: "var(--color-border-brand)",
  },
  error: {
    bg: "var(--color-bg-error-primary)",
    text: "var(--color-text-error-primary)",
    border: "var(--color-border-error)",
  },
  warning: {
    bg: "var(--color-bg-warning-primary)",
    text: "var(--color-text-warning-primary)",
    border: "var(--color-border-warning)",
  },
  success: {
    bg: "var(--color-bg-success-primary)",
    text: "var(--color-text-success-primary)",
    border: "var(--color-border-success)",
  },
  blue: {
    bg: "var(--color-blue-50, #eff8ff)",
    text: "var(--color-blue-700, #175cd3)",
    border: "var(--color-blue-200, #b2ddff)",
  },
};

const sizeMap: Record<
  NonNullable<BadgeProps["size"]>,
  { height: string; paddingInline: string; fontSize: string; dotSize: string }
> = {
  sm: {
    height: "22px",
    paddingInline: "8px",
    fontSize: "var(--text-xs, 0.75rem)",
    dotSize: "6px",
  },
  md: {
    height: "24px",
    paddingInline: "10px",
    fontSize: "var(--text-sm, 0.875rem)",
    dotSize: "6px",
  },
  lg: {
    height: "28px",
    paddingInline: "12px",
    fontSize: "var(--text-sm, 0.875rem)",
    dotSize: "8px",
  },
};

export function Badge({
  color = "gray",
  size = "md",
  dot = false,
  children,
}: BadgeProps) {
  const colors = colorMap[color];
  const sizes = sizeMap[size];

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        fontWeight: 500,
        whiteSpace: "nowrap",
        height: sizes.height,
        paddingInline: sizes.paddingInline,
        fontSize: sizes.fontSize,
        backgroundColor: colors.bg,
        color: colors.text,
        borderRadius: "var(--radius-full, 9999px)",
        border: `1px solid ${colors.border}`,
      }}
    >
      {dot && (
        <span
          style={{
            width: sizes.dotSize,
            height: sizes.dotSize,
            borderRadius: "50%",
            background: "currentColor",
            flexShrink: 0,
          }}
        />
      )}
      {children}
    </span>
  );
}
