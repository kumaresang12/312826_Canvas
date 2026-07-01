// TODO(figma-code-connect): Add figma.connect() mapping for "Alert" in the Re.AI UUI PRO library.
// File key: YedwqNMLAzgFqbJvQRYhNU — see docs/figma-to-code.md for setup instructions.
import React from "react";
import { InfoCircle, CheckCircle, AlertTriangle, AlertCircle } from "@untitledui/icons";

export interface AlertProps {
  variant: "info" | "success" | "warning" | "error";
  title?: string;
  children?: React.ReactNode;
  onDismiss?: () => void;
  icon?: React.FC<{ className?: string }>;
}

type VariantConfig = {
  bg: string;
  iconColor: string;
  titleColor: string;
  border: string;
  DefaultIcon: React.FC<{ className?: string; style?: React.CSSProperties }>;
};

const variantConfig: Record<AlertProps["variant"], VariantConfig> = {
  info: {
    bg: "var(--color-blue-50, #eff8ff)",
    iconColor: "var(--color-blue-700, #175cd3)",
    titleColor: "var(--color-blue-700, #175cd3)",
    border: "var(--color-blue-200, #b2ddff)",
    DefaultIcon: InfoCircle as React.FC<{ className?: string; style?: React.CSSProperties }>,
  },
  success: {
    bg: "var(--color-bg-success-primary)",
    iconColor: "var(--color-fg-success-primary)",
    titleColor: "var(--color-text-success-primary)",
    border: "var(--color-border-success)",
    DefaultIcon: CheckCircle as React.FC<{ className?: string; style?: React.CSSProperties }>,
  },
  warning: {
    bg: "var(--color-bg-warning-primary)",
    iconColor: "var(--color-fg-warning-primary)",
    titleColor: "var(--color-text-warning-primary)",
    border: "var(--color-border-warning)",
    DefaultIcon: AlertTriangle as React.FC<{ className?: string; style?: React.CSSProperties }>,
  },
  error: {
    bg: "var(--color-bg-error-primary)",
    iconColor: "var(--color-fg-error-primary)",
    titleColor: "var(--color-text-error-primary)",
    border: "var(--color-border-error)",
    DefaultIcon: AlertCircle as React.FC<{ className?: string; style?: React.CSSProperties }>,
  },
};

export function Alert({ variant, title, children, onDismiss, icon: IconOverride }: AlertProps) {
  const config = variantConfig[variant];
  const IconComponent = (IconOverride ?? config.DefaultIcon) as React.FC<{ className?: string; style?: React.CSSProperties }>;

  return (
    <div
      style={{
        display: "flex",
        gap: "12px",
        padding: "16px",
        borderRadius: "var(--radius-md, 8px)",
        border: `1px solid ${config.border}`,
        background: config.bg,
      }}
    >
      <span style={{ color: config.iconColor, flexShrink: 0, display: "flex" }}>
        <IconComponent style={{ width: 20, height: 20 }} />
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1 }}>
        {title && (
          <p
            style={{
              margin: 0,
              fontWeight: 600,
              fontSize: "var(--text-sm, 0.875rem)",
              color: config.titleColor,
            }}
          >
            {title}
          </p>
        )}
        {children && (
          <div
            style={{
              fontSize: "var(--text-sm, 0.875rem)",
              color: "var(--color-text-secondary)",
            }}
          >
            {children}
          </div>
        )}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          style={{
            marginLeft: "auto",
            flexShrink: 0,
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "var(--color-fg-tertiary)",
            display: "flex",
            alignItems: "flex-start",
            padding: "2px",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = "var(--color-text-primary)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = "var(--color-fg-tertiary)";
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M12 4L4 12M4 4l8 8"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
