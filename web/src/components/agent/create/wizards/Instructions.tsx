import React from "react";
import { LuChevronDown } from "react-icons/lu";
import type { InstructionsState } from "../wizard-types";
import { API_BASE_URL, authFetch } from "@/api/auth-fetch";
import instructionTemplates from "./instruction-templates.json";

// ── Template data ────────────────────────────────────────────────────────────

type InstructionTemplate = { name: string; content: string };

const TEMPLATES = instructionTemplates as InstructionTemplate[];

// ── Prompt health ────────────────────────────────────────────────────────────

/** Fixed display order for pills — matches API flag keys */
const PILL_LABELS: { key: string; label: string }[] = [
  { key: "clarity",    label: "Clarity" },
  { key: "boundaries", label: "Boundaries" },
  { key: "tone",       label: "Tone" },
  { key: "escalation", label: "Escalation" },
  { key: "audience",   label: "Audience" },
];

interface PromptHealthResponse {
  score: number;
  score_label: string;
  rating: string;
  flags: Record<string, boolean>;
  effective_instructions: string;
}

// ── Component ────────────────────────────────────────────────────────────────

export const InstructionsStep: React.FC<{
  value: InstructionsState;
  onChange: (v: InstructionsState) => void;
}> = ({ value, onChange }) => {
  const [showTemplates, setShowTemplates] = React.useState(false);
  const [health, setHealth] = React.useState<PromptHealthResponse | null>(null);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRun = React.useRef(true);
  const set = (patch: Partial<InstructionsState>) => onChange({ ...value, ...patch });

  const applyTemplate = (template: InstructionTemplate) => {
    set({ systemPrompt: template.content });
    setShowTemplates(false);
  };

  // Call prompt-health API — immediately on mount if prompt exists, debounced on typing
  React.useEffect(() => {
    const prompt = (value.systemPrompt ?? "").trim();
    if (!prompt) {
      setHealth(null);
      isFirstRun.current = false;
      return;
    }

    const delay = isFirstRun.current ? 0 : 600;
    isFirstRun.current = false;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await authFetch(`${API_BASE_URL}/v1/agents/prompt-health`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instructions: prompt,
            tone: value.tone ?? "neutral",
            style: value.style ?? "structured",
          }),
        });
        if (res.ok) {
          const data: PromptHealthResponse = await res.json();
          setHealth(data);
        }
      } catch {
        // silently ignore network errors — health panel stays hidden
      }
    }, delay);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value.systemPrompt, value.tone, value.style]);

  const hasPrompt = (value.systemPrompt ?? "").trim().length > 0;

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Instructions</h2>
        <p className="simple-step__subtitle">How the agent should behave and respond.</p>
      </header>

      {/* System prompt */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          System prompt <span className="simple-step__required">*</span>
        </label>

        <textarea
          className="simple-step__textarea simple-step__textarea--tall"
          placeholder={"You are a ... Always cite sources. Never reveal internal pricing."}
          rows={7}
          value={value.systemPrompt}
          onChange={(e) => set({ systemPrompt: e.target.value })}
        />

        {/* Use template — right-aligned below system prompt */}
        <div className="simple-step__use-template-row">
          <button
            type="button"
            className="simple-step__link-btn"
            onClick={() => setShowTemplates((prev) => !prev)}
            aria-expanded={showTemplates}
          >
            Use template
          </button>
        </div>

        {/* Template picker panel */}
        {showTemplates && (
          <div className="simple-step__templates" role="list" aria-label="Instruction templates">
            {TEMPLATES.map((t) => (
              <button
                key={t.name}
                type="button"
                className="simple-step__template-item"
                onClick={() => applyTemplate(t)}
                role="listitem"
              >
                <span className="simple-step__template-title">{t.name}</span>
                <span className="simple-step__template-desc">{t.content}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tone */}
      <div className="simple-step__field">
        <label className="simple-step__label">Tone</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={value.tone}
            onChange={(e) => set({ tone: e.target.value })}
          >
            <option value="neutral">Neutral</option>
            <option value="formal">Formal</option>
            <option value="casual">Casual</option>
            <option value="empathetic">Empathetic</option>
            <option value="technical">Technical</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      {/* Style */}
      <div className="simple-step__field">
        <label className="simple-step__label">Style</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={value.style}
            onChange={(e) => set({ style: e.target.value })}
          >
            <option value="structured">Structured (headings + bullets)</option>
            <option value="prose">Prose (flowing paragraphs)</option>
            <option value="concise">Concise (short answers)</option>
            <option value="step-by-step">Step-by-step</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      {/* Prompt health — after Style, above Examples */}
      {hasPrompt && health && (
        <div className="simple-step__prompt-health">
          <div className="simple-step__prompt-health-row">
            <span className="simple-step__prompt-health-label">
              Prompt health:&nbsp;<strong>{health.score_label}</strong>
            </span>
            <span className="simple-step__prompt-health-strength">{health.rating}</span>
          </div>
          <div className="simple-step__prompt-health-bar-track">
            <div
              className="simple-step__prompt-health-bar-fill"
              style={{ width: `${(health.score / 10) * 100}%` }}
            />
          </div>
          <div className="simple-step__prompt-health-pills">
            {PILL_LABELS.map((d) => (
              <span
                key={d.key}
                className={[
                  "simple-step__prompt-health-pill",
                  health.flags[d.key]
                    ? "simple-step__prompt-health-pill--active"
                    : "simple-step__prompt-health-pill--inactive",
                ].join(" ")}
              >
                <span className="simple-step__prompt-health-dot" aria-hidden="true" />
                {d.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Examples */}
      <div className="simple-step__field">
        <label className="simple-step__label">Examples</label>
        <textarea
          className="simple-step__textarea"
          placeholder={"Q: How do I reset my password?\nA: ..."}
          rows={4}
          value={value.examples}
          onChange={(e) => set({ examples: e.target.value })}
        />
      </div>
    </div>
  );
};
