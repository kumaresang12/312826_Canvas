import { describe, expect, it } from "vitest";
import {
  withStepCompleted,
  withStepsCompletedBefore,
  validateStep,
  canNavigateToStep,
  type StepValidationContext,
} from "./step-completion";
import type { SimpleStep } from "./wizard-types";

const ORDER: SimpleStep[] = [
  "description",
  "instructions",
  "model",
  "knowledge",
  "guardrails",
  "review",
];

function baseCtx(overrides: Partial<StepValidationContext> = {}): StepValidationContext {
  return {
    state: {
      agentName: "Support Bot",
      agentIcon: "",
      agentDescription: "",
      protocol: "http",
      domain: ["ams"],
      businessGoal: "Reduce tickets",
    },
    users: [{ id: "1", name: "Ada", first_name: "Ada", last_name: "", role: "owner" }],
    instructions: {
      systemPrompt: "You are helpful.",
      tone: "neutral",
      style: "structured",
      examples: "",
      guardrails: "",
    },
    intelligenceModel: "gpt-5.5",
    guardrails: {
      guardrailsText: "",
      policies: ["data-privacy"],
      escalationContact: "ops@example.com",
      condition: "",
      reviewer: "",
      action: "pause",
    },
    ...overrides,
  };
}

describe("withStepCompleted", () => {
  it("adds the current step without dropping others", () => {
    const prev = new Set<SimpleStep>(["description"]);
    const next = withStepCompleted(prev, "instructions");
    expect([...next]).toEqual(["description", "instructions"]);
  });
});

describe("withStepsCompletedBefore", () => {
  it("marks all prior steps when jumping forward", () => {
    const next = withStepsCompletedBefore(new Set(), ORDER, "model");
    expect([...next]).toEqual(["description", "instructions"]);
  });

  it("keeps existing checks when navigating back", () => {
    const prev = new Set<SimpleStep>(["description", "instructions", "model"]);
    const next = withStepsCompletedBefore(prev, ORDER, "description");
    expect([...next]).toEqual(["description", "instructions", "model"]);
  });
});

describe("validateStep", () => {
  it("requires description fields", () => {
    expect(
      validateStep("description", baseCtx({ state: {
        agentName: "",
        agentIcon: "",
        agentDescription: "",
        protocol: "http",
        domain: ["ams"],
        businessGoal: "x",
      }})).valid,
    ).toBe(false);

    expect(validateStep("description", baseCtx()).valid).toBe(true);
  });

  it("requires system prompt and model", () => {
    expect(
      validateStep(
        "instructions",
        baseCtx({
          instructions: {
            systemPrompt: "",
            tone: "neutral",
            style: "structured",
            examples: "",
            guardrails: "",
          },
        }),
      ).valid,
    ).toBe(false);
    expect(
      validateStep("model", baseCtx({ intelligenceModel: "" })).valid,
    ).toBe(false);
  });
});

describe("canNavigateToStep", () => {
  it("blocks forward navigation when current step is invalid", () => {
    const ctx = baseCtx({
      state: {
        agentName: "",
        agentIcon: "",
        agentDescription: "",
        protocol: "http",
        domain: ["ams"],
        businessGoal: "",
      },
      users: [],
    });
    expect(
      canNavigateToStep("description", "instructions", ORDER, new Set(), ctx),
    ).toBe(false);
  });

  it("allows forward navigation when current step is valid", () => {
    expect(
      canNavigateToStep(
        "description",
        "instructions",
        ORDER,
        new Set(),
        baseCtx(),
      ),
    ).toBe(true);
  });

  it("allows going back even if current is invalid", () => {
    expect(
      canNavigateToStep(
        "instructions",
        "description",
        ORDER,
        new Set(["description"]),
        baseCtx({
          instructions: {
            systemPrompt: "",
            tone: "neutral",
            style: "structured",
            examples: "",
            guardrails: "",
          },
        }),
      ),
    ).toBe(true);
  });
});
