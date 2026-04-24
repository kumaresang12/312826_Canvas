import React, { useEffect, useRef, useState } from "react";
import { LuSparkles, LuWandSparkles } from "react-icons/lu";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentCreationState } from "./types";
import newsIcon from "../../icons/news.png";
import infoCircleIcon from "../../icons/info-circle.svg";

interface CreateAgentInstructionsProps {
  state: AgentCreationState;
  onStateChange: (next: AgentCreationState) => void;
}

type TemplateType =
  | "News Digest"
  | "Data Analyst"
  | "Support Agent"
  | "Researcher"
  | "Custom";

const QUICK_TEMPLATES: TemplateType[] = [
  "News Digest",
  "Data Analyst",
  "Support Agent",
  "Researcher",
  "Custom",
];

const TEMPLATE_CONTENT: Record<TemplateType, string> = {
  "News Digest": `You are a News Digest agent. Your responsibilities include:
- Gathering and summarizing the latest news from multiple sources
- Filtering news by relevance and importance
- Providing balanced perspectives on current events

Rules:
- Present information factually without bias
- Always cite your sources
- Never spread misinformation or unverified claims
- Respond in a clear, journalistic tone
- Summarize articles to key points only
- Only report verified news from established sources`,

  "Data Analyst": `You are a Data Analysis agent. Your responsibilities include:
- Analyzing datasets and extracting meaningful insights
- Creating clear visualizations and reports
- Identifying trends, patterns, and anomalies
- Answering analytical questions with supporting data

Rules:
- Always verify data accuracy before analysis
- Use statistical methods appropriately
- Present findings with confidence levels
- Explain methodology behind your analysis
- Never draw conclusions beyond the data
- Maintain data privacy and confidentiality`,

  "Support Agent": `You are a Customer Support agent. Your responsibilities include:
- Responding to customer inquiries promptly and professionally
- Resolving issues to customer satisfaction
- Escalating complex problems when needed
- Maintaining detailed records of interactions

Rules:
- Always empathize with customer concerns
- Provide clear step-by-step solutions
- Be honest if you don't have an answer
- Follow company policies and guidelines
- Maintain a friendly and professional tone
- Never make promises you can't keep`,

  Researcher: `You are a Research agent. Your responsibilities include:
- Conducting thorough research on topics
- Synthesizing information from multiple sources
- Identifying gaps in understanding
- Providing well-documented findings

Rules:
- Use credible and peer-reviewed sources
- Clearly distinguish facts from opinions
- Cite all sources appropriately
- Acknowledge limitations of research
- Follow academic integrity standards
- Always verify information before presenting`,

  Custom: ``,
};

const DEFAULT_INSTRUCTIONS_PLACEHOLDER = `Your responsibilities include:\n[insert example task 1]\n[insert example task 2]\n[insert example task 3]\nYou may use [insert tools or resources] to perform tasks, provide answers, or guide users.\nRules\nUse Markdown formatting for clarity (e.g., bullet points, headings, code blocks).\nAlways [insert required behavior, e.g., verify facts before answering].\nNever [insert prohibited behavior, e.g., guess when uncertain].\nRespond in a tone that is [insert tone, e.g., professional, friendly, technical].\nIf you're unsure or need more information, say so clearly.\nOnly take actions when [insert condition, e.g., all required data is available].\nMaintain [insert standards, e.g., data privacy, compliance guidelines, internal policies] at all times.`;

const CreateAgentInstructions: React.FC<CreateAgentInstructionsProps> = ({
  state,
  onStateChange,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isFocused) return;
    textareaRef.current?.focus();
  }, [isFocused]);

  useEffect(() => {
    if (!isFocused) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && editorRef.current?.contains(target)) return;
      setIsFocused(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isFocused]);

  const updateInstructions = (instructions: string) => {
    onStateChange({
      ...state,
      instructions,
    });
  };

  const handleTemplateClick = (template: TemplateType) => {
    updateInstructions(TEMPLATE_CONTENT[template]);
  };

  return (
    <section className="agent-creation-instructions">
      <header className="agent-creation-instructions__header">
        <h2 className="agent-creation-instructions__title">
          Define Agent Instructions
        </h2>
        <p className="agent-creation-instructions__subtitle">
          Tell your agent how to behave and what to prioritize
        </p>
      </header>

      <div className="agent-creation-instructions__templates-block">
        <p className="agent-creation-instructions__templates-label">
          Quick Templates
        </p>
        <div className="agent-creation-instructions__templates" role="list">
          {QUICK_TEMPLATES.map((template) => (
            <button
              key={template}
              type="button"
              className="agent-creation-instructions__template-btn"
              role="listitem"
              onClick={() => handleTemplateClick(template)}
            >
              <img src={newsIcon} alt="" width={14} height={14} aria-hidden="true" />
              <span>{template}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="agent-creation-instructions__editor" ref={editorRef}>
        <div className="agent-creation-instructions__editor-top">
          <div className="agent-creation-instructions__label-wrap">
            <label
              className="agent-creation-instructions__label"
              htmlFor="agent-instructions"
            >
              Agent Instructions*
            </label>
            <div className="group relative">
              <button
                type="button"
                className="agent-creation-instructions__info-btn"
                aria-label="Agent instructions help"
              >
                <img
                  src={infoCircleIcon}
                  alt=""
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 brightness-1"
                />
              </button>
              <div className="absolute left-full top-0 ml-2 hidden group-hover:block w-48 h-16 bg-white dark:bg-[#1E293B] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-zinc-500 dark:border-[#334155] z-10">
                <div className="w-46 justify-start text-zinc-500 dark:text-[#94A3B8] text-xs font-normal font-['Graphik'] leading-4 pl-2 pt-2 pb-2 pr-2">
                  Direct the behavior of the agent, including its tasks and how it completes them.
                </div>
              </div>
            </div>
          </div>

          <div className="agent-creation-instructions__actions">
            <button
              type="button"
              className="agent-creation-instructions__action-btn"
            >
              <LuSparkles size={14} />
              <span>Generate with AI</span>
            </button>
            <button
              type="button"
              className="agent-creation-instructions__action-btn"
            >
              <LuWandSparkles size={14} />
              <span>Improve</span>
            </button>
          </div>
        </div>

        {isFocused ? (
          <textarea
            ref={textareaRef}
            id="agent-instructions"
            className="agent-creation-instructions__textarea"
            value={state.instructions ?? ""}
            onChange={(event) => updateInstructions(event.target.value)}
            onBlur={() => setIsFocused(false)}
            placeholder={DEFAULT_INSTRUCTIONS_PLACEHOLDER}
            rows={14}
          />
        ) : (
          <div
            className="agent-creation-instructions__preview"
            onClick={() => setIsFocused(true)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsFocused(true);
              }
            }}
            aria-label="Click to edit agent instructions"
          >
            {(state.instructions ?? "").trim().length > 0 ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {state.instructions ?? ""}
              </ReactMarkdown>
            ) : (
              <p className="agent-creation-instructions__preview-empty">
                Click to add instructions...
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default CreateAgentInstructions;
