import { IconButton, TextArea } from '@reinvention-ai/canvas-core';
import React from 'react';
import type { IconType } from 'react-icons';

export interface ChatTextAreaButton {
  icon: IconType;
  ariaLabel: string;
  onClick: () => void;
  className?: string;
}

export interface ChatTextAreaProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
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
      expandedContainerClassName = 'rounded-2xl px-5 sm:px-6 py-4',
      collapsedContainerClassName = 'rounded-full px-5 sm:px-6 py-3',
      textareaClassName = '!text-[15px] sm:!text-base leading-[1.5]',
      expandThreshold = 60,
      leftButtons = [],
      rightButtons = [],
      submitButton,
      buttonSize = 'md',
      buttonVariant = 'outlined',
      buttonClassName = '!h-8 !w-8 sm:!h-9 sm:!w-9 !border-border-light !text-text-caption hover:!border-accent-teal hover:!text-accent-teal',
      expandedButtonsLayout = 'row',
    },
    ref
  ) => {
    const isExpanded = value.trim() && (value.includes('\n') || value.length > expandThreshold);

    const containerRef = React.useRef<HTMLDivElement>(null);
    const effectiveRef = (ref as React.RefObject<HTMLDivElement>) || containerRef;

    return (
      <div
        ref={effectiveRef}
        className={`border border-border-light transition-all ${
          isExpanded ? 'rounded-2xl' : 'rounded-full'
        } ${containerClassName}`}
      >
        <div
          className={`bg-white transition-all ${
            isExpanded ? expandedContainerClassName : collapsedContainerClassName
          }`}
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
                  onKeyDown={onKeyDown}
                  disabled={disabled}
                  rows={1}
                  autoResize
                  maxHeight={72}
                  minHeight={24}
                  variant="minimal"
                  showContainer={false}
                  className={textareaClassName}
                />
              </div>

              {/* Buttons Row */}
              <div
                className={`flex items-center justify-between mt-3 ${
                  expandedButtonsLayout === 'column' ? 'flex-col gap-3' : 'gap-3'
                }`}
              >
                {/* Left Buttons */}
                <div className="flex items-center gap-2 sm:gap-3">
                  {leftButtons.map((btn, i) => (
                    <IconButton
                      key={`left-btn-${i}`}
                      icon={btn.icon}
                      aria-label={btn.ariaLabel}
                      onClick={btn.onClick}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={btn.className || buttonClassName}
                      disabled={disabled}
                    />
                  ))}
                </div>

                {/* Right Buttons & Submit */}
                <div className="flex items-center gap-2 sm:gap-3">
                  {rightButtons.map((btn, i) => (
                    <IconButton
                      key={`right-btn-${i}`}
                      icon={btn.icon}
                      aria-label={btn.ariaLabel}
                      onClick={btn.onClick}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={btn.className || buttonClassName}
                      disabled={disabled}
                    />
                  ))}

                  {submitButton && (
                    <IconButton
                      icon={submitButton.icon}
                      aria-label={submitButton.ariaLabel}
                      onClick={submitButton.onClick || onSubmit}
                      disabled={disabled || !value.trim()}
                      size={buttonSize}
                      variant={buttonVariant}
                      shape="circle"
                      className={`${buttonClassName} disabled:!opacity-50`}
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Single Row Layout */
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Left Buttons */}
              <div className="flex items-center gap-2 sm:gap-3">
                {leftButtons.map((btn, i) => (
                  <IconButton
                    key={`left-btn-${i}`}
                    icon={btn.icon}
                    aria-label={btn.ariaLabel}
                    onClick={btn.onClick}
                    size={buttonSize}
                    variant={buttonVariant}
                    shape="circle"
                    className={btn.className || buttonClassName}
                    disabled={disabled}
                  />
                ))}
              </div>

              {/* Text Area */}
              <div className="flex-1 min-w-0">
                <TextArea
                  ref={textareaRef}
                  placeholder={placeholder}
                  aria-label={placeholder}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={onKeyDown}
                  disabled={disabled}
                  rows={1}
                  autoResize
                  maxHeight={72}
                  minHeight={24}
                  variant="minimal"
                  showContainer={false}
                  className={textareaClassName}
                />
              </div>

              {/* Right Buttons & Submit */}
              <div className="flex items-center gap-2 sm:gap-3">
                {rightButtons.map((btn, i) => (
                  <IconButton
                    key={`right-btn-${i}`}
                    icon={btn.icon}
                    aria-label={btn.ariaLabel}
                    onClick={btn.onClick}
                    size={buttonSize}
                    variant={buttonVariant}
                    shape="circle"
                    className={btn.className || buttonClassName}
                    disabled={disabled}
                  />
                ))}

                {submitButton && (
                  <IconButton
                    icon={submitButton.icon}
                    aria-label={submitButton.ariaLabel}
                    onClick={submitButton.onClick || onSubmit}
                    disabled={disabled || !value.trim()}
                    size={buttonSize}
                    variant={buttonVariant}
                    shape="circle"
                    className={`${buttonClassName} disabled:!opacity-50`}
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
