/**
 * Dynamic Form Renderer Component
 *
 * Renders form matching Figma design exactly.
 * Single rounded grey card inside assistant message.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { API_BASE_URL } from '../api/session-api';
import { getAccessToken } from '../auth/authUtils';
import { usePostCustomMessage } from '../contexts/CustomMessageContext';
import { emitAssistantThinkingStart, emitAssistantThinkingStop } from '../events/chatEvents';

import { validateRequiredFields, type ValidationErrors } from './formValidation';
import { useLLMForm } from './LLMFormContext';
import type { FormField } from './types';
import { useMetadataFormStore } from './useMetadataFormStore';

interface DynamicFormRendererProps {
  formId: string;
  messageId?: string;
  onFormSubmit?: (responseText: string) => void;
  /** For Generate PPT Yes: add user message to chat without calling stream API */
  onAddUserMessageOnly?: (text: string) => void;
  validationErrors?: ValidationErrors; // Optional validation errors from parent
  isSubmitted?: boolean; // Whether form has been submitted (triggers error border display)
  onConversationTitleDetected?: (title: string) => void; // Callback when ConversationTitle field is detected with its value
  projectId?: string;
  chatSessionId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  /** Tool lock: activate when GeneratePPT field renders */
  onActivateGeneratePPTLock?: (messageId: string) => void;
  /** Tool lock: release when GeneratePPT button is clicked */
  onReleaseToolLock?: () => void;
}

/**
 * Dynamic Form Renderer
 * Renders forms based on metadata schema matching Figma design
 */
