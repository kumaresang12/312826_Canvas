import React, { useState } from 'react';
import {
  MOCK_TOWERS,
  MOCK_ACCESS_GROUPS,
  MOCK_ROLES,
  MOCK_ROLE_PERMISSIONS,
  MOCK_ACTIONS,
} from '../../../mocks/controlPlane/mockRbac';
import type { AccessGroup, WorkflowStatus } from '../../../types/rbac';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TOWER_TABS = [{ id: 'all', label: 'All' }, ...MOCK_TOWERS.map((t) => ({ id: t.id, label: t.code }))];

function statusBadge(status: WorkflowStatus) {
  const cfg: Record<WorkflowStatus, { label: string; bg: string; color: string }> = {
    draft:     { label: 'Draft',     bg: 'var(--color-bg-muted)',        color: 'var(--color-text-muted)' },
    review:    { label: 'In Review', bg: 'var(--color-warning-subtle)',  color: 'var(--color-warning)' },
    approved:  { label: 'Approved',  bg: 'var(--color-info-subtle)',     color: 'var(--color-info)' },
    published: { label: 'Published', bg: 'var(--color-success-subtle)',  color: 'var(--color-success)' },
  };
  const c = cfg[status];
  return (
    <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: 10, fontWeight: 600, background: c.bg, color: c.color }}>
      {c.label}
    </span>
  );
}

/** Compute the union of allowed action names across a list of roleIds */
function resolveEffectivePermissions(roleIds: string[]): string[] {
  const allowed = new Set<string>();
  for (const roleId of roleIds) {
    MOCK_ROLE_PERMISSIONS
      .filter((rp) => rp.roleId === roleId && rp.effect === 'allow')
      .forEach((rp) => {
        const action = MOCK_ACTIONS.find((a) => a.id === rp.actionId);
        if (action) allowed.add(action.name);
      });
  }
  return Array.from(allowed).sort();
}

// ─── Add / Edit Group Modal ───────────────────────────────────────────────────

interface GroupModalProps {
  group?: AccessGroup;
  onClose: () => void;
}

