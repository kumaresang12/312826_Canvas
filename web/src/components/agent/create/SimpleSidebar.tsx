import React from "react";
import { LuCheck } from "react-icons/lu";
import type { SimpleStep } from "./wizard-types";
import { STEP_LABELS } from "./wizard-types";

// ── Sidebar ───────────────────────────────────────────────────────────────────
export const SimpleSidebar: React.FC<{
  currentStep: SimpleStep;
  completedSteps: Set<SimpleStep>;
  onStepClick: (step: SimpleStep) => void;
  stepOrder: SimpleStep[];
  modeTitle: string;
  canNavigateTo?: (step: SimpleStep) => boolean;
}> = ({
  currentStep,
  completedSteps,
  onStepClick,
  stepOrder,
  modeTitle,
  canNavigateTo,
}) => {
  const pct = Math.round((completedSteps.size / stepOrder.length) * 100);
  return (
    <aside className="simple-sidebar">
      <div className="simple-sidebar__header">
        <span className="simple-sidebar__super">AGENT STUDIO</span>
        <h3 className="simple-sidebar__title">{modeTitle}</h3>
      </div>
      <nav className="simple-sidebar__steps">
        {stepOrder.map((step) => {
          const isActive = step === currentStep;
          const isDone   = completedSteps.has(step);
          const isAllowed = canNavigateTo ? canNavigateTo(step) : true;
          return (
            <button
              key={step}
              type="button"
              className={`simple-sidebar__step${isActive ? " simple-sidebar__step--active" : ""}${isDone ? " simple-sidebar__step--completed" : ""}${!isAllowed && !isActive ? " simple-sidebar__step--locked" : ""}`}
              onClick={() => {
                if (isAllowed) onStepClick(step);
              }}
              disabled={!isAllowed && !isActive}
              aria-disabled={!isAllowed && !isActive}
            >
              <span className="simple-sidebar__step-dot" aria-hidden="true" />
              <span className="simple-sidebar__step-label">{STEP_LABELS[step]}</span>
              {isDone && (
                <LuCheck size={13} strokeWidth={2.5} className="simple-sidebar__step-check" aria-label="Completed" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="simple-sidebar__strength">
        <span className="simple-sidebar__strength-label">PROFILE STRENGTH</span>
        <div className="simple-sidebar__strength-track">
          <div className="simple-sidebar__strength-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="simple-sidebar__strength-pct">{pct}% complete</span>
      </div>
    </aside>
  );
};

// ── Breadcrumb ────────────────────────────────────────────────────────────────
export const Breadcrumb: React.FC<{
  currentStep: SimpleStep;
  stepOrder: SimpleStep[];
  modeTitle: string;
}> = ({ currentStep, stepOrder, modeTitle }) => {
  const stepIndex = stepOrder.indexOf(currentStep) + 1;
  return (
    <nav className="simple-builder__breadcrumb">
      <div className="simple-builder__breadcrumb-path">
        <span className="simple-builder__breadcrumb-item">Agent Studio</span>
        <span className="simple-builder__breadcrumb-sep">/</span>
        <span className="simple-builder__breadcrumb-item">{modeTitle}</span>
        <span className="simple-builder__breadcrumb-sep">/</span>
        <span className="simple-builder__breadcrumb-item simple-builder__breadcrumb-item--active">
          {STEP_LABELS[currentStep]}
        </span>
      </div>
      <span className="simple-builder__step-count">
        Step {stepIndex} of {stepOrder.length}
      </span>
    </nav>
  );
};
