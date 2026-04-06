import React from 'react';

/** Configuration for a single action button displayed at the bottom of the card */
export interface McpCardAction {
  label: string;
  action?: string;
  value?: string;
  variant?: 'primary' | 'secondary';
}

/** Props for the reusable McpCard component */
export interface McpCardProps {
  /** Card heading / title */
  title?: string;
  /** Card body text / description */
  description?: string;
  /** Optional image URL displayed at the top of the card */
  imageUrl?: string;
  /** Alt text for the image */
  imageAlt?: string;
  /** Optional icon element rendered to the left of the title when no image is present */
  icon?: React.ReactNode;
  /** Chip / tag labels displayed between description and actions */
  tags?: string[];
  /** Footer action buttons */
  actions?: McpCardAction[];
  /** Whether the card is in a selected / active state */
  selected?: boolean;
  /** Click handler for the whole card (makes it interactive) */
  onClick?: () => void;
  /** Click handler for individual action buttons */
  onAction?: (action: string, value?: string) => void;
  /** Additional CSS class names */
  className?: string;
}

/**
 * McpCard – a reusable card component for the MCP chat UI.
 *
 * Renders a card with optional image, icon, title, description, tags (chips),
 * and action buttons. Follows the same BEM naming convention and CSS‑variable
 * theming used by McpMultiSelect, McpInput, McpButton, etc.
 */
export const McpCard: React.FC<McpCardProps> = ({
  title,
  description,
  imageUrl,
  imageAlt,
  icon,
  tags,
  actions,
  selected = false,
  onClick,
  onAction,
  className,
}) => {
  const isInteractive = Boolean(onClick);

  const rootClasses = [
    'mcp-card',
    selected ? 'mcp-card--selected' : '',
    isInteractive ? 'mcp-card--interactive' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleActionClick = (e: React.MouseEvent, act: McpCardAction) => {
    e.stopPropagation();
    onAction?.(act.action ?? act.label, act.value);
  };

  return (
    <div
      className={rootClasses}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      {/* Image */}
      {imageUrl && (
        <div className="mcp-card__image-wrapper">
          <img className="mcp-card__image" src={imageUrl} alt={imageAlt ?? title ?? ''} />
        </div>
      )}

      {/* Header: icon + title */}
      {(icon || title) && (
        <div className="mcp-card__header">
          {icon && <span className="mcp-card__icon">{icon}</span>}
          {title && <span className="mcp-card__title">{title}</span>}
        </div>
      )}

      {/* Description */}
      {description && <p className="mcp-card__description">{description}</p>}

      {/* Tags / chips */}
      {tags && tags.length > 0 && (
        <div className="mcp-card__tags">
          {tags.map((tag) => (
            <span key={tag} className="mcp-card__tag">
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Action buttons */}
      {actions && actions.length > 0 && (
        <div className="mcp-card__actions">
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              className={`mcp-card__action-btn${act.variant === 'primary' ? ' mcp-card__action-btn--primary' : ''}`}
              onClick={(e) => handleActionClick(e, act)}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
