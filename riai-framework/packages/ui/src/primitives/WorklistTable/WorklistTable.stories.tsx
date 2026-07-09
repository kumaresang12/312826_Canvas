import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { WorklistTable, WorklistFilterBar } from './WorklistTable';
import type { WorklistRow } from './WorklistTable';

const meta: Meta<typeof WorklistTable> = {
  title: 'Primitives/Worklist Table',
  component: WorklistTable,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  argTypes: {
    showFilter: {
      control: 'boolean',
      description: 'Toggle visibility of the search + filter toolbar',
      defaultValue: true,
    },
  },
};

export default meta;
type Story = StoryObj<typeof WorklistTable>;

/** Default — matches Figma node 18428:269218 exactly */
export const Default: Story = {
  args: {
    showFilter: true,
  },
};

/** Filter toolbar hidden */
export const WithoutFilter: Story = {
  args: {
    showFilter: false,
  },
};

/** Interactive — filter toggle controlled via args */
export const FilterToggle: Story = {
  render: (args) => {
    const [show, setShow] = useState(args.showFilter ?? true);
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'Inter, sans-serif', fontSize: 14 }}>
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
            Show filter bar
          </label>
        </div>
        <WorklistTable {...args} showFilter={show} />
      </div>
    );
  },
  args: { showFilter: true },
};

/** Custom data */
const customRows: WorklistRow[] = [
  { id: 1, client: 'Acme Corp',   project: 'Q4 Growth Initiative',   step: 'Market Analysis',     task: 'approval',       status: 'awaiting-input', isActive: true },
  { id: 2, client: 'NovaTech',    project: 'Cloud Migration',         step: 'Infrastructure Plan', task: 'input-required', status: 'completed'                       },
  { id: 3, client: 'GlobalBank',  project: 'Compliance Audit',        step: 'Risk Assessment',     task: 'review',         status: 'mark-as-completed'               },
];

export const CustomData: Story = {
  args: {
    title: 'Project Tasks',
    subtitle: 'Open action items across your accounts',
    rows: customRows,
    showFilter: true,
  },
};

/** FilterBar in isolation — useful when embedding inside a custom layout */
export const FilterBarOnly: Story = {
  render: () => {
    const [q, setQ] = useState('');
    return (
      <div style={{ maxWidth: 800 }}>
        <WorklistFilterBar
          value={q}
          onChange={setQ}
          onFilter={() => alert('Filter clicked')}
          onSort={() => alert('Sort clicked')}
        />
        <p style={{ marginTop: 12, fontFamily: 'Inter, sans-serif', fontSize: 13, color: '#75787a' }}>
          Query: <strong>{q || '(none)'}</strong>
        </p>
      </div>
    );
  },
};
