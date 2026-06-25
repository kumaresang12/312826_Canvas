import React from "react";
import {
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
  Label,
  Input,
  Text,
  FieldError,
} from "react-aria-components";
import "./text-field.css";

export interface TextFieldProps extends AriaTextFieldProps {
  label?: string;
  placeholder?: string;
  hint?: string;
  errorMessage?: string;
  size?: "sm" | "md";
  leadingIcon?: React.FC<{ className?: string }>;
}

export function TextField({
  label,
  placeholder,
  hint,
  errorMessage,
  size = "md",
  leadingIcon: LeadingIcon,
  className,
  ...props
}: TextFieldProps) {
  const inputClasses = [
    "ui-text-field__input",
    `ui-text-field__input--${size}`,
    LeadingIcon ? "ui-text-field__input--has-icon" : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <AriaTextField
      {...props}
      className={["ui-text-field", className].filter(Boolean).join(" ")}
    >
      {label && (
        <Label className="ui-text-field__label">{label}</Label>
      )}
      <div className="ui-text-field__input-wrapper">
        {LeadingIcon && (
          <span className="ui-text-field__icon">
            <LeadingIcon />
          </span>
        )}
        <Input className={inputClasses} placeholder={placeholder} />
      </div>
      {hint && (
        <Text slot="description" className="ui-text-field__hint">
          {hint}
        </Text>
      )}
      <FieldError className="ui-text-field__error">
        {errorMessage}
      </FieldError>
    </AriaTextField>
  );
}
