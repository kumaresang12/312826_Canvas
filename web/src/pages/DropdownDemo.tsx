import { Dropdown, type DropdownOption, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';

// ═══════════════════════════════════════════════════════════════════════════
// Example Data
// ═══════════════════════════════════════════════════════════════════════════

const flatOptions: DropdownOption[] = [
  { id: '1', label: 'Option 1', value: 'option1' },
  { id: '2', label: 'Option 2', value: 'option2' },
  { id: '3', label: 'Option 3', value: 'option3', disabled: true },
  { id: '4', label: 'Option 4', value: 'option4' },
];

const singleOption: DropdownOption[] = [
  { id: 'single', label: 'Only Option Available', value: 'single' },
];

const nestedOptions: DropdownOption[] = [
  {
    id: 'analysis',
    label: 'Analysis',
    value: 'analysis',
    children: [
      {
        id: 'market-analysis',
        label: 'Market Analysis',
        value: 'market-analysis',
      },
      {
        id: 'risk-analysis',
        label: 'Risk Analysis',
        value: 'risk-analysis',
      },
    ],
  },
  {
    id: 'data-processing',
    label: 'Data Processing',
    value: 'data-processing',
    children: [
      {
        id: 'etl',
        label: 'ETL',
        value: 'etl',
        children: [
          { id: 'extract', label: 'Extract', value: 'extract' },
          { id: 'transform', label: 'Transform', value: 'transform' },
          { id: 'load', label: 'Load', value: 'load' },
        ],
      },
      {
        id: 'data-validation',
        label: 'Data Validation',
        value: 'data-validation',
      },
    ],
  },
  {
    id: 'reporting',
    label: 'Reporting',
    value: 'reporting',
    children: [
      { id: 'dashboard', label: 'Dashboard', value: 'dashboard' },
      { id: 'export', label: 'Export', value: 'export' },
    ],
  },
];

const stepConfigurationOptions: DropdownOption[] = [
  {
    id: 'input',
    label: 'Input Steps',
    value: 'input',
    children: [
      {
        id: 'file-input',
        label: 'File Input',
        value: 'file-input',
        children: [
          { id: 'csv-import', label: 'CSV Import', value: 'csv-import' },
          { id: 'json-import', label: 'JSON Import', value: 'json-import' },
          { id: 'excel-import', label: 'Excel Import', value: 'excel-import' },
        ],
      },
      {
        id: 'api-input',
        label: 'API Input',
        value: 'api-input',
        children: [
          { id: 'rest-api', label: 'REST API', value: 'rest-api' },
          { id: 'graphql-api', label: 'GraphQL API', value: 'graphql-api' },
        ],
      },
      { id: 'manual-input', label: 'Manual Input', value: 'manual-input' },
    ],
  },
  {
    id: 'processing',
    label: 'Processing Steps',
    value: 'processing',
    children: [
      {
        id: 'analysis',
        label: 'Analysis',
        value: 'analysis',
        children: [
          { id: 'market-analysis', label: 'Market Analysis', value: 'market-analysis' },
          { id: 'risk-analysis', label: 'Risk Analysis', value: 'risk-analysis' },
          { id: 'sentiment-analysis', label: 'Sentiment Analysis', value: 'sentiment-analysis' },
        ],
      },
      {
        id: 'transformation',
        label: 'Data Transformation',
        value: 'transformation',
        children: [
          { id: 'filter', label: 'Filter', value: 'filter' },
          { id: 'sort', label: 'Sort', value: 'sort' },
          { id: 'aggregate', label: 'Aggregate', value: 'aggregate' },
        ],
      },
      {
        id: 'ai-processing',
        label: 'AI Processing',
        value: 'ai-processing',
        children: [
          { id: 'llm-inference', label: 'LLM Inference', value: 'llm-inference' },
          { id: 'text-embedding', label: 'Text Embedding', value: 'text-embedding' },
          { id: 'classification', label: 'Classification', value: 'classification' },
        ],
      },
    ],
  },
  {
    id: 'output',
    label: 'Output Steps',
    value: 'output',
    children: [
      { id: 'database-export', label: 'Database Export', value: 'database-export' },
      { id: 'file-export', label: 'File Export', value: 'file-export' },
      { id: 'api-export', label: 'API Export', value: 'api-export' },
      { id: 'notification', label: 'Notification', value: 'notification' },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// Dropdown Demo Page
// ═══════════════════════════════════════════════════════════════════════════

const DropdownDemo: React.FC = () => {
  const [flatValue, setFlatValue] = useState<string>('');
  const [nestedValue, setNestedValue] = useState<string>('');
  const [searchableValue, setSearchableValue] = useState<string>('');
  const [stepValue, setStepValue] = useState<string>('');
  const [controlledValue, setControlledValue] = useState<string>('option2');
  const [singleValue, setSingleValue] = useState<string>('');

  return (
    <div className="space-y-12 p-spacing-32 max-w-4xl">
      <div>
        <Typography variant="h1" className="mb-spacing-8">
          Dropdown Component Demo
        </Typography>
        <Typography variant="body-md" className="text-text-secondary">
          Interactive examples of the Dropdown component with various configurations
        </Typography>
      </div>

      {/* Example 1: Flat Options */}
      <section className="space-y-4">
        <Typography variant="h3">Flat Options Example</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Simple dropdown with a flat list of options. Option 3 is disabled.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={flatOptions}
            value={flatValue}
            placeholder="Select"
            onChange={(val, option) => {
              setFlatValue(val);
              console.info('Selected:', option);
            }}
          />
        </div>
        {flatValue && (
          <div className="p-4 bg-bg-muted rounded-lg max-w-md">
            <Typography variant="body-sm" className="text-text-secondary mb-1">
              Selected Value:
            </Typography>
            <Typography variant="body-md" className="text-text-primary font-medium">
              {flatValue}
            </Typography>
          </div>
        )}
      </section>

      <hr className="border-border-default" />

      {/* Example 2: Nested Options */}
      <section className="space-y-4">
        <Typography variant="h3">Nested Options Example</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Multi-level nested options. Parent nodes are non-selectable. Only leaf nodes can be
          selected.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={nestedOptions}
            value={nestedValue}
            placeholder="Select a step type..."
            onChange={(val, option) => {
              setNestedValue(val);
              console.info('Selected:', option);
            }}
          />
        </div>
        {nestedValue && (
          <div className="p-4 bg-bg-muted rounded-lg max-w-md">
            <Typography variant="body-sm" className="text-text-secondary mb-1">
              Selected Value:
            </Typography>
            <Typography variant="body-md" className="text-text-primary font-medium">
              {nestedValue}
            </Typography>
          </div>
        )}
      </section>

      <hr className="border-border-default" />

      {/* Example 3: Searchable Dropdown */}
      <section className="space-y-4">
        <Typography variant="h3">Searchable Dropdown</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Dropdown with search functionality. Type to filter options.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={nestedOptions}
            value={searchableValue}
            placeholder="Search for a step..."
            searchable={true}
            onChange={(val, option) => {
              setSearchableValue(val);
              console.info('Selected:', option);
            }}
          />
        </div>
        {searchableValue && (
          <div className="p-4 bg-bg-muted rounded-lg max-w-md">
            <Typography variant="body-sm" className="text-text-secondary mb-1">
              Selected Value:
            </Typography>
            <Typography variant="body-md" className="text-text-primary font-medium">
              {searchableValue}
            </Typography>
          </div>
        )}
      </section>

      <hr className="border-border-default" />

      {/* Example 4: Step Configuration Use Case */}
      <section className="space-y-4">
        <Typography variant="h3">Step Configuration Use Case</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Real-world example: Selecting step types for workflow configuration. Options are organized
          hierarchically by category.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={stepConfigurationOptions}
            value={stepValue}
            placeholder="Select step type..."
            searchable={true}
            onChange={(value, option) => {
              setStepValue(value);
              console.info('Step selected:', {
                value,
                label: option.label,
                id: option.id,
              });
            }}
          />
        </div>
        {stepValue && (
          <div className="p-4 bg-bg-muted rounded-lg max-w-md">
            <Typography variant="body-sm" className="text-text-secondary mb-1">
              Selected Step:
            </Typography>
            <Typography variant="body-md" className="text-text-primary font-medium">
              {stepValue}
            </Typography>
          </div>
        )}
      </section>

      <hr className="border-border-default" />

      {/* Example 5: Controlled Dropdown */}
      <section className="space-y-4">
        <Typography variant="h3">Controlled Dropdown</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Dropdown with controlled value. The value is set externally and can be changed
          programmatically.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={flatOptions}
            value={controlledValue}
            placeholder="Select"
            onChange={(val) => setControlledValue(val)}
          />
        </div>
        <div className="flex gap-[var(--spacing-8)]">
          <button
            onClick={() => setControlledValue('option1')}
            className="px-spacing-16 py-spacing-8 bg-primary text-text-inverse rounded-lg hover:bg-primary-hover transition-colors"
          >
            Set to Option 1
          </button>
          <button
            onClick={() => setControlledValue('option4')}
            className="px-spacing-16 py-spacing-8 bg-primary text-text-inverse rounded-lg hover:bg-primary-hover transition-colors"
          >
            Set to Option 4
          </button>
          <button
            onClick={() => setControlledValue('')}
            className="px-spacing-16 py-spacing-8 bg-bg-muted text-text-primary rounded-lg hover:bg-bg-hover transition-colors"
          >
            Clear Selection
          </button>
        </div>
      </section>

      <hr className="border-border-default" />

      {/* Example 6: Single Option */}
      <section className="space-y-4">
        <Typography variant="h3">Single Option (No Dropdown)</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          When there's only one selectable option, it displays as a simple read-only field instead
          of a dropdown. The option is automatically selected.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={singleOption}
            value={singleValue}
            placeholder="Select"
            onChange={(val, option) => {
              setSingleValue(val);
              console.info('Selected:', option);
            }}
          />
        </div>
        {singleValue && (
          <div className="p-4 bg-bg-muted rounded-lg max-w-md">
            <Typography variant="body-sm" className="text-text-secondary mb-1">
              Auto-selected Value:
            </Typography>
            <Typography variant="body-md" className="text-text-primary font-medium">
              {singleValue}
            </Typography>
          </div>
        )}
      </section>

      <hr className="border-border-default" />

      {/* Example 7: Disabled State */}
      <section className="space-y-4">
        <Typography variant="h3">Disabled Dropdown</Typography>
        <Typography variant="body-sm" className="text-text-secondary">
          Dropdown in disabled state. It cannot be interacted with.
        </Typography>
        <div className="max-w-md">
          <Dropdown
            options={flatOptions}
            placeholder="This dropdown is disabled"
            disabled={true}
            onChange={() => {}}
          />
        </div>
      </section>

      {/* Keyboard Navigation Info */}
      <section className="p-6 bg-bg-muted rounded-lg">
        <Typography variant="h3" className="mb-4">
          Keyboard Navigation
        </Typography>
        <ul className="space-y-2 text-body-sm text-text-secondary">
          <li>
            <strong className="text-text-primary">Arrow Up/Down:</strong> Navigate through visible
            options
          </li>
          <li>
            <strong className="text-text-primary">Enter/Space:</strong> Select highlighted option or
            expand/collapse parent nodes
          </li>
          <li>
            <strong className="text-text-primary">Escape:</strong> Close dropdown
          </li>
          <li>
            <strong className="text-text-primary">Tab:</strong> Move focus out of dropdown
          </li>
        </ul>
      </section>
    </div>
  );
};

export default DropdownDemo;
