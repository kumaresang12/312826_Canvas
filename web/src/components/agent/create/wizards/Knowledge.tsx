import React, { useState, useRef, useCallback } from "react";
import { LuUpload, LuX, LuFileText, LuLoader, LuChevronDown } from "react-icons/lu";
import type { KnowledgeFile } from "../CreateAgentKnowledge";
import type { KnowledgeExpertState } from "../wizard-types";
import { uploadKnowledgeFile } from "../../../../api/agent-api";
import { validateFiles } from "../../../../utils/validation";

const ACCEPTED_TYPES = ".pdf,.docx,.csv,.txt,.md";
const ACCEPTED_HINT  = "PDF · DOCX · CSV · TXT · MD";

function getFileExtLabel(fileName: string): string {
  return fileName.split(".").pop()?.toUpperCase() ?? "FILE";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const KnowledgeStep: React.FC<{
  files: KnowledgeFile[];
  onFilesChange: (files: KnowledgeFile[]) => void;
  mode?: string;
  knowledgeExpert: KnowledgeExpertState;
  onKnowledgeExpertChange: (v: KnowledgeExpertState) => void;
}> = ({ files, onFilesChange, mode, knowledgeExpert, onKnowledgeExpertChange }) => {
  const setKE = (patch: Partial<KnowledgeExpertState>) =>
    onKnowledgeExpertChange({ ...knowledgeExpert, ...patch });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const uploadFile = useCallback(async (kf: KnowledgeFile) => {
    const response = await uploadKnowledgeFile(kf.file);
    return response.ingestion_id;
  }, []);

  const processFiles = useCallback(async (newFiles: File[]) => {
    setValidationError(null);
    const validation = validateFiles(files.map((f) => f.file), newFiles);
    if (!validation.valid) { setValidationError(validation.errors.join(" ")); return; }

    const added: KnowledgeFile[] = newFiles.map((f) => ({
      id: `${f.name}-${f.lastModified}-${Math.random()}`,
      file: f,
      status: "uploading" as const,
    }));
    const combined = [...files, ...added];
    onFilesChange(combined);

    const updated = [...combined];
    for (const kf of added) {
      const idx = updated.findIndex((f) => f.id === kf.id);
      try {
        const ingestion_id = await uploadFile(kf);
        if (idx !== -1) updated[idx] = { ...updated[idx], status: "success" as const, ingestion_id };
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Upload failed. Please try again.";
        if (idx !== -1) updated[idx] = { ...updated[idx], status: "error" as const, errorMessage };
      }
      onFilesChange([...updated]);
    }
  }, [files, onFilesChange, uploadFile]);

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Knowledge</h2>
        <p className="simple-step__subtitle">Upload the documents the agent should learn from.</p>
      </header>

      <div
        className={`agent-knowledge__dropzone${isDragging ? " agent-knowledge__dropzone--active" : ""}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); void processFiles(Array.from(e.dataTransfer.files)); }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click(); } }}
        aria-label="Upload files — click or drag and drop"
      >
        <div className="agent-knowledge__dropzone-icon"><LuUpload size={28} /></div>
        <p className="agent-knowledge__dropzone-text">
          Drop files here or <strong>click to upload</strong>
        </p>
        <p className="agent-knowledge__dropzone-hint">{ACCEPTED_HINT}</p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_TYPES}
        className="agent-knowledge__file-input"
        onChange={(e) => {
          const sel = Array.from(e.target.files ?? []);
          if (sel.length) void processFiles(sel);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
        aria-hidden="true"
        tabIndex={-1}
      />

      {validationError && <p className="agent-knowledge__error" role="alert">{validationError}</p>}

      {files.length > 0 && (
        <ul className="agent-knowledge__file-list" aria-label="Uploaded files">
          {files.map((kf) => (
            <li key={kf.id} className="agent-knowledge__file-item">
              <div className="agent-knowledge__file-icon">
                {kf.status === "uploading"
                  ? <LuLoader size={18} className="agent-knowledge__file-spinner" />
                  : <LuFileText size={18} />}
              </div>
              <div className="agent-knowledge__file-meta">
                <span className="agent-knowledge__file-name">{kf.file.name}</span>
                <span className={`agent-knowledge__file-status${kf.status === "error" ? " agent-knowledge__file-status--error" : kf.status === "success" ? " agent-knowledge__file-status--success" : ""}`}>
                  {kf.status === "uploading" && "Uploading…"}
                  {(kf.status === "success" || kf.status === "pending") && `${getFileExtLabel(kf.file.name)} · ${formatBytes(kf.file.size)}`}
                  {kf.status === "error" && (kf.errorMessage ?? "Upload failed")}
                </span>
              </div>
              <button
                type="button"
                className="agent-knowledge__file-remove"
                aria-label={`Remove ${kf.file.name}`}
                onClick={() => onFilesChange(files.filter((f) => f.id !== kf.id))}
                disabled={kf.status === "uploading"}
              >
                <LuX size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {mode === "expert" && (
        <>
          <hr className="simple-step__divider" style={{ margin: "10px 0 2px" }} />

          {/* Retrieval strategy */}
          <div className="simple-step__field">
            <label className="simple-step__label">Retrieval strategy</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={knowledgeExpert.retrievalStrategy}
                onChange={(e) => setKE({ retrievalStrategy: e.target.value })}
              >
                <option value="hybrid">Hybrid — semantic + keyword (recommended)</option>
                <option value="semantic">Semantic only</option>
                <option value="keyword">Keyword only</option>
                <option value="exact">Exact match</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Freshness window */}
          <div className="simple-step__field">
            <label className="simple-step__label">Freshness window (days)</label>
            <input
              type="number"
              className="simple-step__input"
              value={knowledgeExpert.freshnessWindowDays}
              min={1}
              step={1}
              onChange={(e) => setKE({ freshnessWindowDays: Number(e.target.value) || 1 })}
            />
          </div>

          {/* Always include citations */}
          <div className="simple-step__field">
            <label className="simple-step__checkbox-row">
              <input
                type="checkbox"
                className="simple-step__checkbox"
                checked={knowledgeExpert.alwaysCiteSources}
                onChange={(e) => setKE({ alwaysCiteSources: e.target.checked })}
              />
              <span>Always include citations in answers</span>
            </label>
          </div>

          {/* Reranking */}
          <div className="simple-step__field">
            <div className="simple-step__toggle-row">
              <div>
                <div className="simple-step__label">Reranking</div>
                <p className="simple-step__hint" style={{ marginTop: 2 }}>
                  Re-order retrieved chunks by relevance before sending to the model.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={knowledgeExpert.reranking}
                className={`simple-step__toggle${knowledgeExpert.reranking ? " simple-step__toggle--on" : ""}`}
                onClick={() => setKE({ reranking: !knowledgeExpert.reranking })}
              />
            </div>
          </div>

          {/* Chunk size */}
          <div className="simple-step__field">
            <label className="simple-step__label">Chunk size (tokens)</label>
            <div className="simple-step__slider-row">
              <input
                type="range"
                className="simple-step__slider"
                min={128}
                max={4096}
                step={128}
                value={knowledgeExpert.chunkSize}
                onChange={(e) => setKE({ chunkSize: Number(e.target.value) })}
              />
              <span className="simple-step__slider-value">{knowledgeExpert.chunkSize}</span>
            </div>
          </div>

          {/* Top-K results */}
          <div className="simple-step__field">
            <label className="simple-step__label">Top-K results</label>
            <input
              type="number"
              className="simple-step__input"
              value={knowledgeExpert.topK}
              min={1}
              max={50}
              step={1}
              onChange={(e) => setKE({ topK: Number(e.target.value) || 1 })}
            />
          </div>

          {/* Memory */}
          <hr className="simple-step__divider" style={{ margin: "10px 0 2px" }} />
          <div className="simple-step__section-header">MEMORY</div>

          <div className="simple-step__field">
            <label className="simple-step__checkbox-row">
              <input type="checkbox" className="simple-step__checkbox"
                checked={knowledgeExpert.memoryShortTerm}
                onChange={(e) => setKE({ memoryShortTerm: e.target.checked })} />
              <span>Short-term <span className="simple-step__label--accent">(within a session)</span></span>
            </label>
          </div>
          <div className="simple-step__field">
            <label className="simple-step__checkbox-row">
              <input type="checkbox" className="simple-step__checkbox"
                checked={knowledgeExpert.memoryLongTerm}
                onChange={(e) => setKE({ memoryLongTerm: e.target.checked })} />
              <span>Long-term (across sessions)</span>
            </label>
          </div>

          <div className="simple-step__field">
            <label className="simple-step__label">Memory scope</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={knowledgeExpert.memoryScope}
                onChange={(e) => setKE({ memoryScope: e.target.value })}
              >
                <option value="per-session">Per session</option>
                <option value="per-user">Per user</option>
                <option value="shared-team">Shared (team)</option>
                <option value="org-wide">Org-wide</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Memory Governance */}
          <hr className="simple-step__divider" style={{ margin: "20px 0 2px" }} />
          <div className="simple-step__section-header">MEMORY GOVERNANCE</div>

          <div className="simple-step__field">
            <label className="simple-step__label">Retention window</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={knowledgeExpert.retentionWindow}
                onChange={(e) => setKE({ retentionWindow: e.target.value })}
              >
                <option value="7-days">7 days</option>
                <option value="14-days">14 days</option>
                <option value="30-days">30 days</option>
                <option value="90-days">90 days</option>
                <option value="1-year">1 year</option>
                <option value="forever">Forever</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          <div className="simple-step__field">
            <label className="simple-step__label">Memory scope (governance)</label>
            <div className="simple-step__radio-group">
              {[
                { value: "per-user",    label: "Per user" },
                { value: "shared-team", label: "Shared (team)" },
                { value: "org-wide",    label: "Org-wide" },
              ].map((opt) => (
                <label key={opt.value} className="simple-step__radio-row">
                  <input
                    type="radio"
                    className="simple-step__radio"
                    name="memoryScopeGovernance"
                    value={opt.value}
                    checked={knowledgeExpert.memoryScopeGovernance === opt.value}
                    onChange={() => setKE({ memoryScopeGovernance: opt.value })}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* PII handling */}
          <div className="simple-step__field">
            <label className="simple-step__label simple-step__label--accent">PII handling</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={knowledgeExpert.piiHandling}
                onChange={(e) => setKE({ piiHandling: e.target.value })}
              >
                <option value="redact">Redact PII before storage</option>
                <option value="mask">Mask PII in responses</option>
                <option value="none">No PII handling</option>
                <option value="flag">Flag and review</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Data residency */}
          <div className="simple-step__field">
            <label className="simple-step__label simple-step__label--accent">Data residency</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={knowledgeExpert.dataResidency}
                onChange={(e) => setKE({ dataResidency: e.target.value })}
              >
                <option value="us">United States</option>
                <option value="eu">European Union</option>
                <option value="uk">United Kingdom</option>
                <option value="apac">Asia Pacific</option>
                <option value="any">No preference</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Allow user opt-out */}
          <div className="simple-step__field">
            <div className="simple-step__toggle-row">
              <div>
                <div className="simple-step__label simple-step__label--accent">Allow user opt-out</div>
                <p className="simple-step__hint" style={{ marginTop: 2 }}>
                  Users can request deletion of their stored memory.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={knowledgeExpert.allowUserOptOut}
                className={`simple-step__toggle${knowledgeExpert.allowUserOptOut ? " simple-step__toggle--on" : ""}`}
                onClick={() => setKE({ allowUserOptOut: !knowledgeExpert.allowUserOptOut })}
              />
            </div>
          </div>

          <div className="simple-step__audit-banner">
            All memory operations (writes, reads, deletes) are written to the audit log with timestamp and actor.
          </div>
        </>
      )}
    </div>
  );
};
