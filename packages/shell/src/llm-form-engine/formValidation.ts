/**
 * Form Validation Utilities
 *
 * Validates required fields for LLM metadata forms.
 */

import type { FormField } from './types';

export interface ValidationErrors {
  [fieldId: string]: string;
}

/**
 * Validates required fields in a form
 * @param fields - Array of form fields to validate
 * @param values - Form values object (instanceId -> fieldId -> value)
 * @param instanceId - The form instance ID to validate
 * @returns Object with field IDs as keys and error messages as values
 */
export function validateRequiredFields(
  fields: FormField[],
  values: Record<string, string | string[] | File[]>,
  _instanceId: string
): ValidationErrors {
  const errors: ValidationErrors = {};

  fields.forEach((field) => {
    if (field.required) {
      const value = values[field.id];

      // Check if value is empty
      let isEmpty = false;

      if (value === undefined || value === null || value === '') {
        isEmpty = true;
      } else if (Array.isArray(value)) {
        // For arrays (multi-select, checkbox-group, file-upload)
        isEmpty = value.length === 0;
      } else if (field.type === 'number') {
        // For number fields, check if it's NaN or empty string
        const numValue = typeof value === 'string' ? parseFloat(value) : value;
        isEmpty = isNaN(numValue as number) || value === '';
      } else if (field.type === 'select') {
        // For select fields, empty string means no selection
        isEmpty = value === '' || value === undefined;
      } else if (typeof value === 'string') {
        // For string fields, check if trimmed value is empty
        isEmpty = value.trim() === '';
      }

      if (isEmpty) {
        errors[field.id] = `${field.label} is required`;
      }
    }
  });

  return errors;
}

/**
 * Checks if a form is valid (all required fields are filled)
 * @param fields - Array of form fields
 * @param values - Form values object
 * @param instanceId - The form instance ID to check
 * @returns true if form is valid, false otherwise
 */
export function isFormValid(
  fields: FormField[],
  values: Record<string, string | string[] | File[]>,
  instanceId: string
): boolean {
  const errors = validateRequiredFields(fields, values, instanceId);
  return Object.keys(errors).length === 0;
}
