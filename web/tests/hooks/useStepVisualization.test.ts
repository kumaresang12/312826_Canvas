import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { VisualizationApiResponse } from "../../src/api/session-api";
import { useStepVisualization } from "../../src/hooks/useStepVisualization";
import { resetVisualizationCacheForTests } from "../../src/visualization/visualizationCache";

vi.mock("../../src/visualization/visualizationApi", () => ({
  fetchStepVisualizations: vi.fn(),
}));

import { fetchStepVisualizations } from "../../src/visualization/visualizationApi";

const mockedFetch = vi.mocked(fetchStepVisualizations);
const TEST_JOURNEY_ID = "11111111-2222-3333-4444-555555555555";

function makeViz(type: string, content: string): VisualizationApiResponse {
  return {
    visualization_id: `viz-${type}`,
    visualization_type: type,
    data: { visualization_output: content },
    raw_output: {},
    created_at: "2026-01-01T00:00:00Z",
  };
}

describe("useStepVisualization", () => {
  beforeEach(() => {
    resetVisualizationCacheForTests();
    mockedFetch.mockReset();
  });

  it("transitions from loading to resolved content when the API succeeds", async () => {
    mockedFetch.mockResolvedValue({
      visualizations: [makeViz("markdown", "# Deliverable content")],
    });

    const { result } = renderHook(() =>
      useStepVisualization("step-hook-uuid", "journey", {
        journeyId: TEST_JOURNEY_ID,
      }),
    );

    expect(result.current.isLoading).toBe(true);
    expect(result.current.resolved).toBeNull();

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(
      result.current.resolved?.primary?.data.visualization_output,
    ).toBe("# Deliverable content");
    expect(result.current.isEmpty).toBe(false);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith(
      "step-hook-uuid",
      TEST_JOURNEY_ID,
    );
  });


  it("does not fetch when journeyId is missing", async () => {
    const { result } = renderHook(() =>
      useStepVisualization("step-waiting-journey", "journey"),
    );

    expect(result.current.isLoading).toBe(true);
    expect(result.current.resolved).toBeNull();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("does not fetch when disabled", async () => {
    const { result } = renderHook(() =>
      useStepVisualization("step-disabled", "journey", { enabled: false }),
    );

    expect(result.current.isLoading).toBe(false);
    expect(result.current.resolved).toBeNull();
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
