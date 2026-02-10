/**
 * Global Metadata Submit Component
 *
 * Single CTA that submits all metadata form values together.
 * Renders after the last metadata block.
 */

import React, { useCallback } from 'react';

import type { FormWithId } from './types';
import { useMetadataFormStore } from './useMetadataFormStore';

interface GlobalMetadataSubmitProps {
  allForms: FormWithId[];
  onFormSubmit?: (responseText: string) => void;
}

/**
 * Global Metadata Submit Component
 *
 * Renders a single CTA button that submits all form values from all metadata blocks.
 */
export const GlobalMetadataSubmit: React.FC<GlobalMetadataSubmitProps> = ({
  allForms,
  onFormSubmit,
}) => {
  const { getAllValues } = useMetadataFormStore();

  const handleCTAClick = useCallback(() => {
    // Get all values from global store
    const allValues = getAllValues();

    // Build plain text response in Integration Hub format
    const responseLines: string[] = [];

    // Collect all field IDs from all forms
    const allFieldIds = new Set<string>();
    allForms.forEach((form) => {
      form.fields.forEach((field) => {
        allFieldIds.add(field.id);
      });
    });

    // Build response for each field that has a value
    allFieldIds.forEach((fieldId) => {
      const value = allValues[fieldId];

      if (value === undefined || value === null) {
        return;
      }

      // Handle file uploads
      if (Array.isArray(value) && value.length > 0 && value[0] instanceof File) {
        const files = value as File[];
        responseLines.push(`${fieldId}: ${files.map((f) => f.name).join(', ')}`);
      }
      // Handle multi-select/checkbox arrays
      else if (Array.isArray(value) && value.length > 0) {
        const selected = value as string[];
        responseLines.push(`${fieldId}: ${selected.join(', ')}`);
      }
      // Handle string values
      else if (typeof value === 'string' && value.trim()) {
        responseLines.push(`${fieldId}: ${value}`);
      }
    });

    const responseText = responseLines.join('\n');

    // Send form response directly to API (via onFormSubmit callback)
    // This will send it as a user message to the stream API without displaying in input box
    if (onFormSubmit && responseText.trim()) {
      onFormSubmit(responseText);
    }
  }, [allForms, getAllValues, onFormSubmit]);

  return (
    <div className="mock-form-client__global-cta-wrapper">
      <div
        className="mock-form-client__cta"
        onClick={handleCTAClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCTAClick();
          }
        }}
      >
        Confirm client details to continue →
      </div>
    </div>
  );
};
