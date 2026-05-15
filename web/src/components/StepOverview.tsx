import {
  Dropdown,
  type DropdownOption,
  IconButton,
  Input,
  Typography,
} from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { RiAttachment2 } from 'react-icons/ri';

import AppTooltip from './AppTooltip';

const STEP_TYPE_OPTIONS: DropdownOption[] = [
  { id: 'task', label: 'Task', value: 'task' },
  { id: 'checkpoint', label: 'Checkpoint', value: 'checkpoint' },
  { id: 'action', label: 'Action', value: 'action' },
  { id: 'independent', label: 'Independent', value: 'independent' },
  { id: 'dependent', label: 'Dependent', value: 'dependent' },
  { id: 'parallel', label: 'Parallel', value: 'parallel' },
  { id: 'container', label: 'Container', value: 'container' },
  { id: 'sub-journey', label: 'Sub-Journey', value: 'sub-journey' },
  { id: 'prerequisite', label: 'Prerequisite', value: 'prerequisite' },
  { id: 'decision', label: 'Decision', value: 'decision' },
  { id: 'review', label: 'Review', value: 'review' },
];

const fieldLabelClass = 'mt-2 mb-[0.1rem] text-helper font-medium text-text-secondary text-left';
const inputLikeClass =
  'w-full min-h-[3rem] px-[0.875rem] py-[0.9375rem] rounded-lg border border-border-default bg-bg-white text-body-sm text-text-primary tracking-[-0.01em] placeholder:text-text-secondary focus:ring-0 focus:ring-offset-0 focus:outline-none focus:border-border-default transition-colors duration-150 disabled:bg-bg-muted disabled:cursor-not-allowed';

const ACCEPT_PLACEHOLDER =
  '.pdf,.doc,application/pdf,application/msword';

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
  execution_mode?: 'agent' | 'human';
  mappedStepId?: string;
  selectedFile: File | null;
}

export interface Step {
  id: string;
  name: string;
  order: number;
}

export const getInitialStepOverviewFormData = (): StepOverviewFormData => ({
  stepName: '',
  description: '',
  stepType: '',
  execution_mode: 'agent',
  mappedStepId: undefined,
  selectedFile: null,
});

export const isStepOverviewFormValid = (formData: StepOverviewFormData): boolean => {
  return formData.stepName.trim().length > 0;
};

interface StepOverviewProps {
  formData: StepOverviewFormData;
  onFormChange: (data: StepOverviewFormData) => void;
  steps?: Step[];
  step?: { mapStepId?: string | null; order?: number } | null;
}

