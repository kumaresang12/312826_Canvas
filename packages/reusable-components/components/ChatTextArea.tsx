import React, { useEffect, useRef } from 'react';

import { IconButton } from './IconButton';
import TextArea from './TextArea';
import type { IconType } from 'react-icons';
import { MdAttachFile } from 'react-icons/md';

import { Dropdown, type DropdownOption } from './Dropdown';

export interface ChatTextAreaButton {
  icon: IconType;
  ariaLabel: string;
  onClick?: () => void;
  className?: string;
  /** When set, this custom element is rendered instead of IconButton. */
  render?: () => React.ReactNode;
}

export interface ChatTextAreaProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
  containerClassName?: string;
  expandedContainerClassName?: string;
  collapsedContainerClassName?: string;
  textareaClassName?: string;
  expandThreshold?: number;
  leftButtons?: ChatTextAreaButton[];
  rightButtons?: ChatTextAreaButton[];
  submitButton?: ChatTextAreaButton;
  buttonSize?: 'sm' | 'md' | 'lg';
  buttonVariant?: 'default' | 'filled' | 'outlined' | 'ghost' | 'minimal';
  buttonClassName?: string;
  expandedButtonsLayout?: 'row' | 'column';
  /** When true, always show stacked layout: placeholder/textarea first, controls on second line inside the box */
  stackedLayout?: boolean;
  /** When true, left/right buttons and dropdowns are disabled (visible but not clickable); send and textarea stay enabled */
  disableAuxiliaryControls?: boolean;
  /** Pill-style dropdowns shown after left buttons (e.g. Agent, Model). Use `render` to show a custom control (e.g. BrainModelMenu) instead of Dropdown. */
  leftDropdowns?: Array<{
    label?: string;
    value?: string;
    options?: DropdownOption[];
    onChange?: (value: string, option?: DropdownOption) => void;
    /** When true, truncates the dropdown to show only the selected value without the label */
    truncate?: boolean;
    /** Direction to render dropdown: 'below', 'above', or 'auto' (choose based on viewport space) */
    dropdownDirection?: 'above' | 'below' | 'auto';
    /** When set, this custom element is rendered instead of Dropdown (e.g. BrainModelMenu for Model). */
    render?: (props: { disabled: boolean }) => React.ReactNode;
  }>;
  /** Selected files for upload */
  selectedFiles?: File[];
  /** Callback to remove a file from the selected files */
  onRemoveFile?: (index: number) => void;
  /** When true, submit is allowed with files only (text OR files). Default false = text required */
  canSubmitWithFilesOnly?: boolean;
  /** Min height of the textarea in px (default 24). */
  textareaMinHeight?: number;
  /** Max height of the textarea in px; after this, vertical scroll appears (default 72). */
  textareaMaxHeight?: number;
}

