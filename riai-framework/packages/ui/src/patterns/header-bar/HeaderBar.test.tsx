import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, it, expect } from "vitest";
import { HeaderBar } from "./HeaderBar";

describe("HeaderBar", () => {
  it("renders as a nav landmark", () => {
    render(<HeaderBar />);
    expect(screen.getByRole("navigation")).toBeInTheDocument();
  });

  it('uses the default aria-label of "Primary navigation"', () => {
    render(<HeaderBar />);
    expect(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).toBeInTheDocument();
  });

  it("accepts a custom aria-label", () => {
    render(<HeaderBar aria-label="App navigation" />);
    expect(
      screen.getByRole("navigation", { name: "App navigation" }),
    ).toBeInTheDocument();
  });

  it("renders the left slot", () => {
    render(<HeaderBar left={<span>Logo</span>} />);
    expect(screen.getByText("Logo")).toBeInTheDocument();
  });

  it("renders the right slot", () => {
    render(<HeaderBar right={<button>Actions</button>} />);
    expect(screen.getByRole("button", { name: "Actions" })).toBeInTheDocument();
  });

  it("renders the center slot when provided", () => {
    render(<HeaderBar center={<input placeholder="Search" />} />);
    expect(screen.getByPlaceholderText("Search")).toBeInTheDocument();
  });

  it("does not render the center region when center is absent", () => {
    render(<HeaderBar left={<span>Logo</span>} right={<span>Actions</span>} />);
    // Center slot wrapper only renders when center prop is provided
    const nav = screen.getByRole("navigation");
    // The nav should have 3 children: stripe + left + right (no center wrapper)
    expect(nav.children.length).toBe(3);
  });

  it("applies a custom className to the nav", () => {
    const { container } = render(<HeaderBar className="my-header" />);
    expect(container.querySelector(".my-header")).toBeInTheDocument();
  });

  it("shows the brand stripe by default", () => {
    const { container } = render(<HeaderBar />);
    const stripe = container.querySelector('[aria-hidden="true"]');
    expect(stripe).toBeInTheDocument();
    expect(stripe).toHaveClass("bg-gradient-to-r");
  });

  it("hides the brand stripe when showBrandStripe is false", () => {
    const { container } = render(<HeaderBar showBrandStripe={false} />);
    const stripe = container.querySelector('[aria-hidden="true"]');
    expect(stripe).not.toBeInTheDocument();
  });

  it("has correct layout classes", () => {
    render(<HeaderBar />);
    const nav = screen.getByRole("navigation");
    expect(nav).toHaveClass("flex", "items-center");
  });
});
