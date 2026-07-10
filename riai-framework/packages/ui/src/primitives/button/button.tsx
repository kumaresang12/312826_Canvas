// TODO(figma-code-connect): Add figma.connect() mapping for "Buttons/Button" in the Re.AI UUI PRO library.
// Figma has icon-only square variants (32x32) not yet in ButtonProps — align before wiring.
// File key: YedwqNMLAzgFqbJvQRYhNU — see docs/figma-to-code.md for setup instructions.
import React from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components";
import "./button.css";

export interface ButtonProps extends Omit<AriaButtonProps, "children"> {
  variant?: "primary" | "secondary" | "tertiary" | "ghost" | "link" | "destructive";
  size?: "sm" | "md" | "lg" | "xl";
  leadingIcon?: React.FC<{ className?: string }>;
  trailingIcon?: React.FC<{ className?: string }>;
  isLoading?: boolean;
  children?: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  isLoading = false,
  children,
  className,
  isDisabled,
  ...props
}: ButtonProps) {
  const classes = [
    "ui-button",
    `ui-button--${variant}`,
    `ui-button--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <AriaButton
      {...props}
      isDisabled={isDisabled || isLoading}
      className={classes}
    >
      {isLoading ? (
        <span className="ui-button__spinner" aria-hidden="true" />
      ) : (
        LeadingIcon && <LeadingIcon className="ui-button__icon" />
      )}
      {children}
      {!isLoading && TrailingIcon && (
        <TrailingIcon className="ui-button__icon" />
      )}
    </AriaButton>
  );
}
