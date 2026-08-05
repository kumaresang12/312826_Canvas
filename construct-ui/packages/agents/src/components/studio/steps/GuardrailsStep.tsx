import React, { useMemo, useState } from 'react';
import { Badge, Button, Input } from '@riai/canvas-ui';
import {
  GUARDRAIL_POLICIES,
  GUARDRAIL_POLICY_CATEGORIES,
  filterGuardrailPolicies,
  type StudioFormState,
  type StudioGuardrailCategory,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { StepShell } from './StepShell';

const categoryLabel = (value: string) =>
  GUARDRAIL_POLICY_CATEGORIES.find((item) => item.value === value)?.label ?? value;

const checkboxStyle: React.CSSProperties = {
  width: 16,
  height: 16,
  margin: 0,
  flexShrink: 0,
  accentColor: 'var(--color-fg-brand-primary, #0d9488)',
  cursor: 'pointer',
};

export type GuardrailsStepProps = {
  state: StudioFormState;
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>;
};

/**
 * Guardrails step — searchable / filterable policy catalog with multi-select checkboxes.
 */
export const GuardrailsStep: React.FC<GuardrailsStepProps> = ({ state, onStateChange }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<StudioGuardrailCategory>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const selectedIds = state.selectedGuardrailPolicyIds;
  const policies = useMemo(
    () => filterGuardrailPolicies(GUARDRAIL_POLICIES, search, category),
    [search, category],
  );

  const visibleIds = policies.map((p) => p.id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const patchSelected = (next: string[]) => {
    onStateChange((prev) => ({ ...prev, selectedGuardrailPolicyIds: next }));
  };

  const togglePolicy = (id: string) => {
    patchSelected(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      patchSelected(selectedIds.filter((id) => !visibleIds.includes(id)));
      return;
    }
    const merged = new Set([...selectedIds, ...visibleIds]);
    patchSelected([...merged]);
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <StepShell title="Guardrails" subtitle="Policies, approvals and escalation.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--color-text-tertiary, #94a3b8)',
          }}
        >
          Policies
        </span>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(9rem, 11.5rem)',
            gap: 12,
            alignItems: 'end',
          }}
        >
          <Input
            aria-label="Search policies"
            placeholder="Search policies..."
            value={search}
            onChange={setSearch}
          />
          <StudioSelectField
            aria-label="Filter policies by category"
            value={category}
            options={GUARDRAIL_POLICY_CATEGORIES}
            onChange={(value) => setCategory(value as StudioGuardrailCategory)}
          />
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--color-text-primary, #0f172a)',
            cursor: policies.length ? 'pointer' : 'default',
          }}
        >
          <input
            type="checkbox"
            data-testid="studio-guardrail-select-all"
            aria-label="Select all policies"
            checked={allVisibleSelected}
            ref={(el) => {
              if (el) el.indeterminate = someVisibleSelected;
            }}
            disabled={policies.length === 0}
            onChange={toggleSelectAllVisible}
            style={checkboxStyle}
          />
          <span>
            Select all{' '}
            <span style={{ color: 'var(--color-text-tertiary, #94a3b8)', fontWeight: 400 }}>
              ({selectedVisibleCount} of {policies.length} selected)
            </span>
          </span>
        </label>

        <ul
          data-testid="studio-guardrail-policies"
          aria-label="Policies"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {policies.length === 0 ? (
            <li
              style={{
                margin: 0,
                padding: '16px 14px',
                borderRadius: 10,
                border: '1px solid var(--color-border-secondary, #e5e7eb)',
                fontSize: 13,
                color: 'var(--color-text-secondary, #64748b)',
              }}
            >
              No policies match your search.
            </li>
          ) : (
            policies.map((policy) => {
              const checked = selectedIds.includes(policy.id);
              const expanded = expandedIds.has(policy.id);
              return (
                <li
                  key={policy.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    margin: 0,
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: checked
                      ? '1px solid var(--color-border-brand, #99f6e4)'
                      : '1px solid var(--color-border-secondary, #e5e7eb)',
                    background: 'var(--color-bg-primary, #ffffff)',
                    boxShadow: '0 1px 2px rgba(16, 24, 40, 0.04)',
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${policy.title}`}
                    checked={checked}
                    onChange={() => togglePolicy(policy.id)}
                    style={{ ...checkboxStyle, marginTop: 3 }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: 'var(--color-text-primary, #0f172a)',
                        }}
                      >
                        {policy.title}
                      </span>
                      <Badge color="brand" size="sm">
                        {categoryLabel(policy.category)}
                      </Badge>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        lineHeight: 1.45,
                        color: 'var(--color-text-secondary, #64748b)',
                      }}
                    >
                      {policy.summary}
                    </p>
                    {expanded ? (
                      <p
                        style={{
                          margin: 0,
                          fontSize: 12,
                          lineHeight: 1.45,
                          color: 'var(--color-text-tertiary, #94a3b8)',
                        }}
                      >
                        {policy.detail}
                      </p>
                    ) : null}
                    <div>
                      <Button
                        type="button"
                        color="link-color"
                        data-testid={`studio-guardrail-details-${policy.id}`}
                        onPress={() => toggleExpanded(policy.id)}
                      >
                        {expanded ? 'Hide details' : 'View details'}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </StepShell>
  );
};
