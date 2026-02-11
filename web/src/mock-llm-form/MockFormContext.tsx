/**
 * Mock Form Context
 *
 * Isolated state management for form metadata and submissions.
 * Completely separate from chat store/redux.
 */

import React, { createContext, useCallback, useContext, useState } from 'react';

import type { FormMetadata, FormSubmission, FormWithId, MockFormState } from './types';

interface MockFormContextValue {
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

const MockFormContext = createContext<MockFormContextValue | undefined>(undefined);

interface MockFormProviderProps {
  children: React.ReactNode;
}

export const MockFormProvider: React.FC<MockFormProviderProps> = ({ children }) => {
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
        const formId = `form-${messageId}-${Date.now()}-${index}`;
        const formWithId: FormWithId = {
          ...meta,
          formId,
          messageId,
        };

        // Add form and increment count
        addForm(formWithId);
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
  const addForm = useCallback((form: FormWithId) => {
    setState((prev) => {
      // Check if form with same formId already exists
      const existingIndex = prev.forms.findIndex((f) => f.formId === form.formId);

      if (existingIndex >= 0) {
        // Update existing form
        const updatedForms = [...prev.forms];
        updatedForms[existingIndex] = form;
        return {
          ...prev,
          forms: updatedForms,
          activeForm: form, // Also set as active for backward compatibility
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

  const value: MockFormContextValue = {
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

  return <MockFormContext.Provider value={value}>{children}</MockFormContext.Provider>;
};

/**
 * Hook to access mock form context
 */
export const useMockForm = (): MockFormContextValue => {
  const context = useContext(MockFormContext);
  if (!context) {
    throw new Error('useMockForm must be used within MockFormProvider');
  }
  return context;
};
