import type { SimpleStep, InstructionsState, GuardrailsState } from "./wizard-types";
import type { AgentCreationState } from "./types";
import type { TeamMember } from "../../TeamMembersManager";

/**
 * Mark every step before `targetStep` as completed (never clears earlier checks).
 */
export function withStepsCompletedBefore(
  prev: Set<SimpleStep>,
  stepOrder: SimpleStep[],
  targetStep: SimpleStep,
): Set<SimpleStep> {
  const idx = stepOrder.indexOf(targetStep);
  if (idx <= 0) return new Set(prev);
  const next = new Set(prev);
  for (let i = 0; i < idx; i++) {
    next.add(stepOrder[i]);
  }
  return next;
}

/**
 * Mark the current step complete when advancing via Continue.
 */
export function withStepCompleted(
  prev: Set<SimpleStep>,
  step: SimpleStep,
): Set<SimpleStep> {
  const next = new Set(prev);
  next.add(step);
  return next;
}

/** Snapshot of wizard fields needed to validate a step. */
export interface StepValidationContext {
  state: AgentCreationState;
  users: TeamMember[];
  instructions: InstructionsState;
  intelligenceModel: string;
  guardrails: GuardrailsState;
  deployListingName?: string;
}

export interface StepValidationResult {
  valid: boolean;
  message?: string;
}

/**
 * Required-field checks for each Simple builder step (fields marked * in the UI).
 */
export function validateStep(
  step: SimpleStep,
  ctx: StepValidationContext,
): StepValidationResult {
  switch (step) {
    case "description": {
      if (!ctx.state.agentName?.trim()) {
        return { valid: false, message: "Enter an agent name to continue." };
      }
      if (!ctx.state.domain?.[0]?.trim()) {
        return { valid: false, message: "Select a domain to continue." };
      }
      if (!ctx.users.length) {
        return { valid: false, message: "Add at least one user to continue." };
      }
      if (!ctx.state.businessGoal?.trim()) {
        return { valid: false, message: "Enter a business goal to continue." };
      }
      return { valid: true };
    }
    case "instructions": {
      if (!ctx.instructions.systemPrompt?.trim()) {
        return { valid: false, message: "Enter a system prompt to continue." };
      }
      return { valid: true };
    }
    case "model": {
      if (!ctx.intelligenceModel?.trim()) {
        return { valid: false, message: "Select a model to continue." };
      }
      return { valid: true };
    }
    case "knowledge":
    case "connectors":
    case "tools":
    case "skills":
      return { valid: true };
    case "guardrails": {
      const policies = Array.isArray(ctx.guardrails.policies)
        ? ctx.guardrails.policies
        : [];
      if (!policies.length) {
        return { valid: false, message: "Select at least one policy to continue." };
      }
      if (!ctx.guardrails.escalationContact?.trim()) {
        return {
          valid: false,
          message: "Enter an escalation contact to continue.",
        };
      }
      return { valid: true };
    }
    case "deploy": {
      if (!ctx.deployListingName?.trim()) {
        return { valid: false, message: "Enter a listing name to continue." };
      }
      return { valid: true };
    }
    case "review": {
      if (!ctx.state.agentName?.trim()) {
        return { valid: false, message: "Agent name is required to finish." };
      }
      return { valid: true };
    }
    default:
      return { valid: true };
  }
}

/**
 * Whether the user may navigate to `targetStep` from `currentStep`.
 * Back / same always allowed. Forward only if current step is valid and
 * every step before the target is either completed or the current (valid) step.
 */
export function canNavigateToStep(
  currentStep: SimpleStep,
  targetStep: SimpleStep,
  stepOrder: SimpleStep[],
  completedSteps: Set<SimpleStep>,
  ctx: StepValidationContext,
): boolean {
  const currentIdx = stepOrder.indexOf(currentStep);
  const targetIdx = stepOrder.indexOf(targetStep);
  if (targetIdx < 0 || currentIdx < 0) return false;
  if (targetIdx <= currentIdx) return true;

  const currentCheck = validateStep(currentStep, ctx);
  if (!currentCheck.valid) return false;

  for (let i = 0; i < targetIdx; i++) {
    const step = stepOrder[i];
    if (step === currentStep) continue;
    if (!completedSteps.has(step)) {
      const check = validateStep(step, ctx);
      if (!check.valid) return false;
    }
  }
  return true;
}
