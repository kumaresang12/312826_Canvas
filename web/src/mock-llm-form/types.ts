/**
 * Mock LLM Form Types
 *
 * Type definitions for form metadata and rendering
 */

export interface FormField {
  id: string;
  type: 'input' | 'checkbox-group' | 'textarea' | 'select' | 'file-upload' | 'multi-select';
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }> | string[];
}

export interface FormCTA {
  type: 'inline-text';
  label: string;
}

export interface FormMetadata {
  type: 'form';
  fields: FormField[];
  cta: FormCTA;
}

export interface ParsedMetadata {
  success: boolean;
  metadata?: FormMetadata;
  error?: string;
  rawText?: string;
}

export interface FormSubmission {
  formId: string;
  values: Record<string, unknown>;
  timestamp: Date;
}

export interface FormWithId extends FormMetadata {
  formId: string;
  messageId?: string; // Associate form with a message
}

export interface MockFormState {
  activeForm: (FormMetadata & { formId?: string }) | null; // For backward compatibility
  forms: FormWithId[]; // Array of all forms to render
  metadataBlockCount: Record<string, number>; // Track metadata block count per message
  formValues: Record<string, unknown>;
  isSubmitting: boolean;
  submissionResult: FormSubmission | null;
}
