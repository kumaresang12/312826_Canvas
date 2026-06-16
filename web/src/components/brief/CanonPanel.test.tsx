import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CanonSourceItem } from "../../api/ump-api";
import CanonPanel, { type CanonRailState } from "./CanonPanel";

// Canon Panel rendering across its states. Verifies the panel shows real
// source material, click-to-expand detail, the neutral empty state, and the
// degraded state.

const item = (over: Partial<CanonSourceItem> = {}): CanonSourceItem => ({
  sourceId: "s1",
  sourceType: "AudienceSegment",
  label: "Conscious Skincare Buyers",
  summary: "Values-led shoppers",
  detail: "Historical: 8.1% CTR, 4.2% conversion.",
  fieldSource: "canon_enriched",
  ...over,
});

const ready = (items: CanonSourceItem[]): CanonRailState => ({
  status: "ready",
  sectionCode: "target_audience",
  items,
});

describe("CanonPanel", () => {
  it("shows the click-a-card hint when no section is focused", () => {
    render(<CanonPanel block={null} brief={null} />);
    expect(screen.getByText(/click a section card/i)).toBeTruthy();
  });

  it("shows a loading hint while the fetch is in flight", () => {
    render(
      <CanonPanel
        block="audience"
        brief={null}
        canon={{ status: "loading", sectionCode: "target_audience", items: [] }}
      />,
    );
    expect(screen.getByText(/loading canon source material/i)).toBeTruthy();
  });

  it("shows a neutral empty state when there is no source material", () => {
    render(<CanonPanel block="audience" brief={null} canon={ready([])} />);
    expect(screen.getByText(/no canon source material/i)).toBeTruthy();
  });

  it("explains an NLP-derived empty section via the source indicator", () => {
    render(
      <CanonPanel
        block="objective"
        brief={null}
        canon={{ status: "ready", sectionCode: "campaign_objectives", sourceIndicator: "NLP", items: [] }}
      />,
    );
    expect(screen.getByText(/generated from your prompt/i)).toBeTruthy();
  });

  it("explains a manually-entered empty section via the source indicator", () => {
    render(
      <CanonPanel
        block="objective"
        brief={null}
        canon={{ status: "ready", sectionCode: "campaign_objectives", sourceIndicator: "Manual", items: [] }}
      />,
    );
    expect(screen.getByText(/entered manually/i)).toBeTruthy();
  });

  it("shows a degraded state when Canon is unavailable", () => {
    render(
      <CanonPanel
        block="audience"
        brief={null}
        canon={{ status: "degraded", sectionCode: "target_audience", items: [] }}
      />,
    );
    expect(screen.getByText(/canon is unavailable/i)).toBeTruthy();
  });

  it("renders source items with label, summary and type", () => {
    render(<CanonPanel block="audience" brief={null} canon={ready([item()])} />);
    expect(screen.getByText("Conscious Skincare Buyers")).toBeTruthy();
    expect(screen.getByText("Values-led shoppers")).toBeTruthy();
    expect(screen.getByText("AudienceSegment")).toBeTruthy();
  });

  it("expands a source item to reveal its detail on click", () => {
    render(<CanonPanel block="audience" brief={null} canon={ready([item()])} />);
    // detail is hidden until the row is expanded
    expect(screen.queryByText(/historical: 8\.1% ctr/i)).toBeNull();
    fireEvent.click(screen.getByText("Conscious Skincare Buyers"));
    expect(screen.getByText(/historical: 8\.1% ctr/i)).toBeTruthy();
  });

  it("renders a detail-less row as non-interactive (no button)", () => {
    render(<CanonPanel block="audience" brief={null} canon={ready([item({ detail: null })])} />);
    expect(screen.getByText("Conscious Skincare Buyers")).toBeTruthy();
    // no expandable detail => the row must not be a button (a11y: nothing to click)
    expect(screen.queryByRole("button")).toBeNull();
  });
});
