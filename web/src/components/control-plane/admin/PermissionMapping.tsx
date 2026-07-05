import React, { useState } from 'react';
import { RiArrowDownSLine, RiArrowRightSLine, RiCheckLine, RiCloseLine } from 'react-icons/ri';
import {
  MOCK_TOWERS,
  MOCK_ROLES,
  MOCK_MODULES,
  MOCK_FEATURES,
  MOCK_ACTIONS,
  MOCK_ROLE_PERMISSIONS,
} from '../../../mocks/controlPlane/mockRbac';

const TOWER_TABS = MOCK_TOWERS.map((t) => ({ id: t.id, label: t.code }));

export default function PermissionMapping() {
  const [selectedTowerId, setSelectedTowerId] = useState(MOCK_TOWERS[0].id);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  const rolesForTower = MOCK_ROLES.filter((r) => r.towerId === selectedTowerId);
  const [selectedRoleId, setSelectedRoleId] = useState(rolesForTower[0]?.id ?? '');

  const handleTowerChange = (towerId: string) => {
    setSelectedTowerId(towerId);
    setExpandedModules({});
    const roles = MOCK_ROLES.filter((r) => r.towerId === towerId);
    setSelectedRoleId(roles[0]?.id ?? '');
  };

  const modules = MOCK_MODULES.filter((m) => m.towerId === selectedTowerId);

  function getEffect(actionId: string): 'allow' | 'deny' | 'none' {
    const perm = MOCK_ROLE_PERMISSIONS.find(
      (p) => p.roleId === selectedRoleId && p.actionId === actionId
    );
    return perm?.effect ?? 'none';
  }

  function toggleModule(modId: string) {
    setExpandedModules((prev) => ({ ...prev, [modId]: !prev[modId] }));
  }

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Permission Mapping
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
          View allow/deny permissions per role — read-only
        </p>
      </div>

      <div style={{ display: 'flex', gap: 'var(--spacing-24)', alignItems: 'flex-start' }}>
        {/* Left: Main content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Tower Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 16, borderBottom: '1px solid var(--color-border-default)' }}>
            {TOWER_TABS.map((tab) => {
              const active = tab.id === selectedTowerId;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTowerChange(tab.id)}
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

          {/* Role Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
              View permissions for:
            </label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border-default)',
                background: 'var(--color-bg-panel)',
                color: 'var(--color-text-primary)',
                fontSize: 'var(--font-size-body-sm)',
                cursor: 'pointer',
                minWidth: 200,
              }}
            >
              {rolesForTower.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          {/* Module accordion */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {modules.map((mod) => {
              const features = MOCK_FEATURES.filter((f) => f.moduleId === mod.id);
              const isOpen = expandedModules[mod.id] ?? false;

              return (
                <div
                  key={mod.id}
                  style={{
                    background: 'var(--color-bg-panel)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    onClick={() => toggleModule(mod.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '12px var(--spacing-20)',
                      cursor: 'pointer',
                      background: isOpen ? 'var(--color-bg-muted)' : 'transparent',
                      userSelect: 'none',
                    }}
                  >
                    {isOpen ? <RiArrowDownSLine size={16} /> : <RiArrowRightSLine size={16} />}
                    <span style={{ fontWeight: 600, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)' }}>
                      {mod.name}
                    </span>
                  </div>

                  {isOpen && (
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          {['Feature', 'Action', 'Permission'].map((h) => (
                            <th key={h} style={{
                              textAlign: 'left',
                              padding: '6px 16px',
                              fontSize: 'var(--font-size-sidebar-section)',
                              color: 'var(--color-text-muted)',
                              fontWeight: 600,
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              borderBottom: '1px solid var(--color-border-default)',
                            }}>
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {features.flatMap((feat) => {
                          const actions = MOCK_ACTIONS.filter((a) => a.featureId === feat.id);
                          return actions.map((act, i) => {
                            const effect = getEffect(act.id);
                            return (
                              <tr key={act.id}>
                                {i === 0 && (
                                  <td
                                    rowSpan={actions.length}
                                    style={{
                                      padding: '10px 16px',
                                      fontSize: 'var(--font-size-body-sm)',
                                      color: 'var(--color-text-primary)',
                                      fontWeight: 500,
                                      borderBottom: '1px solid var(--color-border-default)',
                                      verticalAlign: 'top',
                                    }}
                                  >
                                    {feat.name}
                                  </td>
                                )}
                                <td style={{ padding: '10px 16px', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', borderBottom: '1px solid var(--color-border-default)' }}>
                                  {act.name}
                                </td>
                                <td style={{ padding: '10px 16px', borderBottom: '1px solid var(--color-border-default)' }}>
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      padding: '3px 10px',
                                      borderRadius: 'var(--radius-full)',
                                      fontSize: 11,
                                      fontWeight: 600,
                                      background: effect === 'allow' ? 'var(--color-success-subtle)' : 'var(--color-bg-muted)',
                                      color: effect === 'allow' ? 'var(--color-success)' : 'var(--color-text-muted)',
                                      border: effect === 'allow' ? '1px solid var(--color-success)' : '1px solid var(--color-border-default)',
                                    }}>
                                      <RiCheckLine size={11} />
                                      Allow
                                    </span>
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      padding: '3px 10px',
                                      borderRadius: 'var(--radius-full)',
                                      fontSize: 11,
                                      fontWeight: 600,
                                      background: effect === 'deny' ? 'var(--color-danger-subtle)' : 'var(--color-bg-muted)',
                                      color: effect === 'deny' ? 'var(--color-danger)' : 'var(--color-text-muted)',
                                      border: effect === 'deny' ? '1px solid var(--color-danger)' : '1px solid var(--color-border-default)',
                                    }}>
                                      <RiCloseLine size={11} />
                                      Deny
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            );
                          });
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
