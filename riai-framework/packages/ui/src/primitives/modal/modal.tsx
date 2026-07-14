// TODO(figma-code-connect): Add figma.connect() mapping for "Modals/Modal" in the Re.AI UUI PRO library.
// File key: YedwqNMLAzgFqbJvQRYhNU — see docs/figma-to-code.md for setup instructions.
import React from "react";
import {
  Dialog,
  DialogTrigger,
  Modal as AriaModal,
  ModalOverlay as AriaModalOverlay,
  Heading,
  type DialogProps,
  type ModalOverlayProps,
} from "react-aria-components";
import { X } from "@untitledui/icons";
import { Button } from "../button/button";
import "./modal.css";

export interface ModalProps extends Omit<ModalOverlayProps, "children"> {
  /** Size of the modal */
  size?: "sm" | "md" | "lg" | "xl";
  /** Whether the modal can be dismissed by clicking outside or pressing Escape */
  isDismissable?: boolean;
  /** Called when the modal should close */
  onOpenChange?: (isOpen: boolean) => void;
  /** Whether the modal is open (controlled) */
  isOpen?: boolean;
  children?: React.ReactNode;
}

export interface ModalContentProps extends Omit<DialogProps, "children"> {
  /** Modal title */
  title?: string;
  /** Modal description/subtitle */
  description?: string;
  /** Icon to display above the title (use FeaturedIcon) */
  icon?: React.ReactNode;
  /** Footer content (typically action buttons) */
  footer?: React.ReactNode;
  /** Whether to show the close button */
  showCloseButton?: boolean;
  /** Callback when close button is clicked */
  onClose?: () => void;
  children?: React.ReactNode;
}

/**
 * Modal overlay backdrop component.
 * Provides the semi-transparent background behind the modal.
 */
export function ModalOverlay({
  children,
  isDismissable = true,
  className,
  ...props
}: ModalProps) {
  return (
    <AriaModalOverlay
      {...props}
      isDismissable={isDismissable}
      className={["ui-modal-overlay", className].filter(Boolean).join(" ")}
    >
      {children}
    </AriaModalOverlay>
  );
}

/**
 * Modal container component.
 * Provides the white card that contains the dialog content.
 */
export function Modal({
  size = "md",
  children,
  className,
  ...props
}: ModalProps) {
  return (
    <AriaModal
      {...props}
      className={[
        "ui-modal",
        `ui-modal--${size}`,
        className,
      ].filter(Boolean).join(" ")}
    >
      {children}
    </AriaModal>
  );
}

/**
 * Modal content component.
 * Provides structure for the dialog content including title, description, body, and footer.
 */
export function ModalContent({
  title,
  description,
  icon,
  footer,
  showCloseButton = true,
  onClose,
  children,
  className,
  ...props
}: ModalContentProps) {
  return (
    <Dialog
      {...props}
      className={["ui-modal-content", className].filter(Boolean).join(" ")}
    >
      {({ close }) => (
        <>
          {showCloseButton && (
            <button
              type="button"
              className="ui-modal-close"
              onClick={() => {
                onClose?.();
                close();
              }}
              aria-label="Close"
            >
              <X className="ui-modal-close-icon" />
            </button>
          )}

          {icon && <div className="ui-modal-icon">{icon}</div>}

          {(title || description) && (
            <div className="ui-modal-header">
              {title && (
                <Heading slot="title" className="ui-modal-title">
                  {title}
                </Heading>
              )}
              {description && (
                <p className="ui-modal-description">{description}</p>
              )}
            </div>
          )}

          {children && <div className="ui-modal-body">{children}</div>}

          {footer && <div className="ui-modal-footer">{footer}</div>}
        </>
      )}
    </Dialog>
  );
}

// Re-export DialogTrigger for convenience
export { DialogTrigger as ModalTrigger };

// ─── Compound convenience components ─────────────────────────────────────────

export interface ConfirmModalProps {
  /** Whether the modal is open */
  isOpen: boolean;
  /** Called when the modal should close */
  onOpenChange: (isOpen: boolean) => void;
  /** Modal title */
  title: string;
  /** Modal description */
  description: string;
  /** Icon to display (use FeaturedIcon) */
  icon?: React.ReactNode;
  /** Text for the cancel button */
  cancelLabel?: string;
  /** Text for the confirm button */
  confirmLabel?: string;
  /** Variant for the confirm button */
  confirmVariant?: "primary" | "destructive";
  /** Called when confirm button is clicked */
  onConfirm: () => void;
  /** Called when cancel button is clicked (defaults to closing the modal) */
  onCancel?: () => void;
  /** Whether the confirm action is loading */
  isLoading?: boolean;
}

/**
 * Pre-composed confirmation modal.
 * Use for delete confirmations, destructive actions, etc.
 */
export function ConfirmModal({
  isOpen,
  onOpenChange,
  title,
  description,
  icon,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  confirmVariant = "primary",
  onConfirm,
  onCancel,
  isLoading = false,
}: ConfirmModalProps) {
  const handleCancel = () => {
    onCancel?.();
    onOpenChange(false);
  };

  const handleConfirm = () => {
    onConfirm();
  };

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal size="sm">
        <ModalContent
          title={title}
          description={description}
          icon={icon}
          onClose={handleCancel}
          footer={
            <div className="ui-modal-footer-actions">
              <Button variant="secondary" onPress={handleCancel}>
                {cancelLabel}
              </Button>
              <Button
                variant={confirmVariant}
                onPress={handleConfirm}
                isLoading={isLoading}
              >
                {confirmLabel}
              </Button>
            </div>
          }
        />
      </Modal>
    </ModalOverlay>
  );
}
