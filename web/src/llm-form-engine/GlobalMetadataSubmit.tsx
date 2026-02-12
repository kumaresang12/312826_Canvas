/**
 * Global Metadata Submit Component
 *
 * Single CTA that submits all metadata form values together.
 * Renders after the last metadata block.
 */

import React, { useCallback, useEffect, useState } from 'react';

import { isFormValid, validateRequiredFields, type ValidationErrors } from './formValidation';
import type { FormWithId } from './types';
import { useMetadataFormStore } from './useMetadataFormStore';

interface GlobalMetadataSubmitProps {
  allForms: FormWithId[];
  onFormSubmit?: (responseText: string) => void;
  onValidationErrorsChange?: (errors: Record<string, ValidationErrors>) => void;
}

/**
 * Global Metadata Submit Component
 *
 * Renders a single CTA button that submits all form values from all metadata blocks.
 * Enforces required field validation before submission.
 */
export const GlobalMetadataSubmit: React.FC<GlobalMetadataSubmitProps> = ({
  allForms,
  onFormSubmit,
  onValidationErrorsChange,
}) => {
  const { getInstanceValues } = useMetadataFormStore();
  const [formErrors, setFormErrors] = useState<Record<string, ValidationErrors>>({});

  // Check if all forms are valid
  const areAllFormsValid = allForms.every((form) => {
    const instanceId = form.instanceId || form.formId;
    const instanceValues = getInstanceValues(instanceId);
    return isFormValid(form.fields, instanceValues, instanceId);
  });

  const handleCTAClick = useCallback(() => {
    // Validate all forms before submission
    const allErrors: Record<string, ValidationErrors> = {};
    let hasErrors = false;

    allForms.forEach((form) => {
      const instanceId = form.instanceId || form.formId;
      const instanceValues = getInstanceValues(instanceId);
      const errors = validateRequiredFields(form.fields, instanceValues, instanceId);

      if (Object.keys(errors).length > 0) {
        allErrors[instanceId] = errors;
        hasErrors = true;
      }
    });

    // If validation fails, set errors and stop submission
    if (hasErrors) {
      setFormErrors(allErrors);

      // Notify parent of validation errors
      if (onValidationErrorsChange) {
        onValidationErrorsChange(allErrors);
      }

      // Auto-scroll to first error field
      const firstErrorFieldId = Object.values(allErrors)[0]
        ? Object.keys(Object.values(allErrors)[0])[0]
        : null;
      if (firstErrorFieldId) {
        const errorElement = document.getElementById(firstErrorFieldId);
        if (errorElement) {
          errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          errorElement.focus();
        }
      }

      return; // 🚫 STOP submit
    }

    // Clear any previous errors
    setFormErrors({});
    if (onValidationErrorsChange) {
      onValidationErrorsChange({});
    }

    // Build plain text response in Integration Hub format
    const responseLines: string[] = [];

    // Collect values from each form instance (scoped by instanceId)
    allForms.forEach((form) => {
      const instanceId = form.instanceId || form.formId;
      const instanceValues = getInstanceValues(instanceId);

      // Build response for each field in this form instance
      form.fields.forEach((field) => {
        const value = instanceValues[field.id];

        if (value === undefined || value === null) {
          return;
        }

        // Handle file uploads
        if (Array.isArray(value) && value.length > 0 && value[0] instanceof File) {
          const files = value as File[];
          responseLines.push(`${field.id}: ${files.map((f) => f.name).join(', ')}`);
        }
        // Handle multi-select/checkbox arrays
        else if (Array.isArray(value) && value.length > 0) {
          const selected = value as string[];
          responseLines.push(`${field.id}: ${selected.join(', ')}`);
        }
        // Handle string values
        else if (typeof value === 'string' && value.trim()) {
          responseLines.push(`${field.id}: ${value}`);
        }
      });
    });

    const responseText = responseLines.join('\n');

    // Send form response directly to API (via onFormSubmit callback)
    // This will send it as a user message to the stream API without displaying in input box
    if (onFormSubmit && responseText.trim()) {
      onFormSubmit(responseText);
    }
  }, [allForms, getInstanceValues, onFormSubmit, onValidationErrorsChange]);

  // Clear errors when form values change
  useEffect(() => {
    if (Object.keys(formErrors).length > 0 && areAllFormsValid) {
      setFormErrors({});
      if (onValidationErrorsChange) {
        onValidationErrorsChange({});
      }
    }
  }, [areAllFormsValid, formErrors, onValidationErrorsChange]);

  return (
    <div className="mock-form-client__global-cta-wrapper">
      <button
        type="button"
        className="mock-form-client__cta"
        onClick={handleCTAClick}
        disabled={!areAllFormsValid}
      >
        Confirm client details to continue →
      </button>
    </div>
  );
};
