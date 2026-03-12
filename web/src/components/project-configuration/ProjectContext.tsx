import { IconButton, Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { RiAttachment2 } from 'react-icons/ri';

import chevronDownIcon from '../../icons/chevron-down.svg';
import { validateFiles } from '../../utils/validation';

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

export interface ProjectContextData {
  servicesInScope: string;
  client: string;
  industry: string;
  attachments?: File[];
}

interface ProjectContextProps {
  data?: ProjectContextData;
  onChange?: (data: Partial<ProjectContextData>) => void;
}

const ProjectContext: FC<ProjectContextProps> = ({
  data = {
    servicesInScope: 'Service 1, Service 2, Service 3, +2',
    client: 'Blue Wave',
    industry: 'Industry1, Industry 2, Industry 3, +5',
  },
  onChange,
}) => {
  const servicesInScope = data.servicesInScope;
  const client = data.client;
  const industry = data.industry;
  const [uploadedFiles, setUploadedFiles] = useState<File[]>(data.attachments || []);
  const [uploadError, setUploadError] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync with data prop when it changes externally
  useEffect(() => {
    if (data.attachments) {
      setUploadedFiles(data.attachments);
    }
  }, [data.attachments]);

  const handleFileSelection = useCallback(
    (files: File[]) => {
      setUploadError('');
      const validation = validateFiles(uploadedFiles, files);

      if (!validation.valid) {
        setUploadError(validation.errors.join(' '));
        return;
      }

      const newFiles = [...uploadedFiles, ...files];
      setUploadedFiles(newFiles);
      onChange?.({ attachments: newFiles });
    },
    [uploadedFiles, onChange]
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      if (files.length > 0) {
        handleFileSelection(files);
      }
      e.target.value = '';
    },
    [handleFileSelection]
  );

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const files = getFilesFromDataTransfer(e.dataTransfer);
      if (files.length > 0) {
        handleFileSelection(files);
      }
    },
    [handleFileSelection]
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
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragOver(true);
    }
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

  const handleRemoveFile = useCallback(
    (index: number) => {
      const newFiles = uploadedFiles.filter((_, i) => i !== index);
      setUploadedFiles(newFiles);
      setUploadError('');
      onChange?.({ attachments: newFiles });
    },
    [uploadedFiles, onChange]
  );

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
    <div className="flex flex-col gap-6 w-full">
      {/* Row 1: Services in Scope & Client */}
      <div className="flex gap-6">
        {/* Services in Scope */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Services in Scope
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{servicesInScope}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>

        {/* Client */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Client
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{client}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>
      </div>

      {/* Row 2: Industry */}
      <div className="flex flex-col">
        <label className="text-xs text-text-secondary font-normal font-sans leading-6">
          Industry
        </label>
        <button
          type="button"
          className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
        >
          <span className="flex-1 truncate text-text-primary">{industry}</span>
          <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
        </button>
      </div>

      {/* Row 3: Add attachments */}
      <div
        className="flex flex-col"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
      >
        <label className="text-xs text-text-secondary font-normal font-sans leading-6">
          Add attachments
        </label>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.ppt,.pptx,.xls,.xlsx"
          className="hidden"
          onChange={handleFileInputChange}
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
            flex flex-col items-center justify-center gap-2 rounded-lg border border-border-default bg-[var(--color-bg-white)] px-2 py-2 min-h-[2rem] w-[795px]
            transition-colors duration-150 cursor-pointer
            ${isDragOver ? 'border-border-focus bg-bg-hover-light' : ''}
            hover:bg-bg-hover-light
            ${uploadError ? 'border-red-400' : ''}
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

        {uploadedFiles.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {uploadedFiles.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-bg-muted/70 rounded-full border border-border-muted"
              >
                <RiAttachment2 className="w-4 h-4 text-text-secondary flex-shrink-0" />
                <Typography variant="body-sm" as="span" title={file.name}>
                  {file.name}
                </Typography>
                <IconButton
                  icon={MdClose}
                  aria-label={`Remove ${file.name}`}
                  size="xs"
                  variant="minimal"
                  shape="rounded"
                  className="ml-1 text-text-secondary hover:bg-bg-hover-light"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveFile(index);
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {uploadError && <span className="text-xs text-red-500 mt-1">{uploadError}</span>}
      </div>
    </div>
  );
};

export default ProjectContext;
