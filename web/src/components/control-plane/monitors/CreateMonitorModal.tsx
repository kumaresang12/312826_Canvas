import React, { useState } from 'react';
import ReactDOM from 'react-dom';

import { MOCK_DASHBOARDS } from '../../../mocks/controlPlane/mockDashboards';
import { useControlPlaneStore } from '../../../stores/useControlPlaneStore';
import type { Dashboard } from '../../../types/controlPlane';

interface CreateMonitorModalProps {
  onClose: () => void;
  onCreated: (id: string) => void;
}

type StartOption = 'blank' | string; // 'blank' or a template dashboard id

export default function CreateMonitorModal({ onClose, onCreated }: CreateMonitorModalProps) {
  const { addCustomDashboard } = useControlPlaneStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startOption, setStartOption] = useState<StartOption>('blank');
  const [nameError, setNameError] = useState('');

  function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Monitor name is required.');
      return;
    }

    const id = `custom_${Date.now()}`;
    let widgets: Dashboard['widgets'] = [];

    if (startOption !== 'blank') {
      const template = MOCK_DASHBOARDS.find((d) => d.id === startOption);
      if (template) {
        // Clone widgets with new IDs to avoid collision
        widgets = template.widgets.map((w) => ({
          ...w,
          id: `${id}_${w.id}`,
        }));
      }
    }

    const newDashboard: Dashboard = {
      id,
      title: trimmed,
      description: description.trim(),
      widgets,
      isCustom: true,
    };

    addCustomDashboard(newDashboard);
    onCreated(id);
    onClose();
  }

  return ReactDOM.createPortal(
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.35)',
          zIndex: 9000,
        }}
      />

      {/* Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-monitor-title"
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 9001,
          width: 480,
          maxWidth: 'calc(100vw - 32px)',
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-lg, 12px)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px 16px',
            borderBottom: '1px solid var(--color-border-default)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h2
              id="create-monitor-title"
              style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)' }}
            >
              New Monitor
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Create a custom dashboard to monitor your AI infrastructure.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 28, height: 28, flexShrink: 0,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
              fontSize: 16,
              lineHeight: 1,
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Name */}
          <div>
            <label
              htmlFor="monitor-name"
              style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 6 }}
            >
              Monitor name <span style={{ color: 'var(--color-danger, #ef4444)' }}>*</span>
            </label>
            <input
              id="monitor-name"
              type="text"
              placeholder="e.g. Fraud Detection Agents"
              value={name}
              onChange={(e) => { setName(e.target.value); setNameError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
              autoFocus
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: 13,
                border: `1px solid ${nameError ? 'var(--color-danger, #ef4444)' : 'var(--color-border-default)'}`,
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-bg-canvas)',
                color: 'var(--color-text-primary)',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {nameError && (
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-danger, #ef4444)' }}>{nameError}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="monitor-desc"
              style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 6 }}
            >
              Description <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--color-text-muted)' }}>(optional)</span>
            </label>
            <textarea
              id="monitor-desc"
              placeholder="Briefly describe what this monitor tracks..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: 13,
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-bg-canvas)',
                color: 'var(--color-text-primary)',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Start option */}
          <div>
            <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Start from
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {/* Blank */}
              <StartOptionCard
                id="blank"
                selected={startOption === 'blank'}
                title="Blank monitor"
                subtitle="Start with an empty dashboard — add widgets as needed."
                onSelect={() => setStartOption('blank')}
              />
              {/* Templates */}
              {MOCK_DASHBOARDS.map((d) => (
                <StartOptionCard
                  key={d.id}
                  id={d.id}
                  selected={startOption === d.id}
                  title={d.title}
                  subtitle={d.description}
                  onSelect={() => setStartOption(d.id)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--color-border-default)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '7px 16px',
              fontSize: 13, fontWeight: 500,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            style={{
              padding: '7px 18px',
              fontSize: 13, fontWeight: 600,
              border: 'none',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary)',
              color: 'var(--color-text-inverse)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.opacity = '0.88'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.opacity = '1'; }}
          >
            Create monitor
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}

// ─── Start option card ────────────────────────────────────────────────────────

function StartOptionCard({
  id,
  selected,
  title,
  subtitle,
  onSelect,
}: {
  id: string;
  selected: boolean;
  title: string;
  subtitle: string;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        width: '100%',
        padding: '10px 12px',
        border: `1px solid ${selected ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
        borderRadius: 'var(--radius-md)',
        background: selected ? 'var(--color-primary-subtle, rgba(99,102,241,0.06))' : 'var(--color-bg-canvas)',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'border-color var(--transition-fast)',
      }}
    >
      {/* Radio dot */}
      <span
        style={{
          marginTop: 2, flexShrink: 0,
          width: 14, height: 14,
          borderRadius: '50%',
          border: `2px solid ${selected ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
          background: selected ? 'var(--color-primary)' : 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {selected && (
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--color-text-inverse)' }} />
        )}
      </span>

      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>{title}</p>
        <p style={{
          margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {subtitle}
        </p>
      </div>
    </button>
  );
}
