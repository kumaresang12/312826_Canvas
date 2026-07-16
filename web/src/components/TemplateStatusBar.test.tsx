import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import TemplateStatusBar, { type TemplateContext } from "./TemplateStatusBar";

const baseContext: TemplateContext = {
  templateName: "SQL Oracle Migration",
  templateStatus: "Pending Approval",
  creatorId: "creator-1",
  approverId: "approver-1",
  creatorName: "Chakravarthi Lakkakula",
  createdAt: "2026-07-14T05:20:21.830977Z",
};

describe("TemplateStatusBar", () => {
  it("shows discard for the creator instead of approval actions", () => {
    render(
      <TemplateStatusBar
        context={baseContext}
        currentUserId="creator-1"
        onDiscard={vi.fn()}
        onApproveTemplate={vi.fn()}
        onRejectTemplate={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Discard Template" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
  });

  it("shows approval actions for the approver", () => {
    render(
      <TemplateStatusBar
        context={baseContext}
        currentUserId="approver-1"
        onDiscard={vi.fn()}
        onApproveTemplate={vi.fn()}
        onRejectTemplate={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reject" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Discard Template" })).toBeNull();
  });

  it("does not show enable action without handler", () => {
    render(
      <TemplateStatusBar
        context={{
          ...baseContext,
          templateStatus: "Disabled",
        }}
        currentUserId="approver-1"
      />,
    );

    expect(screen.queryByRole("button", { name: "Enable Template" })).toBeNull();
  });
});