import React, { useState } from 'react';
import { RiArrowDownSLine, RiArrowRightSLine, RiSearchLine } from 'react-icons/ri';
import {
  MOCK_ACCESS_GROUPS,
  MOCK_ACTIONS,
  MOCK_ROLE_PERMISSIONS,
  MOCK_TOWERS,
  MOCK_USER_ASSIGNMENTS,
} from '../../../mocks/controlPlane/mockRbac';
import type { UserAssignment as UserAssignmentType } from '../../../types/rbac';

const TOWER_COLORS: Record<string, string> = {
  EM:        'var(--color-primary)',
  Construct: 'var(--color-success)',
  IH:        'var(--color-info)',
  MP:        'var(--color-warning)',
};

/**
 * Compute effective permissions per tower for a user.
 * Algorithm:
 *   For each tower the user has AD membership in:
 *     Collect all groups the user belongs to within that tower.
 *     For each group, collect all roleIds.
 *     Union all "allow" actions across all those roles.
 */
function resolveUserPermissions(user: UserAssignmentType): { tower: string; towerCode: string; permissions: string[] }[] {
  // Group user's assigned groups by tower
  const byTower = new Map<string, string[]>(); // towerId → groupIds[]
  for (const ag of user.assignedGroups) {
    const existing = byTower.get(ag.towerId) ?? [];
    existing.push(ag.groupId);
    byTower.set(ag.towerId, existing);
  }

  const result: { tower: string; towerCode: string; permissions: string[] }[] = [];

  for (const [towerId, groupIds] of byTower.entries()) {
    const tower = MOCK_TOWERS.find((t) => t.id === towerId);
    if (!tower) continue;

    // AD membership gate — user must have the tower's AD group
    if (!user.adGroups.includes(tower.adGroup)) continue;

    const allowed = new Set<string>();
    for (const groupId of groupIds) {
      const group = MOCK_ACCESS_GROUPS.find((g) => g.id === groupId);
      if (!group) continue;
      for (const roleId of group.roleIds) {
        MOCK_ROLE_PERMISSIONS
          .filter((rp) => rp.roleId === roleId && rp.effect === 'allow')
          .forEach((rp) => {
            const action = MOCK_ACTIONS.find((a) => a.id === rp.actionId);
            if (action) allowed.add(action.name);
          });
      }
    }

    result.push({ tower: tower.name, towerCode: tower.code, permissions: Array.from(allowed).sort() });
  }

  return result.sort((a, b) => a.towerCode.localeCompare(b.towerCode));
}

export default function UserAssignment() {
  const [search, setSearch] = useState('');
  const [expandedUser, setExpandedUser] = useState<string | null>(null);

  const filtered = MOCK_USER_ASSIGNMENTS.filter((u) =>
    u.userName.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            User Assignment
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
            View user group memberships and effective access
          </p>
        </div>
        {/* Search */}
        <div style={{ position: 'relative' }}>
          <RiSearchLine size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            style={{
              padding: '7px 12px 7px 30px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border-default)',
              background: 'var(--color-bg-panel)',
              color: 'var(--color-text-primary)',
              fontSize: 'var(--font-size-body-sm)',
              width: 220,
              outline: 'none',
            }}
          />
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-bg-panel)', border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-bg-muted)' }}>
              {['', 'User', 'Email', 'AD Groups', 'Assigned Groups', 'Effective Access'].map((h) => (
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
            {filtered.map((user) => {
              const isExpanded = expandedUser === user.userId;
              const breakdown = resolveUserPermissions(user);
              const effectiveSummary = breakdown.length === 0
                ? '—'
                : breakdown.map((s) => `${s.towerCode}: ${s.permissions.length}`).join(' · ');
              return (
                <React.Fragment key={user.userId}>
                  <tr
                    onClick={() => setExpandedUser(isExpanded ? null : user.userId)}
                    style={{ borderBottom: '1px solid var(--color-border-default)', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '12px 8px 12px 16px', width: 24 }}>
                      {isExpanded ? <RiArrowDownSLine size={14} color="var(--color-text-muted)" /> : <RiArrowRightSLine size={14} color="var(--color-text-muted)" />}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)' }}>
                      {user.userName}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
                      {user.email}
                    </td>
                    {/* AD Groups */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {user.adGroups.map((ag) => {
                          const code = ag.replace('RAI-', '').replace('-Users', '');
                          const color = TOWER_COLORS[code] ?? 'var(--color-text-secondary)';
                          return (
                            <span key={ag} style={{
                              padding: '2px 8px', borderRadius: 'var(--radius-full)',
                              background: 'var(--color-bg-muted)', color, fontSize: 10, fontWeight: 700,
                              border: `1px solid ${color}`,
                            }}>
                              {code}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    {/* Assigned Groups */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {user.assignedGroups.map((ag) => {
                          const color = TOWER_COLORS[ag.towerCode] ?? 'var(--color-text-secondary)';
                          return (
                            <span key={ag.groupId} style={{
                              padding: '2px 8px', borderRadius: 'var(--radius-full)',
                              background: 'var(--color-bg-muted)', color: 'var(--color-text-secondary)',
                              fontSize: 10, fontWeight: 500, borderLeft: `3px solid ${color}`,
                            }}>
                              {ag.groupName}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    {/* Effective Access */}
                    <td style={{ padding: '12px 16px', fontSize: 11, color: 'var(--color-text-secondary)' }}>
                      {effectiveSummary}
                    </td>
                  </tr>

                  {/* Expanded: permission breakdown */}
                  {isExpanded && (
                    <tr style={{ borderBottom: '1px solid var(--color-border-default)' }}>
                      <td colSpan={6} style={{ padding: '0 16px 16px', background: 'var(--color-bg-muted)' }}>
                        {breakdown.length === 0 ? (
                          <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--color-text-muted)' }}>
                            No effective permissions — user lacks required AD group membership.
                          </p>
                        ) : (
                          <div style={{ paddingTop: 12, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                            {breakdown.map((section) => (
                              <div key={section.tower} style={{
                                background: 'var(--color-bg-panel)',
                                border: '1px solid var(--color-border-default)',
                                borderRadius: 'var(--radius-md)',
                                padding: '12px 16px',
                                minWidth: 200,
                              }}>
                                <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 12, color: TOWER_COLORS[section.towerCode] ?? 'var(--color-text-primary)' }}>
                                  {section.tower} Tower
                                </p>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  {section.permissions.map((p) => (
                                    <span key={p} style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>✓ {p}</span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
