import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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

const TEMPLATE_KEYS = [
  "newsDigest",
  "dataAnalyst",
  "supportAgent",
  "researcher",
  "custom",
] as const;

type TemplateKey = (typeof TEMPLATE_KEYS)[number];

const CreateAgentInstructions: React.FC<CreateAgentInstructionsProps> = ({
  state,
  onStateChange,
}) => {
  const { t } = useTranslation("agentCreation");
  const [isFocused, setIsFocused] = useState(false);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const instructionsPlaceholder = useMemo(
    () => t("instructions?.placeholder"),
    [t],
  );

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

  const handleTemplateClick = (templateKey: TemplateKey) => {
    updateInstructions(t(`templates?.content?.${templateKey}`));
  };

  return (
    <section className="agent-creation-instructions">
      <header className="agent-creation-instructions__header">
        <h2 className="agent-creation-instructions__title">
          {t("instructions?.title")}
        </h2>
        <p className="agent-creation-instructions__subtitle">
          {t("instructions?.subtitle")}
        </p>
      </header>

      <div className="agent-creation-instructions__templates-block">
        <p className="agent-creation-instructions__templates-label">
          {t("instructions?.quickTemplates")}
        </p>
        <div className="agent-creation-instructions__templates" role="list">
          {TEMPLATE_KEYS.map((templateKey) => (
            <button
              key={templateKey}
              type="button"
              className="agent-creation-instructions__template-btn"
              role="listitem"
              onClick={() => handleTemplateClick(templateKey)}
            >
              <img
                src={newsIcon}
                alt=""
                width={14}
                height={14}
                aria-hidden="true"
              />
              <span>{t(`templates?.${templateKey}`)}</span>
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
              {t("instructions?.label")}
            </label>
            <div className="group relative">
              <button
                type="button"
                className="agent-creation-instructions__info-btn"
                aria-label={t("instructions?.helpAria")}
              >
                <img
                  src={infoCircleIcon}
                  alt=""
                  aria-hidden="true"
                  className="h-5 w-5"
                />
              </button>
              <div className="absolute left-full top-0 ml-2 hidden group-hover:block w-48 h-16 bg-white dark:bg-[#1E293B] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-zinc-500 dark:border-[#334155] z-10">
                <div className="w-46 justify-start text-zinc-500 dark:text-[#94A3B8] text-xs font-normal font-['Graphik'] leading-4 pl-2 pt-2 pb-2 pr-2">
                  {t("instructions?.helpText")}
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
              <span>{t("instructions?.generateWithAi")}</span>
            </button>
            <button
              type="button"
              className="agent-creation-instructions__action-btn"
            >
              <LuWandSparkles size={14} />
              <span>{t("instructions?.improve")}</span>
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
            placeholder={instructionsPlaceholder}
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
            aria-label={t("instructions?.editAria")}
          >
            {(state.instructions ?? "").trim().length > 0 ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {state.instructions ?? ""}
              </ReactMarkdown>
            ) : (
              <p className="agent-creation-instructions__preview-empty">
                {t("instructions?.previewEmpty")}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default CreateAgentInstructions;
