import { IconButton, Input, Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { RiAttachment2 } from 'react-icons/ri';

const STEP_TYPE_OPTIONS = [
  { value: '', label: 'Select step type' },
  { value: 'action', label: 'Action' },
  { value: 'decision', label: 'Decision' },
  { value: 'review', label: 'Review' },
  { value: 'approval', label: 'Approval' },
];

const fieldLabelClass = 'mb-[0.25rem] text-caption font-medium text-text-secondary';
const inputLikeClass =
  'w-full min-h-[3rem] px-[0.875rem] py-[0.9375rem] rounded-lg border border-border-default bg-bg-default text-body-md leading-[1.3125rem] text-text-primary tracking-[-0.01em] placeholder:text-text-tertiary focus:ring-0 focus:ring-offset-0 focus:outline-none focus:border-border-default transition-colors duration-150 disabled:bg-bg-muted disabled:cursor-not-allowed';

// Document upload is a UI placeholder only. No validation, upload, or persistence.
// Conceptually supports PDF and DOC/DOCX in the file picker only.
const ACCEPT_PLACEHOLDER =
  '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const getFilesFromDataTransfer = (dataTransfer: DataTransfer): File[] => {
  const files: File[] = [];
  if (dataTransfer.files?.length) {
    files.push(...Array.from(dataTransfer.files));
  }
  if (files.length === 0 && dataTransfer.items?.length) {
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
};

export interface StepOverviewFormData {
  stepName: string;
  description: string;
  stepType: string;
  selectedFile: File | null;
}

export const getInitialStepOverviewFormData = (): StepOverviewFormData => ({
  stepName: '',
  description: '',
  stepType: '',
  selectedFile: null,
});

export const isStepOverviewFormValid = (formData: StepOverviewFormData): boolean => {
  return formData.stepName.trim().length > 0;
};

interface StepOverviewProps {
  formData: StepOverviewFormData;
  onFormChange: (data: StepOverviewFormData) => void;
}

const StepOverview: FC<StepOverviewProps> = ({ formData, onFormChange }) => {
  const { stepName, description, stepType, selectedFile } = formData;
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleStepNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onFormChange({ ...formData, stepName: e.target.value });
    },
    [formData, onFormChange]
  );

  const handleDescriptionChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      onFormChange({ ...formData, description: e.target.value });
    },
    [formData, onFormChange]
  );

  const handleStepTypeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      onFormChange({ ...formData, stepType: e.target.value });
    },
    [formData, onFormChange]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      if (files.length) {
        onFormChange({ ...formData, selectedFile: files[0] });
      }
      e.target.value = '';
    },
    [formData, onFormChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const files = getFilesFromDataTransfer(e.dataTransfer);
      if (files.length) {
        onFormChange({ ...formData, selectedFile: files[0] });
      }
    },
    [formData, onFormChange]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
      setIsDragOver(false);
    }
  }, []);

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleRemoveFile = useCallback(() => {
    onFormChange({ ...formData, selectedFile: null });
  }, [formData, onFormChange]);

  useEffect(() => {
    const preventFileDropDefault = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        if (e.type === 'dragover') {
          e.dataTransfer.dropEffect = 'copy';
        }
      }
    };
    document.addEventListener('dragover', preventFileDropDefault, { capture: true });
    document.addEventListener('drop', preventFileDropDefault, { capture: true });
    return () => {
      document.removeEventListener('dragover', preventFileDropDefault, { capture: true });
      document.removeEventListener('drop', preventFileDropDefault, { capture: true });
    };
  }, []);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-col">
        <label htmlFor="step-overview-name" className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Step Name
          </Typography>
        </label>
        <Input
          id="step-overview-name"
          type="text"
          value={stepName}
          onChange={handleStepNameChange}
          aria-required
          className="w-full h-10 bg-bg-elevated rounded-md border border-border-default focus:ring-0 focus:ring-offset-0 focus:outline-none focus:border-border-default"
        />
      </div>

      <div className="flex flex-col">
        <label htmlFor="step-overview-description" className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Description
          </Typography>
        </label>
        <textarea
          id="step-overview-description"
          className={`${inputLikeClass} min-h-[5rem] resize-y bg-bg-elevated`}
          value={description}
          onChange={handleDescriptionChange}
          rows={3}
        />
      </div>

      <div className="flex flex-col">
        <label htmlFor="step-overview-type" className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Step Type
          </Typography>
        </label>
        <select
          id="step-overview-type"
          className={`${inputLikeClass} bg-bg-elevated focus:ring-0 focus:ring-offset-0 focus:outline-none focus:border-border-default`}
          value={stepType}
          onChange={handleStepTypeChange}
          aria-label="Step type"
        >
          {STEP_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value || 'placeholder'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div
        className="flex flex-col"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
      >
        <label className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Document
          </Typography>
        </label>
        <input
          ref={fileInputRef}
          id="step-overview-file-input"
          type="file"
          className="hidden"
          accept={ACCEPT_PLACEHOLDER}
          onChange={handleFileSelect}
          aria-label="Upload documents"
        />
        <div
          role="button"
          tabIndex={0}
          onClick={handleBrowseClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleBrowseClick();
            }
          }}
          className={`
            flex flex-col items-center justify-center gap-2 rounded-lg border border-border-default bg-bg-elevated px-4 py-6 min-h-[4.5rem]
            transition-colors duration-150 cursor-pointer
            ${isDragOver ? 'border-border-focus bg-bg-hover-light' : ''}
            hover:bg-bg-hover-light
          `}
          aria-label="Drag and drop files or click to browse"
        >
          <span className="text-center text-text-primary">
            <Typography variant="body-sm" as="span">
              Drag and Drop /{' '}
            </Typography>
            <Typography variant="body-sm" as="span" className="font-semibold">
              Browse
            </Typography>
          </span>
        </div>

        {selectedFile && (
          <div className="mt-3 flex items-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-bg-muted/70 rounded-full border border-border-muted">
              <RiAttachment2 className="w-4 h-4 text-text-secondary flex-shrink-0" />
              <Typography variant="body-sm" as="span" title={selectedFile.name}>
                {selectedFile.name}
              </Typography>
              <IconButton
                icon={MdClose}
                aria-label={`Remove ${selectedFile.name}`}
                size="xs"
                variant="minimal"
                shape="rounded"
                className="ml-1 text-text-secondary hover:bg-bg-hover-light"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemoveFile();
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StepOverview;
