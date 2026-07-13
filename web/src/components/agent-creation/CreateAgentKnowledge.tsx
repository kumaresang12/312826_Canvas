import React, { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuUpload, LuX, LuFileText, LuLoader } from "react-icons/lu";
import { uploadKnowledgeFile } from "../../api/agent-api";
import {
  ALLOWED_FILE_EXTENSIONS,
  MAX_UPLOAD_FILES,
} from "../../utils/validation";

export interface KnowledgeFile {
  id: string;
  file: File;
  status: "pending" | "uploading" | "success" | "error";
  errorMessage?: string;
  ingestion_id?: string;
  displaySize?: number;
}

interface CreateAgentKnowledgeProps {
  files: KnowledgeFile[];
  onFilesChange: (files: KnowledgeFile[]) => void;
}

const ACCEPTED_TYPES = ".pdf,.docx,.csv,.txt";

function getFileExtLabel(fileName: string): string {
  const ext = fileName.split(".").pop()?.toUpperCase() ?? "FILE";
  return ext;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function collectKnowledgeValidationErrors(
  currentFiles: File[],
  newFiles: File[],
  t: (key: string, options?: Record<string, unknown>) => string,
): string[] {
  const errors: string[] = [];
  const totalFiles = currentFiles.length + newFiles.length;
  const allowedFormats = ALLOWED_FILE_EXTENSIONS.join(", ");

  if (totalFiles > MAX_UPLOAD_FILES) {
    errors.push(
      t("knowledge?.validation?.maxFiles", {
        max: MAX_UPLOAD_FILES,
        count: totalFiles,
      }),
    );
  }

  newFiles.forEach((file) => {
    const fileName = file.name.toLowerCase();
    const extension = fileName.substring(fileName.lastIndexOf("."));
    if (
      !ALLOWED_FILE_EXTENSIONS.includes(
        extension as (typeof ALLOWED_FILE_EXTENSIONS)[number],
      )
    ) {
      errors.push(
        t("knowledge?.validation?.invalidType", {
          fileName: file.name,
          formats: allowedFormats,
        }),
      );
    }
  });

  return errors;
}

const CreateAgentKnowledge: React.FC<CreateAgentKnowledgeProps> = ({
  files,
  onFilesChange,
}) => {
  const { t } = useTranslation("agentCreation");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const acceptedFormatsLabel = useMemo(
    () => t("knowledge?.acceptedFormats"),
    [t],
  );

  const uploadFile = useCallback(async (knowledgeFile: KnowledgeFile) => {
    const response = await uploadKnowledgeFile(knowledgeFile.file);
    return response.ingestion_id;
  }, []);

  const processFiles = useCallback(
    async (newFiles: File[]) => {
      setValidationError(null);

      const currentRawFiles = files.map((kf) => kf.file);
      const errors = collectKnowledgeValidationErrors(
        currentRawFiles,
        newFiles,
        t,
      );

      if (errors.length > 0) {
        setValidationError(errors.join(" "));
        return;
      }

      const newKnowledgeFiles: KnowledgeFile[] = newFiles.map((f) => ({
        id: `${f.name}-${f.lastModified}-${Math.random()}`,
        file: f,
        status: "uploading" as const,
      }));

      const combined = [...files, ...newKnowledgeFiles];
      onFilesChange(combined);

      const updated = [...combined];
      for (const kf of newKnowledgeFiles) {
        const idx = updated.findIndex((f) => f.id === kf.id);
        try {
          const ingestion_id = await uploadFile(kf);
          if (idx !== -1) {
            updated[idx] = {
              ...updated[idx],
              status: "success" as const,
              ingestion_id,
            };
          }
        } catch {
          if (idx !== -1) {
            updated[idx] = {
              ...updated[idx],
              status: "error" as const,
              errorMessage: t("knowledge?.uploadFailedRetry"),
            };
          }
        }
        onFilesChange([...updated]);
      }
    },
    [files, onFilesChange, t, uploadFile],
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
        <div className="justify-start text-indigo-950 dark:text-[#F8FAFC] text-lg font-medium font-['Inter']">
          {t("knowledge?.title")}
        </div>
        <p className="agent-knowledge__subtitle">{t("knowledge?.subtitle")}</p>
      </div>

      <div className="agent-knowledge__section">
        <label className="agent-knowledge__section-label">
          {t("knowledge?.sectionLabel")}
        </label>

        <div
          className={`agent-knowledge__dropzone${isDragging ? " agent-knowledge__dropzone--active" : ""}`}
          onClick={handleDropZoneClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          aria-label={t("knowledge?.dropzoneAria")}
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
            {t("knowledge?.dropzoneText")}
          </p>
          <p className="agent-knowledge__dropzone-hint">
            {t("knowledge?.dropzoneHint", { formats: acceptedFormatsLabel })}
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

        {validationError && (
          <p className="agent-knowledge__error" role="alert">
            {validationError}
          </p>
        )}

        {files.length > 0 && (
          <ul
            className="agent-knowledge__file-list"
            aria-label={t("knowledge?.uploadedFilesAria")}
          >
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
                    {kf.status === "uploading" && t("knowledge?.uploading")}
                    {kf.status === "success" &&
                      `${getFileExtLabel(kf.file.name)} · ${formatBytes(kf.displaySize ?? kf.file.size)}`}
                    {kf.status === "pending" &&
                      `${getFileExtLabel(kf.file.name)} · ${formatBytes(kf.displaySize ?? kf.file.size)}`}
                    {kf.status === "error" &&
                      (kf.errorMessage ?? t("knowledge?.uploadFailed"))}
                  </span>
                </div>
                <button
                  type="button"
                  className="agent-knowledge__file-remove"
                  aria-label={t("knowledge?.removeFileAria", {
                    fileName: kf.file.name,
                  })}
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