const StepOverview: FC<StepOverviewProps> = ({ formData, onFormChange, steps = [], step }) => {
  const { stepName, description, stepType, mappedStepId, selectedFile } = formData;
  const execution_mode = formData.execution_mode ?? 'agent';
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasNoExistingSteps = steps.length === 0;
  const hasOneExistingStep = steps.length === 1;

  const currentStepOrder = step?.order ?? null;
  const isFirstStep = currentStepOrder === null || currentStepOrder <= 1;

  useEffect(() => {
    if (hasOneExistingStep && steps.length > 0 && !mappedStepId) {
      onFormChange({ ...formData, mappedStepId: steps[0].id });
    }
  }, [hasOneExistingStep, steps, mappedStepId, formData, onFormChange]);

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
    (value: string, _option: DropdownOption) => {
      onFormChange({ ...formData, stepType: value });
    },
    [formData, onFormChange]
  );

  const handleMappedStepChange = useCallback(
    (value: string, _option: DropdownOption) => {
      onFormChange({ ...formData, mappedStepId: value });
    },
    [formData, onFormChange]
  );

  const mapStepOptions: DropdownOption[] = useMemo(() => {
    // Eligible map steps are those with a defined numeric order less than the current step's order.
    // If current step order is unknown (null), treat as no eligible map steps.
    if (currentStepOrder === null) return [];

    return steps
      .filter((s) => typeof s.order === 'number' && s.order < currentStepOrder)
      .map((s) => ({
        id: s.id,
        label: `Step ${String(s.order).padStart(2, '0')}`,
        value: s.id,
      }));
  }, [steps, currentStepOrder]);

  // Check if there are any available map step options
  const hasAvailableMapSteps = mapStepOptions.length > 0;

  // Determine whether Map Step control should show NA (not eligible)
  const noMapStepId = isFirstStep || mapStepOptions.length === 0;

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
    <div className="flex flex-col gap-1 font-sans">
      <style>{`
        #step-overview-name-label,
        #step-overview-description-label,
        #step-overview-type-label,
        #step-overview-map-step-label,
        #step-overview-document-label {
          font-size: var(--font-size-helper);
          line-height: var(--font-line-height-helper);
          font-weight: 500;
          color: var(--color-text-secondary);
        }
        #step-overview-type [role="combobox"],
        #step-overview-map-step [role="combobox"] {
          font-size: var(--font-size-body-sm);
          line-height: var(--font-line-height-body-sm);
          font-weight: var(--font-weight-body-sm);
          color: var(--color-text-primary);
        }
        [role="listbox"][aria-labelledby="step-overview-type"] [role="option"],
        [role="listbox"][aria-labelledby="step-overview-map-step"] [role="option"] {
          font-size: var(--font-size-body-sm);
          line-height: var(--font-line-height-body-sm);
          font-weight: var(--font-weight-body-sm);
          color: var(--color-text-primary);
        }
        #step-overview-name:focus,
        #step-overview-name:focus-visible {
          border-color: var(--color-border-default);
          box-shadow: 0 0 0 1px var(--color-border-default);
          outline: 1px solid var(--color-border-default);
          outline-offset: 1px;
        }
        #step-overview-type [role="combobox"]:focus,
        #step-overview-type [role="combobox"]:focus-visible {
          border-color: var(--color-border-default);
          box-shadow: 0 0 0 1px var(--color-border-default);
          outline: 1px solid var(--color-border-default);
          outline-offset: 1px;
        }
        #step-overview-map-step [role="combobox"]:focus,
        #step-overview-map-step [role="combobox"]:focus-visible {
          border-color: var(--color-border-default);
          box-shadow: 0 0 0 1px var(--color-border-default);
          outline: 1px solid var(--color-border-default);
          outline-offset: 1px;
        }
        #step-overview-type [role="combobox"][aria-expanded="true"],
        #step-overview-map-step [role="combobox"][aria-expanded="true"] {
          border-color: var(--color-border-default);
        }
        /* Execution mode radios should use primary text color when checked */
        input[name="execution-mode"] {
          accent-color: var(--color-text-primary);
        }
      `}</style>
      <div className="flex flex-col">
        <div className="flex items-start gap-4">
          <div className="flex-1">
            <label htmlFor="step-overview-name" className={fieldLabelClass}>
              <span id="step-overview-name-label">Step Name</span>
            </label>
            <Input
              id="step-overview-name"
              type="text"
              value={stepName}
              onChange={handleStepNameChange}
              aria-required
              className="w-full h-10 rounded-md border border-border-default bg-bg-white text-body-sm text-text-primary"
            />
          </div>

          <div className="flex-1 pl-4">
            <label className={fieldLabelClass}>
              <span id="step-overview-execution-mode-label">Execution Mode</span>
            </label>
            <div className="flex items-center gap-4 mt-1">
              <label className="flex items-center gap-2 text-sm text-text-primary">
                <input
                  type="radio"
                  name="execution-mode"
                  value="agent"
                  checked={execution_mode === 'agent'}
                  onChange={() => onFormChange({ ...formData, execution_mode: 'agent' })}
                />
                <span className="select-none">Agent</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-text-primary font-medium">
                <input
                  type="radio"
                  name="execution-mode"
                  value="human"
                  checked={execution_mode === 'human'}
                  onChange={() => onFormChange({ ...formData, execution_mode: 'human' })}
                />
                <span className="select-none">Human</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <label htmlFor="step-overview-description" className={fieldLabelClass}>
          <span id="step-overview-description-label">Description</span>
        </label>
        <textarea
          id="step-overview-description"
          className={`${inputLikeClass} min-h-[5rem] resize-y`}
          value={description}
          onChange={handleDescriptionChange}
          rows={3}
        />
      </div>

      <div className="flex flex-row gap-4">
        <div className="flex flex-col flex-1">
          <label htmlFor="step-overview-type" className={fieldLabelClass}>
            <span id="step-overview-type-label">Step Type</span>
          </label>
          {hasNoExistingSteps ? (
            <div className="w-full h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-spacing-md py-spacing-sm bg-bg-white border border-border-default rounded-lg text-body-sm text-text-primary flex items-center">
              <span className="flex-1 truncate text-left">
                {stepType
                  ? STEP_TYPE_OPTIONS.find((opt) => opt.value === stepType)?.label || stepType
                  : ''}
              </span>
            </div>
          ) : (
            <Dropdown
              id="step-overview-type"
              options={STEP_TYPE_OPTIONS}
              value={stepType}
              placeholder=""
              onChange={handleStepTypeChange}
              className="[&>div>div]:bg-bg-white [&>div>div]:text-body-sm [&>div>div]:text-text-primary [&>div>div]:font-normal [&>div>div]:!focus:border-border-default [&>div>div]:!focus:ring-0 [&>div>div]:!focus:ring-offset-0 [&>div>div[aria-expanded='true']]:!ring-0 [&>div>div[aria-expanded='true']]:!border-border-default"
            />
          )}
        </div>
        <div className="flex flex-col flex-1">
          <label htmlFor="step-overview-map-step" className={fieldLabelClass}>
            <span id="step-overview-map-step-label">Map Step</span>
          </label>
          {noMapStepId || hasNoExistingSteps || !hasAvailableMapSteps ? (
            <div className="w-full h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-spacing-md py-spacing-sm bg-bg-white border border-border-default rounded-lg text-body-sm text-text-secondary flex items-center">
              <span className="flex-1 truncate text-left">NA</span>
            </div>
          ) : hasOneExistingStep ? (
            <Dropdown
              id="step-overview-map-step"
              options={mapStepOptions}
              value={mappedStepId || steps[0]?.id}
              placeholder=""
              disabled={true}
              onChange={handleMappedStepChange}
              className="[&>div>div]:bg-bg-white [&>div>div]:text-body-sm [&>div>div]:text-text-primary [&>div>div]:font-normal [&>div>div]:!focus:border-border-default [&>div>div]:!focus:ring-0 [&>div>div]:!focus:ring-offset-0 [&>div>div[aria-expanded='true']]:!ring-0 [&>div>div[aria-expanded='true']]:!border-border-default"
            />
          ) : (
            <Dropdown
              id="step-overview-map-step"
              options={mapStepOptions}
              value={mappedStepId || step?.mapStepId || undefined}
              placeholder=""
              onChange={handleMappedStepChange}
              className="[&>div>div]:bg-bg-white [&>div>div]:text-body-sm [&>div>div]:text-text-primary [&>div>div]:font-normal [&>div>div]:!focus:border-border-default [&>div>div]:!focus:ring-0 [&>div>div]:!focus:ring-offset-0 [&>div>div[aria-expanded='true']]:!ring-0 [&>div>div[aria-expanded='true']]:!border-border-default"
            />
          )}
        </div>
      </div>

      <div
        className="flex flex-col"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
      >
        <label className={fieldLabelClass}>
          <span id="step-overview-document-label">Document</span>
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
            flex flex-col items-center justify-center gap-2 rounded-lg border border-border-default bg-bg-white px-4 py-6 min-h-[4.5rem]
            transition-colors duration-150 cursor-pointer
            ${isDragOver ? 'border-border-focus bg-bg-hover-light' : ''}
            hover:bg-bg-hover-light
          `}
          aria-label="Drag and drop files or click to browse"
        >
          <span className="text-center text-text-secondary">
            <Typography variant="body-sm" as="span" className="text-body-sm text-text-secondary">
              Drag and Drop /{' '}
            </Typography>
            <Typography
              variant="body-sm"
              as="span"
              className="text-body-sm font-semibold text-text-accent"
            >
              Browse
            </Typography>
          </span>
        </div>

        {selectedFile && (
          <div className="mt-3 flex items-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-bg-muted/70 rounded-full border border-border-muted">
              <RiAttachment2 className="w-4 h-4 text-text-secondary flex-shrink-0" />
              <AppTooltip content={selectedFile.name} multiline>
                <Typography variant="body-sm" as="span">
                  {selectedFile.name}
                </Typography>
              </AppTooltip>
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
