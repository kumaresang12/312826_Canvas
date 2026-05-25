import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AskModeToolbar } from "./AskModeToolbar";

describe("AskModeToolbar", () => {
  it("renders Save as Project action when project is not linked", () => {
    const onOpenProject = vi.fn();

    render(
      <AskModeToolbar isProjectLinked={false} onOpenProject={onOpenProject} />,
    );

    const openProjectButton = screen.getByRole("button", {
      name: "Save as Project",
    });
    expect(openProjectButton).toBeTruthy();
    expect(openProjectButton.hasAttribute("disabled")).toBe(false);

    fireEvent.click(openProjectButton);
    expect(onOpenProject).toHaveBeenCalledTimes(1);
  });

  it("renders Open Project action when project is linked", () => {
    const onOpenProject = vi.fn();

    render(<AskModeToolbar isProjectLinked onOpenProject={onOpenProject} />);

    const openProjectButton = screen.getByRole("button", {
      name: "Open Project",
    });
    expect(openProjectButton).toBeTruthy();

    fireEvent.click(openProjectButton);
    expect(onOpenProject).toHaveBeenCalledTimes(1);
  });
});
