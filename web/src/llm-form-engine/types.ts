/**
 * Mock LLM Form Types
 *
 * Type definitions for form metadata and rendering
 */

export type FieldType =
  | 'input'
  | 'number'
  | 'email'
  | 'tel'
  | 'date'
  | 'textarea'
  | 'select'
  | 'multi-select'
  | 'file-upload'
  | 'checkbox-group'
  | 'hidden'
  | 'button-group'
  | 'unsupported';

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string; description?: string }> | string[];
  value?: string;
  buttons?: Array<{
    value: string;
    label: string;
    description?: string;
  }>;
}

export interface FormCTA {
  type: 'inline-text';
  label: string;
}

export interface CTAButton {
  label: string;
  value: string;
}

export interface FormMetadata {
  type: 'form';
  instanceId?: string; // Unique instance ID to scope form state per metadata block
  fields: FormField[];
  cta: FormCTA;
  /** Raw metadata block text (between <metadata> and </metadata>) for UI-only use e.g. HIDDEN tiles */
  rawText?: string;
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
  instanceId: string; // Required: Unique instance ID for form state scoping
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
