/**
 * LLM Form Context
 *
 * Isolated state management for form metadata and submissions.
 * Completely separate from chat store/redux.
 */

import React, { createContext, useCallback, useContext, useState } from 'react';

import type { FormMetadata, FormSubmission, FormWithId, MockFormState } from './types';

interface LLMFormContextValue {
  state: MockFormState;
  setActiveForm: (form: (FormMetadata & { formId?: string }) | null) => void;
  addForm: (form: FormWithId) => void; // Add form to array (for multiple forms)
  getFormsForMessage: (messageId: string) => FormWithId[]; // Get all forms for a message
  incrementMetadataBlockCount: (messageId: string) => void; // Track metadata block count
  getMetadataBlockCount: (messageId: string) => number; // Get count for a message
  updateFormValue: (fieldId: string, value: unknown) => void;
  submitForm: () => Promise<void>;
  clearForm: () => void;
  resetSubmission: () => void;
}

const LLMFormContext = createContext<LLMFormContextValue | undefined>(undefined);

interface LLMFormProviderProps {
  children: React.ReactNode;
}

export const LLMFormProvider: React.FC<LLMFormProviderProps> = ({ children }) => {
  const [state, setState] = useState<MockFormState>({
    activeForm: null,
    forms: [], // Array to store all forms
    metadataBlockCount: {}, // Track metadata block count per message
    formValues: {},
    isSubmitting: false,
    submissionResult: null,
  });

  // Store formId mapping for compatibility (kept for future use)
  const _formIdMapRef = React.useRef<Map<string | null, string>>(new Map());

  // Listen for metadata detected events from stream handler
  React.useEffect(() => {
    const handleMetadataDetected = (
      event: CustomEvent<{ messageId: string; metadata: FormMetadata[] }>
    ) => {
      const { messageId, metadata } = event.detail;

      metadata.forEach((meta, index) => {
        // Use stable instanceId from parser (based on content hash)
        // If parser didn't generate one, create fallback (shouldn't happen with new parser)
        const instanceId = meta.instanceId || `form_${messageId}_${index}`;
        const formId = `form-${messageId}-${instanceId}`;

        const formWithId: FormWithId = {
          ...meta,
          formId,
          instanceId,
          messageId,
        };

        // Add form (deduplication happens in addForm by instanceId)
        addForm(formWithId);
        // Only increment count if form was actually added (not duplicate)
        // Note: addForm now handles deduplication, so we increment for all attempts
        // The deduplication prevents duplicate rendering, but we still track metadata detection
        incrementMetadataBlockCount(messageId);
      });
    };

    window.addEventListener('metadata-detected', handleMetadataDetected as EventListener);

    return () => {
      window.removeEventListener('metadata-detected', handleMetadataDetected as EventListener);
    };
  }, []); // Empty deps - functions are stable

  const setActiveForm = useCallback((form: FormMetadata | null) => {
    setState((prev) => ({
      ...prev,
      activeForm: form,
      formValues: {}, // Reset values when form changes
      submissionResult: null,
    }));
  }, []);

  // Add a new form to the array (for multiple sequential forms)
  // CRITICAL: Deduplicate by instanceId to prevent duplicate forms from streaming
  const addForm = useCallback((form: FormWithId) => {
    setState((prev) => {
      // Check if form with same instanceId already exists (deduplication)
      // This prevents duplicate forms when same metadata block is parsed multiple times during streaming
      const existingByInstanceId = prev.forms.find(
        (f) => f.instanceId === form.instanceId && f.messageId === form.messageId
      );

      if (existingByInstanceId) {
        // Form with same instanceId already exists - merge fields instead of overwriting
        // This handles the case where metadata is parsed in chunks and fields arrive incrementally
        const existingIndex = prev.forms.findIndex(
          (f) => f.instanceId === form.instanceId && f.messageId === form.messageId
        );

        if (existingIndex >= 0) {
          const existingForm = prev.forms[existingIndex];
          // Merge fields: combine existing fields with new fields, avoiding duplicates
          const existingFieldIds = new Set(existingForm.fields.map((f) => f.id));
          const newFields = form.fields.filter((f) => !existingFieldIds.has(f.id));
          const mergedFields = [...existingForm.fields, ...newFields];

          const updatedForm: FormWithId = {
            ...existingForm,
            ...form, // Update other properties (CTA, etc.)
            fields: mergedFields, // Use merged fields instead of overwriting
          };

          const updatedForms = [...prev.forms];
          updatedForms[existingIndex] = updatedForm;

          return {
            ...prev,
            forms: updatedForms,
            activeForm: updatedForm, // Also set as active for backward compatibility
          };
        }
        // Should not reach here, but fallback to skip
        return prev;
      }

      // Check if form with same formId already exists (for updates)
      const existingIndex = prev.forms.findIndex((f) => f.formId === form.formId);

      if (existingIndex >= 0) {
        // Update existing form - merge fields instead of overwriting
        const existingForm = prev.forms[existingIndex];
        const existingFieldIds = new Set(existingForm.fields.map((f) => f.id));
        const newFields = form.fields.filter((f) => !existingFieldIds.has(f.id));
        const mergedFields = [...existingForm.fields, ...newFields];

        const updatedForm: FormWithId = {
          ...existingForm,
          ...form,
          fields: mergedFields,
        };

        const updatedForms = [...prev.forms];
        updatedForms[existingIndex] = updatedForm;
        return {
          ...prev,
          forms: updatedForms,
          activeForm: updatedForm, // Also set as active for backward compatibility
        };
      } else {
        // Add new form
        return {
          ...prev,
          forms: [...prev.forms, form],
          activeForm: form, // Also set as active for backward compatibility
        };
      }
    });
  }, []);

  // Get all forms associated with a message
  const getFormsForMessage = useCallback(
    (messageId: string): FormWithId[] => {
      return state.forms.filter((form) => form.messageId === messageId);
    },
    [state.forms]
  );

  // Increment metadata block count for a message
  const incrementMetadataBlockCount = useCallback((messageId: string) => {
    setState((prev) => ({
      ...prev,
      metadataBlockCount: {
        ...prev.metadataBlockCount,
        [messageId]: (prev.metadataBlockCount[messageId] || 0) + 1,
      },
    }));
  }, []);

  // Get metadata block count for a message
  const getMetadataBlockCount = useCallback(
    (messageId: string): number => {
      return state.metadataBlockCount[messageId] || 0;
    },
    [state.metadataBlockCount]
  );

  const updateFormValue = useCallback((fieldId: string, value: unknown) => {
    setState((prev) => ({
      ...prev,
      formValues: {
        ...prev.formValues,
        [fieldId]: value,
      },
    }));
  }, []);

  const submitForm = useCallback(async () => {
    const { activeForm, formValues } = state;

    if (!activeForm) {
      return;
    }

    // Validate required fields
    const requiredFields = activeForm.fields.filter((field) => field.required);
    const missingFields = requiredFields.filter(
      (field) =>
        formValues[field.id] === undefined ||
        formValues[field.id] === null ||
        formValues[field.id] === ''
    );

    if (missingFields.length > 0) {
      console.warn('Form validation failed: missing required fields', missingFields);
      // In real implementation, show validation errors
      return;
    }

    setState((prev) => ({ ...prev, isSubmitting: true }));

    // Simulate API call delay
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const submission: FormSubmission = {
      formId: activeForm.formId,
      values: formValues,
      timestamp: new Date(),
    };

    setState((prev) => ({
      ...prev,
      isSubmitting: false,
      submissionResult: submission,
    }));

    // Show confirmation message (would be handled by chat system in real implementation)
    // Form submission handled via GlobalMetadataSubmit component
  }, [state]);

  const clearForm = useCallback(() => {
    setState({
      activeForm: null,
      forms: [], // Clear all forms
      metadataBlockCount: {}, // Clear block counts
      formValues: {},
      isSubmitting: false,
      submissionResult: null,
    });
  }, []);

  const resetSubmission = useCallback(() => {
    setState((prev) => ({
      ...prev,
      submissionResult: null,
    }));
  }, []);

  const value: LLMFormContextValue = {
    state,
    setActiveForm,
    addForm,
    getFormsForMessage,
    incrementMetadataBlockCount,
    getMetadataBlockCount,
    updateFormValue,
    submitForm,
    clearForm,
    resetSubmission,
  };

  return <LLMFormContext.Provider value={value}>{children}</LLMFormContext.Provider>;
};

/**
 * Hook to access LLM form context
 */
export const useLLMForm = (): LLMFormContextValue => {
  const context = useContext(LLMFormContext);
  if (!context) {
    throw new Error('useLLMForm must be used within LLMFormProvider');
  }
  return context;
};

// Backward compatibility exports
export const MockFormProvider = LLMFormProvider;
export const useMockForm = useLLMForm;
