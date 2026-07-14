import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal, ModalOverlay, ModalContent, ModalTrigger, ConfirmModal } from "./modal";
import { Button } from "../button/button";

describe("Modal", () => {
  it("renders modal when triggered", async () => {
    render(
      <ModalTrigger>
        <Button>Open Modal</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent title="Test Modal" description="Test description" />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    // Modal should not be visible initially
    expect(screen.queryByText("Test Modal")).not.toBeInTheDocument();

    // Click trigger button
    await userEvent.click(screen.getByRole("button", { name: "Open Modal" }));

    // Modal should now be visible
    expect(screen.getByText("Test Modal")).toBeInTheDocument();
    expect(screen.getByText("Test description")).toBeInTheDocument();
  });

  it("renders close button by default", async () => {
    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent title="Test" />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("hides close button when showCloseButton is false", async () => {
    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent title="Test" showCloseButton={false} />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });

  it("applies size classes correctly", async () => {
    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal size="lg">
            <ModalContent title="Large Modal" />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    // Modal is rendered in a portal, so we need to query the document
    const modal = document.querySelector(".ui-modal--lg");
    expect(modal).toBeInTheDocument();
  });

  it("renders icon when provided", async () => {
    const TestIcon = () => <span data-testid="test-icon">Icon</span>;

    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent title="Test" icon={<TestIcon />} />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByTestId("test-icon")).toBeInTheDocument();
  });

  it("renders footer content", async () => {
    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent
              title="Test"
              footer={<Button>Action Button</Button>}
            />
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByRole("button", { name: "Action Button" })).toBeInTheDocument();
  });

  it("renders children in body", async () => {
    render(
      <ModalTrigger>
        <Button>Open</Button>
        <ModalOverlay>
          <Modal>
            <ModalContent title="Test">
              <p>Custom body content</p>
            </ModalContent>
          </Modal>
        </ModalOverlay>
      </ModalTrigger>
    );

    await userEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByText("Custom body content")).toBeInTheDocument();
  });
});

describe("ConfirmModal", () => {
  it("renders with provided props", () => {
    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={() => {}}
        title="Confirm Action"
        description="Are you sure?"
        onConfirm={() => {}}
      />
    );

    expect(screen.getByText("Confirm Action")).toBeInTheDocument();
    expect(screen.getByText("Are you sure?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();
  });

  it("uses custom button labels", () => {
    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={() => {}}
        title="Delete?"
        description="This cannot be undone."
        cancelLabel="No, keep it"
        confirmLabel="Yes, delete"
        onConfirm={() => {}}
      />
    );

    expect(screen.getByRole("button", { name: "No, keep it" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, delete" })).toBeInTheDocument();
  });

  it("calls onConfirm when confirm button is clicked", async () => {
    const onConfirm = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={() => {}}
        title="Confirm"
        description="Confirm this action?"
        onConfirm={onConfirm}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onOpenChange with false when cancel button is clicked", async () => {
    const onOpenChange = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={onOpenChange}
        title="Confirm"
        description="Confirm this action?"
        onConfirm={() => {}}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("calls onCancel when cancel button is clicked if provided", async () => {
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={() => {}}
        title="Confirm"
        description="Confirm this action?"
        onConfirm={() => {}}
        onCancel={onCancel}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows loading state on confirm button", () => {
    render(
      <ConfirmModal
        isOpen={true}
        onOpenChange={() => {}}
        title="Confirm"
        description="Loading..."
        onConfirm={() => {}}
        isLoading={true}
      />
    );

    const confirmButton = screen.getByRole("button", { name: "Confirm" });
    expect(confirmButton).toHaveAttribute("data-disabled", "true");
  });
});
