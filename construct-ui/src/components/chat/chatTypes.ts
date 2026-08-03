/**
 * Chat domain types — extracted from web/src/hooks/sessionTypes.ts
 * and web/src/llm-form-engine/types.ts.
 * Keep in sync with those source files when they evolve.
 */

// ---------------------------------------------------------------------------
// Form types (from web/src/llm-form-engine/types.ts)
// ---------------------------------------------------------------------------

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

export interface FormMetadata {
  type: 'form';
  instanceId?: string;
  fields: FormField[];
  cta: { type: 'inline-text'; label: string };
  rawText?: string;
}

// ---------------------------------------------------------------------------
// Message / session types (from web/src/hooks/sessionTypes.ts)
// ---------------------------------------------------------------------------

export interface LinkItem {
  label: string;
  url: string;
  badge?: string;
  description?: string;
}

export interface FileUploadItem {
  fileName: string;
  uploading: boolean;
  objectPath?: string;
  downloadUrl?: string;
  minioBucketName?: string;
  documentPath?: string;
}

export interface StepItem {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

export type MessagePart =
  | { type: 'text'; value: string }
  | { type: 'metadata'; value: FormMetadata }
  | { type: 'link'; value: LinkItem[] };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  parts?: MessagePart[];
  fileUploads?: FileUploadItem[];
  type?: 'artifact' | 'MCP_UI';
  artifactType?: string;
  url?: string;
  fileName?: string;
  minioBucketName?: string;
  documentPath?: string;
  timestamp: Date;
  timeTakenSeconds?: number;
  isStreaming?: boolean;
  preMetadataText?: string;
  postMetadataText?: string;
  structuredData?: {
    steps?: StepItem[];
    strategyFlow?: unknown;
    journeyEvent?: unknown;
  };
  isFinal?: boolean;
  metadataSubmitted?: boolean;
  hasMetadata?: boolean;
  submittedInputs?: Record<string, unknown>;
  isInitialCombined?: boolean;
  reasoningThread?: Array<{
    id?: string;
    subject: string;
    content: string;
    kind?: 'journey_source';
    mode?: string;
    model?: string;
    links?: LinkItem[];
    eventSource?: string;
  }>;
  canvasData?: {
    kind: 'ask' | 'journey';
    title: string;
    markdown?: string;
    journeyId?: string;
  };
  isDraft?: boolean;
  versionTag?: string;
}
