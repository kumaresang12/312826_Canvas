/**
 * Control Plane — Create Project modal.
 * Fields match CreateProjectCreateRequest schema.
 * Currently operates on mock data; swap onCreated callback for real API later.
 */
import { useState } from 'react';
import { MdClose } from 'react-icons/md';

import type { ListProjectItemWithMetadata } from '../../../api/session-api';

interface Props {
  onClose: () => void;
  onCreated: (project: ListProjectItemWithMetadata) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-border-default bg-bg-white px-3 py-2 text-[15px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

const PROJECT_TYPES = ['Opportunity', 'Pre Opportunity', 'ITSM'];
const STATUSES = ['Draft', 'Active'];

export default function CpCreateProjectModal({ onClose, onCreated }: Props) {
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [client, setClient] = useState('');
  const [projectType, setProjectType] = useState('Opportunity');
  const [status, setStatus] = useState('Draft');
  const [industry, setIndustry] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!projectName.trim()) newErrors.projectName = 'Project name is required';
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      newErrors.endDate = 'End date must be after start date';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function handleSave() {
    if (!validate()) return;
    setIsSaving(true);

    // Simulate async save — replace with real API call
    setTimeout(() => {
      const newProject: ListProjectItemWithMetadata = {
        project_id: `cp-proj-${Date.now()}`,
        project_name: projectName.trim(),
        description: description.trim() || null,
        client: client.trim() || null,
        industry: industry.trim() ? [industry.trim()] : null,
        project_type: projectType,
        status,
        project_start_date: startDate || null,
        project_end_date: endDate || null,
        team_members: [],
        models: [],
        agent_selection_policy: 'auto',
        created_at: new Date().toISOString(),
        createdByMe: true,
        assignedToMe: true,
      };
      setIsSaving(false);
      onCreated(newProject);
    }, 400);
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center"
      style={{ zIndex: 'var(--z-modal, 1000)', background: 'rgba(0,0,0,0.4)' }}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-border-default bg-bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <h2 className="text-[18px] font-semibold text-text-primary">Create Project</h2>
          <button
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted transition-colors"
            aria-label="Close"
          >
            <MdClose size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5" style={{ maxHeight: '70vh' }}>
          {/* Project Name */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              className={INPUT_CLASS}
              placeholder="e.g. Application Rationalization — Bluewave"
              value={projectName}
              onChange={(e) => { setProjectName(e.target.value); setErrors((p) => ({ ...p, projectName: '' })); }}
            />
            {errors.projectName && (
              <p className="mt-1 text-xs text-red-500">{errors.projectName}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Description</label>
            <textarea
              className={`${INPUT_CLASS} resize-none`}
              rows={3}
              placeholder="Brief description of the project..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Client */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Client</label>
            <input
              type="text"
              className={INPUT_CLASS}
              placeholder="e.g. Acme Corporation"
              value={client}
              onChange={(e) => setClient(e.target.value)}
            />
          </div>

          {/* Type + Status */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">Project Type</label>
              <select
                className={INPUT_CLASS}
                value={projectType}
                onChange={(e) => setProjectType(e.target.value)}
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">Status</label>
              <select
                className={INPUT_CLASS}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Industry */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Industry</label>
            <input
              type="text"
              className={INPUT_CLASS}
              placeholder="e.g. Financial Services"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">Start Date</label>
              <input
                type="date"
                className={INPUT_CLASS}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">End Date</label>
              <input
                type="date"
                className={INPUT_CLASS}
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setErrors((p) => ({ ...p, endDate: '' })); }}
              />
              {errors.endDate && <p className="mt-1 text-xs text-red-500">{errors.endDate}</p>}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-border-default px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: 'var(--gradient-reinvent)' }}
          >
            {isSaving ? 'Creating...' : 'Create Project'}
          </button>
        </div>
      </div>
    </div>
  );
}
