import React from "react";

const BUILTIN_TOOLS = [
  { id: "ai-search",          name: "AI Search",          desc: "Semantic search across your enabled knowledge sources." },
  { id: "web-search",         name: "Web Search",         desc: "Search the public web for up-to-date answers." },
  { id: "code-interpreter",   name: "Code Interpreter",   desc: "Run sandboxed Python for data, math and charts." },
  { id: "file-reader",        name: "File Reader",        desc: "Read and parse uploaded PDFs, DOCX, CSV, XLSX." },
  { id: "image-generation",   name: "Image Generation",   desc: "Generate images from a prompt." },
  { id: "vision-ocr",         name: "Vision / OCR",       desc: "Describe images and extract text from screenshots and scans." },
  { id: "calculator",         name: "Calculator",         desc: "Reliable arithmetic and unit conversions." },
  { id: "calendar",           name: "Calendar",           desc: "Check availability and create meetings." },
  { id: "email-sender",       name: "Email Sender",       desc: "Compose and send outbound email." },
  { id: "translation",        name: "Translation",        desc: "Translate text between 50+ languages." },
  { id: "summarisation",      name: "Summarisation",      desc: "Condense long documents and transcripts." },
  { id: "speech-to-text",     name: "Speech-to-Text",     desc: "Transcribe audio recordings." },
  { id: "text-to-speech",     name: "Text-to-Speech",     desc: "Generate spoken audio replies." },
  { id: "data-visualisation", name: "Data Visualisation", desc: "Produce charts from tabular data." },
] as const;

export const ToolsStep: React.FC<{
  enabled: Set<string>;
  onChange: (enabled: Set<string>) => void;
}> = ({ enabled, onChange }) => {
  const toggle = (id: string) => {
    const next = new Set(enabled);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(next);
  };

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Tools</h2>
        <p className="simple-step__subtitle">Enable built-in tools the agent can use.</p>
      </header>
      <p className="tools-step__info">
        Turn on the tools this agent is allowed to use. Built-in tools work out of the box — no setup needed.
      </p>
      <ul className="tools-step__list">
        {BUILTIN_TOOLS.map((tool) => {
          const on = enabled.has(tool.id);
          return (
            <li key={tool.id} className="tools-step__item">
              <div className="tools-step__item-text">
                <span className="tools-step__item-name">{tool.name}</span>
                <span className="tools-step__item-desc">{tool.desc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                className={`tools-step__toggle${on ? " tools-step__toggle--on" : ""}`}
                onClick={() => toggle(tool.id)}
              >
                <span className="tools-step__toggle-thumb" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const PlaceholderStep: React.FC<{ label: string; subtitle: string }> = ({ label, subtitle }) => (
  <div className="simple-step">
    <header className="simple-step__header">
      <h2 className="simple-step__title">{label}</h2>
      <p className="simple-step__subtitle">{subtitle}</p>
    </header>
  </div>
);
