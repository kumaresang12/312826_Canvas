/**
 * Form Metadata Module
 *
 * Production components for rendering form metadata from Integration Hub streams.
 */

export { DynamicFormRenderer } from './DynamicFormRenderer';
export { FormMessagePlugin } from './FormMessagePlugin';
export { GlobalMetadataSubmit } from './GlobalMetadataSubmit';
export { MockFormProvider, useMockForm } from './MockFormContext';
export {
  parseFormMetadata,
  extractMetadataFromText,
  hasMetadataTags,
  extractAllMetadataBlocks,
} from './formMetadataParser';
export {
  createMetadataDetector,
  processStreamChunk,
  resetMetadataDetector,
} from './streamMetadataDetector';
export { useMetadataFormStore } from './useMetadataFormStore';
export type {
  FormMetadata,
  FormField,
  FormSubmission,
  MockFormState,
  ParsedMetadata,
} from './types';