export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  formId,
  messageId,
  onFormSubmit: _onFormSubmit,
  onAddUserMessageOnly,
  validationErrors: externalErrors,
  isSubmitted = false,
  onConversationTitleDetected,
  projectId,
  chatSessionId,
  onAppendPPTArtifact,
  onGeneratePPTFailed,
  onActivateGeneratePPTLock,
  onReleaseToolLock,
}) => {
  const { state } = useLLMForm();
  const { getInstanceValues, setFieldValue } = useMetadataFormStore();
  const postCustomMessage = usePostCustomMessage();

  // Find the form matching this formId (check both activeForm and forms array)
  const form =
    state.activeForm?.formId === formId
      ? state.activeForm
      : state.forms.find((f) => f.formId === formId) || null;

  if (!form || form.type !== 'form') {
    return null;
  }

  // From metadata: pick the field with name ConversationTitle (id from <field name="ConversationTitle" ...>) and use its value for doc tab title
  const conversationTitleField = useMemo(() => {
    const field = form.fields.find((f) => f.id === 'ConversationTitle');
    return field || null;
  }, [form.fields]);

  // Track if we've already notified about ConversationTitle
  const hasNotifiedRef = useRef(false);
  // Tool lock: activate when GeneratePPT field renders (ONCE per form mount)
  const hasActivatedToolLockRef = useRef(false);
  const hasGeneratePPTField = form.fields.some((f) => f.id === 'GeneratePPT');
  useEffect(() => {
    if (
      hasGeneratePPTField &&
      messageId &&
      onActivateGeneratePPTLock &&
      !hasActivatedToolLockRef.current
    ) {
      hasActivatedToolLockRef.current = true;
      onActivateGeneratePPTLock(messageId);
    }
  }, [hasGeneratePPTField, messageId, onActivateGeneratePPTLock]);

  // Get instance ID for form state scoping
  const instanceId = form.instanceId || formId;
  const formState = getInstanceValues(instanceId);

  // Extract title value: prefer store (user/stream-set value), then form schema (e.g. HIDDEN field value from stream).
  // Store is only populated for hidden fields by the init effect; stream may send ConversationTitle with value in schema.
  const titleValue = conversationTitleField
    ? ((formState[conversationTitleField.id] as string | undefined) ??
      (conversationTitleField.value as string | undefined))
    : undefined;
  const titleValueStr =
    typeof titleValue === 'string' && titleValue.trim().length > 0 ? titleValue.trim() : null;

  // When form schema has ConversationTitle with a value (e.g. from stream), ensure it's in the store so it persists and is used everywhere.
  useEffect(() => {
    if (!conversationTitleField?.value?.trim() || !instanceId) return;
    setFieldValue(instanceId, conversationTitleField.id, conversationTitleField.value.trim());
  }, [conversationTitleField?.id, conversationTitleField?.value, instanceId, setFieldValue]);

  // Notify parent when ConversationTitle value is available (once)
  useEffect(() => {
    if (!conversationTitleField || !onConversationTitleDetected || titleValueStr === null) return;
    if (hasNotifiedRef.current) return;

    hasNotifiedRef.current = true;
    onConversationTitleDetected(titleValueStr);
  }, [conversationTitleField, titleValueStr, onConversationTitleDetected]);

  // Compute validation errors for this form instance
  const computedErrors = useMemo(() => {
    return validateRequiredFields(form.fields, formState, instanceId);
  }, [form.fields, formState, instanceId]);

  // Use external errors if provided, otherwise use computed errors
  const allErrors = externalErrors || computedErrors;

  // Helper to check if field should show error border (no text, just visual indicator)
  const shouldShowErrorBorder = useCallback(
    (fieldId: string): boolean => {
      const hasError = !!allErrors[fieldId];
      // Show red border only if: field has error AND form is submitted
      // After submit, live validation will remove borders as user corrects
      return hasError && isSubmitted;
    },
    [allErrors, isSubmitted]
  );

  // Note: We don't initialize or reset instance values here
  // The store auto-initializes instances on first setFieldValue call
  // This prevents wiping existing values when component remounts (e.g., navigation/virtualization)

  const handleInputChange = useCallback(
    (fieldId: string, value: string) => {
      setFieldValue(instanceId, fieldId, value);
      // After form is submitted, live validation will automatically update
      // Red borders will disappear as user corrects fields (via shouldShowErrorBorder)
    },
    [setFieldValue, instanceId]
  );

  const handleSelectChange = useCallback(
    (fieldId: string, value: string) => {
      setFieldValue(instanceId, fieldId, value);
      // After form is submitted, live validation will automatically update
      // Red borders will disappear as user corrects fields (via shouldShowErrorBorder)
    },
    [setFieldValue, instanceId]
  );

  const handleCheckboxChange = useCallback(
    (fieldId: string, value: string, checked: boolean) => {
      const currentArray = (formState[fieldId] as string[]) || [];
      const newArray = checked ? [...currentArray, value] : currentArray.filter((v) => v !== value);
      setFieldValue(instanceId, fieldId, newArray);
      // After form is submitted, live validation will automatically update
      // Red borders will disappear as user corrects fields (via shouldShowErrorBorder)
    },
    [setFieldValue, instanceId, formState]
  );

  const handleFileChange = useCallback(
    (fieldId: string, files: FileList | null) => {
      if (!files) return;
      const fileArray = Array.from(files);
      setFieldValue(instanceId, fieldId, fileArray);
      // After form is submitted, live validation will automatically update
      // Red borders will disappear as user corrects fields (via shouldShowErrorBorder)
    },
    [setFieldValue, instanceId]
  );

  // Set values for hidden fields (no UI); run once when form/instanceId is available
  useEffect(() => {
    form.fields.forEach((f) => {
      if (f.type === 'hidden') {
        setFieldValue(instanceId, f.id, f.value ?? '');
      }
    });
  }, [form.fields, instanceId, setFieldValue]);

  // When form has only hidden fields (e.g. ConversationTitle only), render nothing in chat — no card/div
  const visibleFields = form.fields.filter((f) => f.type !== 'hidden');
  if (visibleFields.length === 0) {
    return null;
  }

  const toSafeText = (value: unknown, fallback = ''): string => {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (value && typeof value === 'object') {
      const candidate = value as { label?: unknown; value?: unknown; name?: unknown; title?: unknown };
      if (typeof candidate.label === 'string') return candidate.label;
      if (typeof candidate.value === 'string') return candidate.value;
      if (typeof candidate.name === 'string') return candidate.name;
      if (typeof candidate.title === 'string') return candidate.title;
    }
    return fallback;
  };

  const normalizeOption = (option: unknown): { value: string; label: string } => {
    if (typeof option === 'string') {
      return { value: option, label: option };
    }
    const opt = option as { value?: unknown; label?: unknown; id?: unknown; name?: unknown };
    const value = toSafeText(opt?.value, toSafeText(opt?.id, ''));
    const label = toSafeText(opt?.label, toSafeText(opt?.name, value));
    return { value, label };
  };

  const renderField = (field: FormField) => {
    const fieldLabel = toSafeText(field.label, field.id);
    const fieldPlaceholder = toSafeText(field.placeholder, '');
    // Handle unsupported field types - render only label
    if (field.type === 'unsupported') {
      return (
        <div key={field.id} className="mock-form-client__field-label-only">
          <label className="mock-form-client__label">{fieldLabel}</label>
        </div>
      );
    }

    // Coerce required to boolean (can be string "true" from XML/JSON)
    const isRequired = field.required === true || String(field.required) === 'true';

    // Get value from global store
    const fieldValue =
      formState[field.id] ??
      (field.type === 'multi-select' ||
      field.type === 'checkbox-group' ||
      field.type === 'file-upload'
        ? []
        : '');

    switch (field.type) {
      case 'hidden':
        return null;

      case 'button-group': {
        const options = (field.options || []).map(normalizeOption);
        const selectedValue = formState[field.id];
        const isGeneratePPT = field.id === 'GeneratePPT';

        const handleSelect = (optionValue: string) => {
          setFieldValue(instanceId, field.id, optionValue);
        };

        const handleGeneratePPTClick = async (optionValue: string, optionLabel: string) => {
          handleSelect(optionValue);
          // Call custom API so choice is stored in conversation history (addToChat: false to avoid double-add when we show user message below for Yes)
          const messageText = (
            optionLabel || (optionValue === 'yes' ? 'Yes, Generate PPT' : 'No')
          ).trim();
          if (messageText) void postCustomMessage(messageText, { addToChat: false });

          if (optionValue !== 'yes' || !chatSessionId || !onAppendPPTArtifact) {
            onReleaseToolLock?.();
            return;
          }

          // Display as user message in chat (no stream API for this generate-ppt flow)
          onAddUserMessageOnly?.('Yes, Generate PPT');

          // Immediately release tool lock
          onReleaseToolLock?.();

          // 3) Then: trigger tools API directly (no stream)
          const token = getAccessToken();
          if (!token) {
            onGeneratePPTFailed?.();
            return;
          }
          emitAssistantThinkingStart(chatSessionId);
          try {
            const params = new URLSearchParams();
            params.set('tool_name', 'generate-ppt');
            params.set('chat_id', chatSessionId);
            if (projectId) params.set('project_id', projectId);
            const url = `${API_BASE_URL}/v1/tools/invoke?${params.toString()}`;
            const response = await fetch(url, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!response.ok) {
              onGeneratePPTFailed?.();
              return;
            }
            const data = (await response.json()) as {
              presigned_url?: string;
              presignedUrl?: string;
              key?: string;
              tools_response?: { key?: string };
            };
            const presignedUrl = data?.presigned_url ?? data?.presignedUrl;
            const key = data?.key ?? data?.tools_response?.key;
            if (presignedUrl) {
              onAppendPPTArtifact(presignedUrl, key);
            } else {
              onGeneratePPTFailed?.();
            }
          } catch {
            onGeneratePPTFailed?.();
          } finally {
            emitAssistantThinkingStop(chatSessionId);
          }
        };

        return (
          <fieldset key={field.id} className="mock-form-client__fieldset">
            <legend className="mock-form-client__legend">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </legend>
            <div className="button-group">
              {options.map((opt) => {
                const isActive = selectedValue === opt.value;
                return (
                  <button
                    type="button"
                    key={opt.value}
                    className={`button-group__option ${isActive ? 'active' : ''}`}
                    onClick={() =>
                      isGeneratePPT
                        ? handleGeneratePPTClick(opt.value, opt.label || opt.value)
                        : handleSelect(opt.value)
                    }
                  >
                    <div className="button-group__title">{opt.label}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      }

      case 'input':
      case 'number':
      case 'email':
      case 'tel':
      case 'date':
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </label>
            <input
              id={field.id}
              type={
                field.type === 'number'
                  ? 'number'
                  : field.type === 'email'
                    ? 'email'
                    : field.type === 'tel'
                      ? 'tel'
                      : field.type === 'date'
                        ? 'date'
                        : 'text'
              }
              className={`mock-form-client__input ${
                shouldShowErrorBorder(field.id) ? 'mock-form-client__input--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleInputChange(field.id, e.target.value)}
              placeholder={fieldPlaceholder}
              aria-label={fieldLabel}
              required={isRequired}
              aria-invalid={shouldShowErrorBorder(field.id) ? 'true' : 'false'}
            />
          </div>
        );

      case 'select': {
        const selectOptions = Array.isArray(field.options)
          ? field.options.map(normalizeOption)
          : [];
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </label>
            <select
              id={field.id}
              className={`mock-form-client__input ${
                shouldShowErrorBorder(field.id) ? 'mock-form-client__input--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleSelectChange(field.id, e.target.value)}
              aria-label={fieldLabel}
              required={isRequired}
              aria-invalid={shouldShowErrorBorder(field.id) ? 'true' : 'false'}
            >
              <option value="">Select an option...</option>
              {selectOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case 'file-upload': {
        // Custom upload card component for FILE_UPLOAD fields
        const FileUploadField: React.FC<{ field: FormField }> = ({ field }) => {
          const fileInputRef = useRef<HTMLInputElement>(null);
          const files = (fieldValue as File[]) || [];
          const [selectedFiles, setSelectedFiles] = useState<File[]>(files);

          // Sync with form state when fieldValue changes externally
          useEffect(() => {
            if (Array.isArray(fieldValue)) {
              setSelectedFiles(fieldValue as File[]);
            }
          }, [fieldValue]);

          const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
            if (!e.target.files) return;
            const filesArray = Array.from(e.target.files);
            setSelectedFiles(filesArray);
            // Update form state
            handleFileChange(field.id, e.target.files);
          };

          const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            const droppedFiles = Array.from(e.dataTransfer.files);
            setSelectedFiles(droppedFiles);
            // Create a FileList-like object for handleFileChange
            const dataTransfer = new DataTransfer();
            droppedFiles.forEach((file) => dataTransfer.items.add(file));
            handleFileChange(field.id, dataTransfer.files);
          };

          const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
          };

          const removeFile = (fileName: string) => {
            const updatedFiles = selectedFiles.filter((f) => f.name !== fileName);
            setSelectedFiles(updatedFiles);
            // Update form state with remaining files
            const dataTransfer = new DataTransfer();
            updatedFiles.forEach((file) => dataTransfer.items.add(file));
            handleFileChange(field.id, dataTransfer.files);
          };

          return (
            <div key={field.id} className="mock-form-client__field">
              <label htmlFor={field.id} className="mock-form-client__label">
                {fieldLabel}
                {isRequired && <span className="mock-form-client__required"> *</span>}
              </label>
              <div
                className={`upload-card ${shouldShowErrorBorder(field.id) ? 'upload-card--error' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                aria-label={fieldLabel}
              >
                <div className="upload-icon">📎</div>
                <div className="upload-title">{fieldLabel}</div>
                <div className="upload-subtext">Drag & drop or click to browse</div>
                <div className="upload-formats">PDF • DOC • PNG • ZIP</div>
              </div>
              <input
                id={field.id}
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                onChange={handleFileSelect}
                aria-label={fieldLabel}
                required={isRequired}
              />
              {selectedFiles.length > 0 && (
                <div className="upload-files">
                  {selectedFiles.map((file) => (
                    <div className="upload-file-row" key={file.name}>
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(file.name);
                        }}
                        className="upload-file-remove"
                        aria-label={`Remove ${file.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {field.placeholder && (
                <div className="mock-form-client__helper-text">{fieldPlaceholder}</div>
              )}
            </div>
          );
        };

        return <FileUploadField field={field} />;
      }

      case 'multi-select': {
        const multiSelectOptions = Array.isArray(field.options)
          ? field.options.map(normalizeOption)
          : [];
        const selectedValues = (fieldValue as string[]) || [];
        return (
          <fieldset key={field.id} className="mock-form-client__fieldset">
            <legend className="mock-form-client__legend">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </legend>
            <div className="mock-form-client__checkbox-group">
              {multiSelectOptions.map((option) => {
                const optionValue = option.value;
                const optionLabel = option.label || option.value;
                const isChecked = selectedValues.includes(optionValue);
                return (
                  <label key={optionValue} className="mock-form-client__checkbox-label">
                    <input
                      type="checkbox"
                      className="mock-form-client__checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        handleCheckboxChange(field.id, optionValue, e.target.checked)
                      }
                      aria-label={optionLabel}
                    />
                    <span className="mock-form-client__checkbox-text">{optionLabel}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      }

      case 'checkbox-group': {
        const checkboxOptions = Array.isArray(field.options)
          ? field.options.map(normalizeOption)
          : [];
        const checkedValues = (fieldValue as string[]) || [];
        return (
          <fieldset key={field.id} className="mock-form-client__fieldset">
            <legend className="mock-form-client__legend">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </legend>
            <div className="mock-form-client__checkbox-group">
              {checkboxOptions.map((option) => {
                const optionValue = option.value;
                const optionLabel = option.label || option.value;
                const isChecked = checkedValues.includes(optionValue);
                return (
                  <label key={optionValue} className="mock-form-client__checkbox-label">
                    <input
                      type="checkbox"
                      className="mock-form-client__checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        handleCheckboxChange(field.id, optionValue, e.target.checked)
                      }
                      aria-label={optionLabel}
                    />
                    <span className="mock-form-client__checkbox-text">{optionLabel}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      }

      case 'textarea':
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {fieldLabel}
              {isRequired && <span className="mock-form-client__required"> *</span>}
            </label>
            <textarea
              id={field.id}
              className={`mock-form-client__textarea ${
                shouldShowErrorBorder(field.id) ? 'mock-form-client__textarea--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleInputChange(field.id, e.target.value)}
              placeholder={fieldPlaceholder}
              aria-label={fieldLabel}
              rows={4}
              required={isRequired}
              aria-invalid={shouldShowErrorBorder(field.id) ? 'true' : 'false'}
            />
          </div>
        );

      default:
        // This should never happen if parser is working correctly
        // But handle gracefully by rendering label only
        console.warn('[UI] Unknown field type encountered. Rendering label only.', field.type);
        return (
          <div key={field.id} className="mock-form-client__field-label-only">
            <label className="mock-form-client__label">{fieldLabel}</label>
          </div>
        );
    }
  };

  return (
    <>
      <div className="mock-form-client">{visibleFields.map(renderField)}</div>
    </>
  );
};