function GroupModal({ group, onClose }: GroupModalProps) {
  const isEdit = !!group;
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [towerId, setTowerId] = useState(group?.towerId ?? MOCK_TOWERS[0].id);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(group?.roleIds ?? []);

  // Only show published/approved roles for the selected tower
  const availableRoles = MOCK_ROLES.filter(
    (r) => r.towerId === towerId && (r.status === 'published' || r.status === 'approved')
  );

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  }

  // When tower changes, clear selected roles (cross-tower roles not allowed)
  function handleTowerChange(id: string) {
    setTowerId(id);
    setSelectedRoleIds([]);
  }

  const effectivePerms = resolveEffectivePermissions(selectedRoleIds);

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'var(--color-bg-overlay)', zIndex: 'var(--z-modal-backdrop)' as unknown as number }}
      />
      {/* Modal */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        width: 580, maxWidth: 'calc(100vw - 32px)', maxHeight: '90vh',
        background: 'var(--color-bg-panel)', border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-xl)',
        zIndex: 'var(--z-modal)' as unknown as number, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ padding: 'var(--spacing-16) var(--spacing-20)', borderBottom: '1px solid var(--color-border-default)', flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            {isEdit ? 'Edit Group' : 'Create User Group'}
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
            One group is scoped to one Tower. Multiple roles from that tower can be assigned.
          </p>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-20)', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-16)' }}>

          {/* Group Name */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>Group Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. EM Operations Team"
              style={{
                padding: '8px 12px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
                fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)',
                background: 'var(--color-bg-elevated)', outline: 'none', width: '100%', boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Description */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="What is this group for?"
              style={{
                padding: '8px 12px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
                fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)',
                background: 'var(--color-bg-elevated)', outline: 'none', width: '100%', boxSizing: 'border-box',
                resize: 'vertical', fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Tower selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Tower <span style={{ fontSize: 10, color: 'var(--color-text-muted)', fontWeight: 400 }}>(roles must all belong to this tower)</span>
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {MOCK_TOWERS.filter((t) => t.status === 'active').map((t) => {
                const sel = t.id === towerId;
                return (
                  <button
                    key={t.id}
                    onClick={() => handleTowerChange(t.id)}
                    style={{
                      padding: '6px 14px', borderRadius: 'var(--radius-md)', cursor: 'pointer',
                      border: `1px solid ${sel ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
                      background: sel ? 'var(--color-primary-subtle)' : 'transparent',
                      color: sel ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                      fontWeight: sel ? 700 : 400, fontSize: 'var(--font-size-body-sm)',
                    }}
                  >
                    {t.code} — {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role multi-select */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                Assigned Roles
                <span style={{ fontSize: 10, color: 'var(--color-text-muted)', fontWeight: 400, marginLeft: 6 }}>
                  (select one or more — only published/approved roles shown)
                </span>
              </label>
              {selectedRoleIds.length > 0 && (
                <span style={{ fontSize: 10, color: 'var(--color-primary)', fontWeight: 600 }}>
                  {selectedRoleIds.length} selected
                </span>
              )}
            </div>

            {availableRoles.length === 0 ? (
              <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-muted)' }}>
                No published roles found for {MOCK_TOWERS.find((t) => t.id === towerId)?.code}.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {availableRoles.map((role) => {
                  const checked = selectedRoleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px',
                        border: `1px solid ${checked ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
                        borderRadius: 'var(--radius-md)',
                        background: checked ? 'var(--color-primary-subtle)' : 'var(--color-bg-elevated)',
                        cursor: 'pointer', transition: 'border-color var(--transition-fast)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRole(role.id)}
                        style={{ marginTop: 2, cursor: 'pointer', accentColor: 'var(--color-primary)' }}
                      />
                      <div>
                        <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: checked ? 600 : 400, color: 'var(--color-text-primary)' }}>
                          {role.name}
                        </p>
                        <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-text-muted)' }}>
                          {role.description}
                        </p>
                      </div>
                      <span style={{
                        marginLeft: 'auto', flexShrink: 0,
                        padding: '1px 6px', borderRadius: 'var(--radius-full)',
                        fontSize: 10, fontWeight: 600,
                        background: 'var(--color-success-subtle)', color: 'var(--color-success)',
                      }}>
                        v{role.version}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Effective permissions preview */}
          {selectedRoleIds.length > 0 && (
            <div style={{ padding: 'var(--spacing-12)', background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)' }}>
              <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Effective Permissions (union of selected roles — {effectivePerms.length} allowed)
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {effectivePerms.map((p) => (
                  <span key={p} style={{
                    padding: '2px 7px', borderRadius: 'var(--radius-full)',
                    background: 'var(--color-success-subtle)', color: 'var(--color-success)', fontSize: 10, fontWeight: 500,
                  }}>
                    {p}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', justifyContent: 'flex-end', gap: 8,
          padding: 'var(--spacing-12) var(--spacing-20)', borderTop: '1px solid var(--color-border-default)', flexShrink: 0,
        }}>
          <button onClick={onClose} style={{
            padding: '7px 16px', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
            background: 'transparent', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', cursor: 'pointer',
          }}>
            Cancel
          </button>
          <button
            onClick={onClose}
            disabled={!name.trim() || selectedRoleIds.length === 0}
            style={{
              padding: '7px 18px', border: 'none', borderRadius: 'var(--radius-md)',
              background: !name.trim() || selectedRoleIds.length === 0 ? 'var(--color-bg-muted)' : 'var(--color-primary)',
              color: !name.trim() || selectedRoleIds.length === 0 ? 'var(--color-text-muted)' : 'var(--color-text-inverse)',
              fontSize: 'var(--font-size-body-sm)', fontWeight: 600,
              cursor: !name.trim() || selectedRoleIds.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {isEdit ? 'Save Changes' : 'Create Group'}
          </button>
        </div>
      </div>
    </>
  );
}

// ─── Group Detail / Expand Panel ──────────────────────────────────────────────

function GroupDetailPanel({ group, onClose }: { group: AccessGroup; onClose: () => void }) {
  const tower = MOCK_TOWERS.find((t) => t.id === group.towerId);
  const effectivePerms = resolveEffectivePermissions(group.roleIds);

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, width: 400, height: '100vh',
      background: 'var(--color-bg-panel)', borderLeft: '1px solid var(--color-border-default)',
      boxShadow: 'var(--shadow-xl)', zIndex: 'var(--z-modal)' as unknown as number,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>
      <div style={{ padding: 'var(--spacing-16) var(--spacing-20)', borderBottom: '1px solid var(--color-border-default)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            {group.name}
          </p>
          <button onClick={onClose} style={{
            width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
            background: 'transparent', color: 'var(--color-text-secondary)', cursor: 'pointer', fontSize: 16,
          }}>×</button>
        </div>
        <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--color-text-muted)' }}>{group.description}</p>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-20)', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-20)' }}>
        {/* Meta */}
        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, padding: 12, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--color-primary)' }}>{group.memberCount}</p>
            <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--color-text-muted)' }}>Members</p>
          </div>
          <div style={{ flex: 1, padding: 12, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--color-primary)' }}>{group.roleIds.length}</p>
            <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--color-text-muted)' }}>Roles</p>
          </div>
          <div style={{ flex: 1, padding: 12, background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--color-success)' }}>{effectivePerms.length}</p>
            <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--color-text-muted)' }}>Effective</p>
          </div>
        </div>

        {/* Tower */}
        <div>
          <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Tower</p>
          <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-full)', background: 'var(--color-primary-subtle)', color: 'var(--color-primary)', fontSize: 11, fontWeight: 700 }}>
            {tower?.code} — {tower?.name}
          </span>
        </div>

        {/* Assigned Roles */}
        <div>
          <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Assigned Roles ({group.roleIds.length})
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {group.roleNames.map((name, idx) => {
              const role = MOCK_ROLES.find((r) => r.id === group.roleIds[idx]);
              const rolePerms = MOCK_ROLE_PERMISSIONS.filter((rp) => rp.roleId === group.roleIds[idx] && rp.effect === 'allow');
              return (
                <div key={group.roleIds[idx]} style={{
                  padding: '10px 12px', border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-md)', background: 'var(--color-bg-elevated)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>{name}</p>
                    <span style={{ fontSize: 10, color: 'var(--color-success)', fontWeight: 600 }}>
                      {rolePerms.length} allowed
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-muted)' }}>{role?.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Effective permissions (union) */}
        <div>
          <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Effective Permissions — Union ({effectivePerms.length})
          </p>
          <p style={{ margin: '0 0 8px', fontSize: 11, color: 'var(--color-text-muted)' }}>
            Permissions an action is allowed if <em>any</em> assigned role allows it.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {effectivePerms.map((p) => (
              <span key={p} style={{
                padding: '2px 8px', borderRadius: 'var(--radius-full)',
                background: 'var(--color-success-subtle)', color: 'var(--color-success)', fontSize: 10, fontWeight: 500,
              }}>
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function GroupManagement() {
  const [selectedTower, setSelectedTower] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<AccessGroup | undefined>(undefined);
  const [detailGroup, setDetailGroup] = useState<AccessGroup | undefined>(undefined);

  const groups = selectedTower === 'all'
    ? MOCK_ACCESS_GROUPS
    : MOCK_ACCESS_GROUPS.filter((g) => g.towerId === selectedTower);

  function openCreate() {
    setEditingGroup(undefined);
    setModalOpen(true);
  }
  function openEdit(grp: AccessGroup) {
    setEditingGroup(grp);
    setModalOpen(true);
  }

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1, position: 'relative' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            User Groups
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
            Each group is scoped to one Tower and can carry multiple Roles. Effective permissions = union of all assigned role permissions.
          </p>
        </div>
        <button onClick={openCreate} style={{
          background: 'var(--color-primary)', color: 'var(--color-text-inverse)', border: 'none',
          padding: '7px 16px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-body-sm)',
          fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
        }}>
          + Add Group
        </button>
      </div>

      {/* Info Banner */}
      {/* Tower Filter Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--color-border-default)' }}>
        {TOWER_TABS.map((tab) => {
          const active = tab.id === selectedTower;
          return (
            <button key={tab.id} onClick={() => setSelectedTower(tab.id)} style={{
              padding: '8px 18px', border: 'none',
              borderBottom: active ? '2px solid var(--color-primary)' : '2px solid transparent',
              background: 'none',
              color: active ? 'var(--color-primary)' : 'var(--color-text-secondary)',
              fontWeight: active ? 700 : 400, fontSize: 'var(--font-size-body-sm)', cursor: 'pointer', marginBottom: -1,
            }}>
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-bg-panel)', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-bg-muted)' }}>
              {['Group Name', 'Tower', 'Assigned Roles', 'Effective Permissions', 'Members', 'Status', 'Actions'].map((h) => (
                <th key={h} style={{
                  textAlign: 'left', padding: '10px 16px',
                  fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)',
                  fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                  borderBottom: '1px solid var(--color-border-default)',
                  whiteSpace: 'nowrap',
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((grp) => {
              const tower = MOCK_TOWERS.find((t) => t.id === grp.towerId);
              const effectivePerms = resolveEffectivePermissions(grp.roleIds);
              const visiblePerms = effectivePerms.slice(0, 2);
              const remaining = effectivePerms.length - visiblePerms.length;

              return (
                <tr key={grp.id} style={{ borderBottom: '1px solid var(--color-border-default)' }}>
                  {/* Group Name */}
                  <td style={{ padding: '12px 16px' }}>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)' }}>
                      {grp.name}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 400 }}>
                      {grp.description}
                    </p>
                  </td>

                  {/* Tower */}
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 'var(--radius-full)',
                      background: 'var(--color-primary-subtle)', color: 'var(--color-primary)', fontSize: 10, fontWeight: 700,
                    }}>
                      {tower?.code ?? '—'}
                    </span>
                  </td>

                  {/* Assigned Roles — multi-role chips */}
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {grp.roleNames.map((roleName, idx) => (
                        <span key={idx} style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          padding: '2px 8px', borderRadius: 'var(--radius-full)',
                          background: 'var(--color-bg-muted)', color: 'var(--color-text-secondary)',
                          fontSize: 10, fontWeight: 500, width: 'fit-content',
                        }}>
                          <span style={{
                            width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                            background: 'var(--color-primary)',
                          }} />
                          {roleName}
                        </span>
                      ))}
                      {grp.roleIds.length > 1 && (
                        <span style={{ fontSize: 10, color: 'var(--color-primary)', fontWeight: 600 }}>
                          {grp.roleIds.length} roles assigned
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Effective Permissions */}
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {visiblePerms.map((p) => (
                        <span key={p} style={{
                          padding: '2px 7px', borderRadius: 'var(--radius-full)',
                          background: 'var(--color-success-subtle)', color: 'var(--color-success)', fontSize: 10, fontWeight: 500,
                        }}>
                          {p}
                        </span>
                      ))}
                      {remaining > 0 && (
                        <span
                          onClick={() => setDetailGroup(grp)}
                          style={{
                            padding: '2px 7px', borderRadius: 'var(--radius-full)',
                            background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                            fontSize: 10, fontWeight: 600, cursor: 'pointer',
                          }}
                        >
                          +{remaining} more
                        </span>
                      )}
                      {effectivePerms.length === 0 && (
                        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>None</span>
                      )}
                    </div>
                  </td>

                  {/* Members */}
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      width: 32, height: 32, borderRadius: '50%',
                      background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                      fontSize: 12, fontWeight: 700,
                    }}>
                      {grp.memberCount}
                    </span>
                  </td>

                  {/* Status */}
                  <td style={{ padding: '12px 16px' }}>
                    {statusBadge(grp.status)}
                  </td>

                  {/* Actions */}
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        onClick={() => openEdit(grp)}
                        style={{
                          padding: '4px 10px', borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--color-border-default)', background: 'none',
                          color: 'var(--color-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                        }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDetailGroup(detailGroup?.id === grp.id ? undefined : grp)}
                        style={{
                          padding: '4px 10px', borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--color-border-default)', background: 'none',
                          color: 'var(--color-text-secondary)', fontSize: 12, fontWeight: 500, cursor: 'pointer',
                        }}
                      >
                        Details
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modals / Panels */}
      {modalOpen && (
        <GroupModal
          group={editingGroup}
          onClose={() => { setModalOpen(false); setEditingGroup(undefined); }}
        />
      )}
      {detailGroup && (
        <>
          <div
            onClick={() => setDetailGroup(undefined)}
            style={{ position: 'fixed', inset: 0, background: 'var(--color-bg-overlay)', zIndex: 'var(--z-modal-backdrop)' as unknown as number }}
          />
          <GroupDetailPanel group={detailGroup} onClose={() => setDetailGroup(undefined)} />
        </>
      )}
    </div>
  );
}
