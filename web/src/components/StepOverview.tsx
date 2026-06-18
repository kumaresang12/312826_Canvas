import {
  Dropdown,
  type DropdownOption,
  IconButton,
  Input,
  Typography,
} from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MdClose } from 'react-icons/md';
import { RiAttachment2 } from 'react-icons/ri';
import clockStopwatchIcon from '../icons/clock-stopwatch.svg';

import AppTooltip from './AppTooltip';

const STEP_TYPE_VALUES = [
  'task',
  'checkpoint',
  'action',
  'independent',
  'dependent',
  'parallel',
  'container',
  'sub-journey',
  'prerequisite',
  'decision',
  'review',
] as const;

const STEP_TYPE_I18N_KEYS: Record<(typeof STEP_TYPE_VALUES)[number], string> = {
  task: 'task',
  checkpoint: 'checkpoint',
  action: 'action',
  independent: 'independent',
  dependent: 'dependent',
  parallel: 'parallel',
  container: 'container',
  'sub-journey': 'subJourney',
  prerequisite: 'prerequisite',
  decision: 'decision',
  review: 'review',
};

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

function formatExecutionDateTime(value: string | null | undefined, naLabel: string): string {
  if (!value || typeof value !== 'string') {
    return naLabel;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return naLabel;
  }

  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

interface StepOverviewProps {
  formData: StepOverviewFormData;
  onFormChange: (data: StepOverviewFormData) => void;
  steps?: Step[];
  step?: { mapStepId?: string | null; order?: number } | null;
  stepExecutionStartedAt?: string | null;
}

const StepOverview: FC<StepOverviewProps> = ({
  formData,
  onFormChange,
  steps = [],
  step: _step,
  stepExecutionStartedAt,
}) => {
  const { t } = useTranslation('journey');
  const { t: tCommon } = useTranslation('common');
  const { stepName, description, stepType, selectedFile } = formData;
  const execution_mode = formData.execution_mode ?? 'agent';
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasNoExistingSteps = steps.length === 0;
  const stepTypeOptions: DropdownOption[] = useMemo(
    () =>
      STEP_TYPE_VALUES.map((value) => ({
        id: value,
        value,
        label: t(`stepOverview?.stepTypes?.${STEP_TYPE_I18N_KEYS[value]}`),
      })),
    [t],
  );

  const executionStartDisplay = useMemo(
    () => formatExecutionDateTime(stepExecutionStartedAt, tCommon('na')),
    [stepExecutionStartedAt, tCommon],
  );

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
        #step-overview-execution-date-time-label,
        #step-overview-document-label {
          font-size: var(--font-size-helper);
          line-height: var(--font-line-height-helper);
          font-weight: 500;
          color: var(--color-text-secondary);
        }
        #step-overview-type [role="combobox"] {
          font-size: var(--font-size-body-sm);
          line-height: var(--font-line-height-body-sm);
          font-weight: var(--font-weight-body-sm);
          color: var(--color-text-primary);
        }
        [role="listbox"][aria-labelledby="step-overview-type"] [role="option"] {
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
        #step-overview-type [role="combobox"][aria-expanded="true"] {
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
              <span id="step-overview-name-label">{t('stepOverview?.stepName')}</span>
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
              <span id="step-overview-execution-mode-label">{t('stepOverview?.executionMode')}</span>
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
                <span className="select-none">{t('stepOverview?.agent')}</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-text-primary font-medium">
                <input
                  type="radio"
                  name="execution-mode"
                  value="human"
                  checked={execution_mode === 'human'}
                  onChange={() => onFormChange({ ...formData, execution_mode: 'human' })}
                />
                <span className="select-none">{t('stepOverview?.human')}</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <label htmlFor="step-overview-description" className={fieldLabelClass}>
          <span id="step-overview-description-label">{t('stepOverview?.description')}</span>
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
            <span id="step-overview-type-label">{t('stepOverview?.stepType')}</span>
          </label>
          {hasNoExistingSteps ? (
            <div className="w-full h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-spacing-md py-spacing-sm bg-bg-white border border-border-default rounded-lg text-body-sm text-text-primary flex items-center">
              <span className="flex-1 truncate text-left">
                {stepType
                  ? stepTypeOptions.find((opt) => opt.value === stepType)?.label || stepType
                  : ''}
              </span>
            </div>
          ) : (
            <Dropdown
              id="step-overview-type"
              options={stepTypeOptions}
              value={stepType}
              placeholder=""
              onChange={handleStepTypeChange}
              className="[&>div>div]:bg-bg-white [&>div>div]:text-body-sm [&>div>div]:text-text-primary [&>div>div]:font-normal [&>div>div]:!focus:border-border-default [&>div>div]:!focus:ring-0 [&>div>div]:!focus:ring-offset-0 [&>div>div[aria-expanded='true']]:!ring-0 [&>div>div[aria-expanded='true']]:!border-border-default"
            />
          )}
        </div>
        <div className="flex flex-col flex-1">
          <label htmlFor="step-overview-execution-date-time" className={fieldLabelClass}>
            <span id="step-overview-execution-date-time-label">{t('stepOverview?.executionDateTime')}</span>
          </label>
          <div
            id="step-overview-execution-date-time"
            className="w-full h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-spacing-md py-spacing-sm bg-bg-white border border-border-default rounded-lg text-body-sm text-text-primary flex items-center gap-3"
          >
            <img src={clockStopwatchIcon} alt="" width={20} height={20} aria-hidden="true" />
            <span className="flex-1 truncate text-left">{executionStartDisplay}</span>
          </div>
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
          <span id="step-overview-document-label">{t('stepOverview?.document')}</span>
        </label>
        <input
          ref={fileInputRef}
          id="step-overview-file-input"
          type="file"
          className="hidden"
          accept={ACCEPT_PLACEHOLDER}
          onChange={handleFileSelect}
          aria-label={t('stepOverview?.uploadDocuments')}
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
          aria-label={t('stepOverview?.dragDropBrowse')}
        >
          <span className="text-center text-text-secondary">
            <Typography variant="body-sm" as="span" className="text-body-sm text-text-secondary">
              {t('stepOverview?.dragAndDrop')}{' '}
            </Typography>
            <Typography
              variant="body-sm"
              as="span"
              className="text-body-sm font-semibold text-text-accent"
            >
              {tCommon('actions?.browse')}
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
                aria-label={t('stepOverview?.removeFile', { fileName: selectedFile.name })}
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
