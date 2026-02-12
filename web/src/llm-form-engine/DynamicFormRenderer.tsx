/**
 * Dynamic Form Renderer Component
 *
 * Renders form matching Figma design exactly.
 * Single rounded grey card inside assistant message.
 */

import React, { useCallback, useMemo } from 'react';

import { validateRequiredFields, type ValidationErrors } from './formValidation';
import { useLLMForm } from './LLMFormContext';
import type { FormField } from './types';
import { useMetadataFormStore } from './useMetadataFormStore';

interface DynamicFormRendererProps {
  formId: string;
  onFormSubmit?: (responseText: string) => void;
  validationErrors?: ValidationErrors; // Optional validation errors from parent
}

/**
 * Dynamic Form Renderer
 * Renders forms based on metadata schema matching Figma design
 */
export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  formId,
  onFormSubmit: _onFormSubmit,
  validationErrors: externalErrors,
}) => {
  const { state } = useLLMForm();
  const { getInstanceValues, setFieldValue, resetInstance } = useMetadataFormStore();

  // Find the form matching this formId (check both activeForm and forms array)
  const form =
    state.activeForm?.formId === formId
      ? state.activeForm
      : state.forms.find((f) => f.formId === formId) || null;

  if (!form || form.type !== 'form') {
    return null;
  }

  // Get instance ID for form state scoping
  const instanceId = form.instanceId || formId;
  const formState = getInstanceValues(instanceId);

  // Compute validation errors for this form instance
  const computedErrors = useMemo(() => {
    return validateRequiredFields(form.fields, formState, instanceId);
  }, [form.fields, formState, instanceId]);

  // Use external errors if provided, otherwise use computed errors
  const validationErrors = externalErrors || computedErrors;

  // Reset form values when new instance is created (prevent auto-population)
  // Use ref to track previous instanceId and only reset when it changes
  const previousInstanceIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    // Only reset when instanceId changes (new form instance)
    if (previousInstanceIdRef.current !== instanceId) {
      previousInstanceIdRef.current = instanceId;
      // Initialize empty state for this new instance
      resetInstance(instanceId);
    }
  }, [instanceId, resetInstance]);

  const handleInputChange = useCallback(
    (fieldId: string, value: string) => {
      setFieldValue(instanceId, fieldId, value);
    },
    [setFieldValue, instanceId]
  );

  const handleSelectChange = useCallback(
    (fieldId: string, value: string) => {
      setFieldValue(instanceId, fieldId, value);
    },
    [setFieldValue, instanceId]
  );

  const handleCheckboxChange = useCallback(
    (fieldId: string, value: string, checked: boolean) => {
      const currentArray = (formState[fieldId] as string[]) || [];
      const newArray = checked ? [...currentArray, value] : currentArray.filter((v) => v !== value);
      setFieldValue(instanceId, fieldId, newArray);
    },
    [setFieldValue, instanceId, formState]
  );

  const handleFileChange = useCallback(
    (fieldId: string, files: FileList | null) => {
      if (!files) return;
      const fileArray = Array.from(files);
      setFieldValue(instanceId, fieldId, fileArray);
    },
    [setFieldValue, instanceId]
  );

  const renderField = (field: FormField) => {
    // Handle unsupported field types - render only label
    if (field.type === 'unsupported') {
      return (
        <div key={field.id} className="mock-form-client__field-label-only">
          <label className="mock-form-client__label">{field.label}</label>
        </div>
      );
    }

    // Get value from global store
    const fieldValue =
      formState[field.id] ??
      (field.type === 'multi-select' ||
      field.type === 'checkbox-group' ||
      field.type === 'file-upload'
        ? []
        : '');

    switch (field.type) {
      case 'input':
      case 'number':
      case 'email':
      case 'tel':
      case 'date':
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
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
                validationErrors[field.id] ? 'mock-form-client__input--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleInputChange(field.id, e.target.value)}
              placeholder={field.placeholder || ''}
              aria-label={field.label}
              required={field.required}
              aria-invalid={validationErrors[field.id] ? 'true' : 'false'}
              aria-describedby={validationErrors[field.id] ? `${field.id}-error` : undefined}
            />
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </div>
        );

      case 'select': {
        const selectOptions = Array.isArray(field.options)
          ? field.options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt))
          : [];
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
            </label>
            <select
              id={field.id}
              className={`mock-form-client__input ${
                validationErrors[field.id] ? 'mock-form-client__input--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleSelectChange(field.id, e.target.value)}
              aria-label={field.label}
              required={field.required}
              aria-invalid={validationErrors[field.id] ? 'true' : 'false'}
              aria-describedby={validationErrors[field.id] ? `${field.id}-error` : undefined}
            >
              <option value="">Select an option...</option>
              {selectOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </div>
        );
      }

      case 'file-upload': {
        const files = (fieldValue as File[]) || [];
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
            </label>
            <div className="mock-form-client__file-upload">
              <input
                id={field.id}
                type="file"
                className="mock-form-client__file-input"
                onChange={(e) => handleFileChange(field.id, e.target.files)}
                aria-label={field.label}
                multiple
                required={field.required}
              />
              <div className="mock-form-client__file-upload-box">
                {files.length > 0 ? (
                  <div className="mock-form-client__file-list">
                    {files.map((file, idx) => (
                      <span key={idx} className="mock-form-client__file-name">
                        {file.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="mock-form-client__file-placeholder">
                    Click to upload or drag and drop
                  </span>
                )}
              </div>
              {field.placeholder && (
                <div className="mock-form-client__helper-text">{field.placeholder}</div>
              )}
            </div>
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </div>
        );
      }

      case 'multi-select': {
        const multiSelectOptions = Array.isArray(field.options)
          ? field.options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt))
          : [];
        const selectedValues = (fieldValue as string[]) || [];
        return (
          <fieldset key={field.id} className="mock-form-client__fieldset">
            <legend className="mock-form-client__legend">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
            </legend>
            <div className="mock-form-client__checkbox-group">
              {multiSelectOptions.map((option) => {
                const optionValue = typeof option === 'string' ? option : option.value;
                const optionLabel = typeof option === 'string' ? option : option.label;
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
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </fieldset>
        );
      }

      case 'checkbox-group': {
        const checkboxOptions = Array.isArray(field.options)
          ? field.options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt))
          : [];
        const checkedValues = (fieldValue as string[]) || [];
        return (
          <fieldset key={field.id} className="mock-form-client__fieldset">
            <legend className="mock-form-client__legend">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
            </legend>
            <div className="mock-form-client__checkbox-group">
              {checkboxOptions.map((option) => {
                const optionValue = typeof option === 'string' ? option : option.value;
                const optionLabel = typeof option === 'string' ? option : option.label;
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
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </fieldset>
        );
      }

      case 'textarea':
        return (
          <div key={field.id} className="mock-form-client__field">
            <label htmlFor={field.id} className="mock-form-client__label">
              {field.label}
              {field.required && <span className="mock-form-client__required"> *</span>}
            </label>
            <textarea
              id={field.id}
              className={`mock-form-client__textarea ${
                validationErrors[field.id] ? 'mock-form-client__textarea--error' : ''
              }`}
              value={typeof fieldValue === 'string' ? fieldValue : ''}
              onChange={(e) => handleInputChange(field.id, e.target.value)}
              placeholder={field.placeholder || ''}
              aria-label={field.label}
              rows={4}
              required={field.required}
              aria-invalid={validationErrors[field.id] ? 'true' : 'false'}
              aria-describedby={validationErrors[field.id] ? `${field.id}-error` : undefined}
            />
            {validationErrors[field.id] && (
              <div id={`${field.id}-error`} className="mock-form-client__field-error" role="alert">
                {validationErrors[field.id]}
              </div>
            )}
          </div>
        );

      default:
        // This should never happen if parser is working correctly
        // But handle gracefully by rendering label only
        console.warn('[UI] Unknown field type encountered. Rendering label only.', field.type);
        return (
          <div key={field.id} className="mock-form-client__field-label-only">
            <label className="mock-form-client__label">{field.label}</label>
          </div>
        );
    }
  };

  // Render fields in order they appear in metadata
  // NO CTA - removed per-block CTA, using global CTA instead

  return <div className="mock-form-client">{form.fields.map(renderField)}</div>;
};