const ChatTextArea = React.forwardRef<HTMLDivElement, ChatTextAreaProps>(
  (
    {
      value,
      onChange,
      onKeyDown,
      onSubmit,
      disabled = false,
      placeholder = 'Ask anything',
      textareaRef,
      containerClassName = '',
      expandedContainerClassName = 'rounded-xl px-spacing-md py-spacing-md pb-[10px]',
      collapsedContainerClassName = 'rounded-full px-spacing-md py-3',
      textareaClassName = 'text-body-md leading-[1.5]',
      expandThreshold = 60,
      leftButtons = [],
      rightButtons = [],
      submitButton,
      buttonSize = 'md',
      buttonVariant = 'outlined',
      buttonClassName = 'inline-flex items-center justify-center transition-all duration-200 outline-none focus:ring-2  rounded-full !h-8 !w-8 !min-h-8 !min-w-8 !bg-transparent border !border-border-light !text-text-secondary hover:!border-accent-teal hover:!text-accent-teal hover:!bg-transparent active:!bg-transparent [&_svg]:stroke-[var(--color-text-secondary)] [&_svg]:stroke-[1.25px]',
      expandedButtonsLayout = 'row',
      stackedLayout = false,
      disableAuxiliaryControls = false,
      leftDropdowns = [],
      selectedFiles = [],
      onRemoveFile,
      canSubmitWithFilesOnly = false,
      textareaMinHeight = 24,
      textareaMaxHeight = 72,
    },
    ref
  ) => {
    const auxiliaryDisabled = disabled || disableAuxiliaryControls;
    const isExpanded =
      stackedLayout || (value.trim() && (value.includes('\n') || value.length > expandThreshold));

    const containerRef = React.useRef<HTMLDivElement>(null);
    const effectiveRef = (ref as React.RefObject<HTMLDivElement>) || containerRef;

    // Internal ref for textarea if not provided
    const internalTextareaRef = useRef<HTMLTextAreaElement>(null);
    const localTextareaRef = textareaRef ?? internalTextareaRef;

    // Submit lock to prevent double submissions
    const isSubmittingRef = useRef(false);

    const canSubmit = value.trim() || (canSubmitWithFilesOnly && selectedFiles.length > 0);
    const submitButtonClassName = `${buttonClassName} ${submitButton?.className ?? ''} disabled:!opacity-50`.trim();

    // Internal submit handler with guards
    const handleSubmitInternal = () => {
      if (disabled) return;
      if (!canSubmit) return;
      if (isSubmittingRef.current) return;

      isSubmittingRef.current = true;
      onSubmit();

      // Reset lock after delay
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    };

    // Enhanced keyboard handler with Enter submit support
    const handleKeyDownInternal = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Call parent handler first
      onKeyDown?.(e);

      // Prevent submit during IME composition
      // Use type-safe check instead of casting
      if ('isComposing' in e.nativeEvent && e.nativeEvent.isComposing) return;

      // Handle Enter key submit
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmitInternal();
      }
    };

    // Focus restore when disabled state changes
    useEffect(() => {
      if (!disabled) {
        localTextareaRef?.current?.focus();
      }
    }, [disabled, localTextareaRef]);

    return (
      <div
        ref={effectiveRef}
        className={`border transition-[var(--transition-base)] ${
          isExpanded
            ? 'rounded-xl w-[600px] max-w-full border border-border-default bg-[var(--color-bg-white)]'
            : 'rounded-full border-border-light'
        } ${containerClassName}`}
      >
        <div
          className={`transition-[var(--transition-base)] ${
            isExpanded ? expandedContainerClassName : collapsedContainerClassName
          } ${isExpanded ? 'bg-[var(--color-bg-white)]' : 'bg-bg-elevated'}`}
        >
          {isExpanded ? (
            <>
              {/* Text Area Row */}
              <div className="w-full">
                <TextArea
                  ref={textareaRef}
                  placeholder={placeholder}
                  aria-label={placeholder}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={handleKeyDownInternal}
                  disabled={disabled}
                  rows={1}
                  autoResize
                  maxHeight={textareaMaxHeight}
                  minHeight={textareaMinHeight}
                  variant="minimal"
                  showContainer={false}
                  className={textareaClassName}
                />
              </div>
              {/* File Preview */}
              {selectedFiles.length > 0 && (
                <div className="flex flex-wrap gap-spacing-md mt-spacing-md">
                  {selectedFiles.map((file, i) => (
                    <div
                      key={`${file.name}-${i}`}
                      className="relative inline-flex items-center gap-spacing-sm px-spacing-md py-spacing-sm bg-bg-elevated border border-border-default rounded-xl"
                    >
                      <span className="text-lg">
                        <MdAttachFile />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <div className="text-body-sm font-medium truncate max-w-[180px]">
                          {file.name}
                        </div>
                        <div className="text-body-sm text-text-tertiary">
                          {file.type?.toUpperCase().split('/').pop() || 'File'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="absolute -top-2 -right-2 flex items-center justify-center w-5 h-5 bg-text-primary text-white rounded-full hover:bg-text-secondary transition-colors"
                        onClick={() => onRemoveFile?.(i)}
                        disabled={disabled}
                        aria-label={`Remove ${file.name}`}
                      >
                        <span className="text-xs leading-none">×</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Buttons Row */}
              <div
                className={`flex items-center justify-between mt-3 ${
                  expandedButtonsLayout === 'column' ? 'flex-col gap-spacing-md' : 'gap-spacing-md'
                }`}
              >
                {/* Left Buttons + Dropdowns */}
                <div className="flex items-center gap-spacing-sm">
                  {leftButtons.map((btn, i) => (
                    <IconButton
                      key={`left-btn-${i}`}
                      icon={btn.icon}
                      aria-label={btn.ariaLabel}
                      onClick={btn.onClick}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={`${buttonClassName} ${btn.className ?? ''}`.trim()}
                      disabled={auxiliaryDisabled}
                    />
                  ))}
                  {leftDropdowns.map((dd, i) =>
                    dd.render ? (
                      <React.Fragment key={`left-dd-${i}`}>
                        {dd.render({ disabled: auxiliaryDisabled })}
                      </React.Fragment>
                    ) : (
                      <Dropdown
                        key={`left-dd-${i}`}
                        size="sm"
                        options={dd.options ?? []}
                        value={dd.value ?? ''}
                        placeholder={dd.truncate ? '' : (dd.label ?? '')}
                        onChange={dd.onChange ?? (() => {})}
                        disabled={auxiliaryDisabled}
                        className={`w-auto ${dd.truncate ? 'max-w-[60px]' : ''}`}
                        dropdownDirection={dd.dropdownDirection}
                      />
                    )
                  )}
                </div>

                {/* Right Buttons & Submit */}
                <div className="flex items-center gap-spacing-sm">
                  {rightButtons.map((btn, i) =>
                    btn.render ? (
                      <React.Fragment key={`right-btn-${i}`}>
                        {btn.render()}
                      </React.Fragment>
                    ) : (
                      <IconButton
                        key={`right-btn-${i}`}
                        icon={btn.icon}
                        aria-label={btn.ariaLabel}
                        onClick={btn.onClick}
                        size={buttonSize}
                        variant={buttonVariant}
                        shape="circle"
                        className={`${buttonClassName} ${btn.className ?? ''}`.trim()}
                        disabled={auxiliaryDisabled}
                      />
                    )
                  )}

                  {submitButton && (
                    <IconButton
                      icon={submitButton.icon}
                      aria-label={submitButton.ariaLabel}
                      onClick={submitButton.onClick || handleSubmitInternal}
                      disabled={disabled || !canSubmit}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={submitButtonClassName}
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Single Row Layout */
            <div className="flex items-center gap-spacing-md sm:gap-spacing-lg">
              {/* Left Buttons + Dropdowns */}
              <div className="flex items-center gap-spacing-sm sm:gap-spacing-md">
                {leftButtons.map((btn, i) => (
                  <IconButton
                    key={`left-btn-${i}`}
                    icon={btn.icon}
                    aria-label={btn.ariaLabel}
                    onClick={btn.onClick}
                    size={buttonSize}
                    variant={buttonVariant}
                    shape="circle"
                    className={`${buttonClassName} ${btn.className ?? ''}`.trim()}
                    disabled={auxiliaryDisabled}
                  />
                ))}
                {leftDropdowns.map((dd, i) =>
                  dd.render ? (
                    <React.Fragment key={`left-dd-${i}`}>
                      {dd.render({ disabled: auxiliaryDisabled })}
                    </React.Fragment>
                  ) : (
                    <Dropdown
                      key={`left-dd-${i}`}
                      size="sm"
                      options={dd.options ?? []}
                      value={dd.value ?? ''}
                      placeholder={dd.truncate ? '' : (dd.label ?? '')}
                      onChange={dd.onChange ?? (() => {})}
                      disabled={auxiliaryDisabled}
                      className={`w-auto ${dd.truncate ? 'max-w-[60px]' : ''}`}
                      dropdownDirection={dd.dropdownDirection}
                    />
                  )
                )}
              </div>

              {/* Text Area */}
              <div className="flex-1 min-w-0">
                <TextArea
                  ref={textareaRef}
                  placeholder={placeholder}
                  aria-label={placeholder}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={handleKeyDownInternal}
                  disabled={disabled}
                  rows={1}
                  autoResize
                  maxHeight={textareaMaxHeight}
                  minHeight={textareaMinHeight}
                  variant="minimal"
                  showContainer={false}
                  className={textareaClassName}
                />
              </div>

              {/* Right Buttons & Submit */}
              <div className="flex items-center gap-spacing-sm sm:gap-spacing-md">
                {rightButtons.map((btn, i) =>
                  btn.render ? (
                    <React.Fragment key={`right-btn-${i}`}>
                      {btn.render()}
                    </React.Fragment>
                  ) : (
                    <IconButton
                      key={`right-btn-${i}`}
                      icon={btn.icon}
                      aria-label={btn.ariaLabel}
                      onClick={btn.onClick}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={`${buttonClassName} ${btn.className ?? ''}`.trim()}
                      disabled={auxiliaryDisabled}
                    />
                  )
                )}

                {submitButton && (
                  <IconButton
                    icon={submitButton.icon}
                    aria-label={submitButton.ariaLabel}
                    onClick={submitButton.onClick ?? handleSubmitInternal}
                    disabled={disabled || !canSubmit}
                    size={buttonSize}
                    variant={buttonVariant}
                    shape="circle"
                    className={submitButtonClassName}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

ChatTextArea.displayName = 'ChatTextArea';

export default ChatTextArea;
