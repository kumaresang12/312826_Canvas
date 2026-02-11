# LLM Form Metadata Contract

## Overview

This document defines the contract for form metadata embedded in LLM chat
responses. The metadata allows the LLM to dynamically generate interactive forms
within chat messages.

## Metadata Format

### Tag Structure

Metadata must be wrapped in XML-style tags:

```xml
<metadata>
{
  "formId": "unique-form-id",
  "title": "Form Title",
  "description": "Optional description",
  "fields": [...],
  "submitLabel": "Submit",
  "cancelLabel": "Cancel"
}
</metadata>
```

### Tag Rules

- **Opening tag**: `<metadata>` (case-insensitive, matches `<metadata>`,
  `<Metadata>`, `<METADATA>`, etc.)
- **Closing tag**: `</metadata>` (case-insensitive)
- **Content**: Can be either:
  - XML-like field tags (e.g., `<field name="..." type="..." label="..."/>`,
    `<input .../>`, `<checkbox-group>...</checkbox-group>`)
  - Valid JSON object (fallback)
- **Position**: Can appear anywhere in the message text
- **Multiple tags**: If multiple tags exist, all are processed and rendered
  sequentially

## Schema Definition

### FormMetadata Object

```typescript
interface FormMetadata {
  formId: string; // Required: Unique identifier for the form
  title: string; // Required: Form title displayed to user
  description?: string; // Optional: Form description/instructions
  fields: FormField[]; // Required: Array of form fields
  submitLabel?: string; // Optional: Submit button text (default: "Submit")
  cancelLabel?: string; // Optional: Cancel button text (default: "Cancel")
}
```

### FormField Object

```typescript
interface FormField {
  id: string; // Required: Unique field identifier
  type: FieldType; // Required: Field type (see below)
  label: string; // Required: Field label
  description?: string; // Optional: Field help text
  required?: boolean; // Optional: Whether field is required (default: false)
  placeholder?: string; // Optional: Placeholder text
  options?: Option[]; // Required for select/radio: Available options
  validation?: ValidationRules; // Optional: Validation constraints
}

type FieldType =
  | 'checkbox' // Single checkbox (boolean)
  | 'radio' // Radio button group
  | 'text' // Single-line text input
  | 'textarea' // Multi-line text input
  | 'select' // Dropdown select
  | 'number' // Number input
  | 'date'; // Date input

interface Option {
  value: string; // Required: Option value
  label: string; // Required: Option display label
}

interface ValidationRules {
  min?: number; // Minimum value (for number/date)
  max?: number; // Maximum value (for number/date)
  pattern?: string; // Regex pattern (for text fields)
}
```

## Field Type Specifications

### Checkbox

Single boolean checkbox. Value is `true` if checked, `false` if unchecked.

```json
{
  "id": "agree_terms",
  "type": "checkbox",
  "label": "I agree to the terms and conditions",
  "required": true
}
```

### Radio

Radio button group. Requires `options` array. Value is the selected option's
`value`.

```json
{
  "id": "preference",
  "type": "radio",
  "label": "Select your preference",
  "required": true,
  "options": [
    { "value": "option1", "label": "Option 1" },
    { "value": "option2", "label": "Option 2" }
  ]
}
```

### Text

Single-line text input.

```json
{
  "id": "name",
  "type": "text",
  "label": "Full Name",
  "required": true,
  "placeholder": "Enter your name",
  "validation": {
    "pattern": "^[A-Za-z\\s]+$"
  }
}
```

### Textarea

Multi-line text input.

```json
{
  "id": "comments",
  "type": "textarea",
  "label": "Comments",
  "placeholder": "Enter your comments here...",
  "required": false
}
```

### Select

Dropdown select. Requires `options` array.

```json
{
  "id": "country",
  "type": "select",
  "label": "Country",
  "required": true,
  "options": [
    { "value": "us", "label": "United States" },
    { "value": "uk", "label": "United Kingdom" }
  ]
}
```

### Number

Numeric input with optional min/max validation.

```json
{
  "id": "age",
  "type": "number",
  "label": "Age",
  "required": true,
  "validation": {
    "min": 18,
    "max": 120
  }
}
```

### Date

Date input.

```json
{
  "id": "birthdate",
  "type": "date",
  "label": "Date of Birth",
  "required": true,
  "validation": {
    "max": "2024-01-01"
  }
}
```

## Streaming Behavior

### Metadata Position

Metadata can appear at different positions in the stream:

1. **Before text**: Metadata tags appear first, followed by message text
2. **After text**: Message text appears first, followed by metadata tags
3. **Mid-stream**: Metadata tags appear in the middle of the message text
4. **Chunk-split**: Metadata tags may be split across multiple chunks

