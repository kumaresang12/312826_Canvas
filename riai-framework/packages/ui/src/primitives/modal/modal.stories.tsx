import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { AlertCircle, Trash01, CheckCircle, InfoCircle } from "@untitledui/icons";
import { Modal, ModalOverlay, ModalContent, ModalTrigger, ConfirmModal } from "./modal";
import { Button } from "../button/button";
import { FeaturedIcon } from "../featured-icon/featured-icon";

const meta: Meta<typeof Modal> = {
  title: "Overlays/Modal",
  component: Modal,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof Modal>;

// ─── Basic Modal ──────────────────────────────────────────────────────────────

export const Default: Story = {
  render: () => (
    <ModalTrigger>
      <Button>Open Modal</Button>
      <ModalOverlay>
        <Modal size="md">
          <ModalContent
            title="Blog post published"
            description="This blog post has been published. Team members will be able to edit this post and republish changes."
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="secondary" style={{ flex: 1 }}>Cancel</Button>
                <Button variant="primary" style={{ flex: 1 }}>Confirm</Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── With Icon ────────────────────────────────────────────────────────────────

export const WithIcon: Story = {
  name: "With featured icon",
  render: () => (
    <ModalTrigger>
      <Button>Open Modal</Button>
      <ModalOverlay>
        <Modal size="sm">
          <ModalContent
            icon={<FeaturedIcon icon={CheckCircle} color="success" theme="light" size="lg" />}
            title="Success!"
            description="Your changes have been saved successfully."
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="primary" style={{ flex: 1 }}>Got it</Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── Warning Modal ────────────────────────────────────────────────────────────

export const Warning: Story = {
  name: "Warning confirmation",
  render: () => (
    <ModalTrigger>
      <Button variant="secondary">Show Warning</Button>
      <ModalOverlay>
        <Modal size="sm">
          <ModalContent
            icon={<FeaturedIcon icon={AlertCircle} color="warning" theme="light" size="lg" />}
            title="Unsaved changes"
            description="Do you want to save or discard changes?"
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="secondary" style={{ flex: 1 }}>Discard</Button>
                <Button variant="primary" style={{ flex: 1 }}>Save changes</Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── Destructive Modal (matches the provided image) ───────────────────────────

export const Destructive: Story = {
  name: "Destructive confirmation",
  render: () => (
    <ModalTrigger>
      <Button variant="destructive">Delete Project</Button>
      <ModalOverlay>
        <Modal size="sm">
          <ModalContent
            icon={<FeaturedIcon icon={AlertCircle} color="error" theme="light" size="lg" />}
            title="Are you sure?"
            description="This action cannot be undone. This will permanently delete the project and all associated data."
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="secondary" style={{ flex: 1 }}>No, Cancel</Button>
                <Button variant="primary" style={{ flex: 1 }}>Yes, Proceed</Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── Info Modal ───────────────────────────────────────────────────────────────

export const Info: Story = {
  name: "Info modal",
  render: () => (
    <ModalTrigger>
      <Button variant="secondary">Show Info</Button>
      <ModalOverlay>
        <Modal size="md">
          <ModalContent
            icon={<FeaturedIcon icon={InfoCircle} color="brand" theme="light" size="lg" />}
            title="Feature update"
            description="We've added new collaboration features to help your team work better together."
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="secondary" style={{ flex: 1 }}>Learn more</Button>
                <Button variant="primary" style={{ flex: 1 }}>Got it</Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── Sizes ────────────────────────────────────────────────────────────────────

export const Sizes: Story = {
  name: "All sizes",
  render: () => (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
      {(["sm", "md", "lg", "xl"] as const).map((size) => (
        <ModalTrigger key={size}>
          <Button variant="secondary">{size.toUpperCase()}</Button>
          <ModalOverlay>
            <Modal size={size}>
              <ModalContent
                title={`${size.toUpperCase()} Modal`}
                description={`This is a ${size} sized modal. Use this size for ${
                  size === "sm" ? "confirmations and alerts" :
                  size === "md" ? "forms and standard dialogs" :
                  size === "lg" ? "complex forms and data entry" :
                  "large content and media"
                }.`}
                footer={
                  <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                    <Button variant="secondary" style={{ flex: 1 }}>Cancel</Button>
                    <Button variant="primary" style={{ flex: 1 }}>Confirm</Button>
                  </div>
                }
              />
            </Modal>
          </ModalOverlay>
        </ModalTrigger>
      ))}
    </div>
  ),
};

// ─── With Custom Content ──────────────────────────────────────────────────────

export const WithCustomContent: Story = {
  name: "With custom body content",
  render: () => (
    <ModalTrigger>
      <Button>Open Form Modal</Button>
      <ModalOverlay>
        <Modal size="md">
          <ModalContent
            title="Create new project"
            description="Fill in the details below to create a new project."
            footer={
              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <Button variant="secondary" style={{ flex: 1 }}>Cancel</Button>
                <Button variant="primary" style={{ flex: 1 }}>Create project</Button>
              </div>
            }
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: "var(--text-sm)", fontWeight: 500, color: "var(--color-text-secondary)" }}>
                  Project name
                </span>
                <input
                  type="text"
                  placeholder="Enter project name"
                  style={{
                    padding: "10px 14px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--color-border-primary)",
                    fontSize: "var(--text-md)",
                    outline: "none",
                  }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: "var(--text-sm)", fontWeight: 500, color: "var(--color-text-secondary)" }}>
                  Description
                </span>
                <textarea
                  placeholder="Enter project description"
                  rows={3}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--color-border-primary)",
                    fontSize: "var(--text-md)",
                    outline: "none",
                    resize: "vertical",
                  }}
                />
              </label>
            </div>
          </ModalContent>
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── ConfirmModal Compound Component ──────────────────────────────────────────

export const ConfirmModalStory: Story = {
  name: "ConfirmModal (compound)",
  render: function ConfirmModalExample() {
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleConfirm = async () => {
      setIsLoading(true);
      // Simulate async action
      await new Promise((resolve) => setTimeout(resolve, 1500));
      setIsLoading(false);
      setIsOpen(false);
    };

    return (
      <>
        <Button variant="destructive" onPress={() => setIsOpen(true)}>
          Delete Account
        </Button>
        <ConfirmModal
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          icon={<FeaturedIcon icon={Trash01} color="error" theme="light" size="lg" />}
          title="Delete account?"
          description="Are you sure you want to delete your account? All of your data will be permanently removed. This action cannot be undone."
          cancelLabel="No, keep account"
          confirmLabel="Yes, delete"
          confirmVariant="destructive"
          onConfirm={handleConfirm}
          isLoading={isLoading}
        />
      </>
    );
  },
};

// ─── Non-dismissable Modal ────────────────────────────────────────────────────

export const NonDismissable: Story = {
  name: "Non-dismissable",
  render: () => (
    <ModalTrigger>
      <Button>Open (cannot dismiss)</Button>
      <ModalOverlay isDismissable={false}>
        <Modal size="sm">
          <ModalContent
            showCloseButton={false}
            title="Complete required action"
            description="You must complete this action before continuing. This modal cannot be dismissed."
            footer={
              <div style={{ display: "flex", justifyContent: "center" }}>
                <Button variant="primary" style={{ flex: 1 }}>
                  I understand
                </Button>
              </div>
            }
          />
        </Modal>
      </ModalOverlay>
    </ModalTrigger>
  ),
};

// ─── All Icon Colors ──────────────────────────────────────────────────────────

export const IconColors: Story = {
  name: "With different icon colors",
  render: () => (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
      {([
        { color: "brand", label: "Brand", icon: InfoCircle },
        { color: "success", label: "Success", icon: CheckCircle },
        { color: "warning", label: "Warning", icon: AlertCircle },
        { color: "error", label: "Error", icon: AlertCircle },
      ] as const).map(({ color, label, icon: Icon }) => (
        <ModalTrigger key={color}>
          <Button variant="secondary">{label}</Button>
          <ModalOverlay>
            <Modal size="sm">
              <ModalContent
                icon={<FeaturedIcon icon={Icon} color={color} theme="light" size="lg" />}
                title={`${label} message`}
                description={`This is a ${color} styled modal with a matching featured icon.`}
                footer={
                  <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                    <Button variant="secondary" style={{ flex: 1 }}>Cancel</Button>
                    <Button variant="primary" style={{ flex: 1 }}>Confirm</Button>
                  </div>
                }
              />
            </Modal>
          </ModalOverlay>
        </ModalTrigger>
      ))}
    </div>
  ),
};
