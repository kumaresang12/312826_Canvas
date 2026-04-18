/**
 * McpFocusAreaUpload — right-panel upload card for the Focus Area canvas component.
 *
 * Handles local file upload (no API calls), drag & drop, validation,
 * and BPMN preview toggle. Resets state when capability changes (keyed by capability.id).
 */

import React, { useCallback, useRef, useState } from "react";

import { postHitlResponse } from "../../api/session-api";
import BpmnDiagramViewer from "../../components/BpmnDiagramViewer";
import type { Capability } from "../focus-area/types";
import type { UploadError, UploadState } from "../focus-area/types";

type ApiStatus = "idle" | "uploading" | "success" | "failed";

const ACCEPTED_EXTENSIONS = [
  ".bpmn",
  ".png",
  ".jpg",
  ".jpeg",
  ".xlsx",
  ".vsdx",
  ".pdf",
  ".ppt",
  ".pptx",
];
const BPMN_PREVIEW_EXTENSION = ".bpmn";
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function getUploadError(file: File): UploadError {
  if (file.size > MAX_FILE_SIZE_BYTES) return "size-exceeded";
  const nameLower = file.name.toLowerCase();
  const isValid = ACCEPTED_EXTENSIONS.some((ext) => nameLower.endsWith(ext));
  if (!isValid) return "invalid-type";
  return null;
}

/** HITL correlation fields received from the upload_processmap HITL_request event.
 *  Exported so McpFocusArea (the persistent parent) can own the listener and
 *  pass the latest fields down — surviving capability-switch remounts. */
export interface HitlUploadFields {
  workflow_id?: string;
  request_id?: string;
  step_id?: string;
  tool_name?: string;
}

export interface McpFocusAreaUploadProps {
  capability: Capability;
  /** workflow_id fallback — overridden by hitlUploadFields when present. */
  workflowId?: string;
  /** step_id fallback — overridden by hitlUploadFields when present. */
  stepId?: string;
  /**
   * Latest HITL correlation fields captured by the parent McpFocusArea.
   * Contains step_id / request_id from the upload_processmap HITL_request event.
   * When provided these take precedence over workflowId / stepId props.
   */
  hitlUploadFields?: HitlUploadFields;
}