### Parser Behavior

- Parser accumulates all chunks until stream completes
- Extracts metadata using regex pattern matching
- Uses the **last** `<metadata>...</metadata>` block if multiple exist
- Removes metadata tags from displayed message text

### Example Streams

#### Metadata Before Text

```
data: {"type": "content", "content": "<metadata>{\"formId\":\"form1\"}</metadata>"}
data: {"type": "content", "content": "Here is a form for you:"}
data: {"type": "stream_end"}
```

#### Metadata After Text

```
data: {"type": "content", "content": "Please fill out this form:"}
data: {"type": "content", "content": "<metadata>{\"formId\":\"form1\"}</metadata>"}
data: {"type": "stream_end"}
```

#### Chunk-Split Metadata

```
data: {"type": "content", "content": "<metada"}
data: {"type": "content", "content": "ta>{\"formId\":\"form1\"}</metadata>"}
data: {"type": "stream_end"}
```

## Validation Rules

### Required Fields

- `formId`: Must be a non-empty string
- `title`: Must be a non-empty string
- `fields`: Must be a non-empty array

### Field Validation

- `id`: Must be unique within the form, non-empty string
- `type`: Must be one of the allowed field types
- `label`: Must be a non-empty string
- `options`: Required for `radio` and `select` types, must be non-empty array
- `options[].value`: Must be a non-empty string
- `options[].label`: Must be a non-empty string

### Error Handling

If metadata is invalid:

1. Parser returns `success: false` with error message
2. Form is not rendered
3. Original message text is displayed (with metadata tags removed)
4. Error is logged to console (development only)

## Submission Behavior

### Form Submission

When user submits form:

1. Client validates required fields
2. Collects all field values into object: `{ fieldId: value, ... }`
3. Sends structured payload to backend (implementation-specific)
4. Shows confirmation message

### Payload Format

```json
{
  "formId": "unique-form-id",
  "values": {
    "field1": "value1",
    "field2": true,
    "field3": "selected-option"
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

## Examples

### Simple Checkbox Form

```json
{
  "formId": "terms-acceptance",
  "title": "Accept Terms",
  "description": "Please accept the terms to continue",
  "fields": [
    {
      "id": "accept",
      "type": "checkbox",
      "label": "I accept the terms and conditions",
      "required": true
    }
  ],
  "submitLabel": "Continue"
}
```

### Complex Multi-Field Form

```json
{
  "formId": "user-profile",
  "title": "Complete Your Profile",
  "description": "Please provide the following information",
  "fields": [
    {
      "id": "name",
      "type": "text",
      "label": "Full Name",
      "required": true,
      "placeholder": "Enter your name"
    },
    {
      "id": "email",
      "type": "text",
      "label": "Email",
      "required": true,
      "validation": {
        "pattern": "^[^@]+@[^@]+\\.[^@]+$"
      }
    },
    {
      "id": "preference",
      "type": "select",
      "label": "Preferred Option",
      "required": true,
      "options": [
        { "value": "opt1", "label": "Option 1" },
        { "value": "opt2", "label": "Option 2" }
      ]
    }
  ],
  "submitLabel": "Submit",
  "cancelLabel": "Cancel"
}
```

## Implementation Notes

### Frontend Parser

- Uses case-insensitive regex: `/<metadata>([\s\S]*?)<\/metadata>/gi`
- Supports XML-like field tags (Integration Hub format):
  - `<field name="..." type="TEXT|SELECT|MULTI_SELECT|FILE_UPLOAD" label="..." required="true|false" placeholder="..." options="..."/>`
  - `<input id="..." label="..." placeholder="..."/>`
  - `<checkbox-group id="..." label="..."><option label="..." value="..."/></checkbox-group>`
  - `<textarea id="..." label="..." placeholder="..."/>`
- Falls back to JSON parsing if XML parsing fails
- Validates structure and field types
- Removes metadata tags from display text
- Stores metadata in isolated context (not in chat store)
- Supports multiple metadata blocks per message (rendered sequentially)

### Backend Integration

When real API is ready:

1. LLM generates metadata in response
2. Backend includes metadata in stream
3. Frontend parser extracts and renders
4. Form submission sends to backend endpoint

### Removal

To remove mock implementation:

1. Delete `src/mock-llm-form/` folder
2. Remove `ENABLE_LLM_FORM_MOCK` import from chat component
3. Remove `MockFormProvider` and `MockStreamAdapter` from `ChatPanel.tsx`
4. Remove `@use './mock-form.scss'` from `index.scss`

System continues working unchanged - real API metadata will be parsed and
rendered automatically.
