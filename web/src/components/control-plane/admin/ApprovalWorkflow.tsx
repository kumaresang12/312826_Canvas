import React, { useState } from 'react';
import { MOCK_WORKFLOW_ITEMS } from '../../../mocks/controlPlane/mockRbac';
import { WorkflowStatus } from '../../../types/rbac';

type StatusFilter = 'all' | WorkflowStatus;
const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all',       label: 'All' },
  { id: 'draft',     label: 'Draft' },
  { id: 'review',    label: 'In Review' },
  { id: 'approved',  label: 'Approved' },
  { id: 'published', label: 'Published' },
];

function statusBadge(status: WorkflowStatus) {
  const cfg: Record<WorkflowStatus, { label: string; bg: string; color: string }> = {
    draft:     { label: 'Draft',     bg: 'var(--color-bg-muted)',       color: 'var(--color-text-muted)' },
    review:    { label: 'In Review', bg: 'var(--color-warning-subtle)', color: 'var(--color-warning)' },
    approved:  { label: 'Approved',  bg: 'var(--color-info-subtle)',    color: 'var(--color-info)' },
    published: { label: 'Published', bg: 'var(--color-success-subtle)', color: 'var(--color-success)' },
  };
  const c = cfg[status];
  return (
    <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: 10, fontWeight: 600, background: c.bg, color: c.color }}>
      {c.label}
    </span>
  );
}

const ENTITY_TYPE_LABELS: Record<string, string> = {
  role: 'Role',
  group: 'Group',
  user_assignment: 'User Assignment',
};

export default function ApprovalWorkflow() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const filtered = statusFilter === 'all'
    ? MOCK_WORKFLOW_ITEMS
    : MOCK_WORKFLOW_ITEMS.filter((w) => w.status === statusFilter);

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Approval Workflow
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
          Track changes through the Draft → Review → Approve → Publish pipeline
        </p>
      </div>

      <div style={{ display: 'flex', gap: 'var(--spacing-24)', alignItems: 'flex-start' }}>
        {/* Left: main content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Status Filter Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid var(--color-border-default)' }}>
            {STATUS_TABS.map((tab) => {
              const active = tab.id === statusFilter;
              const count = tab.id === 'all'
                ? MOCK_WORKFLOW_ITEMS.length
                : MOCK_WORKFLOW_ITEMS.filter((w) => w.status === tab.id).length;
              return (
                <button key={tab.id} onClick={() => setStatusFilter(tab.id)} style={{
                  padding: '8px 18px', border: 'none',
                  borderBottom: active ? '2px solid var(--color-primary)' : '2px solid transparent',
                  background: 'none',
                  color: active ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                  fontWeight: active ? 700 : 400, fontSize: 'var(--font-size-body-sm)', cursor: 'pointer', marginBottom: -1,
                  display: 'flex', alignItems: 'center', gap: 6,
                }}>
                  {tab.label}
                  <span style={{
                    padding: '1px 6px', borderRadius: 'var(--radius-full)', fontSize: 10, fontWeight: 700,
                    background: active ? 'var(--color-primary-subtle)' : 'var(--color-bg-muted)',
                    color: active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Workflow Items Table */}
          <div style={{ background: 'var(--color-bg-panel)', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-bg-muted)' }}>
                  {['Entity', 'Type', 'Changed By', 'Submitted', 'Status', 'Actions'].map((h) => (
                    <th key={h} style={{
                      textAlign: 'left', padding: '10px 16px',
                      fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)',
                      fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                      borderBottom: '1px solid var(--color-border-default)',
                    }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border-default)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <p style={{ margin: 0, fontWeight: 600, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)' }}>
                        {item.entityName}
                      </p>
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-text-muted)' }}>
                        {item.changesSummary}
                      </p>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 'var(--radius-full)',
                        background: 'var(--color-bg-muted)', color: 'var(--color-text-secondary)', fontSize: 10, fontWeight: 600,
                      }}>
                        {ENTITY_TYPE_LABELS[item.entityType] ?? item.entityType}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
                      {item.submittedBy}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 11, color: 'var(--color-text-muted)' }}>
                      {new Date(item.submittedAt).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {statusBadge(item.status)}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {item.status === 'draft' && (
                          <button style={{
                            padding: '4px 10px', borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--color-warning)', background: 'var(--color-warning-subtle)',
                            color: 'var(--color-warning)', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                          }}>
                            Submit for Review
                          </button>
                        )}
                        {item.status === 'review' && (
                          <>
                            <button style={{
                              padding: '4px 10px', borderRadius: 'var(--radius-md)',
                              border: '1px solid var(--color-success)', background: 'var(--color-success-subtle)',
                              color: 'var(--color-success)', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                            }}>
                              Approve
                            </button>
                            <button style={{
                              padding: '4px 10px', borderRadius: 'var(--radius-md)',
                              border: '1px solid var(--color-danger)', background: 'var(--color-danger-subtle)',
                              color: 'var(--color-danger)', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                            }}>
                              Reject
                            </button>
                          </>
                        )}
                        {item.status === 'approved' && (
                          <button style={{
                            padding: '4px 10px', borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--color-primary)', background: 'var(--color-primary-subtle)',
                            color: 'var(--color-primary)', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                          }}>
                            Publish
                          </button>
                        )}
                        {item.status === 'published' && (
                          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                            Published {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : ''}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Timeline sidebar */}
        <div style={{
          width: 220, flexShrink: 0,
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--spacing-20)',
        }}>
          <h4 style={{ margin: '0 0 16px', fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Workflow Pipeline
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {[
              { step: 'Draft',    color: 'var(--color-text-muted)',  desc: 'Changes being authored' },
              { step: 'Review',   color: 'var(--color-warning)',     desc: 'Under peer review' },
              { step: 'Approve',  color: 'var(--color-info)',        desc: 'Awaiting approval sign-off' },
              { step: 'Publish',  color: 'var(--color-success)',     desc: 'Live and effective' },
            ].map((stage, i, arr) => (
              <div key={stage.step} style={{ display: 'flex', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: '50%',
                    background: stage.color, color: 'var(--color-text-inverse)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, fontWeight: 700, flexShrink: 0,
                  }}>
                    {i + 1}
                  </div>
                  {i < arr.length - 1 && (
                    <div style={{ width: 2, flex: 1, background: 'var(--color-border-default)', margin: '3px 0' }} />
                  )}
                </div>
                <div style={{ paddingBottom: i < arr.length - 1 ? 16 : 0 }}>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: 12, color: 'var(--color-text-primary)' }}>{stage.step}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-text-secondary)', lineHeight: 1.4 }}>{stage.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
