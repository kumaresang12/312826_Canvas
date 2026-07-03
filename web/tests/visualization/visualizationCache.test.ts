import { describe, expect, it, vi, beforeEach } from "vitest";

import type { VisualizationApiResponse } from "../../src/api/session-api";
import {
  getStepVisualizations,
  getStepVisualizationSnapshot,
  invalidateStepVisualizations,
  prefetchStepVisualizations,
  resetVisualizationCacheForTests,
  subscribeStepVisualization,
} from "../../src/visualization/visualizationCache";
import { resolveStepVisualization } from "../../src/visualization/resolveStepVisualization";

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

describe("visualizationCache", () => {
  beforeEach(() => {
    resetVisualizationCacheForTests();
    mockedFetch.mockReset();
  });

  it("deduplicates concurrent requests for the same step", async () => {
    mockedFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                visualizations: [makeViz("markdown", "# Hello")],
              }),
            20,
          );
        }),
    );

    const [first, second] = await Promise.all([
      getStepVisualizations("step-uuid-1", { journeyId: TEST_JOURNEY_ID }),
      getStepVisualizations("step-uuid-1", { journeyId: TEST_JOURNEY_ID }),
    ]);

    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith(
      "step-uuid-1",
      TEST_JOURNEY_ID,
    );
    expect(first).toBe(second);
  });

  it("refetches after invalidate", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        visualizations: [makeViz("markdown", "v1")],
      })
      .mockResolvedValueOnce({
        visualizations: [makeViz("markdown", "v2")],
      });

    const first = await getStepVisualizations("step-uuid-2", {
      journeyId: TEST_JOURNEY_ID,
    });
    expect(
      resolveStepVisualization(first, "markdown").primary?.data
        .visualization_output,
    ).toBe("v1");

    invalidateStepVisualizations("step-uuid-2");
    const second = await getStepVisualizations("step-uuid-2", {
      journeyId: TEST_JOURNEY_ID,
    });
    expect(
      resolveStepVisualization(second, "markdown").primary?.data
        .visualization_output,
    ).toBe("v2");
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("prefetch populates cache without throwing", async () => {
    mockedFetch.mockResolvedValue({
      visualizations: [makeViz("markdown", "cached")],
    });

    await prefetchStepVisualizations("step-uuid-3", TEST_JOURNEY_ID);
    const cached = await getStepVisualizations("step-uuid-3", {
      journeyId: TEST_JOURNEY_ID,
    });
    expect(
      resolveStepVisualization(cached, "markdown").primary?.data
        .visualization_output,
    ).toBe("cached");
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("does not fetch without journeyId", async () => {
    await expect(getStepVisualizations("step-uuid-missing-journey")).rejects.toThrow(
      "journeyId is required",
    );
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("commits a new immutable snapshot reference when fetch completes", async () => {
    mockedFetch.mockResolvedValue({
      visualizations: [makeViz("markdown", "done")],
    });

    const stepId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const before = getStepVisualizationSnapshot(stepId);

    await getStepVisualizations(stepId, { journeyId: TEST_JOURNEY_ID });

    const after = getStepVisualizationSnapshot(stepId);
    expect(after).not.toBe(before);
    expect(after.status).toBe("ready");
    expect(after.list?.visualizations[0].data.visualization_output).toBe(
      "done",
    );
  });

  it("notifies per-step subscribers when data becomes ready", async () => {
    mockedFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                visualizations: [makeViz("markdown", "notify")],
              }),
            10,
          );
        }),
    );

    const stepId = "step-subscriber-test";
    const seen: string[] = [];

    const unsubscribe = subscribeStepVisualization(stepId, () => {
      seen.push(getStepVisualizationSnapshot(stepId).status);
    });

    await getStepVisualizations(stepId, { journeyId: TEST_JOURNEY_ID });
    unsubscribe();

    expect(seen).toContain("loading");
    expect(seen[seen.length - 1]).toBe("ready");
  });
});

describe("resolveStepVisualization", () => {
  it("prioritizes amsticketdetails for ams profile", () => {
    const list = {
      visualizations: [
        makeViz("markdown", "report"),
        makeViz("amsticketdetails", "{}"),
      ],
    };

    const resolved = resolveStepVisualization(list, "ams");
    expect(resolved.primary?.visualization_type).toBe("amsticketdetails");
    expect(resolved.mcpTicketDetails).not.toBeNull();
  });

  it("pairs markdown and source-code for journey profile", () => {
    const list = {
      visualizations: [
        makeViz("markdown", "reverse eng report"),
        makeViz("source-code", "repo-meta"),
      ],
    };

    const resolved = resolveStepVisualization(list, "journey");
    expect(resolved.primary?.visualization_type).toBe("markdown");
    expect(resolved.sourceCode?.visualization_type).toBe("source-code");
    expect(resolved.hasContent).toBe(true);
  });
});
