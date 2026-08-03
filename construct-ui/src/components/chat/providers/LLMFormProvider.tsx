import React, { createContext, useCallback, useContext, useMemo, useReducer } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FormField {
  id: string;
  type:
    | 'input' | 'number' | 'email' | 'tel' | 'date' | 'textarea'
    | 'select' | 'multi-select' | 'file-upload' | 'checkbox-group'
    | 'hidden' | 'button-group' | 'unsupported';
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string; description?: string }> | string[];
  value?: string;
  buttons?: Array<{ value: string; label: string; description?: string }>;
}

export interface FormMetadata {
  type: 'form';
  instanceId?: string;
  fields: FormField[];
  cta: { type: 'inline-text'; label: string };
  rawText?: string;
}

export interface FormWithId extends FormMetadata {
  formId: string;
  instanceId: string;
  messageId?: string;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface LLMFormState {
  activeForm: (FormMetadata & { formId?: string }) | null;
  forms: FormWithId[];
  metadataBlockCount: Record<string, number>;
  formValues: Record<string, Record<string, unknown>>;
}

type LLMFormAction =
  | { type: 'REGISTER_FORM'; form: FormWithId }
  | { type: 'SET_ACTIVE'; formId: string }
  | { type: 'CLEAR_ACTIVE' }
  | { type: 'REMOVE_FORM'; formId: string }
  | { type: 'SET_VALUE'; formId: string; fieldId: string; value: unknown }
  | { type: 'INCREMENT_BLOCK'; messageId: string };

function reducer(state: LLMFormState, action: LLMFormAction): LLMFormState {
  switch (action.type) {
    case 'REGISTER_FORM': {
      const existing = state.forms.findIndex((f) => f.formId === action.form.formId);
      const forms =
        existing >= 0
          ? state.forms.map((f, i) => (i === existing ? action.form : f))
          : [...state.forms, action.form];
      return { ...state, forms, activeForm: action.form };
    }
    case 'SET_ACTIVE': {
      const form = state.forms.find((f) => f.formId === action.formId) ?? null;
      return { ...state, activeForm: form };
    }
    case 'CLEAR_ACTIVE':
      return { ...state, activeForm: null };
    case 'REMOVE_FORM':
      return {
        ...state,
        forms: state.forms.filter((f) => f.formId !== action.formId),
        activeForm:
          state.activeForm && 'formId' in state.activeForm && state.activeForm.formId === action.formId
            ? null
            : state.activeForm,
      };
    case 'SET_VALUE': {
      const prev = state.formValues[action.formId] ?? {};
      return {
        ...state,
        formValues: {
          ...state.formValues,
          [action.formId]: { ...prev, [action.fieldId]: action.value },
        },
      };
    }
    case 'INCREMENT_BLOCK': {
      const count = (state.metadataBlockCount[action.messageId] ?? 0) + 1;
      return {
        ...state,
        metadataBlockCount: { ...state.metadataBlockCount, [action.messageId]: count },
      };
    }
    default:
      return state;
  }
}

const initialState: LLMFormState = {
  activeForm: null,
  forms: [],
  metadataBlockCount: {},
  formValues: {},
};

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface LLMFormContextValue {
  state: LLMFormState;
  registerForm: (form: FormWithId) => void;
  setActiveForm: (formId: string) => void;
  clearActiveForm: () => void;
  removeForm: (formId: string) => void;
  setFieldValue: (formId: string, fieldId: string, value: unknown) => void;
  getFieldValue: (formId: string, fieldId: string) => unknown;
  getFormValues: (formId: string) => Record<string, unknown>;
  incrementMetadataBlock: (messageId: string) => void;
}

const LLMFormContext = createContext<LLMFormContextValue | undefined>(undefined);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export const LLMFormProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);

  const registerForm = useCallback((form: FormWithId) => dispatch({ type: 'REGISTER_FORM', form }), []);
  const setActiveForm = useCallback((formId: string) => dispatch({ type: 'SET_ACTIVE', formId }), []);
  const clearActiveForm = useCallback(() => dispatch({ type: 'CLEAR_ACTIVE' }), []);
  const removeForm = useCallback((formId: string) => dispatch({ type: 'REMOVE_FORM', formId }), []);
  const setFieldValue = useCallback(
    (formId: string, fieldId: string, value: unknown) =>
      dispatch({ type: 'SET_VALUE', formId, fieldId, value }),
    [],
  );
  const getFieldValue = useCallback(
    (formId: string, fieldId: string) => state.formValues[formId]?.[fieldId],
    [state.formValues],
  );
  const getFormValues = useCallback(
    (formId: string) => state.formValues[formId] ?? {},
    [state.formValues],
  );
  const incrementMetadataBlock = useCallback(
    (messageId: string) => dispatch({ type: 'INCREMENT_BLOCK', messageId }),
    [],
  );

  const value = useMemo<LLMFormContextValue>(
    () => ({
      state,
      registerForm,
      setActiveForm,
      clearActiveForm,
      removeForm,
      setFieldValue,
      getFieldValue,
      getFormValues,
      incrementMetadataBlock,
    }),
    [state, registerForm, setActiveForm, clearActiveForm, removeForm, setFieldValue, getFieldValue, getFormValues, incrementMetadataBlock],
  );

  return <LLMFormContext.Provider value={value}>{children}</LLMFormContext.Provider>;
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useLLMForm(): LLMFormContextValue {
  const ctx = useContext(LLMFormContext);
  if (!ctx) throw new Error('useLLMForm must be used within LLMFormProvider');
  return ctx;
}
