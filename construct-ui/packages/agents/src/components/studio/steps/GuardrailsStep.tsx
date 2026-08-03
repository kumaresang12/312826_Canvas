import React, { useMemo, useState } from 'react';
import { Badge, TextField } from '@riai/canvas-ui';
import {
  GUARDRAIL_POLICIES,
  GUARDRAIL_POLICY_CATEGORIES,
  filterGuardrailPolicies,
  type StudioGuardrailCategory,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { StepShell } from './StepShell';

const categoryLabel = (value: string) =>
  GUARDRAIL_POLICY_CATEGORIES.find((item) => item.value === value)?.label ?? value;

/**
 * Guardrails step — searchable / filterable policy catalog (Lovable).
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const GuardrailsStep: React.FC = () => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<StudioGuardrailCategory>('all');

  const policies = useMemo(
    () => filterGuardrailPolicies(GUARDRAIL_POLICIES, search, category),
    [search, category],
  );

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
          <TextField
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
            policies.map((policy) => (
              <li
                key={policy.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  margin: 0,
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--color-border-secondary, #e5e7eb)',
                  background: 'var(--color-bg-primary, #ffffff)',
                  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.04)',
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
                <div
                  aria-hidden
                  style={{
                    height: 1,
                    width: '100%',
                    background: 'var(--color-border-secondary, #e5e7eb)',
                  }}
                />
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
              </li>
            ))
          )}
        </ul>
      </div>
    </StepShell>
  );
};
