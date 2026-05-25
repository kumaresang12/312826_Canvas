/**
 * Global Metadata Submit Component
 *
 * Single CTA that submits all metadata form values together.
 * Renders after the last metadata block.
 * Button only appears when form has values.
 */

import React, { useCallback, useEffect, useState } from 'react';

import { isFormValid, validateRequiredFields, type ValidationErrors } from './formValidation';
import type { FormWithId } from './types';
import { useMetadataFormStore } from './useMetadataFormStore';

interface GlobalMetadataSubmitProps {
  allForms: FormWithId[];
  onFormSubmit?: (responseText: string, freeTextContent: string) => void;
  onValidationErrorsChange?: (errors: Record<string, ValidationErrors>) => void;
  onIsSubmittedChange?: (isSubmitted: boolean) => void;
  isSubmitted?: boolean; // Controlled from parent if needed
}

/**
 * Global Metadata Submit Component
 *
 * Renders a single Continue button that submits all form values from all metadata blocks.
 * Button only appears when any form field has a value.
 * Enforces required field validation before submission.
 */
export const GlobalMetadataSubmit: React.FC<GlobalMetadataSubmitProps> = ({
  allForms,
  onFormSubmit,
  onValidationErrorsChange,
  onIsSubmittedChange,
  isSubmitted: externalIsSubmitted,
}) => {
  const { getInstanceValues } = useMetadataFormStore();
  const [formErrors, setFormErrors] = useState<Record<string, ValidationErrors>>({});
  const [internalIsSubmitted, setInternalIsSubmitted] = useState(false);

  // Use external isSubmitted if provided, otherwise use internal state
  const isSubmitted = externalIsSubmitted ?? internalIsSubmitted;

  // Check if all forms are valid (for button state, but don't show errors until submit)
  const areAllFormsValid = allForms.every((form) => {
    const instanceId = form.instanceId || form.formId;
    const instanceValues = getInstanceValues(instanceId);
    return isFormValid(form.fields, instanceValues, instanceId);
  });

  // Check if any form has values - button only shows when form has values
  // Calculated on every render to ensure reactivity with store updates
  const hasAnyFormValues = allForms.some((form) => {
    const instanceId = form.instanceId || form.formId;
    const instanceValues = getInstanceValues(instanceId);
    return Object.values(instanceValues).some((value) => {
      if (value === undefined || value === null) return false;
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === 'string') return value.trim().length > 0;
      return true;
    });
  });

  const handleCTAClick = useCallback(() => {
    // Set isSubmitted flag - this triggers error display
    const newIsSubmitted = true;
    if (externalIsSubmitted === undefined) {
      setInternalIsSubmitted(newIsSubmitted);
    }
    if (onIsSubmittedChange) {
      onIsSubmittedChange(newIsSubmitted);
    }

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

      // Notify parent of validation errors and submission state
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

    // Clear any previous errors on successful validation
    setFormErrors({});
    if (onValidationErrorsChange) {
      onValidationErrorsChange({});
    }

    // Build plain text response in Integration Hub format
    const responseLines: string[] = [];
    // Free-text lines only (text inputs typed by user, not checkbox/multi-select)
    const freeTextLines: string[] = [];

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
        // Handle multi-select/checkbox arrays (predefined options — not free text)
        else if (Array.isArray(value) && value.length > 0) {
          const selected = value as string[];
          responseLines.push(`${field.id}: ${selected.join(', ')}`);
        }
        // Handle string values — free text typed by the user
        else if (typeof value === 'string' && value.trim()) {
          responseLines.push(`${field.id}: ${value}`);
          freeTextLines.push(value.trim());
        }
      });
    });

    const responseText = responseLines.join('\n');
    const freeTextContent = freeTextLines.join('\n');

    // Send form response directly to API (via onFormSubmit callback)
    // This will send it as a user message to the stream API without displaying in input box
    if (onFormSubmit && responseText.trim()) {
      onFormSubmit(responseText, freeTextContent);
    }
  }, [allForms, getInstanceValues, onFormSubmit, onValidationErrorsChange]);

  // Clear errors when form values change (after submission)
  useEffect(() => {
    if (isSubmitted && Object.keys(formErrors).length > 0 && areAllFormsValid) {
      setFormErrors({});
      if (onValidationErrorsChange) {
        onValidationErrorsChange({});
      }
    }
  }, [areAllFormsValid, formErrors, isSubmitted, onValidationErrorsChange]);

  // Check if there are any errors to show summary
  // Count total errors across all forms
  const totalErrors = Object.values(formErrors).reduce(
    (sum, errors) => sum + Object.keys(errors).length,
    0
  );
  const hasErrors = totalErrors > 0 && isSubmitted;

  // Only render button when form has values
  if (!hasAnyFormValues) {
    return null;
  }

  return (
    <div className="mock-form-client__global-cta-wrapper">
      {hasErrors && (
        <div className="mock-form-client__validation-summary" role="alert">
          Please complete required fields to continue
        </div>
      )}
      <button type="button" className="mock-form-client__continue-btn" onClick={handleCTAClick}>
        Continue
      </button>
    </div>
  );
};
