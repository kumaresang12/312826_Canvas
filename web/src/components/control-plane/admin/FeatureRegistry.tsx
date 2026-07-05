import React, { useState } from 'react';
import { RiArrowDownSLine, RiArrowRightSLine } from 'react-icons/ri';
import { MOCK_TOWERS, MOCK_MODULES, MOCK_FEATURES, MOCK_ACTIONS } from '../../../mocks/controlPlane/mockRbac';

const TOWER_TABS = MOCK_TOWERS.map((t) => ({ id: t.id, label: t.code }));

export default function FeatureRegistry() {
  const [selectedTowerId, setSelectedTowerId] = useState(MOCK_TOWERS[0].id);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  const modules = MOCK_MODULES.filter((m) => m.towerId === selectedTowerId);

  function toggleModule(modId: string) {
    setExpandedModules((prev) => ({ ...prev, [modId]: !prev[modId] }));
  }

  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          Feature Registry
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
          Browse modules, features, and supported actions per tower
        </p>
      </div>

      {/* Tower Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--color-border-default)', paddingBottom: 0 }}>
        {TOWER_TABS.map((tab) => {
          const active = tab.id === selectedTowerId;
          return (
            <button
              key={tab.id}
              onClick={() => { setSelectedTowerId(tab.id); setExpandedModules({}); }}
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

      {/* Accordion Modules */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
              {/* Section Header */}
              <div
                onClick={() => toggleModule(mod.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px var(--spacing-20)',
                  cursor: 'pointer',
                  background: isOpen ? 'var(--color-bg-muted)' : 'transparent',
                  userSelect: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {isOpen ? <RiArrowDownSLine size={16} color="var(--color-text-muted)" /> : <RiArrowRightSLine size={16} color="var(--color-text-muted)" />}
                  <span style={{ fontWeight: 600, fontSize: 'var(--font-size-body-md)', color: 'var(--color-text-primary)' }}>
                    {mod.name}
                  </span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--color-primary-subtle)',
                    color: 'var(--color-primary)',
                    fontSize: 10,
                    fontWeight: 700,
                  }}>
                    {features.length} feature{features.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); }}
                  style={{
                    background: 'none',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-md)',
                    padding: '4px 10px',
                    fontSize: 11,
                    color: 'var(--color-text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  + Add Module / Feature
                </button>
              </div>

              {/* Feature Table */}
              {isOpen && (
                <div style={{ padding: '0 var(--spacing-20) var(--spacing-20)' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
                    <thead>
                      <tr>
                        {['Feature', 'Supported Actions'].map((col) => (
                          <th
                            key={col}
                            style={{
                              textAlign: 'left',
                              padding: '6px 12px',
                              fontSize: 'var(--font-size-sidebar-section)',
                              color: 'var(--color-text-muted)',
                              fontWeight: 600,
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              borderBottom: '1px solid var(--color-border-default)',
                            }}
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {features.map((feat) => {
                        const actions = MOCK_ACTIONS.filter((a) => a.featureId === feat.id);
                        return (
                          <tr key={feat.id}>
                            <td style={{ padding: '10px 12px', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)', fontWeight: 500, borderBottom: '1px solid var(--color-border-default)' }}>
                              {feat.name}
                            </td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border-default)' }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {actions.map((act) => (
                                  <span
                                    key={act.id}
                                    style={{
                                      padding: '2px 8px',
                                      borderRadius: 'var(--radius-full)',
                                      background: 'var(--color-bg-muted)',
                                      color: 'var(--color-text-secondary)',
                                      fontSize: 11,
                                      fontWeight: 500,
                                    }}
                                  >
                                    {act.name}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
