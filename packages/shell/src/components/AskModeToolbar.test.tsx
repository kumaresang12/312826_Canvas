import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AskModeToolbar } from "./AskModeToolbar";

describe("AskModeToolbar", () => {
  it("renders Save button as enabled by default", () => {
    render(<AskModeToolbar isProjectLinked={false} />);

    const saveButton = screen.getByRole("button", {
      name: "Save",
    });
    expect(saveButton).toBeTruthy();
    expect(saveButton.hasAttribute("disabled")).toBe(false);
  });

  it("renders Save button as enabled when isSaveAsProjectEnabled is true", () => {
    const onSaveAsProject = vi.fn();

    render(
      <AskModeToolbar
        isProjectLinked={false}
        isSaveAsProjectEnabled={true}
        onSaveAsProject={onSaveAsProject}
      />,
    );

    const saveButton = screen.getByRole("button", {
      name: "Save",
    });
    expect(saveButton.hasAttribute("disabled")).toBe(false);

    fireEvent.click(saveButton);
    expect(onSaveAsProject).toHaveBeenCalledTimes(1);
  });

  it("renders Project Settings button as enabled when project is linked", () => {
    const onOpenProject = vi.fn();

    render(<AskModeToolbar isProjectLinked onOpenProject={onOpenProject} />);

    const projectSettingsButton = screen.getByRole("button", {
      name: "Project Settings",
    });
    expect(projectSettingsButton).toBeTruthy();
    expect(projectSettingsButton.hasAttribute("disabled")).toBe(false);

    fireEvent.click(projectSettingsButton);
    expect(onOpenProject).toHaveBeenCalledTimes(1);
  });

  it("renders Project Settings button as disabled when project is not linked", () => {
    render(<AskModeToolbar isProjectLinked={false} />);

    const projectSettingsButton = screen.getByRole("button", {
      name: "Project Settings",
    });
    expect(projectSettingsButton.hasAttribute("disabled")).toBe(true);
  });
});
