import { describe, it, expect } from 'vitest';
import { stepsToFlowDocument } from './fromSteps';
import { journeyDetailsToFlowDocument, type JourneyDetailsResponse } from './fromApi';
import { normalizeFlowDocument, validateFlow } from './normalize';
import type { StrategyFlowDocument } from '../contracts';

describe("stepsToFlowDocument (lightweight preview pipeline)", () => {
  it("builds a single-phase flow and derives edges from 'Step: N' prerequisites", () => {
    const doc = stepsToFlowDocument([
      { stepNo: 1, stepName: "Discovery" },
      { stepNo: 2, stepName: "Design", prerequisite: "Step: 1" },
      { stepNo: 3, stepName: "Build", prerequisite: "Step: 2" },
    ]);
    expect(doc.phases).toHaveLength(1);
    expect(doc.steps.map((s) => s.title)).toEqual(["Discovery", "Design", "Build"]);
    expect(doc.edges).toEqual([
      { id: "edge-step-1-step-2", source: "step-1", target: "step-2" },
      { id: "edge-step-2-step-3", source: "step-2", target: "step-3" },
    ]);
    expect(validateFlow(doc).valid).toBe(true);
  });
});

describe("journeyDetailsToFlowDocument (authoritative pipeline)", () => {
  const res: JourneyDetailsResponse = {
    journey_id: "j1",
    journey_title: "Test Journey",
    phases: [
      { phase_id: "p1", title: "A", order: 0 },
      { phase_id: "p2", title: "B", order: 1 },
    ],
    steps: [
      { step_id: "s1", step_name: "One", phase_id: "p1" },
      { step_id: "s2", step_name: "Two", phase_id: "p2", prerequisite_step_id: "s1" },
    ],
  };

  it("maps the snake_case wire shape to the domain document", () => {
    const doc = journeyDetailsToFlowDocument(res);
    expect(doc.journeyId).toBe("j1");
    expect(doc.phases.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(doc.steps[0].definitionStatus).toBe("defined");
  });

  it("derives the edge from the prerequisite link", () => {
    const doc = journeyDetailsToFlowDocument(res);
    expect(doc.edges).toEqual([{ id: "edge-s1-s2", source: "s1", target: "s2" }]);
    expect(validateFlow(doc).valid).toBe(true);
  });
});

describe("normalizeFlowDocument", () => {
  it("recomputes edges purely from prerequisiteStepId, discarding stale edges", () => {
    const dirty: StrategyFlowDocument = {
      phases: [{ id: "p1", title: "P", order: 0 }],
      steps: [
        { id: "a", phaseId: "p1", title: "A", order: 0, definitionStatus: "draft", status: "idle" },
        { id: "b", phaseId: "p1", title: "B", order: 1, definitionStatus: "draft", status: "idle", prerequisiteStepId: "a" },
      ],
      edges: [{ id: "stale", source: "x", target: "y" }],
    };
    expect(normalizeFlowDocument(dirty).edges).toEqual([{ id: "edge-a-b", source: "a", target: "b" }]);
  });
});

describe("validateFlow", () => {
  it("flags dangling phase and prerequisite references", () => {
    const broken: StrategyFlowDocument = {
      phases: [{ id: "p1", title: "P", order: 0 }],
      steps: [{ id: "a", phaseId: "MISSING", title: "A", order: 0, definitionStatus: "draft", status: "idle", prerequisiteStepId: "ghost" }],
      edges: [],
    };
    const result = validateFlow(broken);
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      "Step a references missing phase MISSING",
      "Step a has dangling prerequisite ghost",
    ]);
  });
});
