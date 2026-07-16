import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import PromptCard from "./PromptCard";

describe("PromptCard comments icon visibility", () => {
  it("does not show comments icon for disabled private templates", () => {
    render(
      <PromptCard
        variant="prompt"
        title="Private Disabled Template"
        description="description"
        chips={["AI-generated"]}
        visibility="Private"
        status="Disabled"
        onViewComments={vi.fn()}
        onClick={vi.fn()}
      />,
    );

    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  it("shows comments icon for disabled public templates", () => {
    const onViewComments = vi.fn();

    render(
      <PromptCard
        variant="prompt"
        title="Public Disabled Template"
        description="description"
        chips={["AI-generated"]}
        visibility="Public"
        status="Disabled"
        onViewComments={onViewComments}
        onClick={vi.fn()}
      />,
    );

    const commentsButton = screen.getByRole("menuitem");
    fireEvent.click(commentsButton);
    expect(onViewComments).toHaveBeenCalledTimes(1);
  });
});