const McpFocusAreaUpload: React.FC<McpFocusAreaUploadProps> = ({
  capability,
  workflowId,
  stepId,
  hitlUploadFields,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [upload, setUpload] = useState<UploadState>({
    file: null,
    xmlContent: null,
    error: null,
    showPreview: false,
  });
  const [apiStatus, setApiStatus] = useState<ApiStatus>("idle");
  const [apiError, setApiError] = useState<string | null>(null);

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Call /v1/hitl/response with multipart form-data after local validation. */
  const uploadToApi = useCallback(
    async (file: File) => {
      setApiStatus("uploading");
      setApiError(null);
      // Prefer HITL fields from parent (captured before this instance mounted);
      // fall back to display-level workflowId / stepId from get_focus_area payload.
      const fields: HitlUploadFields = {
        workflow_id: hitlUploadFields?.workflow_id ?? workflowId,
        request_id:  hitlUploadFields?.request_id,
        step_id:     hitlUploadFields?.step_id ?? stepId,
        tool_name:   hitlUploadFields?.tool_name ?? "upload_processmap",
      };
      try {
        // postHitlResponse sends multipart when a File is supplied:
        //   payload = JSON stringified correlation fields
        //   file    = binary attachment
        await postHitlResponse(
          {
            workflow_id: fields.workflow_id,
            request_id:  fields.request_id,
            step_id:     fields.step_id,
            tool_name:   fields.tool_name,
            scenario:    "file_upload",
            decision:    "upload",
          },
          file,
        );
        setApiStatus("success");
      } catch (err) {
        setApiStatus("failed");
        setApiError(
          err instanceof Error ? err.message : "Upload failed. Please try again.",
        );
      }
    },
    [hitlUploadFields, workflowId, stepId],
  );

  // ── Handlers ─────────────────────────────────────────────────────────────

  const processFile = useCallback(
    (file: File) => {
      const error = getUploadError(file);
      if (error) {
        setUpload({ file: null, xmlContent: null, error, showPreview: false });
        setApiStatus("idle");
        setApiError(null);
        return;
      }

      const isBpmn = file.name.toLowerCase().endsWith(BPMN_PREVIEW_EXTENSION);
      if (isBpmn) {
        const reader = new FileReader();
        reader.onload = () => {
          setUpload({
            file,
            xmlContent: typeof reader.result === "string" ? reader.result : null,
            error: null,
            showPreview: false,
          });
          void uploadToApi(file);
        };
        reader.readAsText(file);
      } else {
        setUpload({ file, xmlContent: null, error: null, showPreview: false });
        void uploadToApi(file);
      }
    },
    [uploadToApi],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile],
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  const handleBrowseClick = () => fileInputRef.current?.click();

  const handleReset = () => {
    setUpload({
      file: null,
      xmlContent: null,
      error: null,
      showPreview: false,
    });
    setApiStatus("idle");
    setApiError(null);
  };

  const handleTogglePreview = () => {
    setUpload((prev) => ({ ...prev, showPreview: !prev.showPreview }));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex-1 p-8 overflow-y-auto bg-bg-default">
      <div className="bg-bg-white rounded-2xl shadow-sm border border-border-light p-8 max-w-3xl">
        {/* Header */}
        <h2 className="text-body-md-large font-semibold text-text-primary mb-1 leading-snug">
          Upload Process Maps
        </h2>
        <p className="text-body-sm text-text-secondary mb-5">
          {capability.name}
        </p>

        {/* Download reference template */}
        <a
          href="#"
          onClick={(e) => e.preventDefault()}
          className="inline-flex items-center gap-1.5 text-body-sm text-primary hover:text-primary-hover transition-colors mb-6"
          aria-label="Download reference template (xlsx format)"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Download Reference Template (.xlsx format)
        </a>

        {/* Drop zone */}
        {!upload.file && (
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={[
              "border border-dashed rounded-xl flex flex-col items-center justify-center py-14 px-8 transition-all duration-150 cursor-default",
              dragOver
                ? "border-primary bg-bg-default"
                : "border-border-default bg-bg-muted hover:border-primary",
            ].join(" ")}
          >
            {/* Cloud upload icon */}
            <svg
              width="44"
              height="44"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mb-4 text-primary"
              aria-hidden="true"
            >
              <polyline points="16 16 12 12 8 16" />
              <line x1="12" y1="12" x2="12" y2="21" />
              <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
            </svg>

            <p className="text-body-md font-medium text-text-primary mb-2">
              Drag and drop files here or{" "}
              <button
                type="button"
                onClick={handleBrowseClick}
                className="text-primary hover:text-primary-hover underline underline-offset-2 font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
              >
                Browse
              </button>
            </p>
            <p className="text-caption text-text-caption mt-1 text-center">
              Allowed format is .xlsx, .bpmn, .png, .jpg, .jpeg, .vsdx, .pdf,
              .ppt or .pptx – maximum file size is 5MB.
            </p>
            <p className="text-caption text-warning mt-2 text-center">
              <span className="font-medium">Note:</span> Please ensure to upload
              process map with valid Start and End nodes.
            </p>
          </div>
        )}

        {/* OR divider */}
        {!upload.file && (
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-bg-muted" />
            <span className="text-caption font-medium text-text-caption tracking-wide">
              OR
            </span>
            <div className="flex-1 h-px bg-bg-muted" />
          </div>
        )}

        {/* Import from Reinvention Console */}
        {!upload.file && (
          <div className="flex justify-center">
            <button
              type="button"
              className="inline-flex items-center gap-2 text-body-sm text-text-secondary hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Import from Reinvention Console
            </button>
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS.join(",")}
          className="hidden"
          onChange={handleFileInputChange}
          aria-label="Upload process map file"
        />

        {/* Validation error */}
        {upload.error && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-danger-light border border-danger px-4 py-3 text-body-sm text-danger-text flex items-start gap-2.5"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span className="flex-1">
              {upload.error === "size-exceeded"
                ? "File exceeds the 5MB size limit. Please choose a smaller file."
                : "Invalid file type. Allowed formats: .bpmn, .png, .jpg, .xlsx, .vsdx, .pdf, .ppt, .pptx"}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="ml-auto text-danger hover:text-danger-text transition-colors focus:outline-none shrink-0"
              aria-label="Dismiss error"
            >
              ✕
            </button>
          </div>
        )}

        {/* File selected — uploading / success / failed states */}
        {upload.file && !upload.error && (
          <div className="mt-5 space-y-4">

            {/* Uploading */}
            {apiStatus === "uploading" && (
              <div className="rounded-xl bg-bg-muted border border-border-default px-4 py-3.5 flex items-center gap-3">
                {/* Spinner */}
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-primary animate-spin"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                </svg>
                <div className="flex-1 min-w-0">
                  <p className="text-body-sm font-medium text-text-primary truncate">
                    {upload.file.name}
                  </p>
                  <p className="text-caption text-text-secondary mt-0.5">
                    Uploading…
                  </p>
                </div>
              </div>
            )}

            {/* API success */}
            {apiStatus === "success" && (
              <div className="rounded-xl bg-success-light border border-success px-4 py-3.5 flex items-center gap-3">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-success"
                  aria-hidden="true"
                >
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                <div className="flex-1 min-w-0">
                  <p className="text-body-sm font-medium text-success-text truncate">
                    {upload.file.name}
                  </p>
                  <p className="text-caption text-success mt-0.5">
                    Upload successful
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-success hover:text-success-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded shrink-0"
                  aria-label="Remove uploaded file"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  </svg>
                </button>
              </div>
            )}

            {/* API failed */}
            {apiStatus === "failed" && (
              <div
                role="alert"
                className="rounded-xl bg-danger-light border border-danger px-4 py-3.5 flex items-start gap-3"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 mt-0.5 text-danger"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <div className="flex-1 min-w-0">
                  <p className="text-body-sm font-medium text-danger-text truncate">
                    {upload.file.name}
                  </p>
                  <p className="text-caption text-danger mt-0.5">
                    {apiError ?? "Upload failed. Please try again."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-danger hover:text-danger-text transition-colors focus:outline-none shrink-0"
                  aria-label="Dismiss and try again"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Toggle preview — only for BPMN, and only when not mid-upload */}
            {upload.xmlContent && apiStatus !== "uploading" && (
              <button
                type="button"
                onClick={handleTogglePreview}
                className="inline-flex items-center gap-2 rounded-lg border border-border-special bg-bg-elevated px-4 py-2 text-body-sm font-medium text-text-primary hover:bg-primary-light/80 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {upload.showPreview ? "Hide Preview" : "Show Preview"}
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${upload.showPreview ? "rotate-180" : ""}`}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}

            {/* BPMN Preview */}
            {upload.showPreview && upload.xmlContent && (
              <div
                className="rounded-xl border border-border-light overflow-hidden"
                style={{ height: 400 }}
              >
                <BpmnDiagramViewer
                  xml={upload.xmlContent}
                  className="h-full w-full"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default McpFocusAreaUpload;
