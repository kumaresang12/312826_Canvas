import { Button, Input, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useState } from 'react';
import type { FC } from 'react';
import { MdChevronRight } from 'react-icons/md';

const STEP_TYPE_OPTIONS = [
  { value: '', label: 'Select' },
  { value: 'action', label: 'Action' },
  { value: 'decision', label: 'Decision' },
  { value: 'review', label: 'Review' },
  { value: 'approval', label: 'Approval' },
];

const fieldLabelClass = 'mb-[0.25rem] text-caption font-medium text-text-secondary';
const inputLikeClass =
  'w-full min-h-[3rem] px-[0.875rem] py-[0.9375rem] rounded-lg border border-border-default bg-bg-default text-body-md leading-[1.3125rem] text-text-primary tracking-[-0.01em] placeholder:text-text-tertiary focus:ring-2 focus:ring-border-focus focus:ring-offset-2 focus:outline-none transition-colors duration-150 disabled:bg-bg-muted disabled:cursor-not-allowed';

const StepOverview: FC = () => {
  const [stepName, setStepName] = useState('');
  const [description, setDescription] = useState('');
  const [stepType, setStepType] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  const isSaveDisabled = !stepName.trim();

  const handleStepNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setStepName(e.target.value);
  }, []);

  const handleDescriptionChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDescription(e.target.value);
  }, []);

  const handleStepTypeChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setStepType(e.target.value);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    setSelectedFiles((prev) => (files.length ? [...prev, ...files] : prev));
    e.target.value = '';
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length) setSelectedFiles((prev) => [...prev, ...files]);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleBrowseClick = useCallback(() => {
    document.getElementById('step-overview-file-input')?.click();
  }, []);

  return (
    <div className="flex flex-col gap-1">
      {/* Step Name - Required */}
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
          className="w-full h-10 bg-white rounded-md border border-zinc-200 focus:!ring-0 focus:!ring-offset-0 focus:!outline-none focus:!border-zinc-200"
        />
      </div>

      {/* Description - Optional */}
      <div className="flex flex-col">
        <label htmlFor="step-overview-description" className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Description
          </Typography>
        </label>
        <textarea
          id="step-overview-description"
          className={`${inputLikeClass} min-h-[5rem] resize-y focus:!ring-0 focus:!ring-offset-0 focus:!outline-none focus:!border-zinc-200`}
          value={description}
          onChange={handleDescriptionChange}
          rows={3}
        />
      </div>

      {/* Step Type - Dropdown */}
      <div className="flex flex-col">
        <label htmlFor="step-overview-type" className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Step Type
          </Typography>
        </label>
        <select
          id="step-overview-type"
          className={`${inputLikeClass} focus:ring-0 focus:outline-none`}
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

      {/* Document - UI only */}
      <div className="flex flex-col">
        <label className={fieldLabelClass}>
          <Typography variant="helper" as="span">
            Document
          </Typography>
        </label>
        <input
          id="step-overview-file-input"
          type="file"
          className="hidden"
          multiple
          accept="*/*"
          onChange={handleFileSelect}
          aria-label="Upload documents"
        />
        <div
          role="button"
          tabIndex={0}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={handleBrowseClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleBrowseClick();
            }
          }}
          className={`
            flex flex-col items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-6 min-h-[4.5rem]
            transition-colors duration-150 cursor-pointer
            ${isDragOver ? 'border-zinc-300 bg-bg-hover-light' : ''}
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
          {selectedFiles.length > 0 && (
            <Typography variant="caption" as="span" className="text-text-secondary">
              {selectedFiles.length} file(s) selected
            </Typography>
          )}
        </div>
      </div>

      {/* Cancel + Save > - horizontally aligned; Save disabled until Step Name has a value */}
      <div className="flex items-center gap-3 pt-2">
        <Button
          type="button"
          className="!border !border-border-default !bg-bg-default !text-text-primary hover:!bg-bg-muted focus:!ring-2 focus:!ring-border-focus"
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={isSaveDisabled}
          icon={<MdChevronRight className="w-5 h-5 shrink-0" aria-hidden />}
          iconPosition="right"
        >
          Save
        </Button>
      </div>
    </div>
  );
};

export default StepOverview;
