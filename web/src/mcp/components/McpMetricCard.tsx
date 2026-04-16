import React from "react";

export interface MetricValue {
  label?: string;
  value: string | number;
  subtext?: string;
  variant?: "primary" | "secondary" | "accent";
  format?: "default" | "percentage" | "currency" | "number";
}

export interface McpMetricCardProps {
  /** Card title/heading */
  title?: string;
  /** Primary metric value (left-most, typically the main KPI) */
  primary?: MetricValue;
  /** Secondary metric values (can be multiple, displayed with separators) */
  secondary?: MetricValue[];
  /** Optional className for additional styling */
  className?: string;
  /** Click handler for the card */
  onClick?: () => void;
  /** Metadata or additional data for the metric */
  metadata?: Record<string, unknown>;
}

/**
 * McpMetricCard – A generic, shadcn-styled metric card component.
 *
 * Displays a card with a title and a series of metric values in a horizontal layout.
 * Each metric can have a label, value, subtext, and formatting option.
 * Designed to handle dynamic data from APIs.
 *
 * Example usage:
 * ```tsx
 * <McpMetricCard
 *   title="Effort (FTE)"
 *   primary={{ value: 5, label: "As-Is" }}
 *   secondary={[
 *     { value: 2.2, label: "To-Be" },
 *     { value: "55.6%", label: "Reduction", variant: "accent" }
 *   ]}
 * />
 * ```
 */
export const McpMetricCard: React.FC<McpMetricCardProps> = ({
  title,
  primary,
  secondary,
  className,
  onClick,
  metadata,
}) => {
  const isInteractive = Boolean(onClick);
  const metricsCount = (secondary?.length ?? 0) + (primary ? 1 : 0);
  const isCompact = metricsCount > 3;

  const rootClasses = [
    "mcp-metric-card",
    isInteractive ? "mcp-metric-card--interactive" : "",
    isCompact ? "mcp-metric-card--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const formatValue = (metric: MetricValue): string => {
    const { value, format = "default" } = metric;

    if (typeof value === "string") {
      return value;
    }

    switch (format) {
      case "percentage":
        return `${value}%`;
      case "currency":
        return `$${value.toFixed(2)}`;
      case "number":
        return value.toLocaleString();
      case "default":
      default:
        return String(value);
    }
  };

  const renderMetricValue = (metric: MetricValue, index: number) => {
    const variantClass = metric.variant
      ? `mcp-metric-card__value--${metric.variant}`
      : "";

    return (
      <div key={index} className="mcp-metric-card__metric">
        {metric.label && (
          <div className="mcp-metric-card__label">{metric.label}</div>
        )}
        <div className={`mcp-metric-card__value ${variantClass}`.trim()}>
          {formatValue(metric)}
        </div>
        {metric.subtext && (
          <div className="mcp-metric-card__subtext">{metric.subtext}</div>
        )}
      </div>
    );
  };

  const hasMetrics = Boolean(primary || (secondary && secondary.length > 0));

  return (
    <div
      className={rootClasses}
      role={isInteractive ? "button" : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      {title && <h3 className="mcp-metric-card__title">{title}</h3>}

      {hasMetrics && (
        <div className="mcp-metric-card__metrics-container">
          {primary && (
            <>
              {renderMetricValue(primary, 0)}
              {secondary && secondary.length > 0 && (
                <div className="mcp-metric-card__separator" />
              )}
            </>
          )}

          {secondary && secondary.length > 0 && (
            <>
              {secondary.map((metric, index) => (
                <React.Fragment key={`secondary-${index}`}>
                  {renderMetricValue(metric, index + 1)}
                  {index < secondary.length - 1 && (
                    <div className="mcp-metric-card__separator" />
                  )}
                </React.Fragment>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};
