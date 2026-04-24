import React, { useCallback, useRef, useState } from "react";
import { LuUpload, LuX, LuFileText, LuLoader } from "react-icons/lu";
import { API_BASE_URL } from "../../api/session-api";
import { getAccessToken } from "../../auth/authUtils";
import { validateFiles } from "../../utils/validation";

export interface KnowledgeFile {
  id: string;
  file: File;
  status: "pending" | "uploading" | "success" | "error";
  errorMessage?: string;
}

interface CreateAgentKnowledgeProps {
  files: KnowledgeFile[];
  onFilesChange: (files: KnowledgeFile[]) => void;
}

const ACCEPTED_TYPES = ".pdf,.docx,.csv,.txt";
const ACCEPTED_LABEL = "PDF, DOCX, CSV, TXT";

function getFileExtLabel(fileName: string): string {
  const ext = fileName.split(".").pop()?.toUpperCase() ?? "FILE";
  return ext;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const CreateAgentKnowledge: React.FC<CreateAgentKnowledgeProps> = ({
  files,
  onFilesChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const uploadFile = useCallback(async (knowledgeFile: KnowledgeFile) => {
    const token = getAccessToken();
    const formData = new FormData();
    formData.append("file", knowledgeFile.file);

    const params = new URLSearchParams();
    // agent knowledge upload — no chat_id required
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;

    const res = await fetch(url.replace(/\?$/, ""), {
      method: "POST",
      body: formData,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!res.ok) {
      throw new Error(`Upload failed: ${res.status}`);
    }
  }, []);

  const processFiles = useCallback(
    async (newFiles: File[]) => {
      setValidationError(null);

      const currentRawFiles = files.map((kf) => kf.file);
      const validation = validateFiles(currentRawFiles, newFiles);

      if (!validation.valid) {
        setValidationError(validation.errors.join(" "));
        return;
      }

      const newKnowledgeFiles: KnowledgeFile[] = newFiles.map((f) => ({
        id: `${f.name}-${f.lastModified}-${Math.random()}`,
        file: f,
        status: "uploading" as const,
      }));

      const combined = [...files, ...newKnowledgeFiles];
      onFilesChange(combined);

      // Upload each file and update status inline
      const updated = [...combined];
      for (const kf of newKnowledgeFiles) {
        const idx = updated.findIndex((f) => f.id === kf.id);
        try {
          await uploadFile(kf);
          if (idx !== -1) {
            updated[idx] = { ...updated[idx], status: "success" as const };
          }
        } catch {
          if (idx !== -1) {
            updated[idx] = {
              ...updated[idx],
              status: "error" as const,
              errorMessage: "Upload failed. Please try again.",
            };
          }
        }
        onFilesChange([...updated]);
      }
    },
    [files, onFilesChange, uploadFile],
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) {
      void processFiles(selected);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDropZoneClick = () => {
    fileInputRef.current?.click();
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      void processFiles(dropped);
    }
  };

  const handleRemoveFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
    setValidationError(null);
  };

  return (
    <div className="agent-knowledge">
      <div className="agent-knowledge__header">
        <div className="justify-start text-indigo-950 dark:text-[#F8FAFC] text-lg font-medium font-['Inter']">Connect knowledge</div>
        <p className="agent-knowledge__subtitle">
          Upload files to make your agent smarter.
        </p>
      </div>

      <div className="agent-knowledge__section">
        <label className="agent-knowledge__section-label">
          Upload Agent Knowledge Base
        </label>

        {/* Drop Zone */}
        <div
          className={`agent-knowledge__dropzone${isDragging ? " agent-knowledge__dropzone--active" : ""}`}
          onClick={handleDropZoneClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          aria-label="Upload files — click or drag and drop"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleDropZoneClick();
            }
          }}
        >
          <div className="agent-knowledge__dropzone-icon">
            <LuUpload size={28} />
          </div>
          <p className="agent-knowledge__dropzone-text">
            Drop files here or click to upload
          </p>
          <p className="agent-knowledge__dropzone-hint">
            Supports: {ACCEPTED_LABEL}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          className="agent-knowledge__file-input"
          onChange={handleFileInputChange}
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Validation error */}
        {validationError && (
          <p className="agent-knowledge__error" role="alert">
            {validationError}
          </p>
        )}

        {/* Uploaded files list */}
        {files.length > 0 && (
          <ul className="agent-knowledge__file-list" aria-label="Uploaded files">
            {files.map((kf) => (
              <li key={kf.id} className="agent-knowledge__file-item">
                <div className="agent-knowledge__file-icon">
                  {kf.status === "uploading" ? (
                    <LuLoader
                      size={18}
                      className="agent-knowledge__file-spinner"
                    />
                  ) : (
                    <LuFileText size={18} />
                  )}
                </div>
                <div className="agent-knowledge__file-meta">
                  <span className="agent-knowledge__file-name">
                    {kf.file.name}
                  </span>
                  <span
                    className={`agent-knowledge__file-status${
                      kf.status === "error"
                        ? " agent-knowledge__file-status--error"
                        : kf.status === "success"
                          ? " agent-knowledge__file-status--success"
                          : ""
                    }`}
                  >
                    {kf.status === "uploading" && "Uploading…"}
                    {kf.status === "success" &&
                      `${getFileExtLabel(kf.file.name)} · ${formatBytes(kf.file.size)}`}
                    {kf.status === "pending" &&
                      `${getFileExtLabel(kf.file.name)} · ${formatBytes(kf.file.size)}`}
                    {kf.status === "error" &&
                      (kf.errorMessage ?? "Upload failed")}
                  </span>
                </div>
                <button
                  type="button"
                  className="agent-knowledge__file-remove"
                  aria-label={`Remove ${kf.file.name}`}
                  onClick={() => handleRemoveFile(kf.id)}
                  disabled={kf.status === "uploading"}
                >
                  <LuX size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default CreateAgentKnowledge;
