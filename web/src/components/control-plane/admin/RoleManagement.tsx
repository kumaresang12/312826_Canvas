import React, { useState } from 'react';
import { MOCK_TOWERS, MOCK_ROLES } from '../../../mocks/controlPlane/mockRbac';
import { WorkflowStatus } from '../../../types/rbac';

const TOWER_TABS = [{ id: 'all', label: 'All' }, ...MOCK_TOWERS.map((t) => ({ id: t.id, label: t.code }))];

function statusBadge(status: WorkflowStatus) {
  const cfg: Record<WorkflowStatus, { label: string; bg: string; color: string }> = {
    draft:     { label: 'Draft',     bg: 'var(--color-bg-muted)',          color: 'var(--color-text-muted)' },
    review:    { label: 'In Review', bg: 'var(--color-warning-subtle)',     color: 'var(--color-warning)' },
    approved:  { label: 'Approved',  bg: 'var(--color-info-subtle)',        color: 'var(--color-info)' },
    published: { label: 'Published', bg: 'var(--color-success-subtle)',     color: 'var(--color-success)' },
  };
  const c = cfg[status];
  return (
    <span style={{
      padding: '2px 8px',
      borderRadius: 'var(--radius-full)',
      fontSize: 10,
      fontWeight: 600,
      background: c.bg,
      color: c.color,
    }}>
      {c.label}
    </span>
  );
}

export default function RoleManagement() {
  const [selectedTower, setSelectedTower] = useState('all');

  const filteredRoles = selectedTower === 'all'
    ? MOCK_ROLES
    : MOCK_ROLES.filter((r) => r.towerId === selectedTower);

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Role Management
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
            Define and manage roles with workflow-based approval
          </p>
        </div>
        <button
          style={{
            background: 'var(--color-primary)',
            color: 'var(--color-text-inverse)',
            border: 'none',
            padding: '7px 16px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          + Add Role
        </button>
      </div>

      {/* Tower Filter Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--color-border-default)' }}>
        {TOWER_TABS.map((tab) => {
          const active = tab.id === selectedTower;
          return (
            <button
              key={tab.id}
              onClick={() => setSelectedTower(tab.id)}
              style={{
                padding: '8px 18px',
                border: 'none',
                borderBottom: active ? '2px solid var(--color-primary)' : '2px solid transparent',
                background: 'none',
                color: active ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                fontWeight: active ? 700 : 400,
                fontSize: 'var(--font-size-body-sm)',
                cursor: 'pointer',
                marginBottom: -1,
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Role Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {filteredRoles.map((role) => {
          const tower = MOCK_TOWERS.find((t) => t.id === role.towerId);
          return (
            <div
              key={role.id}
              style={{
                background: 'var(--color-bg-panel)',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--spacing-20)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 'var(--font-size-body-md)', color: 'var(--color-text-primary)' }}>
                    {role.name}
                  </span>
                  {tower && (
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--color-primary-subtle)',
                      color: 'var(--color-primary)',
                      fontSize: 10,
                      fontWeight: 700,
                    }}>
                      {tower.code}
                    </span>
                  )}
                  {statusBadge(role.status)}
                  <span style={{ fontSize: 11, color: 'var(--color-text-muted)', marginLeft: 4 }}>v{role.version}</span>
                </div>
                <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
                  {role.description}
                </p>
                <p style={{ margin: '6px 0 0', fontSize: 11, color: 'var(--color-text-muted)' }}>
                  Created by {role.createdBy} · {new Date(role.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                style={{
                  flexShrink: 0,
                  background: 'none',
                  border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-md)',
                  padding: '7px 14px',
                  fontSize: 'var(--font-size-body-sm)',
                  fontWeight: 600,
                  color: 'var(--color-primary)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Edit Permissions →
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
